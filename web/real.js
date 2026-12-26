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
    return { sun: [0, 0, 0], sky: [0.030, 0.038, 0.062], ground: [0.060, 0.044, 0.030], zenith: [0.006, 0.010, 0.022],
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
    zenith: lerp3(lerp3([0.12, 0.20, 0.40], [0.075, 0.185, 0.46], t), flat.map(v => v * 0.86), o),
    horizon: lerp3(lerp3([0.80, 0.60, 0.44], [0.52, 0.64, 0.76], t), flat, o),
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
export const SHADOWMAP_GLSL = /* glsl */`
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
  // Buildings and movers at p, whose surface faces n (the point steps off its own surface by a texel and a half).
  vec2 mapShadow(vec3 p, vec3 n) {
    vec2 r = vec2(1.0, 0.0);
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
  // The light on a surface: the sun where it reaches, the sky from above, the street's own light from below.
  vec3 realLight(vec3 n, float vis, float ao) {
    vec3 amb = mix(uGrdE, uSkyE, n.y * 0.5 + 0.5);
    return uSunE * (max(dot(n, uSun), 0.0) * vis) + amb * ao;
  }
  // The air between the eye and a point: v from the eye to it.
  vec3 aerial(vec3 c, vec3 v) {
    float d = length(v);
    vec3 dir = v / max(d, 1e-3);
    // The haze lies low: from the air less of the way runs through it.
    float t = 1.0 - exp(-d * uHaze * mix(1.0, 0.55, smoothstep(60.0, 900.0, cameraPosition.y)));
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
export function makeSunShadows({ THREE, renderer, scene, uniforms, before, after, size = 2048, moverSize = 1024 }) {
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
      still ??= target(size);
      uniforms.uShPx.value = sunView(THREE, stillCam, { centre, radius, sun, size });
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
