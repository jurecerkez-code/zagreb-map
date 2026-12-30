// The real look: one sun, one sky and one air for everything that is drawn as a photograph would show it, the walls
// (web/walls.js), the street (web/carpet.js), the ground, the trees and the tram (web/tram-model.js).
//
// The map has two ways of being looked at. "By year" paints the city in the colours of its periods, because that is
// what the map is for; its light model stays in app.js (LIGHT_GLSL). "Real" shows the same buildings in plaster, stone
// and glass under the light that is over Zagreb now. uReal says which, 0 or 1, and eases between them, so the switch
// is a dissolve and never a reload.
//
// Everything here is linear light. The sky the dome shows, the sky a window reflects and the haze a far street fades
// into are one function (skyLin), so they cannot disagree at the horizon.

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const step01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The light for a sun `elevation` degrees up. Two clear-sky ends, a low winter sun and a high one, and a night lit by
// its own city; clouds pull the sun into the sky. Values are radiance over pi: a white wall in full sun is `sun`.
export function daylight({ elevation = 38, night = false, overcast = 0 } = {}) {
  if (night) {
    return { sun: [0, 0, 0], sky: [0.050, 0.058, 0.086], ground: [0.080, 0.060, 0.042], zenith: [0.006, 0.010, 0.022],
      horizon: [0.050, 0.044, 0.046], glow: [0, 0, 0], haze: 1 / 2600 };
  }
  const t = step01(3, 34, elevation), o = Math.max(0, Math.min(1, overcast));
  const strength = lerp(1.45, 2.35, t) * (1 - o) * step01(-1.5, 5, elevation);
  const sun = lerp3([1.0, 0.60, 0.34], [1.0, 0.92, 0.80], t).map(v => v * strength);
  const flat = [0.50, 0.53, 0.57];
  return {
    sun,
    sky: lerp3(lerp3([0.30, 0.335, 0.42], [0.41, 0.475, 0.585], t), flat.map(v => v * 1.15), o),
    ground: lerp3(lerp3([0.15, 0.12, 0.10], [0.25, 0.22, 0.18], t), flat.map(v => v * 0.36), o),
    zenith: lerp3(lerp3([0.14, 0.22, 0.40], [0.120, 0.245, 0.49], t), flat.map(v => v * 0.86), o),
    horizon: lerp3(lerp3([0.80, 0.60, 0.44], [0.60, 0.69, 0.78], t), flat, o),
    glow: lerp3([1.0, 0.52, 0.22], [1.0, 0.86, 0.66], t).map(v => v * (1 - o)),
    haze: 1 / lerp(9000, 17000, t) * (1 + 3.4 * o),
  };
}

export function realUniforms(THREE) {
  const v = (a = [0, 0, 0]) => ({ value: new THREE.Vector3(...a) });
  return {
    uReal: { value: 0 },
    uSunE: v(), uSkyE: v(), uGrdE: v(), uZen: v(), uHor: v(), uGlow: v(), uHaze: { value: 1 / 8000 }, uOver: { value: 0 },
    uSkyT: { value: 0 },                                       // seconds: the clouds drift
    uShM: { value: new THREE.Matrix4() }, uShMap: { value: null }, uShOn: { value: 0 }, uShPx: { value: 1 },
    uDyM: { value: new THREE.Matrix4() }, uDyMap: { value: null }, uDyOn: { value: 0 }, uDyPx: { value: 1 },
    uSkyMap: { value: null }, uSkyAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uSkyOn: { value: 0 },
  };
}

// gain: how far the eye is open (web/eye.js); lamps and screens are not the day's, and stay as they are.
export function setDaylight(uniforms, d, gain = 1) {
  for (const [u, of] of [['uSunE', 'sun'], ['uSkyE', 'sky'], ['uGrdE', 'ground'], ['uZen', 'zenith'], ['uHor', 'horizon'], ['uGlow', 'glow']]) uniforms[u].value.set(...d[of]).multiplyScalar(gain);
  uniforms.uHaze.value = d.haze;
}

