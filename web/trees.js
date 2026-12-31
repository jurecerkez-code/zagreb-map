// The trees of the real look: grown, not drawn. A small generator grows a few broad street trees as a skeleton of
// tapering twigs, once, when they are first wanted (a few milliseconds, nothing to download). Round the eye every
// segment of it is a strip turned to the camera and shaded as the round piece of wood it stands for: some 1,500 of them
// a tree. Farther off a tree is a picture of the same skeleton, taken here on the visitor's own GPU from the side, from
// half way up and from above, so the two never disagree and the season is the same in both.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';

// Four broad ones, a spruce, a pine and one that grows like a column (pipeline/s38_green.py has every tree's species). A
// tree's phase tells which: 0 to 1 a broad one, 1 to 2 the spruce, and so on.
export const BROAD = 4, KINDS = 7, VIEWS = 3, TALL = 8.6;       // metres of a tree of scale 1 (web/veg.js)
export const kindOf = phase => (phase < 1 ? Math.floor(phase * BROAD) : Math.min(KINDS - 1, BROAD - 1 + Math.floor(phase)));
// The spruce's needles and the pine's stay out all year.
export const EVER_GLSL = `bool everOf(float kind) { return kind > ${BROAD - 0.5} && kind < ${BROAD + 1.5}; }`;
// A leaf's colour, from autumn (green 0) to summer (1). The greens are the crowns of the City's orthophoto.
export const LEAF_GLSL = /* glsl */`vec3 leafOf(float hue, float green) {
    if (hue > 1.0) return mix(vec3(0.050, 0.023, 0.025), vec3(0.084, 0.034, 0.033), hue - 1.0);              // dark red all summer
    return mix(mix(vec3(0.200, 0.110, 0.038), vec3(0.260, 0.165, 0.055), hue), mix(vec3(0.034, 0.055, 0.023), vec3(0.086, 0.108, 0.043), hue * hue), green);
  }`;
const W = 1024;

// A repeatable stream of numbers from a seed.
const stream = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// One tree: segments [x0, y0, z0, r0, x1, y1, z1, r1], y up, its foot at 0, about TALL metres high; and the places leaves
// grow at, [x, y, z, size] each. Limbs part from a short trunk and arch up; every order is shorter and thinner.
export function growTree(seed) {
  const r = stream(seed * 7919 + 17), segs = [], leaves = [];
  const spread = 0.85 + 0.3 * r(), up = 0.75 + 0.5 * r();
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const aside = (d, angle, turn) => {                 // a direction `angle` off d, turned about it
    const u = norm(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]), w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const c = Math.cos(angle), s = Math.sin(angle), a = Math.cos(turn) * s, b = Math.sin(turn) * s;
    return norm([0, 1, 2].map(i => d[i] * c + u[i] * a + w[i] * b));
  };
  const STEPS = [4, 5, 4, 2, 1], KIDS = [0, 7, 6, 4, 0], SHARE = [0, 0.52, 0.46, 0.44, 0];
  function limb(p, d, len, rad, order) {
    const n = STEPS[order], tip = order === 4 ? 0.006 : rad * (order === 0 ? 0.72 : 0.38);
    let turn = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, r0 = rad + (tip - rad) * t0, r1 = rad + (tip - rad) * t1, wander = order === 0 ? 0.05 : 0.17;
      const q = [0, 1, 2].map(k => p[k] + d[k] * len / n);
      segs.push([...p, r0, ...q, r1]);
      if (order < 4 && order > 0) {
        const many = KIDS[order] / n;
        for (let k = 0; k < Math.floor(many + r()); k++) {
          if (t1 < 0.3 && order < 3) continue;
          turn += 2.4 + 0.5 * (r() - 0.5);
          const f = r(), at = [0, 1, 2].map(j => p[j] + (q[j] - p[j]) * f);
          limb(at, aside(d, (0.55 + 0.4 * r()) * spread, turn), len * SHARE[order] * (1.15 - 0.45 * t1) * (0.8 + 0.4 * r()), Math.max(0.006, (r0 + (r1 - r0) * f) * 0.56), order + 1);
        }
      }
      if (order >= 3) leaves.push([...q, 0.16 + 0.10 * r()]);
      p = q;
      d = norm([d[0] + wander * (r() - 0.5) * 2, d[1] + wander * (r() - 0.5) * 2 + (order > 0 ? 0.09 * up : 0), d[2] + wander * (r() - 0.5) * 2]);
    }
    if (order > 0 && order < 4) limb(p, d, len * 0.42, tip, Math.min(4, order + 2));
    else if (order === 0) {
      const limbs = 5 + Math.floor(r() * 2);
      for (let k = 0; k < limbs; k++) limb([p[0], p[1] - 0.5 * r(), p[2]], aside([0, 1, 0], (k ? 0.45 + 0.35 * r() : 0.12) * spread, k / limbs * 6.28 + r()), 3.6 * (0.85 + 0.3 * r()), rad * 0.46, 1);
    }
  }
  limb([0, -0.15, 0], [0, 1, 0], 2.35 + 0.5 * r(), 0.17, 0);
  // Every tree of the set is TALL high, whatever its limbs came to.
  let top = 0;
  for (const s of segs) top = Math.max(top, s[5]);
  const k = TALL / top;
  // Broad ones are drawn in to the picture's width.
  let wide = 0;
  for (const s of segs) wide = Math.max(wide, Math.hypot(s[4], s[6]) * k);
  const q = Math.min(1, 4.55 / wide), fit = s => s.map((v, i) => (s.length === 8 ? (i % 4 === 0 || i % 4 === 2 ? v * k * q : v * k) : i === 0 || i === 2 ? v * k * q : v * k));
  return { segs: segs.map(fit), leaves: leaves.map(fit) };
}

