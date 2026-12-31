// What stands in the streets of the real look: tram platforms, shelters, stop signs, benches, bins, bollards, cycle stands,
// post boxes, recycling, kiosks, hedges and fences. Where they stand is mapped (OpenStreetMap, pipeline/s24_furniture.py); how
// they are made is modelled here to the kind the city uses, not to each one.
//
// Things come as instances, the nearest of each kind; platforms, hedges and fences are cut into squares of the city, built
// when the eye first comes near and kept while it stays about.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';
import { shoresInto } from './shores.js';
import { LETTERS } from './palace.js';

export const KIND = { shelter: 0, tramSign: 1, busSign: 2, bench: 3, seat: 4, bin: 5, bollard: 6, cycles: 7, postBox: 8, recycling: 9, kiosk: 10,
  table: 11, swing: 12, spring: 13, carousel: 14, seesaw: 15, climber: 16, slide: 17, fitness: 18, tower: 19, sandbox: 20, hoop: 21, playhouse: 22, hurdle: 23 };
export const LINE = { hedge: 0, fence: 1, shrubs: 2, flowers: 3, floor: 4, rail: 5 };
// A kiosk's length and depth, metres, out of its number (pipeline/s24_furniture.py).
export const kioskSize = number => [1.6 + 0.8 * (number >> 4), 1.4 + 0.3 * (number & 15)];
export const RAISED = 0.17;                                  // metres: a platform over the street
const NEAR = 190, TILE = 120, SINCE = 1995;                  // metres seen, a square's side, the year from which it is this street
const MOST = [36, 60, 60, 220, 90, 110, 260, 160, 8, 60, 0, 40, 24, 24, 16, 16, 16, 12, 24, 16, 6, 16, 8, 8];    // of each kind at once

