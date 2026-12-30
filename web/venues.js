// Great buildings the city's 3D model leaves out or flattens, built here in three.js to their real size, each where the
// City's photograph shows it: so far the Arena Zagreb. The real look only. Nothing to download: a building is made the
// first time somebody comes within sight of it. Kinds of surface, one shader for them all: see KIND.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';

export const KIND = { CONCRETE: 0, SKIN: 1, GLASS: 2, MEMBRANE: 3, METAL: 4, SKYLIGHT: 5, PAINT: 6, LAMP: 7 };
const FAR = 12000;                                                     // metres: drawn until, and made within

// Geometry in metres from the building's own middle, y over its ground.
export function mason() {
  const pos = [], nor = [], tint = [], uv = [], idx = [];
  const vertex = (p, n, kind, st = [0, 0], c = [255, 255, 255]) => { pos.push(...p); nor.push(...n, kind); tint.push(...c, 255); uv.push(...st); return pos.length / 3 - 1; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  const tri = (...i) => idx.push(...i);
  function quad(a, b, c, d, kind, st, tone) {
    const n = unit(cross(sub(c, a), sub(d, b))), s = st ?? [[0, 0], [0, 0], [0, 0], [0, 0]], i = [a, b, c, d].map((p, k) => vertex(p, n, kind, s[k], tone));
    tri(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  // A net of points, rows of equal length, smooth: at(i, j) gives the point, st(i, j) its place on the surface in metres.
  function sheet(rows, columns, at, kind, st = () => [0, 0], tone, keep = () => true) {
    const P = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) P.push(at(i, j));
    const N = P.map(() => [0, 0, 0]), k = (i, j) => j * (columns + 1) + i;
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const n = cross(sub(P[k(i + 1, j + 1)], P[k(i, j)]), sub(P[k(i, j + 1)], P[k(i + 1, j)]));
      for (const q of [k(i, j), k(i + 1, j), k(i, j + 1), k(i + 1, j + 1)]) N[q] = N[q].map((v, a) => v + n[a]);
    }
    const o = pos.length / 3;
    P.forEach((p, q) => vertex(p, unit(N[q]), kind, st(q % (columns + 1), Math.floor(q / (columns + 1))), tone));
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) if (keep(i, j)) { const a = o + k(i, j), b = o + k(i + 1, j), c = o + k(i, j + 1), d = o + k(i + 1, j + 1); tri(a, b, d, a, d, c); }
  }
  // A box from its middle, half sizes along f (a flat direction), up and across.
  function box([x, y, z], [l, h, w], [fx, fz], kind, tone) {
    const p = (a, b, c) => [x + fx * l * a - fz * w * c, y + h * b, z + fz * l * a + fx * w * c];
    for (const [a, b, c, d] of [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]])
      quad(p(...a), p(...b), p(...c), p(...d), kind, [a, b, c, d].map(q => [q[0] * l + q[2] * w, q[1] * h]), tone);
  }
  return { quad, sheet, box, vertex, tri, out: () => ({ pos: new Float32Array(pos), nor: new Float32Array(nor), tint: new Uint8Array(tint), uv: new Float32Array(uv), idx: new Uint32Array(idx) }) };
}

// ---------- Arena Zagreb ----------
// Eighty-six curved columns of white concrete, 26.5 m high at the ends and 38.8 m along the sides, hold a shallow roof on
// cables between their tops; a skin of clear panels hangs behind them. Where each stands is read off the photograph:
// metres from the building's middle, clockwise from the north.
export const ARENA = { x: -2651, z: 4627, high: 38.8, low: 26.5 };
export const RIBS = [[757, 300], [789, 301], [820, 303], [851, 307], [882, 312], [913, 318], [944, 326], [976, 337], [1005, 349], [1040, 373], [1060, 408], [1070, 438], [1078, 468], [1085, 498], [1092, 528], [1098, 558], [1104, 592], [1110, 622], [1114, 652], [1118, 684], [1120, 714], [1123, 745], [1125, 778], [1126, 808], [1125, 840], [1124, 872], [1124, 902], [1122, 935], [1119, 965], [1116, 996], [1113, 1027], [1100, 1068], [1070, 1100], [1040, 1117], [1012, 1131], [982, 1143], [952, 1153], [920, 1165], [890, 1174], [860, 1181], [830, 1188], [797, 1192], [767, 1194], [737, 1194], [704, 1194], [673, 1192], [641, 1190], [608, 1185], [577, 1178], [546, 1170], [514, 1160], [483, 1147], [450, 1125], [430, 1092], [421, 1060], [412, 1030], [403, 997], [396, 965], [392, 935], [388, 903], [384, 873], [380, 842], [376, 812], [372, 780], [370, 750], [367, 718], [365, 687], [364, 655], [365, 625], [367, 592], [369, 560], [371, 530], [374, 500], [377, 470], [390, 432], [420, 402], [447, 380], [480, 367], [508, 355], [538, 341], [568, 331], [600, 321], [632, 313], [663, 306], [693, 303], [725, 300]]
  .map(([px, py]) => [-2774 + px * 0.17333 - ARENA.x, 4498 + py * 0.17333 - ARENA.z]);