// The others, [segs, leaves] as growTree gives them: a trunk to the top, and round it whorls of drooping boughs that end in
// a cone (0), limbs above a bare trunk under a dark, broken dome (1), or many steep limbs close to it (2).
export function growOther(which, seed = 5) {
  const r = stream(seed * 7919 + 31 * which + 5), segs = [], leaves = [], T = TALL;
  const trunk = (top, thick) => { const n = 8; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; segs.push([0.05 * Math.sin(3 * a), top * a - (i ? 0 : 0.15), 0.05 * Math.sin(5 * a), thick * (1 - 0.86 * a), 0.05 * Math.sin(3 * b), top * b, 0.05 * Math.sin(5 * b), thick * (1 - 0.86 * b)]); } };
  // A bough from the trunk at height y, `len` long out at the angle t, climbing `up` a metre and bending by `bend`.
  const bough = (y, t, len, up, bend, thick, step, size, wide) => {
    const n = 3, c = Math.cos(t), s = Math.sin(t), P = q => [c * len * q, y + len * (up * q + bend * q * q), s * len * q];
    for (let i = 0; i < n; i++) segs.push([...P(i / n), thick * (1 - 0.8 * i / n), ...P((i + 1) / n), thick * (1 - 0.8 * (i + 1) / n)]);
    for (let d = 0.12 * len + 0.08; d < len; d += step) {
      const q = d / len, p = P(q), w = wide * (1 - 0.75 * q) * len;
      for (const e of [-1, 0, 1]) { const o = e * w * (0.6 + 0.5 * r()); leaves.push([p[0] - s * o, p[1] - 0.10 * Math.abs(e) * len * wide + 0.05 * (r() - 0.5), p[2] + c * o, size * (0.8 + 0.4 * r())]); }
    }
    leaves.push([...P(1), size * 0.8]);
  };
  if (which === 0) {
    trunk(T, 0.12);
    for (let y = 0.55, k = 0; y < T - 0.12; y += 0.30 + 0.12 * (1 - y / T), k++) { const len = 0.12 + 1.62 * (1 - y / T) ** 0.86, many = y > T * 0.8 ? 5 : 8; for (let j = 0; j < many; j++) bough(y + 0.1 * r(), (j + 0.5 * (k % 2) + 0.3 * r()) / many * 6.2832, len * (0.74 + 0.42 * r()), -0.10 - 0.18 * (1 - y / T), 0.12, 0.022, 0.30, 0.09 + 0.20 * (1 - y / T) ** 0.6, 0.26); }
    for (const q of [0.955, 0.975, 0.99, 1.005]) leaves.push([0, T * q, 0, 0.09]);
  } else if (which === 1) {
    trunk(T * 0.94, 0.16);
    for (let k = 0; k < 44; k++) { const q = (k + r()) / 44, y = T * (0.36 + 0.56 * q), len = 0.6 + 1.75 * Math.sin(Math.PI * Math.min(1, 0.30 + 0.72 * q)) * (0.7 + 0.45 * r()); bough(y, k * 2.4 + 0.6 * r(), len, 0.05 + 0.35 * q, 0.16, 0.045, 0.30, 0.36, 0.30); }
    leaves.push([0, T * 0.97, 0, 0.36]);
  } else {
    trunk(T * 0.96, 0.15);
    for (let k = 0; k < 92; k++) { const q = (k + r()) / 92, y = T * (0.10 + 0.80 * q); bough(y, k * 2.4 + 0.5 * r(), 0.30 + 0.62 * Math.sin(Math.PI * (0.16 + 0.80 * q)) * (0.8 + 0.35 * r()), 1.7, 0.4, 0.028, 0.20, 0.24, 0.24); }
    leaves.push([0, T * 0.985, 0, 0.22]);
  }
  let top = 0; for (const s of leaves) top = Math.max(top, s[1] + s[3] * 0.6);
  const k = T / top, fit = s => s.map(v => v * k);
  return { segs: segs.map(fit), leaves: leaves.map(fit) };
}

