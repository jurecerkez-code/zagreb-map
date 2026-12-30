// The stadium Maksimir as it stands: five stands in rows of seats, the bowl between them and the four masts of its
// floodlights, in place of the boxes the city model has there. The heights are that model's own; the picture over the seats,
// the words in white ones and the covers over the east stand are the City's photograph put back upright (pipeline/s28_maksimir.py).
// The real look only; its picture is asked for once somebody comes within sight.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';

// The picture's corner and side, and the pitch's middle: metres in the map's frame (x east, z south).
export const PICTURE = { x: 3038, z: -741, side: 262.144 }, MIDDLE = { x: 3173, z: -602 };
// The stands: the front line, the back line, how high the first and the last row stand over the pitch, how many rows, and
// what is under the front: a wall to the ground, or the row behind the lower tier.
export const STANDS = [
  { name: 'north, lower', front: [[3093.5, -665.3], [3205.5, -699.4]], back: [[3088.8, -680.2], [3201.1, -714.7]], low: 7.0, top: 14.6, rows: 19 },
  { name: 'north, upper', front: [[3088.8, -680.2], [3201.1, -714.7]], back: [[3082.5, -701.2], [3194.2, -735.3]], low: 20.4, top: 33.7, rows: 27, over: 14.6 },
  { name: 'west, lower', front: [[3093.0, -645.3], [3131.5, -521.3]], back: [[3071.6, -638.9], [3109.8, -514.5]], low: 5.7, top: 15.7, rows: 27 },
  { name: 'west, upper', front: [[3071.6, -638.9], [3109.8, -514.5]], back: [[3050.5, -632.3], [3089.0, -508.3]], low: 20.6, top: 34.4, rows: 27, over: 15.7 },
  { name: 'east', front: [[3213.5, -681.9], [3251.6, -558.5]], back: [[3250.2, -693.5], [3288.5, -569.5]], low: 6.6, top: 24.3, rows: 47 },
  { name: 'south', front: [[3154.0, -503.4], [3161.4, -500.9], [3173.2, -497.6], [3184.5, -496.7], [3199.3, -498.2], [3213.4, -503.6], [3227.5, -511.5], [3236.0, -519.2], [3243.4, -529.2]],
    back: [[3146.7, -487.9], [3157.6, -484.0], [3168.5, -480.7], [3188.0, -479.1], [3200.2, -480.4], [3215.0, -484.8], [3228.0, -490.6], [3240.0, -499.4], [3258.5, -520.2]], low: 4.6, top: 13.2, rows: 24 },
];
// The masts, read off the photograph: the foot where the lattice meets the ground, the height from its shadow's length.
export const MASTS = [[3110.6, -655], [3211.5, -689.5], [3252, -556], [3131, -518]], MAST_M = 56;
// The city model's boxes these stand for, by their middles and heights.
export const BOXES = [[3144.0, -700.3, 33.9], [3091.0, -576.8, 34.7], [3251.0, -626.0, 24.7], [3205.7, -498.1, 13.4]];
// The pitch itself is web/sport.js's: this long, this wide, its long side this way (OpenStreetMap).
export const PITCH = { x: 3173.0, z: -601.4, l: 104.7, w: 67.1, c: 0.2972, s: 0.9548 };
export const PICTURED = 0, CONCRETE = 1, BACK = 2, STEEL = 3, LAMP = 4;
const FAR = 9000, ASK = 2200, SEATS = 240;              // metres: drawn until, asked for from, seats one by one from

