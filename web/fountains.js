// The city's fountains that the map knows only as a hole with water in it: the five long basins before the National
// Library, the clover on King Tomislav's square, the oval before the Esplanade, and the rest of the City's list
// (the register of greenery, "fontana"). Outlines and places are measured in the City's photographs of 2018 and 2022 and on
// OpenStreetMap's basins; how high the water is thrown is in neither, and is typical. Built here, in the kinds of
// web/trg.js; the real look only. Zrinjevac's three, the cathedral's Mary, Manduševac and the museum's are built elsewhere.
import { cast, pieceOf } from './trg.js';
import { outset } from './pools.js';

const GRANITE = 2, WATER = 3, PALE = 20, BLACK = 21, IVY = 27, DARK = 28, DANCE = 29;    // kinds (web/trg.js)
const TAU = 2 * Math.PI, MM = 1000;
export const FROM = 2016;                                       // the last of them ran in that year; before it the plain kerbs stand

export const ellipse = (a, b, n = 40, turn = 0) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, x = a * Math.cos(t), z = b * Math.sin(t); return [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)]; });
// A square with a half circle on every side, as Tomislav's basin is.
export function clover(half, r, n = 10) {
  const out = [];
  for (let q = 0; q < 4; q++) {
    const c = Math.round(Math.cos(q * Math.PI / 2)), s = Math.round(Math.sin(q * Math.PI / 2)), on = (x, z) => out.push([x * c - z * s, x * s + z * c]);
    on(half, -half);
    for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; on(half + r * Math.cos(t), r * Math.sin(t)); }
  }
  return out;
}
// The lawn round it: a square on its point with well-rounded corners.
const rounded = (r, p, n = 48) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, c = Math.cos(t), s = Math.sin(t), k = r * (Math.abs(c) ** p + Math.abs(s) ** p) ** (-1 / p); return [k * c, k * s]; });
const circle = (n, r, h, at = [0, 0]) => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos(TAU * i / n), at[1] + r * Math.sin(TAU * i / n), h]);