const LEAN = Math.tan(4.8 * Math.PI / 180);                             // the hall's long axis leans this much from the north
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// How far a place is towards one of the long sides, 0 at the ends' middles: the columns are the higher, the more they hold.
const side = ([x, z]) => smooth(0.12, 0.62, Math.abs(x - z * LEAN) / 70);
export const ribHeight = p => ARENA.low + (ARENA.high - ARENA.low) * side(p);
export function arenaMesh(ribs = RIBS) {
  const m = mason(), n = ribs.length, STEPS = 18;
  const inward = ribs.map((p, i) => { const a = ribs[(i + n - 1) % n], b = ribs[(i + 1) % n], t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t); return [-t[1] / l, t[0] / l]; });
  // A column's outer edge: from its foot out to two fifths of the height, then back in over the roof; and how deep it is.
  const reach = p => 6.5 + 5.0 * side(p), edge = (t, far) => (t < 0.4 ? 3.2 * (1 - t / 0.4) ** 2 : far * ((t - 0.4) / 0.6) ** 1.9), deep = t => (t < 0.4 ? 2.4 + 0.5 * t : 2.6 - 2.1 * ((t - 0.4) / 0.6) ** 1.4);
  const point = (i, inn, y) => [ribs[i][0] + inward[i][0] * inn, y, ribs[i][1] + inward[i][1] * inn];
  ribs.forEach((p, i) => {
    const h = ribHeight(p), far = reach(p), along = [-inward[i][1] * 0.36, inward[i][0] * 0.36], at = (t, back, w) => { const q = point(i, edge(t, far) + (back ? deep(t) : 0), t * h - (t ? 0 : 3)); return [q[0] + along[0] * w, q[1], q[2] + along[1] * w]; };
    for (let k = 0; k < STEPS; k++) {
      const a = k / STEPS, b = (k + 1) / STEPS, st = [[0, a * h], [2, a * h], [2, b * h], [0, b * h]];
      m.quad(at(a, 0, -1), at(b, 0, -1), at(b, 0, 1), at(a, 0, 1), KIND.CONCRETE, st);
      m.quad(at(a, 1, 1), at(b, 1, 1), at(b, 1, -1), at(a, 1, -1), KIND.CONCRETE, st);
      m.quad(at(a, 0, 1), at(b, 0, 1), at(b, 1, 1), at(a, 1, 1), KIND.CONCRETE, st);
      m.quad(at(a, 1, -1), at(b, 1, -1), at(b, 0, -1), at(a, 0, -1), KIND.CONCRETE, st);
    }
  });
  // The skin behind them, from over the entrances to the roof's edge; dark glass below it.
  const run = [0];
  for (let i = 0; i < n; i++) run.push(run[i] + Math.hypot(ribs[(i + 1) % n][0] - ribs[i][0], ribs[(i + 1) % n][1] - ribs[i][1]));
  const roofAt = p => 0.74 * ribHeight(p), skin = (i, t) => { const k = i % n, y = 5.5 + (roofAt(ribs[k]) + 1.2 - 5.5) * t, far = reach(ribs[k]), s = y / ribHeight(ribs[k]); return point(k, edge(s, far) + deep(s) + 0.25, y); };
  m.sheet(12, n, (i, j) => skin(i, j / 12), KIND.SKIN, (i, j) => [run[i], skin(i, j / 12)[1]]);
  m.sheet(1, n, (i, j) => point(i % n, 6.4, j ? 5.6 : -3), KIND.GLASS, (i, j) => [run[i], j ? 5.6 : -3]);
  m.sheet(1, n, (i, j) => (j ? point(i % n, 6.5, 5.6) : skin(i, 0)), KIND.CONCRETE, i => [run[i], 0]);
  // The roof, rings that close on the middle: it hangs between the long sides and rises a little to the ends' middle.
  const RINGS = 14, top = i => skin(i, 1);
  m.sheet(RINGS, n, (i, j) => {
    const e = top(i), k = 1 - j / RINGS, x = e[0] * k, z = e[2] * k, across = Math.min(1, Math.abs(x - z * LEAN) / 58);
    return [x, (e[1] - 1.0) * k * k + (1 - k * k) * 0.74 * (ARENA.low + 0.55 * (ARENA.high - ARENA.low)) - 3.2 * (1 - across * across) * (1 - k ** 6), z];
  }, KIND.MEMBRANE, (i, j) => { const e = top(i), k = 1 - j / RINGS, x = e[0] * k, z = e[2] * k, c = Math.cos(Math.atan(LEAN)), s = Math.sin(Math.atan(LEAN)); return [x * c - z * s, z * c + x * s]; });
  m.sheet(1, n, (i, j) => { const e = top(i); return [e[0], e[1] + (j ? 0 : -1.4), e[2]]; }, KIND.CONCRETE, i => [run[i], 0]);
  // The cables, from every column's tip down to the roof.
  ribs.forEach((p, i) => {
    const h = ribHeight(p), a = point(i, reach(p) + 0.3, h - 0.4), b = point(i, reach(p) + 9 + 7 * side(p), roofAt(p) + 0.1), w = [-inward[i][1] * 0.06, inward[i][0] * 0.06];
    m.quad([a[0] - w[0], a[1], a[2] - w[1]], [a[0] + w[0], a[1], a[2] + w[1]], [b[0] + w[0], b[1], b[2] + w[1]], [b[0] - w[0], b[1], b[2] - w[1]], KIND.METAL);
    m.quad([a[0], a[1] - 0.06, a[2]], [a[0], a[1] + 0.06, a[2]], [b[0], b[1] + 0.06, b[2]], [b[0], b[1] - 0.06, b[2]], KIND.METAL);
  });
  return m.out();
}