export function boxesOf(attrs, count, stride) {
  const out = BOXES.map(() => -1);
  for (let g = 0; g < count; g++) {
    const x = attrs.getFloat32(g * stride + 12, true), z = attrs.getFloat32(g * stride + 16, true);
    if (x < 3000 || x > 3300 || z < -760 || z > -450) continue;
    BOXES.forEach(([bx, bz, tall], i) => { if (Math.hypot(x - bx, z - bz) < 1.5 && Math.abs(attrs.getUint16(g * stride, true) / 10 - tall) < 1) out[i] = g; });
  }
  return out;
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// Quads into one buffer: position (x and z from MIDDLE, y over the pitch), normal and kind, and two metres along the face.
export function builder() {
  const pos = [], aux = [], uv = [], idx = [];
  function quad(p, n, kind, st = [[0, 0], [0, 0], [0, 0], [0, 0]]) {
    const o = pos.length / 3;
    p.forEach((q, i) => { pos.push(q[0] - MIDDLE.x, q[1], q[2] - MIDDLE.z); aux.push(n[0], n[1], n[2], kind); uv.push(...st[i]); });
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // A bar from a to b, as thick as t.
  function bar(a, b, t, kind = STEEL) {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), w = d.map(v => v / l), up = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = [w[1] * up[2] - w[2] * up[1], w[2] * up[0] - w[0] * up[2], w[0] * up[1] - w[1] * up[0]], sl = Math.hypot(...s), u = s.map(v => v / sl);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    for (const [m, sign, k] of [[u, 1, v], [u, -1, v], [v, 1, u], [v, -1, u]]) {
      const at = (e, f) => e.map((c, i) => c + (m[i] * sign + k[i] * f) * t / 2);
      quad([at(a, -1), at(b, -1), at(b, 1), at(a, 1)], m.map(c => c * sign), kind);
    }
  }
  return { quad, bar, out: () => ({ pos: new Float32Array(pos), aux: new Float32Array(aux), uv: new Float32Array(uv), idx: new Uint32Array(idx) }) };
}

// The stands: steps that carry the photograph, walls before, beside and behind them.
export function standsMesh(stands = STANDS) {
  const { quad, out } = builder(), DOWN = -3;
  for (const s of stands) {
    const n = s.front.length - 1, rise = (s.top - s.low) / s.rows, line = (i, t) => mix(s.front[i], s.back[i], t), under = s.over ?? DOWN;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const long = Math.hypot(s.front[i + 1][0] - s.front[i][0], s.front[i + 1][1] - s.front[i][1]);
      const [a, b] = [s.front[i], s.front[i + 1]], away = [s.back[i][0] - a[0], s.back[i][1] - a[1]];
      let f = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
      if (f[0] * away[0] + f[1] * away[1] > 0) f = f.map(v => -v);                    // towards the pitch
      const st = (y0, y1) => [[along, y0], [along + long, y0], [along + long, y1], [along, y1]];
      quad([[a[0], under, a[1]], [b[0], under, b[1]], [b[0], s.low + 0.9, b[1]], [a[0], s.low + 0.9, a[1]]], [f[0], 0, f[1]], CONCRETE, st(under, s.low + 0.9));
      for (let r = 0; r < s.rows; r++) {
        const p = line(i, r / s.rows), q = line(i + 1, r / s.rows), u = line(i, (r + 1) / s.rows), v = line(i + 1, (r + 1) / s.rows), y = s.low + rise * r;
        if (r) quad([[p[0], y - rise, p[1]], [q[0], y - rise, q[1]], [q[0], y, q[1]], [p[0], y, p[1]]], [f[0], 0, f[1]], PICTURED);
        quad([[p[0], y, p[1]], [q[0], y, q[1]], [v[0], y, v[1]], [u[0], y, u[1]]], [0, 1, 0], PICTURED);
      }
      const [c, d] = [s.back[i], s.back[i + 1]];
      quad([[c[0], DOWN, c[1]], [d[0], DOWN, d[1]], [d[0], s.top + 1.1, d[1]], [c[0], s.top + 1.1, c[1]]], [-f[0], 0, -f[1]], BACK, st(0, s.top + 1.1));
      along += long;
    }
    for (const [i, sign] of [[0, -1], [n, 1]]) {
      const a = s.front[i], b = s.front[i ? n - 1 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]), side = [(a[0] - b[0]) / l, 0, (a[1] - b[1]) / l], deep = Math.hypot(s.back[i][0] - a[0], s.back[i][1] - a[1]);
      for (let r = 0; r < s.rows; r++) {
        const p = line(i, r / s.rows), u = line(i, (r + 1) / s.rows), y = s.low + rise * (r + 1) + 0.5, k = [r / s.rows * deep, (r + 1) / s.rows * deep];
        quad([[p[0], under, p[1]], [u[0], under, u[1]], [u[0], y, u[1]], [p[0], y, p[1]]], side, CONCRETE, [[k[0], under], [k[1], under], [k[1], y], [k[0], y]]);
      }
      void sign;
    }
  }
  return out();
}