// The long basins, two groups to a fountain: their corners on the map, the side the dark channel runs along (-1 north,
// 1 south, 0 both), and how deep it is. The jets stand in a row of five metres in the middle, the highest in the centre.
const LONG = [
  { ring: [[129.1, 1676.98], [142.75, 1676.61], [143.07, 1688.08], [129.42, 1688.44]], side: 0, rows: [0.34, 0.76] },
  { ring: [[137.29, 1705.32], [150.93, 1704.96], [151.23, 1716.04], [137.59, 1716.5]], side: 0, rows: [0.24, 0.66] },
  { ring: [[130.13, 1772.49], [144.0, 1772.12], [144.17, 1776.51], [130.25, 1776.94]], side: -1, rows: [0.86] },
  { ring: [[130.33, 1779.72], [144.24, 1779.29], [144.36, 1786.11], [130.51, 1786.49]], side: 1, rows: [0.34] },
  { ring: [[138.42, 1800.47], [152.08, 1800.09], [152.2, 1804.52], [138.46, 1804.92]], side: -1, rows: [0.86] },
  { ring: [[138.36, 1807.55], [152.19, 1807.15], [152.33, 1811.9], [138.5, 1812.3]], side: 1, rows: [0.34] },
  { ring: [[140.39, 1873.1], [153.93, 1872.77], [154.17, 1876.93], [140.6, 1877.28]], side: -1, rows: [0.86] },
  { ring: [[140.66, 1880.06], [154.23, 1879.74], [154.33, 1884.27], [140.77, 1884.59]], side: 1, rows: [0.34] },
];
function middle(ring) {                                          // of its area: two corners of a cut-off tip count no more than one
  let a = 0, x = 0, z = 0;
  const [ox, oz] = ring[0];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], c = (p[0] - ox) * (q[1] - oz) - (q[0] - ox) * (p[1] - oz); a += c; x += c * (p[0] + q[0] - 2 * ox); z += c * (p[1] + q[1] - 2 * oz); });
  return [ox + x / 3 / a, oz + z / 3 / a];
}
const about = ring => { const [x, z] = middle(ring); return { x, z, ring: ring.map(p => [p[0] - x, p[1] - z]) }; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Each: its middle on the map, the ring of its water, the kerb round it (width, its top and the water over the ground), and its jets
// [x, z, height]. bowl: a smaller basin standing in it; steps: stone rings outside the kerb, each lower; lawn: ivy round it.
export const FOUNTAINS = [
  { id: 'tomislavac', x: 109.95, z: 750.95, ring: clover(4.2, 2.25), kerb: [0.32, 0.55, 0.36], lawn: rounded(9.55, 1.475), bowl: [1.85, 1.0],
    jets: [[0, 0, 5.2], ...circle(10, 1.35, 2.0), ...circle(4, 4.6, 1.5)] },
  { id: 'esplanade', x: -7.6, z: 869.1, ring: ellipse(6.95, 4.05, 48, 0.02), kerb: [0.75, 0.50, 0.34],
    jets: [[0, 0, 3.4], ...circle(10, 1.15, 2.2), ...circle(7, 0.8, 1.6, [-4.9, 0]), ...circle(7, 0.8, 1.6, [4.9, 0])] },
  { id: 'krug', x: -998.95, z: -61.0, ring: ellipse(3.55, 3.55, 36), kerb: [0.4, 0.42, 0.26], lawn: ellipse(6.5, 6.5, 48), jets: [[0, 0, 3.0], ...circle(8, 2.3, 1.2)] },
  { id: 'trokut-zapad', ...about([[504.63, 139.29], [506.58, 138.98], [519.5, 151.04], [505.36, 157.55]]), kerb: [0.35, 0.45, 0.32], steps: 2, jets: circle(3, 1.6, 1.1) },
  { id: 'trokut-istok', ...about([[544.7, 116.59], [539.47, 131.64], [525.79, 118.74], [526.56, 117.53]]), kerb: [0.35, 0.45, 0.32], steps: 2, jets: circle(3, 1.6, 1.1) },
  { id: 'branimirova-zapad', x: 1753.2, z: 1075.1, ring: ellipse(3.3, 3.3, 8, TAU / 16), kerb: [0.3, 0.5, 0.3], jets: [[0, 0, 1.8]] },
  { id: 'branimirova-istok', x: 1849.0, z: 1118.0, ring: ellipse(3.2, 3.2, 8, TAU / 16), kerb: [0.3, 0.5, 0.3], jets: [[0, 0, 1.8]] },
  ...LONG.map((f, k) => {
    const at = about(f.ring), [a, b, c, d] = at.ring;
    const jets = f.rows.flatMap(t => Array.from({ length: 9 }, (_, i) => [...lerp(lerp(a, d, t), lerp(b, c, t), 0.5 + (i - 4) * 0.047), 2.2 + 4.6 * (1 - ((i - 4) / 4) ** 2) ** 0.7]));
    return { id: `nsk-${k + 1}`, x: at.x, z: at.z, ring: at.ring, kerb: [0.3, 0.03, -0.10], long: f.side, jets, dance: k * 0.13 };
  }),
];
// What the plain kerbs of web/pools.js need to know: that one of these is here, and whether it lies level with its paving.
const holds = (ring, x, z) => ring.reduce((on, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax) ? !on : on; }, false);
export function plainOf(x, z) {                                  // the mean of a mapped basin's corners: anywhere in it
  const f = FOUNTAINS.find(q => holds(q.ring, x - q.x, z - q.z));
  return f && { height: Math.min(0.42, f.kerb[1]), water: Math.min(0.24, f.kerb[2] - 0.08) };
}