// furniture.bin (pipeline/s24_furniture.py).
export function parseFurniture(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 24 || v.getUint32(0, true) !== 0x31525546) throw new Error('not the streets’ furniture');      // 'FUR1'
  const [n, linePts, nLines, isleePts, nIsles] = [1, 2, 3, 4, 5].map(k => v.getUint32(4 * k, true));
  let o = 24;
  const take = (Type, k) => { const a = new Type(buf, o, k); o += Math.ceil(k * Type.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const points = k => {
    const dx = take(Int32Array, k), dz = take(Int32Array, k), out = new Float32Array(2 * k);
    for (let i = 0, x = 0, z = 0; i < k; i++) { x += dx[i]; z += dz[i]; out[2 * i] = x * 0.05; out[2 * i + 1] = z * 0.05; }
    return out;
  };
  const at = points(n), turn = Float32Array.from(take(Uint8Array, n), t => t / 128 * Math.PI), kind = take(Uint8Array, n), number = take(Uint8Array, n);
  const cut = (pts, counts) => { let k = 0; return Array.from(counts, c => pts.subarray(2 * k, 2 * (k += c))); };
  const lp = points(linePts), lines = cut(lp, take(Uint16Array, nLines)), lineKind = take(Uint8Array, nLines);
  const ip = points(isleePts), isles = cut(ip, take(Uint16Array, nIsles)), about = o < buf.byteLength ? take(Uint8Array, 4 * nLines) : null;       // the City's: a colour and a height
  if (o !== buf.byteLength) throw new Error(`the furniture is ${buf.byteLength} bytes, its head says ${o}`);
  return { n, at, turn, kind, number, lines, lineKind, isles, about };
}
// The streets' furniture and what the City's own register has in its parks (pipeline/s38_green.py) as one: a bench of the
// older map gives way to the City's within a few metres.
export function withParks(a, b) {
  if (!b) return a;
  const sits = k => k === KIND.bench || k === KIND.seat, C = 5, key = (x, z) => Math.floor(x / C) * 65536 + Math.floor(z / C), there = new Map();
  for (let i = 0; i < b.n; i++) if (sits(b.kind[i])) { const k = key(b.at[2 * i], b.at[2 * i + 1]); (there.get(k) ?? there.set(k, []).get(k)).push(i); }
  const own = i => {
    const x = a.at[2 * i], z = a.at[2 * i + 1];
    for (const dx of [-C, 0, C]) for (const dz of [-C, 0, C]) for (const j of there.get(key(x + dx, z + dz)) ?? []) if (Math.hypot(b.at[2 * j] - x, b.at[2 * j + 1] - z) < 4) return true;
    return false;
  };
  const keep = []; for (let i = 0; i < a.n; i++) if (!sits(a.kind[i]) || !own(i)) keep.push(i);
  const join = (Type, k, w = 1) => { const out = new Type(w * (keep.length + b.n)); keep.forEach((i, j) => { for (let q = 0; q < w; q++) out[w * j + q] = a[k][w * i + q]; }); out.set(b[k], w * keep.length); return out; };
  const about = new Uint8Array(4 * (a.lines.length + b.lines.length)); if (a.about) about.set(a.about); if (b.about) about.set(b.about, 4 * a.lines.length);
  return { ...a, n: keep.length + b.n, at: join(Float32Array, 'at', 2), turn: join(Float32Array, 'turn'), kind: join(Uint8Array, 'kind'), number: join(Uint8Array, 'number'),
    lines: [...a.lines, ...b.lines], lineKind: Uint8Array.from([...a.lineKind, ...b.lineKind]), about };
}

// ---------- the models ----------
// A thing's own frame, metres: x the way it faces, z along it, y up. what: 0 paint, 1 wood, 2 zinc, 3 a lit poster,
// 4 glass, 5 a container in the colour of what it takes, 6 a lamp, 12 a kiosk's window full of papers.
const STEEL = [0.050, 0.055, 0.060], ZINC = [0.42, 0.44, 0.45], WOOD = [0.27, 0.135, 0.062], BLUE = [0.010, 0.085, 0.36], WHITE = [0.80, 0.81, 0.80], GREEN = [0.030, 0.075, 0.050],
  YELLOW = [0.86, 0.52, 0.015], IRON = [0.035, 0.037, 0.040], RED = [0.52, 0.030, 0.022], SKY = [0.02, 0.22, 0.52], LEAF = [0.07, 0.30, 0.06], ROPE = [0.30, 0.24, 0.16];
export function builder() {
  const pos = [], nor = [], col = [], what = [], uv = [];
  const quad = (p, n, c, w, t = [[0, 0], [1, 0], [1, 1], [0, 1]]) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); nor.push(...n); col.push(...c); what.push(w); uv.push(...t[k]); } };
  const box = ([x, y, z], [a, b, c], colour, w = 0, faces = 'xXyYzZ') => {
    const X = [x - a / 2, x + a / 2], Y = [y - b / 2, y + b / 2], Z = [z - c / 2, z + c / 2];
    if (faces.includes('X')) quad([[X[1], Y[0], Z[1]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]]], [1, 0, 0], colour, w);
    if (faces.includes('x')) quad([[X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]]], [-1, 0, 0], colour, w);
    if (faces.includes('Y')) quad([[X[0], Y[1], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]]], [0, 1, 0], colour, w);
    if (faces.includes('y')) quad([[X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[0], Y[0], Z[1]]], [0, -1, 0], colour, w);
    if (faces.includes('Z')) quad([[X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]]], [0, 0, 1], colour, w);
    if (faces.includes('z')) quad([[X[1], Y[0], Z[0]], [X[0], Y[0], Z[0]], [X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]]], [0, 0, -1], colour, w);
  };
  const tube = (x, z, y0, y1, r0, colour, w = 0, r1 = r0, seg = 8, cap = true) => {
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 2 * Math.PI, b = (k + 1) / seg * 2 * Math.PI, m = (a + b) / 2, P = (t, r, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
      quad([P(b, r0, y0), P(a, r0, y0), P(a, r1, y1), P(b, r1, y1)], [Math.cos(m), (r0 - r1) / Math.max(0.01, y1 - y0), Math.sin(m)], colour, w);
      if (cap) quad([P(a, r1, y1), P(a, 0, y1), P(b, 0, y1), P(b, r1, y1)], [0, 1, 0], colour, w);
    }
  };
  // What a lathe turns: rows of [radius, height] from the foot up, smooth but where a height comes twice.
  const turned = (x, y, z, rows, colour, w = 0, seg = 10, turn = 0) => {
    const slope = rows.map((r, i) => {
      const lean = (a, b) => { const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
      const hard = (a, b) => !a || !b || Math.abs(a[1] - b[1]) < 1e-6;
      const below = i ? lean(rows[i - 1], r) : null, above = i + 1 < rows.length ? lean(r, rows[i + 1]) : null, both = below && above && !hard(rows[i - 1], r) && !hard(r, rows[i + 1]) ? [below[0] + above[0], below[1] + above[1]] : null;
      return [both ?? below ?? above, both ?? above ?? below];             // the normal of the band under it, of the one over it
    });
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) {
      const [r0, y0] = rows[i], [r1, y1] = rows[i + 1], n0 = slope[i][1], n1 = slope[i + 1][0];
      const at = (t, r, h, n) => { const l = Math.hypot(...n) || 1; pos.push(x + r * Math.cos(t), y + h, z + r * Math.sin(t)); nor.push(Math.cos(t) * n[0] / l, n[1] / l, Math.sin(t) * n[0] / l); col.push(...colour); what.push(w); uv.push(0, 0); };
      const a = turn + k / seg * 2 * Math.PI, b = turn + (k + 1) / seg * 2 * Math.PI;
      at(b, r0, y0, n0); at(a, r0, y0, n0); at(a, r1, y1, n1); at(b, r0, y0, n0); at(a, r1, y1, n1); at(b, r1, y1, n1);
    }
  };
  const ball = (x, y, z, r, colour, w = 0, seg = 12, rings = 8, flat = 1) => turned(x, y, z, Array.from({ length: rings + 1 }, (_, i) => { const a = (i / rings - 0.5) * Math.PI; return [Math.max(1e-3, r * Math.cos(a)), r * flat * Math.sin(a)]; }), colour, w, seg);
  // A bar from one point to another, square or round.
  const bar = (p, q, r, colour, w = 0, seg = 6) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, u = d.map(v => v / l), e = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let a = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]]; const m = Math.hypot(...a); a = a.map(v => v / m);
    const b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
    for (let k = 0; k < seg; k++) {
      const s = k / seg * 2 * Math.PI, t = (k + 1) / seg * 2 * Math.PI, m_ = (s + t) / 2, off = v => a.map((c, i) => c * Math.cos(v) + b[i] * Math.sin(v)), P = (o, v) => o.map((c, i) => c + off(v)[i] * r);
      quad([P(p, s), P(p, t), P(q, t), P(q, s)], off(m_), colour, w);
    }
  };
  return { pos, nor, col, what, uv, quad, box, tube, turned, ball, bar };
}
function slats(b, L, back, y = 0.45) {
  for (const x of [-0.16, 0, 0.16]) b.box([x, y, 0], [0.13, 0.04, L], WOOD, 1);
  if (back) for (const [x, h] of [[-0.27, y + 0.22], [-0.31, y + 0.38]]) b.box([x, h, 0], [0.035, 0.12, L], WOOD, 1);
}
const MODELS = {
  shelter(b) {
    const L = 4.1, H = 2.36;
    for (const z of [-L / 2, 0, L / 2]) b.box([-0.62, H / 2, z], [0.07, H, 0.07], STEEL);
    b.box([0.42, H / 2, -L / 2], [0.07, H, 0.07], STEEL);
    for (const y of [0.28, H - 0.10]) b.box([-0.62, y, 0], [0.05, 0.05, L], STEEL);
    for (const y of [0.28, H - 0.10]) b.box([-0.10, y, -L / 2], [1.0, 0.05, 0.05], STEEL);
    b.box([-0.02, H + 0.05, 0], [1.62, 0.10, L + 0.42], STEEL);
    b.box([-0.02, H - 0.012, 0], [1.36, 0.02, L + 0.10], WHITE, 6, 'y');                         // the light under the roof
    b.box([-0.05, 1.26, L / 2], [1.24, 1.90, 0.15], STEEL);                                       // the poster's case, lit from within
    for (const s of [-1, 1]) b.quad(s > 0 ? [[-0.61, 0.38, L / 2 + 0.077], [0.51, 0.38, L / 2 + 0.077], [0.51, 2.14, L / 2 + 0.077], [-0.61, 2.14, L / 2 + 0.077]]
      : [[0.51, 0.38, L / 2 - 0.077], [-0.61, 0.38, L / 2 - 0.077], [-0.61, 2.14, L / 2 - 0.077], [0.51, 2.14, L / 2 - 0.077]], [0, 0, s], WHITE, 3);
    for (const z of [-0.5, 0.5]) b.box([-0.36, 0.22, z * 1.9 - 0.35], [0.34, 0.44, 0.05], STEEL);
    for (const x of [-0.48, -0.36, -0.24]) b.box([x, 0.455, -0.35], [0.10, 0.035, 2.5], WOOD, 1);
  },
  glass(b) {
    const L = 4.1, H = 2.36;
    for (const s of [-1, 1]) b.box([-0.62, 1.27, s * L / 4], [0.012, H - 0.44, L / 2 - 0.12], WHITE, 4, 'xX');
    b.box([-0.10, 1.27, -L / 2], [0.94, H - 0.44, 0.012], WHITE, 4, 'zZ');
  },
  tramSign(b, bus = false) {
    b.tube(0, 0, 0, 2.95, 0.030, ZINC, 2);
    b.box([0, 2.62, 0.32], [0.03, 0.62, 0.52], BLUE);
    for (const s of [-1, 1]) {
      b.box([s * 0.017, 2.66, 0.32], [0.004, 0.40, 0.40], WHITE);
      b.box([s * 0.020, 2.68, 0.32], [0.004, bus ? 0.17 : 0.22, bus ? 0.27 : 0.15], IRON);         // a bus from its side, a tram from its front
      b.box([s * 0.023, 2.71, 0.32], [0.003, 0.07, bus ? 0.22 : 0.11], WHITE);
    }
    b.box([0, 1.55, 0.04], [0.05, 0.62, 0.42], STEEL);
    for (const s of [-1, 1]) b.box([s * 0.026, 1.55, 0.04], [0.004, 0.54, 0.34], WHITE, 7);         // the timetable behind its pane
  },
  busSign(b) { MODELS.tramSign(b, true); },
  bench(b) {
    slats(b, 1.8, true);
    for (const z of [-0.68, 0.68]) { b.box([0.02, 0.215, z], [0.44, 0.05, 0.06], IRON); for (const x of [-0.18, 0.20]) b.box([x, 0.215, z], [0.05, 0.43, 0.06], IRON); b.box([-0.265, 0.62, z], [0.05, 0.50, 0.05], IRON); }
  },
  seat(b) { slats(b, 1.7, false); for (const z of [-0.6, 0.6]) b.box([0, 0.215, z], [0.40, 0.43, 0.10], [0.34, 0.33, 0.31]); },
  bin(b) { b.tube(0, 0, 0, 0.30, 0.035, STEEL); b.tube(0, 0, 0.28, 0.88, 0.17, GREEN, 0, 0.21, 10, false); b.tube(0, 0, 0.97, 1.03, 0.23, GREEN, 0, 0.12, 10); for (const a of [0, 1, 2]) b.tube(0.19 * Math.cos(a * 2.094), 0.19 * Math.sin(a * 2.094), 0.86, 0.98, 0.012, STEEL, 0, 0.012, 4, false); },
  bollard(b) { b.tube(0, 0, 0, 0.74, 0.050, IRON); b.tube(0, 0, 0.74, 0.82, 0.052, WHITE); b.tube(0, 0, 0.82, 0.92, 0.050, IRON, 0, 0.030); },
  cycles(b) { for (const x of [-0.38, 0.38]) b.tube(x, 0, 0, 0.78, 0.024, ZINC, 2, 0.024, 6, false); b.box([0, 0.80, 0], [0.80, 0.046, 0.046], ZINC, 2); },
  postBox(b) { b.tube(0, 0, 0, 0.85, 0.035, STEEL); b.box([0, 1.16, 0], [0.32, 0.62, 0.44], YELLOW); b.box([0.0, 1.49, 0], [0.24, 0.05, 0.44], YELLOW); b.box([0.163, 1.36, 0], [0.006, 0.035, 0.28], IRON); b.box([0.163, 1.14, 0], [0.004, 0.16, 0.24], WHITE); },
  recycling(b) {
    b.box([0, 0.66, 0], [0.98, 1.00, 1.24], WHITE, 5); b.box([-0.02, 1.24, 0], [0.90, 0.18, 1.28], WHITE, 5);
    for (const x of [-0.4, 0.4]) for (const z of [-0.5, 0.5]) b.box([x, 0.09, z], [0.18, 0.18, 0.06], IRON);
    b.box([0.495, 0.86, 0], [0.006, 0.26, 0.36], WHITE);
  },
  // What stands on a playground, each of the usual make: which make the City's register does not say.
  table(b) {
    for (const x of [-0.26, 0, 0.26]) b.box([x, 0.745, 0], [0.24, 0.045, 1.7], WOOD, 1);
    for (const z of [-0.6, 0.6]) { b.box([0, 0.36, z], [0.09, 0.72, 0.09], IRON); b.box([0, 0.04, z], [0.62, 0.05, 0.09], IRON); b.box([0, 0.70, z], [0.66, 0.05, 0.07], IRON); }
  },
  swing(b) {
    const H = 2.25, L = 1.75;
    b.bar([0, H, -L], [0, H, L], 0.05, SKY, 0, 8);
    for (const z of [-L, L]) for (const x of [-0.8, 0.8]) b.bar([x, -0.1, z * 1.08], [0, H, z], 0.045, YELLOW, 0, 8);
    for (const c of [-0.82, 0.82]) { for (const e of [-0.21, 0.21]) b.bar([0, H, c + e], [0, 0.47, c + e], 0.008, ZINC, 2, 3); b.box([0, 0.45, c], [0.19, 0.045, 0.46], IRON); }
  },
  spring(b) {
    b.tube(0, 0, 0, 0.36, 0.085, ZINC, 2, 0.085, 10, false); b.box([0, 0.40, 0], [0.62, 0.04, 0.24], YELLOW);
    for (const z of [-0.14, 0.14]) { b.box([0, 0.56, z], [0.82, 0.30, 0.025], RED); b.box([0.34, 0.76, z], [0.26, 0.26, 0.025], RED); b.box([0.47, 0.74, z], [0.14, 0.08, 0.026], YELLOW); }
    b.box([-0.08, 0.62, 0], [0.34, 0.03, 0.26], IRON); b.bar([0.2, 0.86, -0.24], [0.2, 0.86, 0.24], 0.016, IRON); b.box([0.34, 0.80, 0.156], [0.04, 0.04, 0.006], WHITE); b.box([0.34, 0.80, -0.156], [0.04, 0.04, 0.006], WHITE);
  },
  carousel(b) {
    b.turned(0, 0.08, 0, [[0.05, 0], [0.86, 0], [0.90, 0.03], [0.90, 0.07], [0.86, 0.09], [0.01, 0.09]], RED, 0, 24); b.tube(0, 0, 0, 0.86, 0.045, ZINC, 2);
    b.turned(0, 0.84, 0, [[0.01, 0], [0.26, 0], [0.28, 0.025], [0.26, 0.05], [0.01, 0.05]], YELLOW, 0, 16);
    for (let k = 0; k < 5; k++) { const a = k * 1.2566, c = Math.cos(a), s = Math.sin(a); b.bar([0.8 * c, 0.15, 0.8 * s], [0.8 * c, 0.72, 0.8 * s], 0.018, ZINC, 2); b.bar([0.8 * c, 0.72, 0.8 * s], [0.06 * c, 0.72, 0.06 * s], 0.018, ZINC, 2); b.box([0.52 * c, 0.42, 0.52 * s], [0.26, 0.035, 0.26], SKY); }
  },
  seesaw(b) {
    b.box([0, 0.26, 0], [0.16, 0.52, 0.22], IRON); b.bar([0, 0.36, -1.5], [0, 0.72, 1.5], 0.055, YELLOW, 0, 8);
    for (const e of [-1, 1]) { const y = 0.54 + e * 0.156; b.box([0, y + 0.07, e * 1.3], [0.26, 0.04, 0.36], RED); b.bar([-0.2, y + 0.34, e * 1.02], [0.2, y + 0.34, e * 1.02], 0.017, IRON); b.bar([0, y, e * 1.02], [0, y + 0.34, e * 1.02], 0.02, IRON); b.tube(0, e * 1.38, 0, 0.16, 0.15, IRON, 0, 0.15, 10); }
  },
  climber(b) {                                                  // a dome of bars
    const ring = (y, r, n, off) => Array.from({ length: n }, (_, k) => [r * Math.cos((k + off) / n * 6.2832), y, r * Math.sin((k + off) / n * 6.2832)]), rows = [ring(0, 1.45, 8, 0), ring(0.85, 1.3, 8, 0.5), ring(1.5, 0.78, 8, 0)], T = [RED, YELLOW, SKY];
    rows.forEach((row, j) => row.forEach((p, k) => { if (j) b.bar(p, row[(k + 1) % 8], 0.02, T[j], 0, 5); if (j < 2) for (const q of [rows[j + 1][k], rows[j + 1][(k + (j ? 1 : 7)) % 8]]) b.bar(p, q, 0.02, T[j], 0, 5); }));
    for (const p of rows[2]) b.bar(p, [0, 1.68, 0], 0.02, SKY, 0, 5);
  },
  slide(b) {
    const H = 1.45;
    for (const x of [-0.24, 0.24]) { b.bar([x, 0, -1.75], [x, H + 0.55, -1.05], 0.022, ZINC, 2); b.bar([x, H + 0.5, -1.05], [x, H + 0.2, -0.4], 0.018, ZINC, 2); b.bar([x, 0, -0.45], [x, H, -0.45], 0.03, ZINC, 2); }
    for (let k = 1; k < 6; k++) b.bar([-0.24, H * k / 6, -1.75 + 0.5 * k / 6], [0.24, H * k / 6, -1.75 + 0.5 * k / 6], 0.017, ZINC, 2);
    b.box([0, H, -0.8], [0.52, 0.05, 0.8], RED);
    const at = [[-0.4, H + 0.02], [0.2, 1.02], [0.9, 0.52], [1.5, 0.26], [1.95, 0.24]];
    for (let k = 0; k + 1 < at.length; k++) {
      const [z0, y0] = at[k], [z1, y1] = at[k + 1], l = Math.hypot(z1 - z0, y1 - y0);
      b.quad([[-0.24, y0, z0], [-0.24, y1, z1], [0.24, y1, z1], [0.24, y0, z0]], [0, (z1 - z0) / l, (y0 - y1) / l], ZINC, 2);
      for (const e of [-1, 1]) b.quad([[e * 0.25, y0 - 0.03, z0], [e * 0.25, y1 - 0.03, z1], [e * 0.25, y1 + 0.17, z1], [e * 0.25, y0 + 0.17, z0]], [e, 0, 0], RED);
    }
    for (const x of [-0.2, 0.2]) b.bar([x, 0, 1.5], [x, 0.26, 1.5], 0.025, ZINC, 2);
  },
  fitness(b) {                                                  // two swinging footplates under a bar to hold on to
    b.tube(0, 0, 0, 1.45, 0.055, LEAF); b.bar([0, 1.4, -0.75], [0, 1.4, 0.75], 0.04, LEAF, 0, 8); b.bar([0.16, 1.25, -0.42], [0.16, 1.25, 0.42], 0.018, YELLOW);
    for (const z of [-0.5, 0.5]) { b.bar([0, 1.4, z], [z * 0.3, 0.24, z], 0.026, YELLOW); b.box([z * 0.3, 0.22, z], [0.34, 0.035, 0.17], IRON); }
    b.box([-0.02, 1.62, 0], [0.03, 0.34, 0.26], LEAF); b.box([0.0, 1.62, 0], [0.004, 0.28, 0.21], WHITE, 7);
  },
  tower(b) {                                                    // a roofed deck, a slide off one side, a ladder and a net off the others
    const H = 1.2, R = 0.62;
    for (const x of [-R, R]) for (const z of [-R, R]) b.box([x, 1.2, z], [0.10, 2.4, 0.10], WOOD, 1);
    b.box([0, H, 0], [1.3, 0.06, 1.3], WOOD, 1);
    for (const x of [-1, 1]) b.box([x * R, H + 0.42, 0], [0.03, 0.62, 1.14], x < 0 ? SKY : YELLOW);
    for (const e of [-1, 1]) { const l = Math.hypot(0.9, 0.62); b.quad([[e * 0.86, 2.28, -0.86], [e * 0.86, 2.28, 0.86], [0, 2.92, 0.86], [0, 2.92, -0.86]], [e * 0.62 / l, 0.9 / l, 0], RED); }
    for (const z of [-0.8, 0.8]) b.quad([[-0.8, 2.3, z], [0.8, 2.3, z], [0, 2.88, z], [0, 2.88, z]], [0, 0, Math.sign(z)], YELLOW);
    const at = [[R, H + 0.02], [1.3, 0.72], [2.0, 0.34], [2.6, 0.26]];
    for (let k = 0; k + 1 < at.length; k++) {
      const [z0, y0] = at[k], [z1, y1] = at[k + 1], l = Math.hypot(z1 - z0, y1 - y0);
      b.quad([[-0.25, y0, z0], [-0.25, y1, z1], [0.25, y1, z1], [0.25, y0, z0]], [0, (z1 - z0) / l, (y0 - y1) / l], ZINC, 2);
      for (const e of [-1, 1]) b.quad([[e * 0.26, y0 - 0.03, z0], [e * 0.26, y1 - 0.03, z1], [e * 0.26, y1 + 0.17, z1], [e * 0.26, y0 + 0.17, z0]], [e, 0, 0], RED);
    }
    for (const x of [-0.3, 0.3]) b.bar([x, 0, -1.45], [x, H + 0.7, -R], 0.025, ZINC, 2);
    for (let k = 1; k < 5; k++) b.bar([-0.3, H * k / 5, -1.45 + 0.37 * k / 5 * 1.4], [0.3, H * k / 5, -1.45 + 0.37 * k / 5 * 1.4], 0.02, ZINC, 2);
    for (let k = -2; k <= 2; k++) b.bar([-1.7, 0, k * 0.26], [-R, H, k * 0.26], 0.012, ROPE, 0, 3);
    for (let k = 1; k < 5; k++) { const t = k / 5; b.bar([-1.7 + (1.7 - R) * t, H * t, -0.52], [-1.7 + (1.7 - R) * t, H * t, 0.52], 0.012, ROPE, 0, 3); }
  },
  sandbox(b) { for (const e of [-1, 1]) { b.box([e * 1.3, 0.13, 0], [0.16, 0.30, 2.76], WOOD, 1); b.box([0, 0.13, e * 1.3], [2.44, 0.30, 0.16], WOOD, 1); } b.box([0, 0.08, 0], [2.46, 0.16, 2.46], [0.56, 0.45, 0.28]); },
  hoop(b) {
    b.tube(0, 0, 0, 2.9, 0.06, ZINC, 2); b.bar([0, 2.85, 0], [0.95, 3.35, 0], 0.05, ZINC, 2, 8); b.bar([0, 2.4, 0], [0.95, 3.05, 0], 0.03, ZINC, 2);
    b.box([1.0, 3.43, 0], [0.04, 1.05, 1.8], WHITE); for (const [y, z, h, w] of [[3.22, 0, 0.05, 0.59], [3.66, 0, 0.05, 0.59], [3.44, 0.27, 0.45, 0.05], [3.44, -0.27, 0.45, 0.05]]) b.box([1.022, y, z], [0.004, h, w], RED);
    const P = k => [1.25 + 0.225 * Math.cos(k / 12 * 6.2832), 3.05, 0.225 * Math.sin(k / 12 * 6.2832)]; for (let k = 0; k < 12; k++) { b.bar(P(k), P(k + 1), 0.010, RED, 0, 4); const q = P(k), r = P(k + 1.5); b.bar(q, [1.25 + (r[0] - 1.25) * 0.55, 2.62, r[2] * 0.55], 0.004, WHITE, 0, 3); }
  },
  playhouse(b) {
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) b.box([x, 0.65, z], [0.09, 1.3, 0.09], WOOD, 1);
    b.box([0, 0.14, 0], [1.3, 0.06, 1.3], WOOD, 1); b.box([-0.62, 0.72, 0], [0.04, 1.1, 1.2], WOOD, 1);
    for (const z of [-1, 1]) { b.box([0, 0.42, z * 0.62], [1.2, 0.5, 0.04], z < 0 ? SKY : YELLOW); b.quad([[-0.66, 1.28, z * 0.64], [0.66, 1.28, z * 0.64], [0, 1.82, z * 0.64], [0, 1.82, z * 0.64]], [0, 0, z], WOOD, 1); }
    for (const e of [-1, 1]) { const l = Math.hypot(0.8, 0.62); b.quad([[e * 0.8, 1.2, -0.76], [e * 0.8, 1.2, 0.76], [0, 1.86, 0.76], [0, 1.86, -0.76]], [e * 0.62 / l, 0.8 / l, 0], RED); }
  },
  hurdle(b) { for (const z of [-0.7, 0.7]) { b.box([0, 0.45, z], [0.06, 0.9, 0.06], YELLOW); b.box([0, 0.03, z], [0.5, 0.05, 0.07], YELLOW); } for (const y of [0.35, 0.62]) b.bar([0, y, -0.7], [0, y, 0.7], 0.025, y < 0.5 ? RED : WHITE, 0, 8); },
};

