// The houses the city's own 3D model has not got (pipeline/s31_around_houses.py): Velika Gorica, Samobor's edge and the
// villages round the airport, past the border where it ends, and what it leaves out inside: shopping centres, a hotel, whole
// works. Plain houses on their real footprints, with the roof colours the photograph shows and, mostly, typical heights. One mesh; what is near the eye is written into it. Real look only.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';

const MAGIC = 0x5241475a, SQUARE = 2048, SEEN = 2022;      // the photograph's year: nobody says how old these houses are, so before it they are not shown
export function readHouses(buf) {
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== MAGIC) throw new Error('around: not the houses');
  const squares = [], S = v.getUint32(4, true);
  let n = 0;
  for (let i = 0; i < S; i++) { const o = 8 + 8 * i, count = v.getUint32(o + 4, true); squares.push({ x: v.getInt16(o, true) * SQUARE, z: v.getInt16(o + 2, true) * SQUARE, from: n, count }); n += count; }
  let o = 8 + 8 * S;
  if (buf.byteLength !== o + 14 * n) throw new Error(`around: ${buf.byteLength} bytes for ${n} houses`);
  const u16 = () => { const a = new Uint16Array(n); for (let i = 0; i < n; i++, o += 2) a[i] = v.getUint16(o, true); return a; }, u8 = () => { const a = new Uint8Array(buf, o, n); o += n; return a; };
  const h = { n, squares, x: u16(), z: u16(), long: u16(), wide: u16(), turn: u8(), high: u8(), gable: u8(), r: u8(), g: u8(), b: u8() };
  h.at = (s, k) => [s.x + h.x[k] / 32, s.z + h.z[k] / 32];
  return h;
}