// A mast: four legs that close in, crossed bars between them, and the frame of lamps, tipped towards the pitch.
export function mastsMesh(masts = MASTS, high = MAST_M) {
  const { quad, bar, out } = builder();
  for (const [x, z] of masts) {
    const to = Math.hypot(MIDDLE.x - x, MIDDLE.z - z), f = [(MIDDLE.x - x) / to, (MIDDLE.z - z) / to], half = y => 1.9 - 1.1 * y / high, bays = 14;
    const leg = (k, y) => { const a = half(y), [u, v] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k % 4]; return [x + (f[0] * u - f[1] * v) * a, y, z + (f[1] * u + f[0] * v) * a]; };
    for (let k = 0; k < 4; k++) {
      bar(leg(k, -2), leg(k, high), 0.24);
      for (let i = 0; i < bays; i++) {
        const y0 = high * i / bays, y1 = high * (i + 1) / bays;
        bar(leg(k, y0), leg(k + 1, y1), 0.10); bar(leg(k + 1, y0), leg(k, y1), 0.10); bar(leg(k, y1), leg(k + 1, y1), 0.10);
      }
    }
    // Eight rows of nine lamps, 8 m wide and 7 m high.
    const tip = 0.35, up = [f[0] * -Math.sin(tip), Math.cos(tip), f[1] * -Math.sin(tip)], n = [f[0] * Math.cos(tip), -Math.sin(tip), f[1] * Math.cos(tip)];
    const at = (a, b, o = 0) => [x + f[0] * 1.4 - f[1] * a + up[0] * b + n[0] * o, high - 2.5 + up[1] * b + n[1] * o, z + f[1] * 1.4 + f[0] * a + up[2] * b + n[2] * o];
    for (let r = 0; r <= 8; r++) bar(at(-4.2, r * 0.9 - 0.45), at(4.2, r * 0.9 - 0.45), 0.09);
    for (const a of [-4.2, -1.4, 1.4, 4.2]) bar(at(a, -0.45), at(a, 6.75), 0.12);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) {
      const a = (c - 4) * 0.92, b = r * 0.9;
      quad([at(a - 0.33, b - 0.30, 0.25), at(a + 0.33, b - 0.30, 0.25), at(a + 0.33, b + 0.30, 0.25), at(a - 0.33, b + 0.30, 0.25)], n, LAMP, [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
      quad([at(a - 0.33, b - 0.30, 0), at(a + 0.33, b - 0.30, 0), at(a + 0.33, b + 0.30, 0), at(a - 0.33, b + 0.30, 0)], n.map(v => -v), STEEL);
    }
  }
  return out();
}

// Every seat: x, z from MIDDLE, y, and which way it looks. Half a metre each, two to a tread's depth from its front.
export function seatsOf(stands = STANDS, wide = 0.5) {
  const out = [];
  for (const s of stands) for (let i = 0; i < s.front.length - 1; i++) for (let r = 0; r < s.rows; r++) {
    const t = (r + 0.62) / s.rows, a = mix(s.front[i], s.back[i], t), b = mix(s.front[i + 1], s.back[i + 1], t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(l / wide);
    const f = Math.atan2(s.front[i][1] - s.back[i][1], s.front[i][0] - s.back[i][0]), y = s.low + (s.top - s.low) / s.rows * r;
    for (let k = 0; k < n; k++) { const p = mix(a, b, (k + 0.5) / n); out.push(p[0] - MIDDLE.x, y, p[1] - MIDDLE.z, f); }
  }
  return new Float32Array(out);
}

// The bowl's floor: from the stands' fronts to the pitch and out at the open corners, 3 m from point to point.
export const BOWL = [[3093.5, -665.3], [3205.5, -699.4], [3214, -682], [3251.8, -558.3], [3256, -541], [3243.4, -529.2], [3236, -519.2], [3227.5, -511.5], [3213.4, -503.6], [3199.3, -498.2], [3184.5, -496.7], [3173.2, -497.6], [3154, -503.4], [3141, -510], [3131.5, -521.3], [3093, -645.3]];
export function inside(poly, x, z) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > z) !== (poly[j][1] > z) && x < poly[i][0] + (z - poly[i][1]) / (poly[j][1] - poly[i][1]) * (poly[j][0] - poly[i][0])) yes = !yes;
  return yes;
}
export function floorMesh(step = 6) {
  const pos = [], idx = [], n = Math.round(PICTURE.side / step), at = new Map(), node = (i, j) => {
    const k = j * (n + 1) + i;
    if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(PICTURE.x + i * PICTURE.side / n - MIDDLE.x, 0, PICTURE.z + j * PICTURE.side / n - MIDDLE.z); }
    return at.get(k);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const near = [0, 0.5, 1].some(u => [0, 0.5, 1].some(v => inside(BOWL, PICTURE.x + (i + u) * PICTURE.side / n, PICTURE.z + (j + v) * PICTURE.side / n)));
    if (near) { const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); idx.push(a, d, b, b, d, c); }
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