const COMMON = /* glsl */`
  precision highp float;
  precision highp int;
  uniform highp sampler2D uWood;
  uniform ivec4 uKinds[${KINDS}];         // first row's segment, how many, first leaf, how many
  uniform float uLeaf;                    // the share of the leaves that is out: a few single ones, or whole sprays of them
  float tHash(float v) { return fract(sin(v * 12.9898) * 43758.5453); }
  ${EVER_GLSL}
  // How far out in its crown a place is, 0 the middle.
  float outOf(int kind, vec3 p) {
    if (kind < ${BROAD}) return clamp(length((p - vec3(0.0, 5.4, 0.0)) / vec3(3.6, 3.2, 3.6)), 0.0, 1.0);
    return clamp(length(p.xz) / (kind == ${BROAD} ? 0.15 + 0.215 * (8.6 - p.y) : kind == ${BROAD + 1} ? 2.2 : 1.05), 0.12, 1.0);
  }
  // Piece i of a tree of a kind, as a strip facing the eye (both in the tree's own space): where its corner is, the way
  // across, and what it is.
  void piece(int kind, int i, int corner, vec3 eye, bool flatView, vec3 look, out vec3 p, out vec3 across, out vec3 facing, out vec2 uv, out float leaf) {
    ivec4 k = uKinds[kind];
    vec2 c = vec2(corner == 1 || corner == 2 || corner == 4 ? 1.0 : -1.0, corner == 2 || corner == 4 || corner == 5 ? 1.0 : 0.0);
    uv = c; leaf = 0.0; p = vec3(0.0, -5.0, 0.0); across = vec3(1.0, 0.0, 0.0); facing = vec3(0.0, 0.0, 1.0);
    if (i < k.y) {
      int at = (k.x + i) * 2;
      vec4 a = texelFetch(uWood, ivec2(at % ${W}, at / ${W}), 0), b = texelFetch(uWood, ivec2((at + 1) % ${W}, (at + 1) / ${W}), 0);
      vec3 along = b.xyz - a.xyz;
      vec4 m = mix(a, b, c.y);
      facing = flatView ? -look : normalize(eye - m.xyz);
      across = normalize(cross(along, facing));
      p = m.xyz + across * m.w * c.x + normalize(along) * (c.y * 2.0 - 1.0) * m.w * 0.35;
      facing = normalize(cross(across, along));
    } else if (i < k.y + k.w) {
      int n = i - k.y, at = k.z + n;
      bool needles = everOf(float(kind));
      float out_ = needles ? 1.0 : uLeaf;
      if (tHash(float(at)) > out_) return;
      vec4 a = texelFetch(uWood, ivec2(at % ${W}, at / ${W}), 0);
      facing = flatView ? -look : normalize(eye - a.xyz);
      float t = tHash(float(at) + 0.5) * 6.2832;
      vec3 u = normalize(cross(abs(facing.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), facing)), v = cross(facing, u);
      across = u * cos(t) + v * sin(t);
      vec3 on = v * cos(t) - u * sin(t);
      p = a.xyz + (across * c.x * 0.62 + on * (c.y * 2.0 - 1.0)) * a.w * mix(0.30, 1.25, smoothstep(0.1, 0.5, out_));
      leaf = needles ? 2.0 : 1.0; uv = vec2(c.x, c.y * 2.0 - 1.0);
    }
  }
`;
const NEAR_VERT = /* glsl */`
  ${COMMON}
  in vec4 aAt;            // its foot and its size
  in vec4 aHow;           // kind, turn, phase, hue
  uniform float uTime, uWind;
  out vec3 vWorld, vAcross, vFacing, vBall;
  out vec2 vUv;
  flat out vec3 vHow;     // leaf (2 needles), hue, how deep in the crown
  void main() {
    float s = aAt.w, c = cos(aHow.y), q = sin(aHow.y);
    mat3 turn = mat3(c, 0.0, q, 0.0, 1.0, 0.0, -q, 0.0, c);
    vec3 eye = (cameraPosition - aAt.xyz) * turn / s, p, across, facing;
    float leaf;
    piece(int(aHow.x + 0.5), gl_VertexID / 6, gl_VertexID % 6, eye, false, vec3(0.0), p, across, facing, vUv, leaf);
    float high = max(0.0, p.y - 2.0) / 6.6, w = uTime * 1.3 + aHow.z * 6.2832;
    p.xz += uWind * high * high * vec2(sin(w) + 0.4 * sin(w * 2.7 + p.x), 0.6 * cos(w * 0.8 + p.z)) * 0.16;
    vBall = turn * normalize(p - vec3(0.0, 5.2, 0.0)) ;
    vHow = vec3(leaf, aHow.w, outOf(int(aHow.x + 0.5), p));
    vAcross = turn * across; vFacing = turn * facing;
    vWorld = aAt.xyz + turn * p * s;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
// A spray of leaves on its strip: nine pointed leaves, or the one leaf that stayed.
const SPRAY = /* glsl */`
  bool noLeaf(vec2 q, float seed, bool needles) {
    if (dot(q, q) > 1.0) return true;
    if (needles) return fract(q.x * 3.5 + abs(q.y) * 2.0 + seed) > 0.62 - 0.25 * abs(q.x) || fract(sin(dot(floor(q * 5.0), vec2(12.99, 78.23)) + seed) * 43758.5) < 0.12;
    if (uLeaf < 0.3) return abs(q.x) > 0.55 * (1.0 - q.y * q.y);
    vec2 g = q * 1.7 + 0.5 * seed, c = floor(g), f = fract(g) - 0.5;
    float a = fract(sin(dot(c, vec2(12.99, 78.23)) + seed * 40.0) * 43758.5) * 6.2832;
    f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f;
    return abs(f.x) > 0.34 * (1.0 - 4.0 * f.y * f.y) + 0.03;
  }