// A house of one metre each way: x along the ridge. y: 0 the foot, 1 the eaves, 2 the ridge. face: 0 and 1 the gable ends,
// 2 and 3 the long walls, 4 and 5 the slopes.
export function houseForm() {
  const pos = [], idx = [];
  const face = (f, ...p) => { const o = pos.length / 4; for (const q of p) pos.push(...q, f); for (let i = 2; i < p.length; i++) idx.push(o, o + i - 1, o + i); };
  face(0, [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 2, 0], [0.5, 1, 0.5]);
  face(1, [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 2, 0], [-0.5, 1, -0.5]);
  face(2, [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]);
  face(3, [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]);
  face(4, [-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 2, 0], [-0.5, 2, 0]);
  face(5, [0.5, 1, -0.5], [-0.5, 1, -0.5], [-0.5, 2, 0], [0.5, 2, 0]);
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

const VERT = /* glsl */`
  in vec4 aForm;
  in vec4 aAt;        // x, y, z, turn
  in vec4 aSize;      // length, width, height, form: 0 flat, 1 gable, 2 a hall
  in vec4 aTint;
  out vec3 vN, vW;
  out vec2 vUv;
  flat out vec4 vTone;
  flat out vec3 vHouse;   // the wall's height, a seed, and whether it is a hall
  void main() {
    float face = aForm.w, gable = aSize.w == 1.0 ? 1.0 : 0.0, rise = gable * min(aSize.y * 0.38, 4.2), eaves = max(2.2, aSize.z - rise * 0.75), roof = step(3.5, face);
    float out_ = roof * gable * 0.45;
    vec3 p = vec3(aForm.x * (aSize.x + 2.0 * out_), aForm.y < 0.5 ? -1.5 : aForm.y < 1.5 ? eaves : eaves + rise, aForm.z * aSize.y);
    if (roof > 0.5 && aForm.y < 1.5) { p.z += sign(p.z) * out_; p.y -= out_ * 0.76; }
    p.y += roof * 0.06;
    vec3 n = face < 0.5 ? vec3(1, 0, 0) : face < 1.5 ? vec3(-1, 0, 0) : face < 2.5 ? vec3(0, 0, 1) : face < 3.5 ? vec3(0, 0, -1) : normalize(vec3(0.0, aSize.y * 0.5, (face < 4.5 ? 1.0 : -1.0) * rise));
    float c = cos(aAt.w), s = sin(aAt.w);
    vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
    vW = aAt.xyz + vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
    vUv = vec2(face < 1.5 ? p.z + aSize.y * 0.5 : p.x + aSize.x * 0.5, roof > 0.5 ? p.z : p.y);
    vTone = vec4(pow(aTint.rgb, vec3(2.2)), roof);
    vHouse = vec3(eaves, fract(sin(dot(aAt.xz, vec2(12.9898, 78.233))) * 43758.5453), step(1.5, aSize.w));
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in vec2 vUv;
  flat in vec4 vTone;
  flat in vec3 vHouse;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN), c, glow = vec3(0.0);
    float d = length(eye), near = 1.0 - smoothstep(250.0, 900.0, d), seed = vHouse.y;
    if (vTone.a > 0.5) {
      c = vTone.rgb * mix(1.0, 0.86 + 0.24 * h2(floor(vUv * vec2(3.2, 2.6))), near);
    } else if (vHouse.z > 0.5) {
      // A hall: sheet or panels, a band of glass under the eaves, a concrete foot.
      c = seed < 0.4 ? vec3(0.60, 0.61, 0.61) : seed < 0.6 ? vec3(0.42, 0.44, 0.46) : seed < 0.75 ? vec3(0.55, 0.52, 0.46) : seed < 0.88 ? vec3(0.25, 0.32, 0.40) : vec3(0.42, 0.13, 0.10);
      c *= mix(0.96, 0.88 + 0.14 * step(0.06, fract(vUv.x / 1.2)), near);
      float low = vHouse.x - 2.3, pane = step(low, vUv.y) * step(vUv.y, low + 1.4) * step(0.05, fract(vUv.x / 1.6));
      c = mix(mix(c, vec3(0.36), step(vUv.y, 0.7)), vec3(0.055, 0.062, 0.068), pane);
      glow = vec3(0.9, 0.92, 1.0) * uNight * pane * step(0.4, seed) * 0.35;
    } else {
      vec3 wall = seed < 0.34 ? vec3(0.62, 0.58, 0.48) : seed < 0.55 ? vec3(0.66, 0.65, 0.61) : seed < 0.72 ? vec3(0.60, 0.50, 0.34) : seed < 0.86 ? vec3(0.45, 0.43, 0.40) : vec3(0.40, 0.21, 0.15);
      c = wall * (0.86 + 0.2 * fract(seed * 37.0));
      vec2 cell = vec2(vUv.x / 2.9, vUv.y / 2.9), f = fract(cell);
      float pane = step(0.30, f.x) * step(f.x, 0.70) * step(0.32, f.y) * step(f.y, 0.80) * step(0.0, vUv.y) * step(vUv.y, vHouse.x - 0.3) * step(0.25, h2(floor(cell) + seed * 91.0));
      float lit = step(0.62, h2(floor(cell) + seed * 53.0));
      c = mix(c, vec3(0.055, 0.062, 0.068), pane * mix(0.35, 1.0, near));
      glow = vec3(1.0, 0.74, 0.42) * uNight * pane * lit * 0.55;
      c *= 0.78 + 0.22 * smoothstep(0.0, 1.0, vUv.y);
    }
    c *= 1.0 - 0.25 * uWet;
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.3, 0.6, n.y) * 0.9);
    o = vec4(aerial(c * realLight(n, mapShadow(vW, n).x, 1.0) + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Which squares are worth drawing for an eye at (x, y, z): the higher it is, the farther it sees them.
export const reachOf = y => Math.min(26000, 5200 + 3.2 * Math.max(0, y));
export async function makeAround({ THREE, uniforms, surfaceAt, base = 'models/' }) {
  const res = await steady(`${base}around.bin.gz`);
  if (!res.ok) throw new Error(`around.bin.gz: ${res.status}`);
  const h = readHouses(await gunzip(await res.arrayBuffer())), form = houseForm(), g = new THREE.InstancedBufferGeometry();
  const at = new THREE.InstancedBufferAttribute(new Float32Array(4 * h.n), 4), size = new THREE.InstancedBufferAttribute(new Float32Array(4 * h.n), 4), tint = new THREE.InstancedBufferAttribute(new Uint8Array(4 * h.n), 4, true);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(form.pos.length / 4 * 3), 3));
  g.setAttribute('aForm', new THREE.BufferAttribute(form.pos, 4));
  g.setAttribute('aAt', at); g.setAttribute('aSize', size); g.setAttribute('aTint', tint);
  g.setIndex(new THREE.BufferAttribute(form.idx, 1));
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
  mesh.name = 'around';
  mesh.frustumCulled = false;
  let put = null;
  return {
    mesh, houses: h,
    step(camera) {
      const e = camera.position, on = uniforms.uReal.value === 1 && uniforms.uYear.value >= SEEN;
      if (!on) { mesh.visible = false; return; }
      const relief = uniforms.uRelief.value;
      if (!put || Math.hypot(e.x - put.x, e.z - put.z) > 700 || Math.abs(e.y - put.y) > 150 + 0.2 * put.y || relief !== put.relief) {
        put = { x: e.x, y: e.y, z: e.z, relief };
        const far = reachOf(e.y), t = new Uint32Array(tint.array.buffer);
        let n = 0;
        for (const s of h.squares) {
          if (Math.hypot(Math.max(0, s.x - e.x, e.x - s.x - SQUARE), Math.max(0, s.z - e.z, e.z - s.z - SQUARE)) > far) continue;
          for (let k = s.from; k < s.from + s.count; k++, n++) {
            const x = s.x + h.x[k] / 32, z = s.z + h.z[k] / 32;
            at.array[4 * n] = x; at.array[4 * n + 1] = surfaceAt(x, z); at.array[4 * n + 2] = z; at.array[4 * n + 3] = h.turn[k] * Math.PI / 256;
            size.array[4 * n] = h.long[k] / 10; size.array[4 * n + 1] = h.wide[k] / 10; size.array[4 * n + 2] = h.high[k] / 4; size.array[4 * n + 3] = h.gable[k];
            t[n] = h.r[k] | h.g[k] << 8 | h.b[k] << 16 | 255 << 24;
          }
        }
        g.instanceCount = n;
        for (const a of [at, size, tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      }
      mesh.visible = g.instanceCount > 0;
    },
  };
}