// The main square's two kiosks have a flat roof on posts before their window, six metres by four, as the photograph of 2022
// has it: x, z of the kiosk.
const PORCHES = [[-32.0, 26.2], [3.6, 35.1]];
// A kiosk as long and deep as the map has it, its window to the way it faces (turn), on the lowest ground under it.
export function kioskInto(b, [x, z], turn, number, ground) {
  const [L, W] = kioskSize(number), c = Math.cos(turn), s = Math.sin(turn), own = builder(), H = 2.62;
  const at = (u, v) => [x + u * c - v * s, z + u * s + v * c], g = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ground(...at(i * W / 2, j * L / 2))));
  const hue = Math.abs(Math.sin(x * 12.9898 + z * 78.233)), SKIN = [0.36, 0.37, 0.37], SIGN = hue < 0.4 ? BLUE : hue < 0.7 ? [0.42, 0.022, 0.026] : [0.020, 0.150, 0.075];
  own.box([0, 0, 0], [W - 0.10, 0.30, L - 0.10], STEEL, 0, 'xXzZ');
  own.box([0, H / 2 + 0.07, 0], [W, H - 0.14, L], SKIN, 0, 'xzZ');
  const f = W / 2, wide = L - 0.44, y0 = 0.98, y1 = 2.10;                    // the front: a wall round one long window, a counter before it
  own.box([f - 0.04, (0.14 + y0) / 2, 0], [0.08, y0 - 0.14, L], SKIN, 0, 'X'); own.box([f - 0.04, (y1 + H) / 2, 0], [0.08, H - y1, L], SKIN, 0, 'X');
  for (const e of [-1, 1]) { own.box([f - 0.04, (y0 + y1) / 2, e * (L / 2 - 0.11)], [0.08, y1 - y0, 0.22], SKIN, 0, 'XzZ'); }
  own.quad([[f - 0.07, y0, wide / 2], [f - 0.07, y0, -wide / 2], [f - 0.07, y1, -wide / 2], [f - 0.07, y1, wide / 2]], [1, 0, 0], WHITE, 12, [[0, 0], [wide, 0], [wide, y1 - y0], [0, y1 - y0]]);
  for (let k = 0, n = Math.max(1, Math.round(wide / 1.1)); k <= n; k++) own.box([f - 0.03, (y0 + y1) / 2, -wide / 2 + wide * k / n], [0.06, y1 - y0, 0.05], STEEL);
  own.box([f + 0.12, y0 - 0.03, 0], [0.34, 0.05, wide], ZINC, 2);
  own.box([f + 0.24, 2.34, 0], [0.50, 0.30, L + 0.04], SIGN); own.box([f + 0.24, 2.185, 0], [0.42, 0.01, L - 0.2], WHITE, 6, 'y');
  own.box([0.05, H + 0.05, 0], [W + 0.36, 0.12, L + 0.26], STEEL);
  own.box([-W * 0.18, H + 0.24, L * 0.2], [0.62, 0.30, 0.9], ZINC, 2, 'xXYzZ');                    // what cools it
  for (const e of [-1, 1]) own.quad(e > 0 ? [[-0.42, 0.62, L / 2 + 0.006], [0.42, 0.62, L / 2 + 0.006], [0.42, 1.86, L / 2 + 0.006], [-0.42, 1.86, L / 2 + 0.006]]
    : [[0.42, 0.62, -L / 2 - 0.006], [-0.42, 0.62, -L / 2 - 0.006], [-0.42, 1.86, -L / 2 - 0.006], [0.42, 1.86, -L / 2 - 0.006]], [0, 0, e], WHITE, 3);
  if (PORCHES.some(([px, pz]) => Math.hypot(px - x, pz - z) < 2)) {
    const m = f + 1.9, slab = [0.30, 0.32, 0.335];
    own.box([m, 2.91, 0], [4.3, 0.18, 6.1], slab); own.box([m, 2.812, 0], [3.9, 0.016, 5.7], WHITE, 0, 'y');
    for (const u of [-0.9, 0.9]) own.box([m + u, 2.80, 0], [0.16, 0.012, 4.8], WHITE, 6, 'y');
    // TISAK, on the sign and on the edge of the porch.
    for (const [front, base, high] of [[f + 0.497, 2.25, 0.18], [m + 2.156, 2.84, 0.14]]) [...'TISAK'].forEach((q, i) => { for (const stroke of LETTERS[q].split('|')) { const pts = stroke.split(' ').map(v => v.split(',').map(Number)), k = high / 6, on = ([a, y], d) => [front, base + y * k + d[1], -((i - 2.4) * 5.6 + a) * k * 0.9 + d[0]];
      for (let j = 0; j + 1 < pts.length; j++) { const [g0, g1] = [pts[j], pts[j + 1]], l = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]), e = 0.55 * k, d = [-(g1[0] - g0[0]) / l * e, (g1[1] - g0[1]) / l * e], n = [-d[1], d[0]], sum = (s1, s2) => [d[0] * s1 + n[0] * s2, d[1] * s1 + n[1] * s2]; own.quad([on(g0, sum(-1, -1)), on(g1, sum(1, -1)), on(g1, sum(1, 1)), on(g0, sum(-1, 1))], [1, 0, 0], WHITE); } } });
    for (const [u, v] of [[-1.55, -2.8], [-1.55, 2.8], [1.95, -2.8], [1.95, 2.8]]) own.tube(m + u, v, 0, 2.82, 0.055, ZINC, 2, 0.055, 10, false);
  }
  for (let i = 0; i < own.pos.length; i += 3) {
    const [px, pz] = at(own.pos[i], own.pos[i + 2]), nx = own.nor[i], nz = own.nor[i + 2];
    b.pos.push(px, g + own.pos[i + 1], pz); b.nor.push(nx * c - nz * s, own.nor[i + 1], nx * s + nz * c);
  }
  b.col.push(...own.col); b.what.push(...own.what); b.uv.push(...own.uv);
}