`;
// What bark and leaves look like; n is the piece's own round normal.
const WOOD = /* glsl */`
  float barkHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float barkNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(barkHash(i), barkHash(i + vec2(1.0, 0.0)), f.x), mix(barkHash(i + vec2(0.0, 1.0)), barkHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec3 barkOf(float hue, float up) { return mix(vec3(0.150, 0.125, 0.100), vec3(0.215, 0.195, 0.165), hue) * mix(0.75, 1.1, up); }
  ${LEAF_GLSL}
`;
const NEAR_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uGreen, uLeaf;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  ${WOOD}
  ${SPRAY}
  in vec3 vWorld, vAcross, vFacing, vBall;
  in vec2 vUv;
  flat in vec3 vHow;
  out vec4 pc_fragColor;
  #define gl_FragColor pc_fragColor
  void main() {
    if (vHow.x > 0.5 && noLeaf(vUv, vHow.y + vHow.z, vHow.x > 1.5)) discard;
    vec3 n = vHow.x > 0.5 ? normalize(vBall + normalize(vFacing) * 0.4) : normalize(vAcross * vUv.x + vFacing * sqrt(max(0.05, 1.0 - vUv.x * vUv.x)));
    vec3 c = vHow.x > 0.5 ? leafOf(vHow.y, vHow.x > 1.5 ? 1.0 : uGreen) * (0.75 + 0.35 * vHow.z) : barkOf(vHow.y, 0.5 + 0.5 * n.y);
    float close = vHow.x < 0.5 ? 1.0 - smoothstep(25.0, 70.0, distance(vWorld, cameraPosition)) : 0.0;
    if (close > 0.0) {
      // Bark, near enough to see it: a plane tree sheds it in pale patches, the others' is cracked along the trunk.
      vec2 q = vec2(atan(n.z, n.x), vWorld.y);
      float fine = barkNoise(q * vec2(9.0, 26.0) + vHow.y * 40.0), patches = smoothstep(0.50, 0.60, barkNoise(q * vec2(2.4, 5.0) + vHow.y * 90.0) * 0.7 + 0.3 * fine);
      float crack = barkNoise(q * vec2(7.0, 2.6) + vec2(fine * 0.5, vHow.y * 60.0));
      vec3 plane = mix(c * 0.85, vec3(0.34, 0.33, 0.25), patches) * (0.88 + 0.24 * fine);
      vec3 rough = c * mix(0.42, 1.35, smoothstep(0.30, 0.62, crack)) * (0.8 + 0.4 * fine);
      c = mix(c, vHow.y > 0.5 ? plane : rough, close);
      n = normalize(n + vec3(dFdx(crack), 0.0, dFdy(crack)) * (vHow.y > 0.5 ? 0.0 : 1.2) * close);
    }
    if (vHow.x < 0.5) c = mix(c, vec3(0.82, 0.85, 0.90), uSnow * smoothstep(0.25, 0.7, n.y) * 0.95);
    c *= 1.0 - 0.35 * uWet;
    float vis = mapShadow(vWorld + uSun * 1.2, n).x;
    vec3 lit = c * realLight(n, vis, 0.45 + 0.55 * vHow.z);
    if (vHow.x > 0.5) lit += c * uSunE * vis * 0.22;
    gl_FragColor = vec4(aerial(lit, vWorld - cameraPosition), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// The picture for afar: red the wood or leaf's own shade, green 1 where it is a leaf, blue how far from the crown's
// middle, alpha how much of the pixel it covers.
const SHOT_VERT = /* glsl */`
  ${COMMON}
  out vec2 vUv;
  flat out vec3 vHow;
  out vec3 vN;
  void main() {
    vec3 p, across, facing; float leaf;
    int kind = gl_InstanceID % ${KINDS}, view = gl_InstanceID / ${KINDS};
    float a = float(view) * 0.7697;                 // from the side, from 44 degrees, from straight above
    vec3 look = vec3(0.0, -sin(a), -cos(a)), up = vec3(0.0, cos(a), -sin(a));
    piece(kind, gl_VertexID / 6, gl_VertexID % 6, vec3(0.0), true, look, p, across, facing, vUv, leaf);
    vec3 q = p - vec3(0.0, 4.3, 0.0);
    vN = vec3(across.y, facing.y, 0.0);
    vHow = vec3(leaf, tHash(float(gl_VertexID / 6)), outOf(kind, p));
    vec2 at = clamp(vec2(q.x, dot(q, up)) / 4.75, -0.995, 0.995);
    gl_Position = vec4((vec2(kind, view) + at * 0.5 + 0.5) / vec2(${KINDS}.0, ${VIEWS}.0) * 2.0 - 1.0, 0.5 + dot(q, look) / 40.0, 1.0);
  }
`;
const SHOT_FRAG = /* glsl */`
  precision highp float;
  uniform float uLeaf;
  ${SPRAY}
  in vec2 vUv;
  flat in vec3 vHow;
  in vec3 vN;
  out vec4 o;
  void main() {
    if (vHow.x > 0.5 && noLeaf(vUv, vHow.y + vHow.z, vHow.x > 1.5)) discard;
    float up = vN.x * vUv.x + vN.y * sqrt(max(0.05, 1.0 - vUv.x * vUv.x));
    o = vec4(0.5 + 0.3 * up + 0.2 * (vHow.y - 0.5), min(vHow.x, 1.0), vHow.z, 1.0);
  }
`;

export function makeTrees({ THREE, renderer, uniforms, cap = 90 }) {
  const trees = Array.from({ length: KINDS }, (_, i) => (i < BROAD ? growTree(i + 3) : growOther(i - BROAD)));
  const woods = trees.reduce((n, t) => n + t.segs.length * 2, 0), total = woods + trees.reduce((n, t) => n + t.leaves.length, 0);
  const data = new Float32Array(W * Math.ceil(total / W) * 4), kinds = [];
  let at = 0, leafAt = woods;
  for (const t of trees) {
    kinds.push(at / 2, t.segs.length, leafAt, t.leaves.length);
    for (const s of t.segs) { data.set(s, at * 4); at += 2; }
    for (const s of t.leaves) { data.set(s, leafAt * 4); leafAt++; }
  }
  const wood = new THREE.DataTexture(data, W, data.length / 4 / W, THREE.RGBAFormat, THREE.FloatType);
  wood.needsUpdate = true;
  const pieces = Math.max(...trees.map(t => t.segs.length + t.leaves.length)), bare = Math.max(...trees.map(t => t.segs.length));
  const own = { uWood: { value: wood }, uKinds: { value: new Int32Array(kinds) }, uLeaf: { value: 0 }, uGreen: { value: 1 }, uTime: { value: 0 }, uWind: { value: 0 } };
  const g = new THREE.InstancedBufferGeometry();
  const inst = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const aAt = inst('aAt'), aHow = inst('aHow');
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: NEAR_VERT, fragmentShader: NEAR_FRAG, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.name = 'trees-near';

  // ---- the pictures
  const CELL = 256, rt = new THREE.WebGLRenderTarget(KINDS * CELL, VIEWS * CELL, { samples: 4, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.anisotropy = 4;
  // One drawing: an instance for every kind from every side, each in its own cell.
  const all = new THREE.InstancedBufferGeometry();
  all.instanceCount = KINDS * VIEWS;
  const still = new THREE.Mesh(all, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: own, vertexShader: SHOT_VERT, fragmentShader: SHOT_FRAG }));
  const studio = new THREE.Scene(), cam = new THREE.Camera(), clear = new THREE.Color();
  still.frustumCulled = false;
  studio.add(still);
  function shoot() {
    const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(studio, cam);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
  }
  return {
    mesh, texture: rt.texture, uniforms: own, trees,
    // leaf: the share of leaves on the twigs; green: 1 in summer, 0 in late autumn
    season(leaf, green) {
      own.uLeaf.value = leaf; own.uGreen.value = green;
      g.setDrawRange(0, (leaf > 0 ? pieces : bare) * 6);
      all.setDrawRange(0, pieces * 6);
      shoot();
    },
    // list: [x, y, z, size, kind, turn, phase, hue] each, nearest first
    place(list) {
      const n = Math.min(cap, list.length);
      for (let i = 0; i < n; i++) { aAt.array.set(list[i].slice(0, 4), i * 4); aHow.array.set(list[i].slice(4, 8), i * 4); }
      g.instanceCount = n;
      mesh.visible = n > 0;
      aAt.needsUpdate = aHow.needsUpdate = true;
    },
  };
}
