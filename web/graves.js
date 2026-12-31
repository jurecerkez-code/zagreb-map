// The city's cemeteries, grave by grave: Mirogoj, Miroševec, Markovo polje and two dozen more. Where each lies, how large it
// is, which way its stone stands and how light its slab is, is the City's drawing and its photograph (pipeline/s43_graves.py);
// the stones themselves are typical, and bear no name. A cemetery is fetched when somebody comes near it, and only what
// stands before the eye is drawn, all in one draw. From farther off the photograph on the ground shows them.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';

const MAGIC = 0x31565247, STEP = 0.05, BLOCK = 50, SEEN = 2022;                 // 'GRV1'; the year of the photograph
const ROUND = 110;                                                                 // metres: this near they stand behind the eye too, for their shadows
export const RANGE = 260, FETCH = 700, MOST = 12000, UNSEEN = 255;                // metres seen, metres from which a cemetery comes; graves at once

// { n, x, z, wide, long, way, light, blocks: [{ from, count, x0, z0, x1, z1 }] }: metres and radians.
export function readGraves(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 16 || v.getUint32(0, true) !== MAGIC) throw new Error('not a cemetery');
  const n = v.getUint32(4, true), x0 = v.getInt32(8, true), z0 = v.getInt32(12, true);
  if (buf.byteLength !== 16 + 8 * n) throw new Error(`${buf.byteLength} bytes for ${n} graves`);
  const col = (o, f) => Float32Array.from({ length: n }, (_, i) => f(o, i)), u16 = (o, i) => v.getUint16(o + 2 * i, true) * STEP, u8 = (o, i) => v.getUint8(o + i);
  const g = { n, x: col(16, u16).map(q => q + x0), z: col(16 + 2 * n, u16).map(q => q + z0), wide: col(16 + 4 * n, u8).map(q => q / 10), long: col(16 + 5 * n, u8).map(q => q / 10),
    way: col(16 + 6 * n, u8).map(q => q * Math.PI / 128), light: new Uint8Array(buf, 16 + 7 * n, n), blocks: [] };
  for (let i = 0, last = null, key = ''; i < n; i++) {
    const own = `${Math.floor((g.x[i] - x0) / BLOCK)},${Math.floor((g.z[i] - z0) / BLOCK)}`;
    if (own !== key) { key = own; g.blocks.push(last = { from: i, count: 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }); }
    last.count++;
    last.x0 = Math.min(last.x0, g.x[i]); last.x1 = Math.max(last.x1, g.x[i]); last.z0 = Math.min(last.z0, g.z[i]); last.z1 = Math.max(last.z1, g.z[i]);
  }
  return g;
}