export const VENUES = [{ name: 'arena', at: ARENA, since: 2008, build: () => arenaMesh() }];

const VERT = /* glsl */`
  in vec4 aNor, aTint;
  in vec2 aUv;
  out vec3 vN, vW, vT;
  out vec2 vUv;
  flat out float vKind;
  void main() {
    vN = aNor.xyz; vKind = aNor.w; vUv = aUv; vT = pow(aTint.rgb, vec3(2.2));
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vT;
  in vec2 vUv;
  flat in float vKind;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  // A line w wide every so many metres: its share of the pixel.
  float every(float v, float step_, float w) { float px = max(fwidth(v), 1e-4), d = abs(fract(v / step_ + 0.5) - 0.5) * step_; return clamp((w + px) * 0.5 / px - d / px, 0.0, 1.0) * min(1.0, w / px); }
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN), c = vT, glow = vec3(0.0);
    if (dot(n, eye) > 0.0) n = -n;
    float d = length(eye), gloss = 0.0, near = 1.0 - smoothstep(80.0, 500.0, d);
    vec2 p = vUv;
    if (vKind < 0.5) {
      float stain = n2(vec2(p.x * 0.8 + vW.x * 0.3, p.y * 0.12)) * 0.6 + n2(vec2(p.x * 2.3 + vW.z, p.y * 0.7)) * 0.4;
      c *= vec3(0.66, 0.655, 0.635) * (0.86 + 0.18 * stain);
      glow = vec3(0.30, 0.42, 0.62) * uNight * 0.30;
    } else if (vKind < 1.5) {
      // Clear ribbed panels in a frame: pale by day, lit from behind by night.
      float bars = max(every(p.y, 2.4, 0.10), every(p.x, 2.7, 0.08)), rib = 0.5 + 0.5 * sin(p.x * 21.0);
      c = mix(vec3(0.36, 0.40, 0.41), vec3(0.48, 0.52, 0.53), mix(0.5, rib, near) * 0.5 + 0.5 * n2(floor(p / vec2(2.7, 2.4))));
      c = mix(c, vec3(0.20, 0.21, 0.22), bars * 0.7);
      gloss = 0.16;
      glow = mix(vec3(0.10, 0.34, 0.95), vec3(0.25, 0.75, 1.0), n2(vec2(p.x / 46.0, 1.0))) * uNight * 1.15 * (1.0 - 0.6 * bars) * (0.55 + 0.45 * smoothstep(28.0, 4.0, p.y));
    } else if (vKind < 2.5) {
      float bars = max(every(p.y, 1.9, 0.07), every(p.x, 1.55, 0.07)), room = h2(floor(vec2(p.x / 6.2, p.y / 5.7)));
      c = mix(vec3(0.030, 0.036, 0.040), vec3(0.075, 0.080, 0.078), room);
      c = mix(c, vec3(0.42, 0.43, 0.44), bars);
      gloss = 0.42 * (1.0 - bars);
      glow = vec3(1.0, 0.80, 0.52) * uNight * (0.25 + 0.55 * room) * (1.0 - bars);
    } else if (vKind < 3.5) {
      // A white roof in strips across the hall, the joints of the four fields, and hatches in rows.
      c = vec3(0.50, 0.495, 0.48) * (0.88 + 0.16 * n2(p * vec2(0.03, 0.5)) + 0.05 * n2(p * 1.9));
      c *= 1.0 - 0.26 * every(p.y, 3.66, 0.18) - 0.10 * every(p.x, 7.4, 0.05);
      vec2 q = abs(p);
      float px = max(fwidth(p.x), fwidth(p.y)), joint = max(1.0 - smoothstep(0.35, 0.35 + px, abs(q.x - 22.7)) , 1.0 - smoothstep(0.35, 0.35 + px, abs(q.y - 46.5)));
      if (q.y > 46.9) joint = 1.0 - smoothstep(0.35, 0.35 + px, abs(q.y - 46.5));
      c = mix(c, vec3(0.13, 0.125, 0.12), joint * 0.85);
      vec2 g = vec2(mod(p.x + 48.0, 19.0) - 9.5, mod(p.y + 49.5, 11.0) - 5.5);
      float hatch = step(abs(g.x), 1.3) * step(abs(g.y), 1.0) * step(q.x, 42.0) * step(q.y, 44.0);
      c = mix(c, vec3(0.40, 0.41, 0.41), hatch * 0.7);
    } else if (vKind < 4.5) { c *= vec3(0.50, 0.51, 0.52); gloss = 0.22; }
    else if (vKind < 5.5) { c = vec3(0.05, 0.06, 0.07); gloss = 0.5; glow = vec3(1.0, 0.86, 0.62) * uNight * 0.5; }
    else if (vKind < 6.5) { gloss = 0.07; }
    else glow = vec3(1.0, 0.95, 0.85) * uNight * 5.0;
    c *= 1.0 - 0.25 * uWet;
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.4, 0.8, n.y) * 0.9);
    vec3 lit = c * realLight(n, mapShadow(vW, n).x, 1.0), m = reflect(normalize(eye), n);
    float fres = gloss + (1.0 - gloss) * pow(1.0 - clamp(-dot(normalize(eye), n), 0.0, 1.0), 5.0) * step(0.01, gloss);
    lit = mix(lit, skyLin(vec3(m.x, abs(m.y), m.z)), fres);
    o = vec4(aerial(lit + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeVenues({ THREE, uniforms, surfaceAt, ready = async () => {}, invalidate = () => {}, venues = VENUES }) {
  const group = new THREE.Group(), made = new Map();
  group.name = 'venues';
  let material = null;
  async function make(v) {
    made.set(v, null);
    material ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const m = v.build(), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('aNor', new THREE.BufferAttribute(m.nor, 4));
    g.setAttribute('aTint', new THREE.BufferAttribute(m.tint, 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = v.name;
    mesh.position.set(v.at.x, surfaceAt(v.at.x, v.at.z), v.at.z);
    mesh.layers.enable(STILL_LAYER);
    await ready(mesh);
    made.set(v, mesh);
    group.add(mesh);
    invalidate();
  }
  return {
    group,
    // Once a drawn frame.
    step(camera) {
      const on = uniforms.uReal.value === 1, eye = camera.position;
      group.visible = on;
      if (!on) return;
      for (const v of venues) {
        const near = Math.hypot(eye.x - v.at.x, eye.z - v.at.z) < FAR && uniforms.uYear.value >= v.since;
        if (near && !made.has(v)) make(v).catch(e => console.warn(`${v.name} was not built`, e));
        const mesh = made.get(v);
        if (!mesh) continue;
        mesh.visible = near;
        mesh.position.y = surfaceAt(v.at.x, v.at.z);
      }
    },
  };
}