// The shadow maps. uShMap holds what stands still (buildings, trees) and is drawn again only when the place, the sun or
// the city changes; uDyMap holds what moves near the eye and is drawn with every frame of a ride. Beyond them the
// city's height field answers (app.js SHADOW_GLSL).
//
// uSkyMap is the third: how much of the sky a point sees over the houses round it. A narrow street is dark at its foot
// and light under its eaves, and the corner where a wall meets the pavement is darker still; without it a sunless street is
// flat, however good its walls are. The city is drawn once from above, and from that height field every texel looks for the
// horizon in sixteen directions (makeSkyMap below). mapShadow leaves the answer in skyOpen, and realLight reads it there.
export const SKY_STEP = 12;                    // metres between the two heights the map keeps
export const SHADOWMAP_GLSL = /* glsl */`
  #ifndef SKY_OPEN
  #define SKY_OPEN
  float skyOpen = 1.0;                         // how much of the sky this point sees: mapShadow writes it, realLight reads it
  float lampOn = 0.0;                          // and how much the street lamps and lit shops give it after dark
  #endif
  uniform highp sampler2D uSkyMap;             // the sky seen from the ground, from ${SKY_STEP} m over it, and the ground's height
  uniform vec4 uSkyAt;                         // the window's centre x, z, its half-width and its base height
  uniform float uSkyOn;
  // The sky over p, whose surface faces n: a wall is asked a step out into the street, and by the half it can see.
  float skyOver(vec3 p, vec3 n) {
    lampOn = 0.0;
    if (uSkyOn < 0.5) return 1.0;
    float px = 2.0 * uSkyAt.z / float(textureSize(uSkyMap, 0).x), out_ = 1.0 - abs(n.y);
    vec2 side = n.xz * out_;
    vec2 uv = (p.xz + side * max(1.1, px * 1.6) - uSkyAt.xy) / uSkyAt.z * 0.5 + 0.5;
    vec2 e = abs(uv - 0.5);
    float cover = 1.0 - smoothstep(0.44, 0.495, max(e.x, e.y));
    if (cover <= 0.0) return 0.85;                     // unseen: a street like any other
    vec4 s = textureLod(uSkyMap, uv, 0.0);
    float up = p.y - uSkyAt.w - s.b;
    if (up < -1.5 && out_ > 0.5) {             // under an eave or a bay: a longer step finds the street
      s = textureLod(uSkyMap, uv + side * max(1.8, px * 1.6) / uSkyAt.z * 0.5, 0.0);
      up = p.y - uSkyAt.w - s.b;
    }
    lampOn = s.a * cover * mix(1.0, 0.62, out_) * (1.0 - smoothstep(3.5, 11.0, up));
    // A roof has no lamp over it, and at its edge the map's own softness must not give it the street's.
    if (lampOn > 0.0 && out_ < 0.5) lampOn *= smoothstep(0.0, 0.03, texelFetch(uSkyMap, ivec2(uv * vec2(textureSize(uSkyMap, 0))), 0).a) * (1.0 - smoothstep(4.0, 5.5, up));
    float open = mix(s.r, s.g, clamp(up / ${SKY_STEP.toFixed(1)}, 0.0, 1.0));
    open = mix(open, 1.0, smoothstep(12.0, 34.0, up));
    open *= 1.0 - 0.6 * smoothstep(1.2, 3.0, -up) * (1.0 - out_);      // under a roof
    return mix(0.85, min(1.0, open * (1.0 + 0.9 * out_)), cover);
  }
  uniform highp sampler2DShadow uShMap, uDyMap;
  uniform mat4 uShM, uDyM;
  uniform float uShOn, uShPx, uDyOn, uDyPx;
  // x: the light that gets through, 0 to 1; y: how far the map covers this point, 0 to 1.
  vec2 shadowTap(highp sampler2DShadow map, mat4 m, vec3 p) {
    vec3 s = (m * vec4(p, 1.0)).xyz * 0.5 + 0.5;
    vec2 e = abs(s.xy - 0.5);
    float cover = 1.0 - smoothstep(0.46, 0.495, max(e.x, e.y));
    if (cover <= 0.0 || s.z > 1.0) return vec2(1.0, cover);
    vec2 px = 1.0 / vec2(textureSize(map, 0));
    // Four bilinear comparisons on a turned square: a soft edge two texels wide for four fetches.
    float v = textureLod(map, vec3(s.xy + px * vec2(-0.35, 0.95), s.z), 0.0) + textureLod(map, vec3(s.xy + px * vec2(0.95, 0.35), s.z), 0.0)
      + textureLod(map, vec3(s.xy + px * vec2(0.35, -0.95), s.z), 0.0) + textureLod(map, vec3(s.xy + px * vec2(-0.95, -0.35), s.z), 0.0);
    return vec2(v * 0.25, cover);
  }
  // For a surface the sun cannot reach: no shadow to look up, but the sky and the lamps over it all the same.
  float unlit(vec3 p, vec3 n) { skyOpen = skyOver(p, n); return 0.0; }
  // Buildings and movers at p, whose surface faces n (the point steps off its own surface by a texel and a half).
  vec2 mapShadow(vec3 p, vec3 n) {
    vec2 r = vec2(1.0, 0.0);
    skyOpen = skyOver(p, n);
    if (uShOn > 0.5) r = shadowTap(uShMap, uShM, p + n * uShPx * 1.6);
    if (uDyOn > 0.5) {
      vec2 d = shadowTap(uDyMap, uDyM, p + n * uDyPx * 1.6);
      r.x = min(r.x, mix(1.0, d.x, d.y));
    }
    return r;
  }
`;