// Which of a kind stand near: the nearest first, no more than `most`.
export function nearestOf(list, at, x, z, most, near = NEAR) {
  const out = [];
  for (const i of list) { const d = Math.hypot(at[2 * i] - x, at[2 * i + 1] - z); if (d < near) out.push([d, i]); }
  return out.sort((a, b) => a[0] - b[0]).slice(0, most).map(([, i]) => i);
}

// ---------- what runs along the ground: hedges, fences, platforms ----------
const HEDGE = [[-0.30, 0], [-0.36, 0.55], [-0.27, 0.98], [0, 1.08], [0.27, 0.98], [0.36, 0.55], [0.30, 0]];
// Points of a line no more than `step` apart, [x, z, metres along].
export function alongLine(p, step, closed = false) {
  const out = [], n = p.length / 2;
  let s = 0;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const q = (k + 1) % n, dx = p[2 * q] - p[2 * k], dz = p[2 * q + 1] - p[2 * k + 1], l = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(l / step));
    for (let i = 0; i < m; i++) out.push([p[2 * k] + dx * i / m, p[2 * k + 1] + dz * i / m, s + l * i / m]);
    s += l;
  }
  if (!closed) out.push([p[2 * n - 2], p[2 * n - 1], s]);
  return out;
}
const inRing = (p, x, z) => {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < p[i] + (z - p[i + 1]) / (p[j + 1] - p[i + 1]) * (p[j] - p[i])) inside = !inside;
  return inside;
};
// One ring moved `d` metres inwards at every corner, for a kerb's inner edge.
export function insetRing(p, d) {
  const n = p.length / 2, out = new Float32Array(p.length);
  let area = 0;
  for (let k = 0; k < n; k++) { const q = (k + 1) % n; area += p[2 * k] * p[2 * q + 1] - p[2 * q] * p[2 * k + 1]; }
  const s = Math.sign(area) || 1;
  for (let k = 0; k < n; k++) {
    const a = (k + n - 1) % n, b = (k + 1) % n, unit = (i, j) => { const x = p[2 * j] - p[2 * i], z = p[2 * j + 1] - p[2 * i + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    const [ux, uz] = unit(a, k), [vx, vz] = unit(k, b), nx = -(uz + vz) * s, nz = (ux + vx) * s, l2 = nx * nx + nz * nz, m = l2 > 0.2 ? 2 / l2 : 1;
    out[2 * k] = p[2 * k] + nx * d * m; out[2 * k + 1] = p[2 * k + 1] + nz * d * m;
  }
  return out;
}
// A platform is laid level across and to one easy curve along, where the ground under it has its small steps: the best fit
// of 1, u, u², v to the ground at its edge, u along its longest way and v across. Returns (x, z) => height.
export function levelled(ring, ground) {
  const p = alongLine(ring, 4, true);
  let cx = 0, cz = 0, xx = 0, zz = 0, xz = 0;
  for (const [x, z] of p) { cx += x / p.length; cz += z / p.length; }
  for (const [x, z] of p) { xx += (x - cx) ** 2; zz += (z - cz) ** 2; xz += (x - cx) * (z - cz); }
  const a = 0.5 * Math.atan2(2 * xz, xx - zz), c = Math.cos(a), s = Math.sin(a), size = Math.sqrt((xx + zz) / p.length) || 1;
  const row = (x, z) => { const u = ((x - cx) * c + (z - cz) * s) / size, v = ((z - cz) * c - (x - cx) * s) / size; return [1, u, u * u, v]; };
  const A = Array.from({ length: 4 }, (_, i) => Array.from({ length: 5 }, (_, j) => (i === j ? 1e-4 : 0)));
  for (const [x, z] of p) { const r = [...row(x, z), ground(x, z)]; for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) A[i][j] += r[i] * r[j]; }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 5; j++) A[k][j] -= f * A[i][j]; }
  const k = A.map((r, i) => r[4] / r[i]);
  return (x, z) => { const r = row(x, z); return r[0] * k[0] + r[1] * k[1] + r[2] * k[2] + r[3] * k[3]; };
}
function isleInto(b, ring, flat, triangulate) {
  const pts = alongLine(ring, 4, true), outer = new Float32Array(pts.flatMap(q => [q[0], q[1]])), inner = insetRing(outer, 0.28), n = pts.length;
  let area = 0;
  for (let k = 0; k < n; k++) { const q = (k + 1) % n; area += outer[2 * k] * outer[2 * q + 1] - outer[2 * q] * outer[2 * k + 1]; }
  const y = (x, z) => flat(x, z) + RAISED, S = [0.47, 0.44, 0.40], P = [0.33, 0.305, 0.275];
  for (let i = 0; i < n; i++) {
    const [k, q] = area > 0 ? [i, (i + 1) % n] : [(i + 1) % n, i];
    const [ax, az, bx, bz] = [outer[2 * k], outer[2 * k + 1], outer[2 * q], outer[2 * q + 1]], l = Math.hypot(bx - ax, bz - az) || 1, no = [(bz - az) / l, 0, -(bx - ax) / l];
    b.quad([[bx, y(bx, bz) - RAISED - 0.4, bz], [ax, y(ax, az) - RAISED - 0.4, az], [ax, y(ax, az), az], [bx, y(bx, bz), bz]], no, S, 8, [[l, 0], [0, 0], [0, 1], [l, 1]]);
    const [cx, cz, dx, dz] = [inner[2 * k], inner[2 * k + 1], inner[2 * q], inner[2 * q + 1]];
    b.quad([[ax, y(ax, az), az], [cx, y(cx, cz), cz], [dx, y(dx, dz), dz], [bx, y(bx, bz), bz]], [0, 1, 0], S, 8);
  }
  for (const t of triangulate(inner)) {
    const v = t.map(i => [inner[2 * i], y(inner[2 * i], inner[2 * i + 1]), inner[2 * i + 1]]), up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]);
    for (const q of up > 0 ? v : [v[0], v[2], v[1]]) { b.pos.push(...q); b.nor.push(0, 1, 0); b.col.push(...P); b.what.push(9); b.uv.push(0, 0); }
  }
}
function hedgeInto(b, line, ground) {
  const p = alongLine(line, 2.5), at = p.map(([x, z], k) => {
    const [ax, az] = p[Math.max(0, k - 1)], [bx, bz] = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(bx - ax, bz - az) || 1, g = ground(x, z), nx = -(bz - az) / l, nz = (bx - ax) / l;
    return { ring: HEDGE.map(([o, h]) => [x + nx * o, g + h - (h ? 0 : 0.2), z + nz * o]), nx, nz };
  });
  for (let k = 0; k + 1 < at.length; k++) for (let j = 0; j + 1 < HEDGE.length; j++) {
    const [o0, h0] = HEDGE[j], [o1, h1] = HEDGE[j + 1], l = Math.hypot(o1 - o0, h1 - h0), out = -(h1 - h0) / l, up = (o1 - o0) / l;
    b.quad([at[k].ring[j], at[k + 1].ring[j], at[k + 1].ring[j + 1], at[k].ring[j + 1]], [at[k].nx * out, up, at[k].nz * out], GREEN, 10);
  }
  for (const e of [at[0], at[at.length - 1]]) for (let j = 1; j + 2 < HEDGE.length; j++) b.quad([e.ring[0], e.ring[j], e.ring[j + 1], e.ring[j + 1]], [e.nz, 0, -e.nx], GREEN, 10);
}
export const ringArea = r => { let a = 0; for (let k = 0, n = r.length; k < n; k += 2) a += r[k] * r[(k + 3) % n] - r[(k + 2) % n] * r[k + 1]; return a / 2; };
// Whether triangles fill the ring they were made of, no more and no less.
export const covers = (r, tris) => Math.abs(tris.reduce((s, t) => s + Math.abs(ringArea(t.flatMap(i => [r[2 * i], r[2 * i + 1]]))), 0) - Math.abs(ringArea(r))) <= 0.03 * Math.abs(ringArea(r));
// A bed of shrubs or flowers: its edge, a shoulder and a top, as high as its species grows; and a playground's floor, a hand's
// breadth of kerb round a sheet of one colour. ring: against the clock seen from above, as the register's are packed.
function bedInto(b, ring, ground, triangulate, kind, tone, high) {
  const n = ring.length / 2, flat = kind === LINE.floor;
  let area = 0, round = 0;
  for (let k = 0; k < n; k++) { const q = (k + 1) % n; area += ring[2 * k] * ring[2 * q + 1] - ring[2 * q] * ring[2 * k + 1]; round += Math.hypot(ring[2 * q] - ring[2 * k], ring[2 * q + 1] - ring[2 * k + 1]); }
  const deep = Math.abs(area) / Math.max(round, 0.1), what = flat ? 9 : kind === LINE.flowers ? 18 : 17, H = flat ? 0.07 : high;           // half the area by the edge: how far in the middle is
  const rows = flat ? [[0, -0.25], [0, H], [Math.min(0.06, 0.2 * deep), H]] : [[Math.min(0.05, 0.1 * deep), -0.2], [0, 0.45 * H], [Math.min(0.12, 0.25 * deep), 0.85 * H], [Math.min(0.35, 0.6 * deep), H]];
  const rings = rows.map(([d]) => (d ? insetRing(ring, d) : ring)), top = rows.length - 1;
  // A border half a metre wide round an island may cross itself on the way inwards, and its triangles would close over the
  // island: such a one keeps upright sides.
  let tris = triangulate(rings[top]);
  if (!covers(rings[top], tris) || Math.abs(ringArea(rings[top])) > Math.abs(area / 2)) { rings.fill(ring); tris = triangulate(ring); if (!covers(ring, tris)) tris = []; }
  const g = Array.from({ length: n }, (_, k) => ground(ring[2 * k], ring[2 * k + 1])), low = flat ? levelled(ring, ground) : null;
  const P = (j, k) => [rings[j][2 * k], (low ? low(rings[j][2 * k], rings[j][2 * k + 1]) : g[k]) + rows[j][1], rings[j][2 * k + 1]];
  for (let k = 0; k < n; k++) {
    const [p, q] = area > 0 ? [(k + 1) % n, k] : [k, (k + 1) % n], dx = ring[2 * q] - ring[2 * p], dz = ring[2 * q + 1] - ring[2 * p + 1], l = Math.hypot(dx, dz) || 1;
    for (let j = 0; j + 1 < rows.length; j++) {
      const inwards = rows[j + 1][0] - rows[j][0], up = rows[j + 1][1] - rows[j][1], m = Math.hypot(inwards, up) || 1, s = up / m;
      b.quad([P(j, p), P(j, q), P(j + 1, q), P(j + 1, p)], [-dz / l * s, Math.max(0, inwards / m), dx / l * s], tone, flat ? 8 : what);
    }
  }
  for (const t of tris) {
    const v = t.map(k => P(top, k)), up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]);
    for (const q of up > 0 ? v : [v[0], v[2], v[1]]) { b.pos.push(...q); b.nor.push(0, 1, 0); b.col.push(...tone); b.what.push(what); b.uv.push(0, 0); }
  }
}
// A racecourse's rail: a white tube on posts that lean out from under it, a post every 2.7 m as the City's photograph shows.
function railInto(b, line, ground, high = 1.1) {
  let last = null, next = 0, s = 0;
  const up = (x, z) => { const p = [x, ground(x, z) + high, z]; if (last) b.bar(last, p, 0.045, WHITE, 0, 6); last = p; };
  for (let k = 0; k + 3 < line.length; k += 2) {
    const [x0, z0, x1, z1] = line.slice(k, k + 4), l = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / l, uz = (z1 - z0) / l;
    if (!k) up(x0, z0);
    for (; next < s + l; next += 2.7) {
      const t = next - s, x = x0 + ux * t, z = z0 + uz * t, g = ground(x, z);
      if (next) up(x, z);
      b.bar([x - uz * 0.32, g - 0.1, z + ux * 0.32], [x - uz * 0.32, g + 0.72, z + ux * 0.32], 0.035, WHITE, 0, 5); b.bar([x - uz * 0.32, g + 0.70, z + ux * 0.32], [x, g + high, z], 0.03, WHITE, 0, 5);
    }
    s += l;
    up(x1, z1);
  }
}
function fenceInto(b, line, ground) {
  const p = alongLine(line, 3);
  for (let k = 0; k + 1 < p.length; k++) {
    const [ax, az, s] = p[k], [bx, bz, t] = p[k + 1], l = Math.hypot(bx - ax, bz - az);
    if (l < 0.02) continue;
    const g = ground(ax, az), h = ground(bx, bz), H = 1.35;
    b.quad([[ax, g, az], [bx, h, bz], [bx, h + H, bz], [ax, g + H, az]], [-(bz - az) / l, 0, (bx - ax) / l], IRON, 11, [[s, 0], [t, 0], [t, H], [s, H]]);
  }
}

