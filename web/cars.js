// The cars: how they are drawn (web/street.js says where each one is and what it does).
//
// Five ordinary body shapes come from Blender (blender/cars.py): smooth bodies at three levels of detail, and one sheet
// of sharp drawings (glass, trim, lamps, plates) that the shader lays on them from the side, the front, the back and
// above. Like the people (web/people.js) every car of a level is one draw call: the vertex shader fetches its corner of
// the right body by gl_VertexID, turns the wheels as far as the car has gone, and steers the front pair.
import { steady } from './net.js';
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { gunzip } from './gz.js';

const GEO_W = 2048;
export const LAMPS = 1, BRAKE = 2;

export function parseCars(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  return { unit: head.unit, cars: head.cars.map(c => ({ ...c, lods: c.lods.map(([at, nv, ni]) => {
    const cols = new Uint16Array(buf.slice(base + at, base + at + nv * 12)), steps = new Int16Array(buf.slice(base + at + nv * 12, base + at + nv * 12 + ni * 2));
    const idx = new Uint16Array(ni);
    for (let i = 0, v = 0; i < ni; i++) idx[i] = v += steps[i];
    return { nv, ni, cols, idx };
  }) })) };
}

export async function loadCars(base) {
  const [bin, image] = await Promise.all([
    steady(`${base}cars.bin.gz`).then(r => { if (!r.ok) throw new Error(`cars.bin.gz: ${r.status}`); return r.arrayBuffer(); }).then(gunzip),
    steady(`${base}cars.png`).then(r => { if (!r.ok) throw new Error(`cars.png: ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })),
  ]);
  return { ...parseCars(bin), image };
}

const VERT = n => /* glsl */`
  precision highp float;
  precision highp int;
  precision highp isampler2D;
  uniform isampler2D uGeo;
  uniform int uCorners;
  uniform float uUnit;
  uniform vec3 uAxle[${n}];     // front and rear axle, wheel radius
  in vec4 aAt;                  // the middle of the car on the road, and its heading from +x towards +z
  in vec4 aHow;                 // which body, metres run, steering angle, lamps
  in vec4 aLean;                // pitch, roll, a seed, how dirty
  in vec4 aPaint;               // the paint, and how much metal is in it
  out vec3 vWorld, vN, vL, vLn;
  out float vAo;
  flat out vec4 vPaint, vCar;   // vCar: body, lamps, seed, dirt
  flat out ivec2 vKind;         // what it is, which wheel
  void main() {
    int who = int(aHow.x + 0.5), k = (who * uCorners + gl_VertexID) * 2;
    ivec4 a = texelFetch(uGeo, ivec2(k % ${GEO_W}, k / ${GEO_W}), 0), b = texelFetch(uGeo, ivec2((k + 1) % ${GEO_W}, (k + 1) / ${GEO_W}), 0);
    vec3 p = vec3(a.xyz) / uUnit;
    vec3 n = normalize(vec3(ivec3(a.w << 24, a.w << 16, b.x << 24) >> 24));
    vAo = float((b.x & 65535) >> 8) / 255.0;
    int kind = b.y & 15, wheel = b.y >> 4 & 15;
    vL = p; vLn = n;
    if (wheel > 0) {
      bool front = wheel < 3;
      vec3 ax = uAxle[who];
      vec3 c = vec3(front ? ax.x : ax.y, ax.z, 0.0);
      float t = -aHow.y / ax.z, ct = cos(t), st = sin(t);
      p -= c;
      vL = p;
      p.xy = mat2(ct, st, -st, ct) * p.xy; n.xy = mat2(ct, st, -st, ct) * n.xy;
      if (front) {
        float z0 = sign(p.z) * 0.72, cs = cos(aHow.z), ss = sin(aHow.z);
        p.z -= z0;
        p.xz = mat2(cs, ss, -ss, cs) * p.xz; n.xz = mat2(cs, ss, -ss, cs) * n.xz;
        p.z += z0;
      }
      p += c;
    } else {
      p.y += p.x * aLean.x + p.z * aLean.y;     // the body leans on its springs, the wheels do not
    }
    float ch = cos(aAt.w), sh = sin(aAt.w);
    mat3 turn = mat3(ch, 0.0, sh, 0.0, 1.0, 0.0, -sh, 0.0, ch);
    vWorld = aAt.xyz + turn * p;
    vN = turn * n;
    vPaint = aPaint;
    vCar = vec4(aHow.x, aHow.w, aLean.z, aLean.w);
    vKind = ivec2(kind, wheel);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const FRAG = n => /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow, uSkyT;
  uniform sampler2D uSheet;
  uniform vec4 uViews[${n * 4}];
  uniform vec4 uBox[${n}];       // length, width, height, wheel radius
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vWorld, vN, vL, vLn;
  in float vAo;
  flat in vec4 vPaint, vCar;
  flat in ivec2 vKind;
  out vec4 pc_fragColor;
  #define gl_FragColor pc_fragColor
  float h1(float v) { return fract(sin(v * 91.345) * 47453.5453); }
  // What a car's flank mirrors: the street up to the eaves, the sky over them.
  vec3 around(vec3 d) {
    float roofs = 0.30 + 0.10 * sin(atan(d.z, d.x) * 7.0) + 0.05 * sin(atan(d.z, d.x) * 23.0);
    vec3 street = mix(uGrdE * 0.42, (uSkyE * 0.55 + uGrdE * 0.5) * vec3(0.62, 0.56, 0.48), smoothstep(-0.10, 0.06, d.y));
    return mix(street, skyLin(vec3(d.x, max(d.y, 0.0), d.z)) * mix(1.0, 0.75, uOver), smoothstep(roofs - 0.05, roofs + 0.05, d.y));
  }
  void main() {
    vec3 eye = vWorld - cameraPosition;
    float dist = length(eye);
    vec3 dir = eye / max(dist, 1e-3), n = normalize(vN), ln = normalize(vLn);
    if (dot(n, dir) > 0.25) { n = -n; }
    int car = int(vCar.x + 0.5), bits = int(vCar.y + 0.5);
    vec4 box = uBox[car];
    float facing = dot(n, uSun), vis = facing > -0.2 ? mapShadow(vWorld, n).x : unlit(vWorld, n);
    vec3 r = reflect(dir, n);
    float fres = pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 5.0);
    vec3 amb = ambient(n) * vAo, sun = uSunE * vis * max(facing, 0.0);
    vec3 lit, glow = vec3(0.0);
    float metal = vPaint.a;
    if (vKind.y > 0) {
      float q = length(vL.xy) / box.w, a = atan(vL.y, vL.x);
      vec3 c = vec3(0.026);
      if (vKind.x == 2) c *= 0.8 + 0.5 * step(0.86, fract(q * 9.0));
      if (vKind.x == 3) {
        // The rim: spokes with dark between them, a hub, the bolts.
        float kindOf = h1(vCar.z * 7.0), spokes = kindOf < 0.4 ? 5.0 : kindOf < 0.75 ? 10.0 : 7.0;
        float w = abs(fract(a / 6.2832 * spokes) - 0.5) * 6.2832 / spokes * q;
        float fw = max(fwidth(q) * 1.5, 0.01);
        float spoke = smoothstep(0.075 + fw, 0.075 - fw, w - 0.02 * q), edge = smoothstep(0.57 - fw, 0.57 + fw, q), hub = smoothstep(0.17 + fw, 0.17 - fw, q);
        float on = max(max(spoke, edge), hub);
        c = mix(vec3(0.012), vec3(0.34, 0.345, 0.35), on);
        c *= 1.0 - 0.5 * vCar.w;
        lit = c * (sun + amb) + around(r) * on * 0.16;
      } else lit = c * (sun + amb);
    } else if (vKind.x == 1) {
      lit = vec3(0.015) * (sun + amb);
    } else {
      // Which of the four drawings this point belongs to.
      vec3 an = abs(ln);
      int v; vec2 at;
      if (an.z > 0.52 && an.z >= an.x) { v = 0; at = vec2(box.x * 0.5 - vL.x, vL.y); }
      else if (ln.x > 0.62) { v = 1; at = vec2(vL.z + box.y * 0.5, vL.y); }
      else if (ln.x < -0.50) { v = 2; at = vec2(vL.z + box.y * 0.5, vL.y); }
      else { v = 3; at = vec2(box.x * 0.5 - vL.x, vL.z + box.y * 0.5); }
      vec4 view = uViews[car * 4 + v];
      float px = max(length(dFdx(vL)), length(dFdy(vL))) * 110.0;
      vec4 t = textureLod(uSheet, view.xy + clamp(at / (v == 0 ? box.xz : v == 3 ? box.xy : box.yz), 0.0, 1.0) * view.zw, max(0.0, log2(px)));
      float plate = min(t.g, t.b), glass = t.r, lampF = max(0.0, t.b - plate), lampR = t.a, trim = max(0.0, t.g - plate);
      // Dirt: winter's film from the sills up.
      float film = vCar.w * (0.25 + 0.75 * smoothstep(0.85, 0.25, vL.y));
      vec3 paint = vPaint.rgb * vPaint.rgb;
      float flop = pow(clamp(-dot(dir, n), 0.0, 1.0), 2.0);
      vec3 c = mix(paint, paint * mix(0.55, 1.35, flop), metal);
      c = mix(c, vec3(0.20, 0.185, 0.165), film * 0.55);
      c = mix(c, vec3(0.018), trim);
      c = mix(c, vec3(0.012, 0.014, 0.015), glass);
      c = mix(c, vec3(0.22, 0.23, 0.24), lampF);
      c = mix(c, vec3(0.26, 0.012, 0.010), lampR);
      if (plate > 0.02 && (v == 1 || v == 2)) {
        float u = (v == 1 ? -vL.z : vL.z) / 0.52 + 0.5, w = 0.5;       // read from where one stands
        float col = floor(u * 11.0), gl = h1(col * 3.1 + floor(vCar.z * 977.0) + floor(fract(vL.y * 21.0) * 4.0) * 7.7);
        float ink = u > 0.09 && fract(u * 11.0) > 0.22 && fract(u * 11.0) < 0.82 && gl > 0.42 && col != 3.0 && col != 8.0 ? 1.0 : 0.0;
        c = mix(c, mix(mix(vec3(0.72), vec3(0.03), ink * (1.0 - smoothstep(3.0, 14.0, dist)) + 0.22 * smoothstep(3.0, 14.0, dist)), vec3(0.02, 0.06, 0.40), step(u, 0.09)), plate);
      }
      float gloss = (1.0 - trim * 0.75) * (1.0 - film * 0.75);
      if (uSnow > 0.0) {
        float lie = uSnow * smoothstep(0.55, 0.85, ln.y) * step(h1(vCar.z * 3.0), 0.75);
        c = mix(c, vec3(0.82, 0.85, 0.90), lie); gloss *= 1.0 - lie; glass *= 1.0 - lie;
      }
      lit = c * (sun + amb);
      // Clear coat and glass over it.
      vec3 mir = around(r);
      float k = mix(0.045 + 0.60 * fres, 0.09 + 0.85 * fres, max(glass, lampF));
      lit = lit * (1.0 - k * gloss) + mir * k * gloss * mix(0.55, 1.0, vAo);
      lit += mir * paint * metal * 0.22 * (1.0 - glass) * (1.0 - trim);
      float s = max(dot(r, uSun), 0.0);
      lit += uSunE * vis * gloss * (pow(s, 1400.0) * 14.0 + pow(s, 90.0) * 0.10 * (1.0 - glass));
      // Beads of rain on the paint.
      lit += mir * uWet * 0.05;
      bool on = (bits & ${LAMPS}) != 0, brake = (bits & ${BRAKE}) != 0;
      if (on) glow += lampF * vec3(1.0, 0.94, 0.84) * mix(1.6, 5.0, uNight) * (v == 1 ? 1.0 : 0.35);
      if (on) glow += lampR * vec3(1.0, 0.05, 0.03) * mix(0.35, 0.9, uNight);
      if (brake) glow += lampR * vec3(1.0, 0.06, 0.03) * 2.2;
    }
    gl_FragColor = vec4(aerial(lit, eye) + glow, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeFleet({ THREE, uniforms, data, caps = [16, 60, 420], cast = 160, layer }) {
  const group = new THREE.Group();
  group.name = 'cars';
  const { cars, unit } = data, n = cars.length;
  const sheet = new THREE.Texture(data.image);
  sheet.flipY = false; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.needsUpdate = true;
  const shared = { uUnit: { value: unit }, uSheet: { value: sheet },
    uAxle: { value: cars.map(c => new THREE.Vector3(c.axles[0], c.axles[1], c.r)) },
    uViews: { value: cars.flatMap(c => c.views.map(v => new THREE.Vector4(...v))) },
    uBox: { value: cars.map(c => new THREE.Vector4(c.l, c.w, c.h, c.r)) } };
  const make = (l, cap, shadow) => {
    const corners = Math.max(...cars.map(c => c.lods[l].ni)), h = Math.ceil(corners * n * 2 / GEO_W), geo = new Int16Array(GEO_W * h * 4), raw = new Uint16Array(geo.buffer);
    cars.forEach((c, i) => {
      const { nv, ni, cols, idx } = c.lods[l];
      for (let k = 0; k < corners; k++) {
        const v = idx[k < ni ? k : ni - 1], at = (i * corners + k) * 8;
        for (let q = 0; q < 6; q++) raw[at + q] = cols[q * nv + v];
      }
    });
    const tex = new THREE.DataTexture(geo, GEO_W, h, THREE.RGBAIntegerFormat, THREE.ShortType);
    tex.internalFormat = 'RGBA16I'; tex.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry();
    const inst = (name, type, norm) => {
      const a = new THREE.InstancedBufferAttribute(new type(cap * 4), 4, norm);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a);
      return a;
    };
    const at = inst('aAt', Float32Array), how = inst('aHow', Float32Array), lean = inst('aLean', Float32Array), paint = inst('aPaint', Uint8Array, true);
    g.setDrawRange(0, corners); g.instanceCount = 0;
    const u = { ...uniforms, ...shared, uGeo: { value: tex }, uCorners: { value: corners } };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT(n), side: THREE.DoubleSide,
      fragmentShader: shadow ? 'precision mediump float; out vec4 o; void main() { o = vec4(1.0); }' : FRAG(n) }));
    mesh.frustumCulled = false;
    mesh.name = shadow ? 'cars-cast' : `cars-${l}`;
    if (shadow) mesh.layers.set(layer);
    group.add(mesh);
    return { cap, mesh, g, at, how, lean, paint, n: 0 };
  };
  const levels = caps.map((cap, l) => make(l, cap, false)), shade = make(2, cast, true);
  const write = (l, e, bits) => {
    const i = l.n++ * 4;
    l.at.array[i] = e.x; l.at.array[i + 1] = e.y; l.at.array[i + 2] = e.z; l.at.array[i + 3] = e.heading;
    l.how.array[i] = e.body; l.how.array[i + 1] = e.run || 0; l.how.array[i + 2] = e.steer || 0; l.how.array[i + 3] = bits;
    l.lean.array[i] = e.pitch || 0; l.lean.array[i + 1] = e.roll || 0; l.lean.array[i + 2] = e.seed; l.lean.array[i + 3] = e.dirt;
    l.paint.array.set(e.paint, i);
  };
  return {
    group, levels, cars,
    begin() { for (const l of [...levels, shade]) l.n = 0; },
    put(level, e, bits = 0, casts = false) {
      while (level < levels.length && levels[level].n >= levels[level].cap) level++;
      if (levels[level]) write(levels[level], e, bits);
      if (casts && shade.n < shade.cap) write(shade, e, 0);
    },
    end() {
      for (const l of [...levels, shade]) {
        l.g.instanceCount = l.n; l.mesh.visible = l.n > 0;
        if (l.n) for (const a of [l.at, l.how, l.lean, l.paint]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; }
      }
    },
  };
}

// The colours cars are bought in here: greys, white and black for the most part, then blue and red. [colour, share, metal]
const PAINTS = [['#d9dbdc', 20, 0.1], ['#8f9396', 17, 0.8], ['#1b1c1f', 16, 0.5], ['#55595d', 13, 0.8], ['#b9bcbe', 10, 0.8], ['#27406b', 9, 0.6], ['#8e1c1f', 6, 0.3],
  ['#3f6f9d', 3, 0.7], ['#6b5b48', 2, 0.6], ['#3c5a43', 2, 0.6], ['#c8a13a', 1, 0.2], ['#c4541f', 1, 0.4]];
const SHARE = PAINTS.reduce((n, p) => n + p[1], 0);
export function paintOf(r, van = false) {
  if (van && r < 0.72) return [226, 228, 228, 20];
  let k = r * SHARE;
  for (const [h, w, m] of PAINTS) { if ((k -= w) <= 0) return [...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), Math.round(m * 255)]; }
  return [140, 140, 140, 200];
}