// Needs uSun declared before it.
export const REAL_GLSL = /* glsl */`
  #ifndef SKY_OPEN
  #define SKY_OPEN
  float skyOpen = 1.0;                         // how much of the sky this point sees: mapShadow writes it, realLight reads it
  float lampOn = 0.0;                          // and how much the street lamps and lit shops give it after dark
  #endif
  uniform float uReal, uHaze, uOver;
  uniform vec3 uSunE, uSkyE, uGrdE, uZen, uHor, uGlow;
  // The clear sky in direction d (y up), without the disc: what windows, rails and wet asphalt mirror.
  vec3 skyLin(vec3 d) {
    float up = max(d.y, 0.0);
    vec3 c = mix(uHor, uZen, 1.0 - exp(-up * 3.6));
    float s = max(dot(d, uSun), 0.0);
    c += uGlow * (0.16 * pow(s, 5.0) + 0.42 * pow(s, 48.0));
    return c;
  }
  // The light on a surface: the sun where it reaches, the sky from above, the street's own light from below. Where houses
  // hide the sky their own walls stand in for it, warmer and far darker.
  vec3 houseLight() { return (uSkyE * 0.29 + uSunE * 0.060) * vec3(1.08, 1.0, 0.88); }
  // Everything but the sun: sky, houses, ground, and at night the lamps, which hang over the street.
  vec3 ambient(vec3 n) {
    return mix(uGrdE * mix(0.42, 1.0, skyOpen), mix(houseLight(), uSkyE, skyOpen), n.y * 0.5 + 0.5) + vec3(1.0, 0.70, 0.40) * lampOn * (0.62 + 0.38 * n.y);
  }
  vec3 realLight(vec3 n, float vis, float ao) {
    vec3 amb = ambient(n);
    return uSunE * (max(dot(n, uSun), 0.0) * vis) + amb * ao;
  }
  // The air between the eye and a point: v from the eye to it.
  vec3 aerial(vec3 c, vec3 v) {
    float d = length(v);
    vec3 dir = v / max(d, 1e-3);
    // The haze lies low and thins out with height, to a third every 450 m: along the street the whole way runs through it,
    // and of the way down from an aeroplane only the last few hundred metres.
    float hi = max(cameraPosition.y, 0.0) / 450.0, lo = max(cameraPosition.y + v.y, 0.0) / 450.0, down = hi - lo;
    float thick = abs(down) < 0.01 ? exp(-lo) : (exp(-lo) - exp(-hi)) / down;
    float t = 1.0 - exp(-d * uHaze * thick);
    return mix(c, skyLin(normalize(vec3(dir.x, max(dir.y, 0.0) * 0.4, dir.z))), t);
  }
`;

// The dome's own additions: clouds and the disc. The cloud field is value noise on a flat ceiling, three octaves for
// its shape and one more towards the sun for its light, so a cloud has a bright rim and a grey belly.
export const SKY_REAL_GLSL = /* glsl */`
  uniform float uSkyT;
  float cHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float cNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y);
  }
  float cloudAt(vec2 p) {
    float n = cNoise(p) * 0.49 + cNoise(p * 2.13 + 7.1) * 0.25 + cNoise(p * 4.37 + 3.7) * 0.13 + cNoise(p * 9.1 + 1.3) * 0.075 + cNoise(p * 19.7 + 5.9) * 0.04 + cNoise(p * 41.0 + 2.2) * 0.02;
    return smoothstep(mix(0.53, 0.22, uOver), mix(0.82, 0.62, uOver), n);
  }
  vec3 skyFull(vec3 d) {
    vec3 c = skyLin(d);
    float s = max(dot(d, uSun), 0.0);
    float veil = 0.0;
    if (d.y > 0.015) {
      vec2 p = d.xz / (d.y + 0.10) * 1.35 + uSkyT * vec2(0.0016, 0.0007);
      float a = cloudAt(p);
      float lit = clamp(0.62 + 0.9 * (a - cloudAt(p + normalize(uSun.xz + 1e-4) * 0.16)), 0.0, 1.0);
      vec3 cloud = mix(uSkyE * 1.05 + uHor * 0.18, uSunE * 0.42 + uSkyE * 0.95, lit * (1.0 - 0.75 * uOver)) + uGlow * 0.35 * pow(s, 14.0);
      veil = a * smoothstep(0.015, 0.20, d.y);
      c = mix(c, cloud, veil * 0.86);
    }
    // The disc is far brighter than the film: it burns out into its own halo, and a cloud before it glows instead.
    c += uSunE * (smoothstep(0.99985, 0.99997, s) * 9.0 * (1.0 - veil) + 1.1 * pow(s, 2600.0) + 0.16 * pow(s, 260.0)) * (1.0 - uOver);
    return c;
  }
`;