// Four boxes without a floor, one metre each way: the slab, the stone, the arm of a cross, a lantern.
export function graveForm() {
  const pos = [], nor = [], idx = [];
  for (let part = 0; part < 4; part++) {
    for (const [n, a, b] of [[[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
      const o = pos.length / 4;
      for (const [s, t] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { pos.push(...[0, 1, 2].map(k => n[k] * 0.5 + a[k] * s + b[k] * t + (k === 1 ? 0.5 : 0)), part); nor.push(...n); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}

const VERT = /* glsl */`
  in vec4 aForm;
  in vec3 aN;
  in vec4 aAt;        // x, y, z, the way to the stone
  in vec4 aSize;      // width, length, how light (0 to 1, or -1: not seen), a seed
  uniform vec3 uEyeAt;  // the reader's eye, in the shadows' pass too
  out vec3 vN, vW, vP;
  flat out vec4 vOf;  // the part, the seed, how light, the slab's kind: 0 stone, 1 planted
  flat out vec3 vHalf;
  float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract(p * (p + p)); }
  void main() {
    float part = aForm.w, seed = aSize.w * 1000.0, w = aSize.x, l = aSize.y, tomb = step(2.4, w);
    float far = distance(aAt.xyz, uEyeAt), grow = 1.0 - smoothstep(${(RANGE * 0.78).toFixed(1)}, ${(RANGE - 6).toFixed(1)}, far);
    float slab = mix(0.16, 0.46, h1(seed + 1.0)), cross_ = (1.0 - tomb) * step(0.84, h1(seed + 2.0)), planted = step(aSize.z < 0.0 ? 0.66 : 0.92, h1(seed + 3.0));
    float tall = mix(0.62, 1.15, h1(seed + 4.0)) + tomb * mix(0.3, 1.0, h1(seed + 5.0)), thick = 0.13 + 0.07 * h1(seed + 6.0);
    vec3 size, at;    // x across, y up, z towards the stone
    if (part < 0.5) { size = vec3(w * 0.94, slab + 0.5, l * 0.96); at = vec3(0.0, -0.5, 0.0); }
    else if (part < 1.5) {
      size = vec3(mix(min(w * mix(0.55, 0.9, h1(seed + 7.0)), 2.6), 0.15, cross_), mix(tall, 1.25, cross_), mix(thick, 0.13, cross_));
      at = vec3(0.0, slab, l * 0.48 - 0.16);
    } else if (part < 2.5) { size = vec3(0.62, 0.14, 0.128) * cross_; at = vec3(0.0, slab + 0.76, l * 0.48 - 0.16); }
    else {
      float has = step(0.45, h1(seed + 8.0));
      size = vec3(0.13, 0.25, 0.13) * has; at = vec3((h1(seed + 9.0) - 0.5) * w * 0.6, slab, l * mix(-0.3, 0.22, h1(seed + 10.0)));
    }
    size.y *= part < 0.5 ? 1.0 : grow; at.y = part < 0.5 ? -0.5 : at.y * grow;
    if (part < 0.5) size.y = 0.5 + slab * grow;
    vec3 p = aForm.xyz * size + at;
    float c = cos(aAt.w), s = sin(aAt.w);
    // Some stones narrow to their top.
    if (part > 0.5 && part < 1.5 && cross_ < 0.5 && h1(seed + 11.0) < 0.35) p.x *= mix(1.0, 0.74, aForm.y);
    vec3 n = aN;
    // The model looks along z to its stone.
    vN = vec3(s * n.x + c * n.z, n.y, -c * n.x + s * n.z);
    vW = aAt.xyz + vec3(s * p.x + c * p.z, p.y, -c * p.x + s * p.z);
    vP = p; vHalf = vec3(size.x * 0.5, slab, size.z * 0.5);
    vOf = vec4(part, aSize.w, aSize.z, part < 0.5 ? planted : 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    if (grow <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vP;
  flat in vec4 vOf;
  flat in vec3 vHalf;
  out vec4 o;
  float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract(p * (p + p)); }
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN), c, glow = vec3(0.0);
    float d = length(eye), near = 1.0 - smoothstep(18.0, 70.0, d), seed = vOf.y * 1000.0;
    float light = vOf.z < 0.0 ? mix(0.18, 0.62, h1(seed + 20.0)) : vOf.z, hue = h1(seed + 21.0);
    vec3 stone = mix(vec3(0.024, 0.024, 0.025), vec3(0.66, 0.64, 0.60), pow(clamp(light * 1.12, 0.0, 1.0), 1.9));
    stone *= hue < 0.10 ? vec3(1.20, 0.86, 0.78) : hue < 0.45 ? vec3(1.07, 1.0, 0.90) : hue < 0.55 ? vec3(0.94, 1.0, 0.99) : vec3(1.0, 0.99, 0.96);
    float grain = h2(floor(vW.xz * 90.0) + floor(vW.y * 90.0));
    c = stone * mix(1.0, 0.88 + 0.24 * grain, near);
    float shine = 0.35;
    if (vOf.x < 0.5 && n.y > 0.5) {
      float edge = min(vHalf.x - abs(vP.x), vHalf.z - abs(vP.z));
      if (vOf.w > 0.5 && edge > 0.11) {
        // A frame of stone and what is planted in it.
        float leaf = mix(0.5, h2(floor(vW.xz * 30.0)), near), clump = h2(floor(vW.xz * 3.0) + seed), bloom = mix(0.12, step(0.80, h2(floor(vW.xz * 24.0) + seed)), near) * step(0.55, clump);
        c = mix(vec3(0.028, 0.042, 0.016), vec3(0.070, 0.092, 0.034), leaf);
        c = mix(c, hue < 0.4 ? vec3(0.42, 0.05, 0.05) : hue < 0.6 ? vec3(0.48, 0.34, 0.08) : vec3(0.50, 0.47, 0.48), bloom * 0.7);
        shine = 0.0;
      } else {
        c *= 0.86 + 0.14 * smoothstep(0.02, 0.05, edge);
        // A wreath or a pot of flowers before the stone.
        vec2 q = vec2(vP.x - (h1(seed + 22.0) - 0.5) * vHalf.x, vP.z - vHalf.z * 0.45);
        float r = length(q) * (1.0 + 0.25 * (h2(floor(vW.xz * 26.0)) - 0.5));
        if (h1(seed + 23.0) > 0.52 && r < 0.21) {
          float petal = h2(floor(vW.xz * 34.0));
          c = petal < 0.42 ? vec3(0.030, 0.060, 0.018) : hue < 0.35 ? vec3(0.55, 0.05, 0.06) : hue < 0.6 ? vec3(0.72, 0.70, 0.66) : hue < 0.8 ? vec3(0.70, 0.46, 0.05) : vec3(0.42, 0.10, 0.34);
          shine = 0.0;
        }
      }
    }
    if (vOf.x > 2.5) {
      vec3 glass = hue < 0.6 ? vec3(0.42, 0.018, 0.014) : hue < 0.85 ? vec3(0.62, 0.60, 0.54) : vec3(0.50, 0.33, 0.06);
      float up = (vP.y - vHalf.y) / 0.25, metal = step(up, 0.14) + step(0.80, up);
      c = mix(glass, vec3(0.30, 0.24, 0.10), min(metal, 1.0)); shine = 0.2;
      glow = (glass * 1.6 + vec3(0.30, 0.12, 0.02)) * uNight * (1.0 - min(metal, 1.0)) * step(0.35, h1(seed + 24.0));
    }
    // Where it meets the ground, and where a stone meets its slab, it is darker.
    float foot = vOf.x < 0.5 ? (n.y > 0.5 ? mix(0.72, 1.0, smoothstep(0.0, 0.30, vHalf.z * 0.96 - 0.10 - vP.z)) : 0.55 + 0.45 * smoothstep(0.0, 0.22, vP.y)) : 0.72 + 0.28 * smoothstep(0.0, 0.16, vP.y - vHalf.y);
    c *= foot * (1.0 - 0.30 * uWet);
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.3, 0.6, n.y) * 0.95);
    // Polished granite takes the sky at a flat angle.
    float flat_ = pow(1.0 - clamp(dot(n, -normalize(eye)), 0.0, 1.0), 4.0) * shine * (1.0 - uNight) * (1.0 - uSnow);
    o = vec4(aerial(mix(c * realLight(n, mapShadow(vW, n).x, 1.0), vec3(0.42, 0.47, 0.52), flat_ * 0.35) + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const boxGap = (e, b) => Math.hypot(Math.max(0, b.x0 - e.x, e.x - b.x1), Math.max(0, b.z0 - e.z, e.z - b.z1));
export function makeGraves({ THREE, uniforms, surfaceAt, invalidate = () => {}, small = false, base = 'data/' }) {
  const most = small ? MOST / 2 : MOST, form = graveForm(), g = new THREE.InstancedBufferGeometry();
  const at = new THREE.InstancedBufferAttribute(new Float32Array(4 * most), 4), size = new THREE.InstancedBufferAttribute(new Float32Array(4 * most), 4);
  for (const a of [at, size]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(form.pos.length / 4 * 3), 3));
  g.setAttribute('aForm', new THREE.BufferAttribute(form.pos, 4)); g.setAttribute('aN', new THREE.BufferAttribute(form.nor, 3));
  g.setAttribute('aAt', at); g.setAttribute('aSize', size);
  g.setIndex(new THREE.BufferAttribute(form.idx, 1));
  g.instanceCount = 0;
  const eye = { value: new THREE.Vector3() };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uEyeAt: eye }, vertexShader: VERT, fragmentShader: FRAG }));
  mesh.name = 'graves'; mesh.frustumCulled = false; mesh.visible = false; mesh.layers.enable(STILL_LAYER);
  let of = null, put = null, asked = false;
  const seen = new THREE.Frustum(), m = new THREE.Matrix4(), box = new THREE.Box3();
  const index = () => { asked = true; steady(`${base}graves.json`).then(r => r.json()).then(j => { of = j.of.map(([n, x0, z0, x1, z1], k) => ({ k, n, x0, z0, x1, z1 })); invalidate(); }).catch(() => { asked = false; }); };
  const fetchOne = c => {
    c.asked = true;
    steady(`${base}graves/${c.k}.bin.gz`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(gunzip).then(b => {
      const d = readGraves(b);
      c.at = new Float32Array(4 * d.n); c.size = new Float32Array(4 * d.n);
      for (let i = 0; i < d.n; i++) { c.at.set([d.x[i], 0, d.z[i], d.way[i]], 4 * i); c.size.set([d.wide[i], d.long[i], d.light[i] === UNSEEN ? -1 : d.light[i] / 15, (i * 0.61803398875) % 1], 4 * i); }
      c.blocks = d.blocks; put = null; invalidate();
    }).catch(() => { c.asked = false; });
  };
  const laid = (c, b, relief) => {                                              // the ground under a block's graves, looked up once
    if (b.relief === relief) return;
    b.relief = relief; b.low = Infinity; b.high = -Infinity;
    for (let i = b.from; i < b.from + b.count; i++) { const y = c.at[4 * i + 1] = surfaceAt(c.at[4 * i], c.at[4 * i + 2]); b.low = Math.min(b.low, y); b.high = Math.max(b.high, y); }
  };
  return {
    mesh,
    get count() { return mesh.visible ? g.instanceCount : 0; },
    step(camera) {
      const e = eye.value.copy(camera.position), on = uniforms.uReal.value === 1 && uniforms.uYear.value >= SEEN;
      if (on && !asked) index();
      const close = on && of ? of.filter(c => boxGap(e, c) < FETCH) : [];
      for (const c of close) if (!c.asked && e.y - surfaceAt(e.x, e.z) < FETCH) fetchOne(c);
      const near = close.filter(c => c.blocks && boxGap(e, c) < RANGE);
      if (!near.length) { mesh.visible = false; put = null; return; }
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const relief = uniforms.uRelief.value, key = `${m.elements.map(v => v.toFixed(4))},${relief}`;
      if (key !== put) {
        put = key; seen.setFromProjectionMatrix(m);
        const list = [];
        for (const c of near) for (const b of c.blocks) {
          const flatGap = boxGap(e, b);
          if (flatGap > RANGE) continue;
          laid(c, b, relief);
          const gap = Math.hypot(flatGap, Math.max(0, e.y - b.high - 2));
          box.min.set(b.x0 - 3, b.low - 1, b.z0 - 3); box.max.set(b.x1 + 3, b.high + 3, b.z1 + 3);
          if (gap < ROUND || (gap < RANGE && seen.intersectsBox(box))) list.push([gap, c, b]);
        }
        list.sort((a, b) => a[0] - b[0]);
        let n = 0;
        for (const [, c, b] of list) {
          const count = Math.min(b.count, most - n);
          at.array.set(c.at.subarray(4 * b.from, 4 * (b.from + count)), 4 * n); size.array.set(c.size.subarray(4 * b.from, 4 * (b.from + count)), 4 * n);
          if ((n += count) >= most) break;
        }
        g.instanceCount = n;
        for (const a of [at, size]) { a.clearUpdateRanges(); a.addUpdateRange(0, 4 * n); a.needsUpdate = true; }
      }
      mesh.visible = g.instanceCount > 0;
    },
  };
}