// Triangles in the format of blender/trg.py's files.
function clay() {
  const pos = [], dir = [], idx = [];
  const at = (p, n, kind, open) => { pos.push(...p.map(v => Math.round(v * MM)), kind); dir.push(...n.map(v => Math.round(v * 127)), Math.round(open * 127)); return pos.length / 4 - 1; };
  return {
    quad(c, n, kind, open = 1) { const [a, b, d, e] = c.map(p => at(p, n, kind, open)); idx.push(a, b, d, a, d, e); },
    // A level sheet over a ring that its middle sees whole.
    sheet(ring, y, kind) { const o = at([0, y, 0], [0, 1, 0], kind, 1), k = ring.map(([x, z]) => at([x, y, z], [0, 1, 0], kind, 1)); k.forEach((p, i) => idx.push(o, p, k[(i + 1) % k.length])); },
    done: () => ({ pos: Int16Array.from(pos), dir: Int8Array.from(dir), idx: Uint16Array.from(idx) }),
  };
}
// A band of stone between two rings of as many corners: its top at y1, down to y0 inside and to foot outside.
function band(b, inner, outer, y0, y1, foot, kind) {
  inner.forEach((p, i) => {
    const j = (i + 1) % inner.length, q = inner[j], P = outer[i], Q = outer[j], face = (u, v, lo, s) => {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, m = [(v[1] - u[1]) / l, -(v[0] - u[0]) / l], out = Math.sign(m[0] * u[0] + m[1] * u[1]) || 1;
      b.quad([[u[0], lo, u[1]], [v[0], lo, v[1]], [v[0], y1, v[1]], [u[0], y1, u[1]]], [s * out * m[0], 0, s * out * m[1]], kind, 0.8);
    };
    face(p, q, y0, -1); face(P, Q, foot, 1);
    b.quad([[p[0], y1, p[1]], [q[0], y1, q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]]], [0, 1, 0], kind);
  });
}
// A jet: a thread that widens as it slows, and the water falling back round its head.
function jet(b, x, z, y, h, kind, phase) {
  const r = 0.022 + 0.006 * h, side = [[0, r], [0.55, r * 1.5], [0.86, r * 2.6], [0.97, r * 2.9], [1, r * 0.8]];
  for (let k = 0; k + 1 < side.length; k++) for (let i = 0; i < 4; i++) {
    const [t, a] = side[k], [u, c] = side[k + 1], p = TAU * i / 4, q = TAU * (i + 1) / 4, m = (p + q) / 2, on = (g, s, f) => [x + s * Math.cos(g), y + f * h, z + s * Math.sin(g)];
    b.quad([on(p, a, t), on(q, a, t), on(q, c, u), on(p, c, u)], [Math.cos(m), 0, Math.sin(m)], kind, phase);
  }
  for (let i = 0; i < 5; i++) {
    const g = TAU * (i / 5 + phase * 3.7), far = 0.10 + 0.075 * h, w = 0.012 + 0.004 * h, dx = Math.cos(g), dz = Math.sin(g);
    for (let k = 0; k < 4; k++) {
      const on = (t, s) => [x + dx * far * t - dz * s * w, y + h * (1 - 0.96 * t * t), z + dz * far * t + dx * s * w];
      b.quad([on(k / 4, -1), on(k / 4, 1), on((k + 1) / 4, 1), on((k + 1) / 4, -1)], [dx, 0, dz], kind, phase);
    }
  }
}