// The sun's orthographic view, held on a grid of whole texels so a moving centre never makes an edge crawl.
export function sunView(THREE, cam, { centre, radius, sun, size, up = 700 }) {
  const dir = new THREE.Vector3().copy(sun).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), top = new THREE.Vector3().copy(dir).cross(right);
  const texel = 2 * radius / size;
  const a = Math.round(centre.dot(right) / texel) * texel, b = Math.round(centre.dot(top) / texel) * texel;
  const at = right.multiplyScalar(a).add(top.multiplyScalar(b)).addScaledVector(dir, centre.dot(dir));
  cam.left = cam.bottom = -radius;
  cam.right = cam.top = radius;
  cam.near = 1;
  cam.far = up + 2.2 * radius + 60;
  cam.position.copy(at).addScaledVector(dir, up + radius);
  cam.up.set(0, 1, 0);
  cam.lookAt(at);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return texel;
}

export const STILL_LAYER = 5, MOVER_LAYER = 6;

// The two maps' owner. `before`/`after` swap the tiles into their depth-only materials and back (app.js).
export function makeSunShadows({ THREE, renderer, scene, uniforms, before, after, size = () => 2048, moverSize = 1024 }) {      // size(): asked each time, a slow device takes a smaller map
  const target = n => {
    const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    t.depthTexture.compareFunction = THREE.LessEqualCompare;
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
    return t;
  };
  let still = null, mover = null;
  // A comparison sampler must always hold a comparison texture, also before the first map and while one is written.
  const blank = target(1);
  renderer.initRenderTarget(blank);
  uniforms.uShMap.value = uniforms.uDyMap.value = blank.depthTexture;
  const stillCam = new THREE.OrthographicCamera(), moverCam = new THREE.OrthographicCamera();
  stillCam.layers.set(STILL_LAYER);
  moverCam.layers.set(MOVER_LAYER);
  const last = { x: NaN, z: NaN, radius: 0, sun: new THREE.Vector3(), key: '' };
  const m = new THREE.Matrix4();
  const clear = new THREE.Color();
  function draw(rt, cam, uniform) {
    const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    uniform.value.copy(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  }
  return {
    // Draw the standing city's shadows round `centre` if they are not there yet. key: whatever else changes them.
    still({ centre, radius, sun, key = '' }) {
      const moved = Math.hypot(centre.x - last.x, centre.z - last.z) > last.radius * 0.18;
      const scaled = radius > last.radius * 1.12 || radius < last.radius * 0.6;
      if (!moved && !scaled && key === last.key && sun.distanceToSquared(last.sun) < 1e-5 && still) return false;
      const n = size();
      if (still && still.width !== n) { uniforms.uShMap.value = blank.depthTexture; still.depthTexture.dispose(); still.dispose(); still = null; }
      still ??= target(n);
      uniforms.uShPx.value = sunView(THREE, stillCam, { centre, radius, sun, size: n });
      uniforms.uShOn.value = uniforms.uDyOn.value = 0;       // a pass must not read the map it writes
      uniforms.uShMap.value = blank.depthTexture;
      before();
      try { draw(still, stillCam, uniforms.uShM); } finally { after(); }
      uniforms.uShMap.value = still.depthTexture;
      uniforms.uShOn.value = 1;
      Object.assign(last, { x: centre.x, z: centre.z, radius, key });
      last.sun.copy(sun);
      return true;
    },
    movers({ centre, radius, sun }) {
      mover ??= target(moverSize);
      uniforms.uDyPx.value = sunView(THREE, moverCam, { centre, radius, sun, size: moverSize, up: 40 });
      const on = uniforms.uShOn.value;
      uniforms.uShOn.value = uniforms.uDyOn.value = 0;
      uniforms.uDyMap.value = blank.depthTexture;
      draw(mover, moverCam, uniforms.uDyM);
      uniforms.uDyMap.value = mover.depthTexture;
      uniforms.uDyOn.value = 1;
      uniforms.uShOn.value = on;
    },
    stopMovers() { uniforms.uDyOn.value = 0; },
    off() { uniforms.uShOn.value = uniforms.uDyOn.value = 0; last.key = 'off'; },
    get state() { return { on: uniforms.uShOn.value, radius: last.radius, texel: uniforms.uShPx.value }; },
  };
}

// The map behind skyOver. Two passes, both only when the place or the city changes: the houses and the ground from
// above into a depth texture, then for every texel the horizon in sixteen directions, as seen from the lowest ground
// about it and from SKY_STEP metres higher. The horizon at slope t hides t²/(1+t²) of the light its direction would send.
export const HOUSE_LAYER = 8;
export function makeSkyMap({ THREE, renderer, scene, uniforms, before, after, size: sizeNow = () => 1024 }) {
  const NEAR = 1, DEEP = 700, cam = new THREE.OrthographicCamera();
  cam.layers.set(HOUSE_LAYER);
  let high = null, sky = null, quad = null, size = 0;
  const last = { x: NaN, z: NaN, radius: 0, key: '' };
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  uniforms.uSkyMap.value = blank;
  function make() {
    for (const t of [high?.depthTexture, high, sky, quad?.geometry, quad?.material, rounds?.geometry, rounds?.material]) t?.dispose();
    rounds = null;
    size = sizeNow();
    high = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    high.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    sky = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { tHigh: { value: high.depthTexture }, uHalf: { value: 1 }, uTop: { value: 0 }, uMid: { value: new THREE.Vector2() }, uDark: { value: 0 } },
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // #24: heights and openness, no display colour.
      fragmentShader: /* glsl */`
        precision highp float;
        uniform highp sampler2D tHigh;
        uniform float uHalf, uTop, uDark;
        uniform vec2 uMid;
        in vec2 vUv;
        out vec4 o;
        ivec2 N;
        float at(ivec2 q) { return uTop - ${NEAR.toFixed(1)} - texelFetch(tHigh, clamp(q, ivec2(0), N - 1), 0).r * ${(DEEP - NEAR).toFixed(1)}; }
        void main() {
          N = textureSize(tHigh, 0);
          // The camera looks down with north at its top: v runs from south to north, and the map wants z.
          ivec2 c = ivec2(gl_FragCoord.xy);
          c.y = N.y - 1 - c.y;
          float h = 1e5, px = 2.0 * uHalf / float(N.x);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) h = min(h, at(c + ivec2(i, j)));
          float a = 0.0, b = 0.0, shop = 0.0, low = h;
          for (int k = 0; k < 16; k++) {
            float t = (float(k) + 0.5) * 0.39269908, r = max(1.3, px * 1.9);
            vec2 d = vec2(cos(t), sin(t));
            float s0 = 0.0, s1 = 0.0, by = 0.0;
            for (int i = 0; i < 9; i++) {
              float u = at(c + ivec2(round(d * r / px))) - h;
              if (r < 40.0) low = min(low, h + u);
              s0 = max(s0, (u - 0.4) / r);
              s1 = max(s1, (u - ${SKY_STEP.toFixed(1)}) / r);
              if (u > 2.6) by = max(by, exp(-r / 2.4));
              r *= 1.72;
            }
            a += 1.0 / (1.0 + s0 * s0);
            b += 1.0 / (1.0 + s1 * s1);
            shop += by;
          }
          // After dark the shops light the pavement under their windows, the more the nearer the town's middle.
          // A roof is no pavement: what stands well over the ground about it gets none.
          shop *= 1.0 - smoothstep(3.5, 6.0, h - low);
          vec2 w = uMid + (vUv * 2.0 - 1.0) * uHalf;
          o = vec4(a / 16.0, b / 16.0, h - uTop + ${(DEEP / 2).toFixed(1)}, uDark * shop / 16.0 * mix(1.70, 0.12, smoothstep(500.0, 2400.0, length(w))));
        }` }));
    quad.frustumCulled = false;
  }
  // The street lamps, one round of light each, added to the map's alpha: a lamp h metres up (9, with the room its shade gives it) lights the ground r metres
  // from its foot by (1 + r²/h²)^-1.5.
  const REACH = 32;
  let rounds = null;
  function lampsOver(pts) {
    if (!rounds) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.setAttribute('aLamp', new THREE.InstancedBufferAttribute(pts, 2));
      geo.instanceCount = pts.length / 2;
      rounds = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { uMid: quad.material.uniforms.uMid, uHalf: quad.material.uniforms.uHalf, tHigh: quad.material.uniforms.tHigh },
        // The lamp hangs under the eaves: what it lights lies about as high as its own foot, never a roof beside it.
        vertexShader: `precision highp float; precision highp int; in vec2 aLamp; uniform highp sampler2D tHigh; uniform vec2 uMid; uniform float uHalf; out vec2 q; flat out float foot;
          void main() {
            q = position.xy * ${REACH.toFixed(1)};
            vec2 at = (aLamp + q - uMid) / uHalf, f = (aLamp - uMid) / uHalf * 0.5 + 0.5;
            ivec2 N = textureSize(tHigh, 0), c = ivec2(vec2(f.x, 1.0 - f.y) * vec2(N));
            foot = 0.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) foot = max(foot, texelFetch(tHigh, clamp(c + 2 * ivec2(i, j), ivec2(0), N - 1), 0).r);
            gl_Position = vec4(at, 0.0, 1.0);
          }`,
        // #24: an amount of light, no display colour.
        fragmentShader: `precision highp float; in vec2 q; flat in float foot; uniform highp sampler2D tHigh; out vec4 o;
          void main() { ivec2 N = textureSize(tHigh, 0), c = ivec2(gl_FragCoord.xy); c.y = N.y - 1 - c.y;
            float r = length(q), over = (foot - texelFetch(tHigh, c, 0).r) * ${(DEEP - NEAR).toFixed(1)}; o = vec4(0.0, 0.0, 0.0, 1.05 * pow(1.0 + r * r / ${(9 * 9).toFixed(1)}, -1.5) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.5).toFixed(1)}, r) * (1.0 - smoothstep(4.5, 7.0, over))); }`,
      }));
      rounds.frustumCulled = false;
    }
    return rounds;
  }
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), clear = new THREE.Color();
  return {
    draw({ centre, radius, key = '', lamps = null }) {        // lamps: x, z of each, after dark
      const moved = Math.hypot(centre.x - last.x, centre.z - last.z) > last.radius * 0.22;
      const scaled = radius > last.radius * 1.12 || radius < last.radius * 0.6;
      if (!moved && !scaled && key === last.key && uniforms.uSkyOn.value) return false;
      if (size !== sizeNow()) { uniforms.uSkyMap.value = blank; make(); }
      const texel = 2 * radius / size, x = Math.round(centre.x / texel) * texel, z = Math.round(centre.z / texel) * texel, top = centre.y + DEEP / 2;
      Object.assign(cam, { left: -radius, right: radius, top: radius, bottom: -radius, near: NEAR, far: DEEP });
      cam.position.set(x, top, z);
      cam.up.set(0, 0, -1);
      cam.lookAt(x, top - 1, z);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      uniforms.uSkyOn.value = 0;                              // a pass must not read the map it writes
      uniforms.uSkyMap.value = blank;
      const sun = [uniforms.uShOn.value, uniforms.uDyOn.value];
      uniforms.uShOn.value = uniforms.uDyOn.value = 0;
      before();
      try {
        renderer.setRenderTarget(high);
        renderer.clear(true, true, false);
        renderer.render(scene, cam);
      } finally { after(); }
      quad.material.uniforms.uHalf.value = radius;
      quad.material.uniforms.uTop.value = top;
      quad.material.uniforms.uMid.value.set(x, z);
      quad.material.uniforms.uDark.value = lamps ? 1 : 0;
      renderer.setRenderTarget(sky);
      renderer.render(quad, eye);
      if (lamps?.length) {
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        renderer.render(lampsOver(lamps), eye);
        renderer.autoClear = auto;
      }
      renderer.setRenderTarget(old);
      renderer.setClearColor(clear, alpha);
      [uniforms.uShOn.value, uniforms.uDyOn.value] = sun;
      uniforms.uSkyMap.value = sky.texture;
      uniforms.uSkyAt.value.set(x, z, radius, top - DEEP / 2);
      uniforms.uSkyOn.value = 1;
      Object.assign(last, { x: centre.x, z: centre.z, radius, key });
      return true;
    },
    off() { uniforms.uSkyOn.value = 0; },
    get target() { return sky; },
  };
}