const COMMON = /* glsl */`
  uniform sampler2D uPicture;
  vec3 seen(vec2 w) { return textureLod(uPicture, (w - vec2(${PICTURE.x.toFixed(1)}, ${PICTURE.z.toFixed(1)})) / ${PICTURE.side.toFixed(3)}, 1.0).rgb; }
`;
const VERT = /* glsl */`
  in vec4 aAux;
  in vec2 aUv;
  out vec3 vN, vW;
  out vec2 vUv;
  flat out float vKind;
  uniform float uLift;
  void main() {
    vN = aAux.xyz; vKind = aAux.w; vUv = aUv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    w.y += uLift * (0.07 + 0.0006 * distance(w.xyz, cameraPosition));
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight;
  uniform sampler2D uPicture;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in vec2 vUv;
  flat in float vKind;
  uniform float uLift;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    if (uLift > 0.5) {
      vec2 p = vW.xz - vec2(${PITCH.x.toFixed(1)}, ${PITCH.z.toFixed(1)}), way = vec2(${PITCH.c}, ${PITCH.s});
      if (abs(dot(p, way)) < ${(PITCH.l / 2 + 0.1).toFixed(2)} && abs(p.y * way.x - p.x * way.y) < ${(PITCH.w / 2 + 0.1).toFixed(2)}) discard;
    }
    vec3 eye = vW - cameraPosition, n = normalize(vN), c, glow = vec3(0.0);
    float d = length(eye), gloss = 0.0;
    vec2 at = (vW.xz - vec2(${PICTURE.x.toFixed(1)}, ${PICTURE.z.toFixed(1)})) / ${PICTURE.side.toFixed(3)};
    vec3 photo = textureGrad(uPicture, at, dFdx(at), dFdy(at)).rgb;
    if (vKind < 0.5) {
      c = photo * (n.y < 0.5 ? 0.62 : 1.0);
      if (n.y > 0.5) c *= mix(1.0, 0.86 + 0.28 * h2(floor(vW.xz * 40.0)), 1.0 - smoothstep(6.0, 40.0, d));
    } else if (vKind < 1.5) {
      float stain = n2(vec2(vUv.x * 0.7, vUv.y * 0.18)) * 0.6 + n2(vUv * vec2(3.1, 0.9)) * 0.4;
      c = vec3(0.345, 0.335, 0.310) * (0.72 + 0.42 * stain);
      c *= 1.0 - 0.25 * (1.0 - smoothstep(0.02, 0.05, abs(fract(vUv.x / 6.0) - 0.5) * 6.0)) * (1.0 - smoothstep(60.0, 300.0, d));
    } else if (vKind < 2.5) {
      // Behind the rows: columns and floors of raw concrete, dark galleries between them, the parapet over the last row.
      float bay = 7.75, u = abs(fract(vUv.x / bay) - 0.5) * bay, level = 3.9, v = mod(vUv.y, level), w = max(fwidth(vUv.y), 0.02);
      float column = 1.0 - smoothstep(0.55, 0.55 + w, bay * 0.5 - u), slab = 1.0 - smoothstep(0.75, 0.75 + w, v), solid = max(column, slab);
      float stain = n2(vec2(vUv.x * 0.9, vUv.y * 0.15)) * 0.6 + n2(vUv * vec2(2.7, 0.8)) * 0.4;
      vec3 raw = vec3(0.330, 0.318, 0.292) * (0.70 + 0.44 * stain), hollow = vec3(0.045, 0.047, 0.050) * (0.6 + 0.8 * smoothstep(0.7, level, v));
      // Panes and railings in some of the galleries.
      if (h2(floor(vec2(vUv.x / bay, vUv.y / level))) > 0.52) hollow = mix(hollow, vec3(0.075, 0.085, 0.090), 0.8);
      c = mix(hollow, raw, solid);
      gloss = (1.0 - solid) * 0.05;
    } else if (vKind < 3.5) { c = vec3(0.330, 0.375, 0.385) * (0.8 + 0.3 * n2(vW.xy * 2.0)); gloss = 0.08; }
    else {
      float r = length(vUv);
      c = mix(vec3(0.42, 0.45, 0.46), vec3(0.62, 0.66, 0.68), smoothstep(0.9, 0.2, r));
      gloss = 0.35;
      glow = vec3(1.0, 0.97, 0.88) * uNight * 7.0 * smoothstep(1.2, 0.3, r);
    }
    c *= 1.0 - 0.28 * uWet;
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * step(0.5, n.y) * 0.85);
    float vis = mapShadow(vW, n).x;
    vec3 lit = c * realLight(n, vis, 1.0);
    // At night the masts light the bowl.
    vec2 q = vW.xz - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.z.toFixed(1)});
    if (vKind < 1.5) lit += c * vec3(1.0, 0.98, 0.92) * uNight * 0.75 * (1.0 - smoothstep(60.0, 125.0, length(q))) * (0.35 + 0.65 * max(n.y, 0.0));
    vec3 m = reflect(normalize(eye), n);
    lit = mix(lit, skyLin(vec3(m.x, abs(m.y), m.z)), gloss);
    o = vec4(aerial(lit + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// A seat: a pan and a back, coloured by the photograph under it; where that shows the yellow of a stair there is none.
const SEAT_VERT = /* glsl */`
  in vec4 aSeat;
  ${COMMON}
  out vec3 vN, vW, vC;
  void main() {
    vec3 c = seen(aSeat.xz + vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.z.toFixed(1)}));
    float stair = step(c.b * 1.06, c.r), a = aSeat.w, s = sin(a), k = cos(a);
    vec3 p = position * (1.0 - stair);
    vC = mix(c * vec3(1.05, 1.12, 1.30), vec3(0.66), smoothstep(0.34, 0.44, dot(c, vec3(0.3333))));
    vN = vec3(k * normal.x - s * normal.z, normal.y, s * normal.x + k * normal.z);
    vec4 w = modelMatrix * vec4(aSeat.xyz + vec3(k * p.x - s * p.z, p.y, s * p.x + k * p.z), 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const SEAT_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vC;
  out vec4 o;
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN);
    vec3 lit = vC * (realLight(n, mapShadow(vW, n).x, 1.0) + vec3(0.6) * uNight);
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// The seat's own form: x towards the pitch.
export function seatForm() {
  const pos = [], nor = [], idx = [];
  const face = (p, n) => { const o = pos.length / 3; for (const q of p) { pos.push(...q); nor.push(...n); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const w = 0.21;
  face([[-0.18, 0.42, -w], [-0.18, 0.42, w], [0.20, 0.44, w], [0.20, 0.44, -w]], [0, 1, 0]);
  face([[0.20, 0.36, -w], [0.20, 0.44, -w], [0.20, 0.44, w], [0.20, 0.36, w]], [1, 0, 0]);
  face([[-0.18, 0.42, -w], [-0.25, 0.80, -w], [-0.25, 0.80, w], [-0.18, 0.42, w]], [0.98, 0.18, 0]);
  face([[-0.21, 0.36, -w], [-0.21, 0.36, w], [-0.29, 0.80, w], [-0.29, 0.80, -w]], [-0.98, -0.18, 0]);
  face([[-0.25, 0.80, -w], [-0.29, 0.80, -w], [-0.29, 0.80, w], [-0.25, 0.80, w]], [0, 1, 0]);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}

export function makeStadium({ THREE, uniforms, surfaceAt, ready = async () => {}, invalidate = () => {}, base = 'models/' }) {
  const group = new THREE.Group(), at = new THREE.Vector3(MIDDLE.x, 0, MIDDLE.z);
  group.name = 'maksimir';
  let asked = false, made = null, laid = NaN, seats = null;
  async function load() {
    asked = true;
    const picture = await new THREE.TextureLoader().loadAsync(`${base}maksimir.webp`);
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.flipY = false;
    picture.anisotropy = 8;
    const own = lift => ({ ...uniforms, uPicture: { value: picture }, uLift: { value: lift } });
    const paint = (lift, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: own(lift), vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, ...more });
    const meshOf = (m, material, name) => {
      const g = new THREE.BufferGeometry(), count = m.pos.length / 3;
      g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
      g.setAttribute('aAux', new THREE.BufferAttribute(m.aux ?? new Float32Array(4 * count).map((_, i) => (i % 4 === 1 ? 1 : 0)), 4));
      g.setAttribute('aUv', new THREE.BufferAttribute(m.uv ?? new Float32Array(2 * count), 2));
      g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material);
      mesh.name = name;
      mesh.position.set(MIDDLE.x, 0, MIDDLE.z);
      return mesh;
    };
    const stuff = paint(0), all = new THREE.Group();
    const stands = meshOf(standsMesh(), stuff, 'tribine'), masts = meshOf(mastsMesh(), stuff, 'reflektori');
    for (const m of [stands, masts]) m.layers.enable(STILL_LAYER);
    const floor = meshOf(floorMesh(), paint(1, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'teren');
    floor.renderOrder = 1.4;
    all.add(stands, masts, floor);
    await ready(all);
    group.add(all);
    made = { stands, masts, floor, own };
    invalidate();
  }
  function seatRows() {
    const f = seatForm(), g = new THREE.InstancedBufferGeometry(), list = seatsOf();
    g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
    g.setAttribute('aSeat', new THREE.InstancedBufferAttribute(list, 4));
    g.setIndex(new THREE.BufferAttribute(f.idx, 1));
    g.instanceCount = list.length / 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 15, 0), 150);
    seats = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: made.own(0), vertexShader: SEAT_VERT, fragmentShader: SEAT_FRAG, side: THREE.DoubleSide }));
    seats.name = 'sjedala';
    seats.position.copy(made.stands.position);
    group.add(seats);
  }
  return {
    group, load,
    // Once a drawn frame. boxes: what boxesOf found; they go while these stand. fine: whether single seats may be drawn.
    step(camera, boxes = null, fine = true) {
      const u = uniforms, on = u.uReal.value === 1 && u.uYear.value >= 1998, d = camera.position.distanceTo(at);
      group.visible = on && d < FAR;
      if (on && d < ASK && !asked && boxes) { asked = true; load().catch(e => { console.warn('The stadium did not load.', e); }); }
      const here = group.visible && !!made && !!boxes;
      u.uGoneMore.value[2].fromArray(here ? boxes : [-1, -1, -1, -1]);
      if (!here) return;
      const foot = surfaceAt(MIDDLE.x, MIDDLE.z);
      if (!(Math.abs(foot + u.uRelief.value - laid) < 0.004)) {
        laid = foot + u.uRelief.value;
        for (const m of [made.stands, made.masts, seats]) if (m) m.position.y = foot;
        const p = made.floor.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, surfaceAt(p.getX(i) + MIDDLE.x, p.getZ(i) + MIDDLE.z));
        p.needsUpdate = true;
      }
      const close = fine && d < SEATS;
      if (close && !seats) { seatRows(); seats.position.y = foot; }
      if (seats) seats.visible = close;
    },
    get on() { return group.visible && !!made; },
  };
}