export function shapeOf(f) {
  const b = clay(), [wide, top, level] = f.kerb, out = outset(f.ring, wide), flat = f.long !== undefined;
  band(b, f.ring, out, level - 0.1, top, -0.6, flat ? GRANITE : PALE);
  b.sheet(f.ring, level, flat ? DARK : WATER);
  if (flat) {                                                    // the dark channel along one long side or both, level with the paving
    const [p, q, r, s] = f.ring, deep = f.long ? 0.27 : 0.10;
    for (const north of [true, false]) {
      if (f.long === (north ? 1 : -1)) continue;
      const c = north ? [p, q, lerp(q, r, deep), lerp(p, s, deep)] : [lerp(p, s, 1 - deep), lerp(q, r, 1 - deep), r, s];
      b.quad(c.map(([x, z]) => [x, level + 0.06, z]), [0, 1, 0], BLACK);
      if (f.long) continue;                                      // the square ones have a strip of the paving between it and the water
      const near = north ? deep : 1 - deep - 0.06, on = (u, v) => [lerp(p, s, u), lerp(q, r, u), lerp(q, r, v), lerp(p, s, v)], strip = on(near, near + 0.06);
      b.quad(strip.map(([x, z]) => [x, top, z]), [0, 1, 0], GRANITE);
      for (const [i, j, way] of [[0, 1, -1], [3, 2, 1]]) {
        const [u, v] = [strip[i], strip[j]], l = Math.hypot(v[0] - u[0], v[1] - u[1]), m = [-(v[1] - u[1]) / l * way, (v[0] - u[0]) / l * way];
        b.quad([[u[0], level - 0.1, u[1]], [v[0], level - 0.1, v[1]], [v[0], top, v[1]], [u[0], top, u[1]]], [m[0], 0, m[1]], GRANITE, 0.8);
      }
    }
  }
  for (let k = 0; k < (f.steps ?? 0); k++) {
    const a = outset(f.ring, wide + 0.38 * k), c = outset(f.ring, wide + 0.38 * (k + 1)), y = top * (1 - (k + 1) / (f.steps + 1));
    band(b, a, c, y - 0.05, y, -0.6, PALE);
  }
  if (f.lawn) {                                                  // it lies under the basin's edge, and closes what of the old hole is lawn
    const n = f.lawn.length;
    f.lawn.forEach((p, i) => {
      const q = f.lawn[(i + 1) % n], k = 0.44;                   // inwards to well under the kerb, never into the water
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
      b.quad([[p[0], -0.3, p[1]], [q[0], -0.3, q[1]], [q[0], 0.16, q[1]], [p[0], 0.16, p[1]]], [m[0], 0, m[1]], IVY, 0.8);
      b.quad([[p[0], 0.16, p[1]], [q[0], 0.16, q[1]], [q[0] * k, 0.16, q[1] * k], [p[0] * k, 0.16, p[1] * k]], [0, 1, 0], IVY);
    });
  }
  let spring = level;
  if (f.bowl) {
    const [r, high] = f.bowl;
    band(b, ellipse(r - 0.22, r - 0.22, 24), ellipse(r, r, 24), high - 0.2, high, level - 0.1, PALE);
    b.sheet(ellipse(r - 0.22, r - 0.22, 24), high - 0.12, WATER);
    spring = high - 0.12;
  }
  f.jets.forEach(([x, z, h], i) => jet(b, x, z, Math.hypot(x, z) < (f.bowl?.[0] ?? 0) ? spring : level, h, flat ? DANCE : 5, flat ? (f.dance + 0.05 * Math.abs(i % 9 - 4)) % 1 : 1));
  return b.done();
}

export function makeFountains({ THREE, uniforms, surfaceAt, ready = () => {} }) {
  const material = cast({ THREE, uniforms }), group = new THREE.Group(), at = new THREE.Vector3();
  group.name = 'fountains';
  let laid = NaN;
  // The highest of its corners: the hole in the ground is as wide as the water, and nothing may stand over it.
  const height = f => Math.max(...f.ring.map(([x, z]) => surfaceAt(f.x + x, f.z + z)));
  return {
    group,
    // Once a drawn frame; a fountain is built when somebody first comes near it.
    step(camera) {
      group.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= FROM;
      if (!group.visible) return;
      const relief = uniforms.uRelief.value, moved = !(Math.abs(surfaceAt(FOUNTAINS[0].x, FOUNTAINS[0].z) + relief - laid) <= 0.004);
      if (moved) laid = surfaceAt(FOUNTAINS[0].x, FOUNTAINS[0].z) + relief;
      for (const f of FOUNTAINS) {
        const near = camera.position.distanceTo(at.set(f.x, camera.position.y * 0.5, f.z)) < 1100;
        if (near && !f.mesh) {
          f.mesh = pieceOf(THREE, shapeOf(f), material);
          f.mesh.name = `fountain-${f.id}`;
          f.mesh.position.set(f.x, height(f), f.z);
          ready(f.mesh);
          group.add(f.mesh);
        } else if (moved && f.mesh) f.mesh.position.y = height(f);
        if (f.mesh) f.mesh.visible = near;
      }
    },
    get on() { return group.visible; },
  };
}