const VERT = /* glsl */`
  in vec4 aCol;
  #ifdef MANY
  in vec2 aHow;
  #endif
  out vec3 vN, vW, vC;
  out vec2 vUv, vHow;
  flat out float vWhat;
  void main() {
    #ifdef MANY
      vec4 w = instanceMatrix * vec4(position, 1.0);
      vN = mat3(instanceMatrix) * normal; vHow = aHow;
    #else
      vec4 w = vec4(position, 1.0);
      vN = normal; vHow = vec2(0.0);
    #endif
    vW = w.xyz; vC = aCol.rgb; vWhat = floor(aCol.a * 255.0 + 0.5); vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vC;
  in vec2 vUv, vHow;
  flat in float vWhat;
  out vec4 o;
  #define gl_FragColor o
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  // How much of a pixel, w wide at x, lies in bars b wide every p metres.
  float bars(float x, float p, float b, float w) {
    float a = (x - 0.5 * w) / p, c = (x + 0.5 * w) / p, f = b / p;
    return clamp(((floor(c) - floor(a)) * f + min(fract(c), f) - min(fract(a), f)) / max(w / p, 1e-5), 0.0, 1.0);
  }
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition, c = vC;
    float d = length(eye), a = 1.0, glow = 0.0, sheen = 0.02, ao = 0.92, sun = 1.0;
    vec3 dir = eye / max(d, 1e-3);
    // Seen from behind; a turned shape's own edge only bends round.
    float away = dot(n, dir);
    if (away > 0.35) n = -n; else if (away > 0.0) n = normalize(n - dir * away);
    #ifdef CLEAR
    if (vWhat < 5.0) {                                            // a pane: the sky in it, more at a slant, and dust
      a = 0.10 + 0.75 * pow(1.0 - abs(dot(n, dir)), 4.0) + 0.05 * n2(vW.xy * 3.0 + vW.z);
      vec3 r = reflect(dir, n);
      o = vec4(aerial(mix(ambient(n) * 0.30, skyLin(vec3(r.x, abs(r.y), r.z)), 0.65), eye), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    {                                                             // a fence: uprights, two rails and a post every 2.5 m
      vec2 w = fwidth(vUv);
      float up = bars(vUv.x, 0.115, 0.016, w.x), post = bars(vUv.x + 0.03, 2.5, 0.06, w.x), rail = max(bars(vUv.y - 0.16, 1.05, 0.04, w.y), 0.0);
      a = clamp(max(max(up * step(vUv.y, 1.25), post), rail), 0.0, 1.0);
      if (a < 0.02) discard;
    }
    #endif
    if (vWhat > 0.5 && vWhat < 1.5) {                             // wood: grain along it, the varnish gone in places
      float g = n2(vec2(dot(vW.xz, vec2(3.0)), vW.y * 60.0 + dot(vW.xz, vec2(41.0, -37.0))));
      c = mix(c, vec3(0.20, 0.175, 0.15), 0.35 * vHow.y) * (0.78 + 0.44 * g);
    } else if (vWhat < 2.5 && vWhat > 1.5) sheen = 0.10;
    else if (vWhat < 3.5 && vWhat > 2.5) {                        // a poster: a field of colour, a shape and some lines of type
      vec3 A = 0.5 + 0.45 * cos(6.283 * (vHow.y * 3.7 + vec3(0.0, 0.33, 0.67))), B = 0.5 + 0.45 * cos(6.283 * (vHow.y * 7.1 + 0.4 + vec3(0.0, 0.25, 0.6)));
      vec2 p = vUv - vec2(0.5 + 0.12 * sin(vHow.y * 40.0), 0.60);
      c = mix(A * A, B * B * 0.8, smoothstep(0.012, 0.0, length(p * vec2(0.64, 1.0)) - 0.20 - 0.06 * sin(atan(p.y, p.x) * floor(2.0 + 4.0 * vHow.y))));
      float line = step(fract(vUv.y * 22.0), 0.55) * step(0.10, vUv.x) * step(vUv.x, 0.45 + 0.45 * h2(vec2(floor(vUv.y * 22.0), vHow.y))) * step(0.06, vUv.y) * step(vUv.y, 0.24);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.35) * 0.85;
      c = mix(c, vec3(0.92), line);
      glow = 0.10 + 1.0 * uNight; sheen = 0.05;
    } else if (vWhat > 4.5 && vWhat < 5.5) c = vHow.x < 0.5 ? vec3(0.012, 0.10, 0.36) : vHow.x < 1.5 ? vec3(0.80, 0.52, 0.02) : vec3(0.02, 0.20, 0.07);
    else if (vWhat > 5.5 && vWhat < 6.5) glow = 0.9 * uNight;
    else if (vWhat > 6.5 && vWhat < 7.5) c *= 1.0 - 0.75 * step(0.35, fract(vUv.y * 26.0)) * step(0.4, h2(floor(vUv * vec2(18.0, 26.0)))) * step(0.08, vUv.x) * step(vUv.x, 0.92) * (1.0 - smoothstep(4.0, 12.0, d));
    else if (vWhat > 7.5 && vWhat < 8.5) {                        // the kerb's stone, a joint every metre
      float seam = min(abs(fract(vUv.x) - 0.5), 1.0);
      c *= 0.82 + 0.30 * n2(vW.xz * 23.0) * (1.0 - smoothstep(8.0, 30.0, d));
      if (n.y < 0.5) c *= (1.0 - 0.4 * smoothstep(0.49, 0.497, seam) * (1.0 - smoothstep(6.0, 20.0, d))) * (0.62 + 0.38 * smoothstep(0.4, 1.0, vUv.y));
    } else if (vWhat > 8.5 && vWhat < 9.5) {                      // its paving: concrete flags 40 cm a side
      float f = 1.0 - smoothstep(10.0, 34.0, d);
      vec2 q = vW.xz / 0.4, i = floor(q), e = abs(fract(q) - 0.5);
      c *= 0.86 + 0.20 * h2(i) * f + 0.14 * n2(vW.xz * 0.9);
      c *= 1.0 - 0.45 * smoothstep(0.475, 0.49, max(e.x, e.y)) * f;
      c *= 1.0 - 0.35 * uWet; sheen = 0.03 + 0.25 * uWet;
    } else if (vWhat > 9.5 && vWhat < 10.5) {                     // clipped leaves
      float f = 1.0 - smoothstep(15.0, 60.0, d), k = n2(vW.xz * 21.0 + vW.y * 17.0), big = n2(vW.xz * 1.3 + vW.y);
      n = normalize(n + (vec3(h2(floor(vW.xy * 34.0)), h2(floor(vW.yz * 34.0) + 7.0), h2(floor(vW.zx * 34.0) + 3.0)) - 0.5) * 1.1 * f);
      c = mix(vec3(0.030, 0.056, 0.018), vec3(0.075, 0.115, 0.034), k * 0.7 + big * 0.3);
      ao = 0.42 + 0.5 * k; sheen = 0.0;
    } else if (vWhat > 12.5 && vWhat < 13.5) {                    // a globe of milk glass, or a lantern's pane
      c = mix(vec3(0.72, 0.715, 0.69), vec3(1.0, 0.74, 0.42), uNight); glow = 2.4 * uNight; sheen = 0.10; ao = 1.0;
    } else if (vWhat > 13.5 && vWhat < 14.5) {                    // a hanging basket: leaves, and geraniums over them
      float leaf = h2(floor(vW.xz * 26.0) + floor(vW.y * 26.0) * 7.0), f = 1.0 - smoothstep(12.0, 60.0, d);
      n = normalize(n + (vec3(leaf, h2(floor(vW.yz * 26.0)), h2(floor(vW.zx * 26.0) + 5.0)) - 0.5) * 1.2 * f);
      c = mix(vec3(0.045, 0.085, 0.022), vec3(0.34, 0.018, 0.020), smoothstep(0.42, 0.52, mix(0.52, n2(vec2(vW.x + vW.z, vW.y) * 13.0), f)));
      c *= 0.6 + 0.7 * mix(0.5, leaf, f); ao = 0.75; sheen = 0.0;
    } else if (vWhat > 18.5) {                                    // a deck: boards 14 cm wide laid across vUv.x, each with its own years
      float w = fwidth(vUv.x) / 0.14, i = floor(vUv.x / 0.14), f = 1.0 - smoothstep(0.18, 0.45, w);
      c *= mix(0.86, (0.80 + 0.36 * h2(vec2(i, floor(vUv.y / 3.0 + h2(vec2(i, 3.0)))))) * (0.86 + 0.28 * n2(vec2(vUv.x * 60.0, vUv.y * 2.5))), f) * (0.90 + 0.20 * n2(vW.xz * 0.7));
      c *= 1.0 - 0.60 * smoothstep(0.43, 0.48, abs(fract(vUv.x / 0.14) - 0.5)) * f;
      c *= 1.0 - 0.35 * uWet; sheen = 0.02 + 0.18 * uWet;
    } else if (vWhat > 16.5) {                                    // shrubs in the colour of their leaves; flowers over them
      // Leaves and flower heads only while a pixel is finer than they are; past that their mean, or the bed would glitter.
      float px = max(length(dFdx(vW)), length(dFdy(vW))), f = 1.0 - smoothstep(0.008, 0.03, px), g = 1.0 - smoothstep(0.03, 0.11, px), k = mix(0.5, n2(vW.xz * 21.0 + vW.y * 17.0), g), big = n2(vW.xz * 1.3 + vW.y);
      n = normalize(n + (vec3(h2(floor(vW.xy * 30.0)), h2(floor(vW.yz * 30.0) + 7.0), h2(floor(vW.zx * 30.0) + 3.0)) - 0.5) * 1.1 * f);
      vec3 leaf = vWhat > 17.5 ? vec3(0.045, 0.085, 0.025) : vC;
      c = leaf * (0.55 + 0.75 * k + 0.35 * big);
      if (vWhat > 17.5) {                                         // planted in drifts, some of a paler kind, green between them
        vec3 head = mix(mix(vC, vec3(dot(vC, vec3(0.34))), 0.22), vec3(0.55, 0.46, 0.34), 0.45 * smoothstep(0.42, 0.60, n2(vW.xz * 0.75)));
        c = mix(c, head * mix(1.0, 0.75 + 0.5 * h2(floor(vW.xz * 18.0)), f), mix(0.52, smoothstep(0.44, 0.56, n2(vW.xz * 11.0 + vW.y * 5.0)), g) * (0.70 + 0.30 * smoothstep(0.25, 0.45, big)));
      }
      ao = 0.45 + 0.5 * k; sheen = 0.0;
    } else if (vWhat > 15.5) { sun = 0.45; ao = 0.62; glow = 0.16 * uNight; c *= vec3(1.12, 1.0, 0.84); }        // inside a cabin: half the sun, and of the sky what the land and the lining send back
    else if (vWhat > 14.5) {                                      // a clock's face: vHow.x the minutes since midnight
      vec2 q = vUv * 2.0 - 1.0;
      float r = length(q), w = fwidth(r) + 1e-4, a12 = atan(q.x, q.y) / 6.2831853 * 12.0, a60 = a12 * 5.0;
      float hour = max(step(0.74, r) * step(r, 0.92) * (1.0 - smoothstep(0.035 - w, 0.035 + w, abs(fract(a12 + 0.5) - 0.5) * r * 0.5236)),
        step(0.85, r) * step(r, 0.92) * (1.0 - smoothstep(0.010 - w, 0.010 + w, abs(fract(a60 + 0.5) - 0.5) * r * 0.10472)) * (1.0 - smoothstep(0.010, 0.03, w)));
      for (int k = 0; k < 2; k++) {
        float t = 6.2831853 * (k == 0 ? vHow.x / 720.0 : fract(vHow.x / 60.0));
        vec2 u = vec2(sin(t), cos(t)); float s = dot(q, u), reach = k == 0 ? 0.50 : 0.78, thick = (k == 0 ? 0.045 : 0.030) * (1.15 - 0.5 * s / reach);
        hour = max(hour, step(-0.12, s) * step(s, reach) * (1.0 - smoothstep(thick - w, thick + w, abs(q.x * u.y - q.y * u.x))));
      }
      hour = max(hour, 1.0 - smoothstep(0.06 - w, 0.06 + w, r));
      c = mix(vec3(0.80, 0.80, 0.77), vec3(0.012), hour) * (1.0 - 0.85 * smoothstep(0.955 - w, 0.955 + w, r));
      glow = 0.75 * uNight * (1.0 - step(0.95, r)); sheen = 0.06; ao = 1.0;
    } else if (vWhat > 11.5) {                                    // papers and magazines on their shelves, behind the glass
      vec2 q = vUv / vec2(0.21, 0.28), i = floor(q), e = fract(q), w = fwidth(q);
      float id = h2(i + floor(vW.xz * 0.05)), far = smoothstep(0.3, 0.9, max(w.x, w.y));
      vec3 cover = 0.5 + 0.45 * cos(6.283 * (id * 5.3 + vec3(0.0, 0.33, 0.67)));
      cover = mix(cover * cover, vec3(0.75), 0.35 * step(0.5, h2(i + 9.0)));
      cover = mix(cover, vec3(0.85), step(0.78, e.y) * step(0.15, e.x) * step(e.x, 0.85) * 0.8);          // its title
      cover *= mix(1.0, 0.45, smoothstep(0.10, 0.25, length((e - vec2(0.5, 0.42)) * vec2(1.0, 0.8))) * step(0.5, h2(i + 3.0)));
      float shelf = step(0.07, e.x) * step(e.x, 0.93) * step(0.10, e.y);
      float back_ = 0.45 + 0.55 * n2(vec2(vUv.x * 1.7, vUv.y * 0.7 + 3.0));                                  // deeper in here, nearer there
      c = mix(vec3(0.03) + cover * shelf * 0.34 * back_ * (0.6 + 0.8 * h2(i + 5.0)), vec3(0.095, 0.085, 0.078), far);
      glow = 0.10 + 1.3 * uNight; sheen = 0.45; ao = 0.7;
    }
    if (n.y > 0.6 && vWhat != 6.0 && vWhat != 16.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * 0.85);
    vec3 lit = c * realLight(n, mapShadow(vW, n).x * sun, ao) + c * glow * 1.6;
    vec3 r = reflect(dir, n);
    lit += skyLin(vec3(r.x, abs(r.y), r.z)) * sheen * (0.35 + 0.65 * pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 4.0)) * ao;
    o = vec4(aerial(lit, eye), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// What they all wear. many: as instances, each with its number and a chance of its own; clear: panes and railings.
export const paintOf = (THREE, uniforms, many, clear = false) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
  defines: { ...(many && { MANY: 1 }), ...(clear && { CLEAR: 1 }) }, transparent: clear, depthWrite: !clear });
export function geometryOf(THREE, b) {
  const g = new THREE.BufferGeometry(), n = b.what.length, col = new Uint8Array(4 * n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) col[4 * i + k] = Math.round(255 * b.col[3 * i + k]); col[4 * i + 3] = b.what[i]; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.nor.map(v => Math.round(127 * Math.max(-1, Math.min(1, v))))), 3, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2));
  return g;
}

export function makeFurniture({ THREE, uniforms, data, surfaceAt, waterAt = surfaceAt, small = false }) {
  const group = new THREE.Group(), near = small ? 130 : NEAR;
  group.name = 'furniture';
  group.visible = false;
  const make = (many, clear) => paintOf(THREE, uniforms, many, clear);
  const things = make(true, false), panes = make(true, true), ground = make(false, false), wires = make(false, true);
  // ---- the things
  const lists = MOST.map(() => []), stalls = [];
  for (let i = 0; i < data.n; i++) (data.kind[i] === KIND.kiosk ? stalls : lists[data.kind[i]])?.push(i);
  const kinds = Object.entries(KIND).filter(([name]) => name !== 'kiosk').flatMap(([name, k]) => {
    const one = (model, material, order) => {
      const b = builder();
      MODELS[model](b);
      const cap = Math.round(MOST[k] * (small ? 0.6 : 1)), mesh = new THREE.InstancedMesh(geometryOf(THREE, b), material, cap), how = new THREE.InstancedBufferAttribute(new Float32Array(2 * cap), 2);
      mesh.geometry.setAttribute('aHow', how);
      mesh.name = `furniture-${model}`; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = order;
      if (!order) mesh.layers.enable(STILL_LAYER);
      group.add(mesh);
      return { k, cap, mesh, how };
    };
    return name === 'shelter' ? [one('shelter', things, 0), one('glass', panes, 39)] : [one(name, things, 0)];
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), seed = i => { const s = Math.sin(data.at[2 * i] * 12.9898 + data.at[2 * i + 1] * 78.233) * 43758.5453; return s - Math.floor(s); };
  const isleAt = new Map(), key = (a, b) => a * 65536 + b;
  data.isles.forEach((ring, i) => {
    const xs = ring.filter((_, k) => !(k % 2)), zs = ring.filter((_, k) => k % 2);
    for (let a = Math.floor(Math.min(...xs) / TILE); a <= Math.floor(Math.max(...xs) / TILE); a++) for (let b = Math.floor(Math.min(...zs) / TILE); b <= Math.floor(Math.max(...zs) / TILE); b++) (isleAt.get(key(a, b)) ?? isleAt.set(key(a, b), []).get(key(a, b))).push(i);
  });
  let flats = [];
  const flatOf = i => flats[i] ??= levelled(data.isles[i], surfaceAt);
  // How far a platform lifts whoever stands at (x, z) over the ground.
  function raised(x, z) {
    if (!group.visible) return 0;
    for (const i of isleAt.get(key(Math.floor(x / TILE), Math.floor(z / TILE))) ?? []) if (inRing(data.isles[i], x, z)) return flatOf(i)(x, z) + RAISED - surfaceAt(x, z);
    return 0;
  }
  const place = (x, z) => surfaceAt(x, z) + raised(x, z);
  function stand(x, z) {
    const near_ = lists.map((l, k) => nearestOf(l, data.at, x, z, k === KIND.cycles || k === KIND.recycling ? 60 : MOST[k], near));
    for (const { k, cap, mesh, how } of kinds) {
      let n = 0;
      for (const i of near_[k]) {
        const px = data.at[2 * i], pz = data.at[2 * i + 1], t = data.turn[i], c = Math.cos(t), s = Math.sin(t);
        const each = k === KIND.cycles ? Array.from({ length: data.number[i] }, (_, j) => [j - (data.number[i] - 1) / 2, 0]).map(([j]) => [j * 0.85, 0])
          : k === KIND.recycling ? [0, 1, 2].filter(b => data.number[i] >> b & 1).map((b, j, l) => [(j - (l.length - 1) / 2) * 1.42, b]) : [[0, data.number[i]]];
        for (const [along, number] of each) {
          if (n >= cap) break;
          const x1 = px - s * along, z1 = pz + c * along;
          mesh.setMatrixAt(n, m.compose(p.set(x1, place(x1, z1), z1), q.setFromAxisAngle(up, -t), size));
          how.array[2 * n] = number; how.array[2 * n + 1] = seed(i);
          n++;
        }
      }
      mesh.count = n; mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true; how.needsUpdate = true;
    }
  }
  // ---- the squares of what runs along the ground
  const lineAt = new Map();
  data.lines.forEach((l, i) => { const k = key(Math.floor(l[0] / TILE), Math.floor(l[1] / TILE)); (lineAt.get(k) ?? lineAt.set(k, []).get(k)).push(i); });
  const tiles = new Map();
  const triangulate = ring => { const c = []; for (let k = 0; k < ring.length; k += 2) c.push(new THREE.Vector2(ring[k], ring[k + 1])); return THREE.ShapeUtils.triangulateShape(c, []); };
  function buildTile(a, b) {
    const solid = builder(), sheer = builder(), out = [];
    for (const i of isleAt.get(key(a, b)) ?? []) if (Math.floor(data.isles[i][0] / TILE) === a && Math.floor(data.isles[i][1] / TILE) === b) isleInto(solid, data.isles[i], flatOf(i), triangulate);
    for (const i of lineAt.get(key(a, b)) ?? []) {
      const kind = data.lineKind[i];
      if (kind === LINE.rail) railInto(solid, data.lines[i], surfaceAt, data.about[4 * i + 3] / 10);
      else if (kind < LINE.shrubs) (kind ? fenceInto : hedgeInto)(kind ? sheer : solid, data.lines[i], surfaceAt);
      else bedInto(solid, data.lines[i], surfaceAt, triangulate, kind, [0, 1, 2].map(k => (data.about[4 * i + k] / 255) ** 2.2), data.about[4 * i + 3] / 10);
    }
    shoresInto(solid, a, b, TILE, surfaceAt, triangulate, waterAt);
    for (const i of stalls) if (Math.floor(data.at[2 * i] / TILE) === a && Math.floor(data.at[2 * i + 1] / TILE) === b) kioskInto(solid, [data.at[2 * i], data.at[2 * i + 1]], data.turn[i], data.number[i], place);
    for (const [g, material, order] of [[solid, ground, 0], [sheer, wires, 38]]) if (g.what.length) {
      const mesh = new THREE.Mesh(geometryOf(THREE, g), material);
      mesh.renderOrder = order; mesh.name = `street-${order ? 'fences' : 'kerbs'}`;
      if (!order) mesh.layers.enable(STILL_LAYER);
      group.add(mesh); out.push(mesh);
    }
    return out;
  }
  const drop = k => { for (const mesh of tiles.get(k)) { group.remove(mesh); mesh.geometry.dispose(); } tiles.delete(k); };
  let at = null, relief = null;
  const wanted = [];
  return {
    group, raised, alone: [ground, wires],                  // those that nothing wears yet
    get drawn() { return Object.fromEntries(kinds.map(({ mesh }) => [mesh.name.slice(10), mesh.count])); },
    get tiles() { return tiles.size; },
    // One square a frame, so that a ride through the city never waits for one. True: there is more to come.
    step(camera) {
      group.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= SINCE && camera.position.y < 420;
      if (!group.visible) return false;
      const { x, z } = camera.position, now = uniforms.uRelief?.value ?? 1;
      if (relief !== now) { relief = now; at = null; flats = []; for (const k of [...tiles.keys()]) drop(k); }
      if (!at || Math.hypot(x - at[0], z - at[1]) > 18) {
        at = [x, z];
        stand(x, z);
        const r = near + TILE;
        wanted.length = 0;
        for (let a = Math.floor((x - near) / TILE); a <= Math.floor((x + near) / TILE); a++) for (let b = Math.floor((z - near) / TILE); b <= Math.floor((z + near) / TILE); b++) if (!tiles.has(key(a, b))) wanted.push([Math.hypot((a + 0.5) * TILE - x, (b + 0.5) * TILE - z), a, b]);
        wanted.sort((p, q) => q[0] - p[0]);
        for (const k of [...tiles.keys()]) { const b = ((k + 32768) % 65536 + 65536) % 65536 - 32768, a = (k - b) / 65536; if (Math.abs((a + 0.5) * TILE - x) > r + 60 || Math.abs((b + 0.5) * TILE - z) > r + 60) drop(k); }
      }
      const next = wanted.pop();
      if (next && !tiles.has(key(next[1], next[2]))) tiles.set(key(next[1], next[2]), buildTile(next[1], next[2]));
      return wanted.length > 0;
    },
  };
}
