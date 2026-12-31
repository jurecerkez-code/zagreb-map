// Tools for a great house of the nineteenth century, on top of web/sights.js frame(): walls with openings cut into them, so
// that a window lies in the depth of its wall; columns, cornices, balustrades, domes, urns, figures and letters. Everything is
// in metres on the house's own axes, u along the front and w towards the back. Pure geometry: mason and KIND come from
// venues.js, so that nothing goes in a circle.
import { frame } from './sights.js';
import { cover } from './malls.js';

// Capitals drawn with a chisel: strokes on a grid four wide and six high.
export const LETTERS = {
  A: '0,0 2,6 4,0|.8,2.2 3.2,2.2', B: '0,0 0,6 2.6,6 3.6,5.2 3.6,4 2.6,3.2 0,3.2|2.6,3.2 4,2.2 4,1 2.8,0 0,0', C: '4,1 3,0 1,0 0,1.2 0,4.8 1,6 3,6 4,5', D: '0,0 0,6 2.4,6 4,4.6 4,1.4 2.4,0 0,0',
  E: '4,0 0,0 0,6 4,6|0,3.1 3.1,3.1', F: '0,0 0,6 4,6|0,3.1 3,3.1', G: '4,5 3,6 1,6 0,4.8 0,1.2 1,0 3,0 4,1 4,2.8 2.4,2.8', H: '0,0 0,6|4,0 4,6|0,3.1 4,3.1', I: '2,0 2,6', J: '3,6 3,1.2 2.2,0 1,0 .2,1',
  K: '0,0 0,6|4,6 0,2.6|1.4,3.8 4,0', L: '0,6 0,0 3.8,0', M: '0,0 0,6 2,2 4,6 4,0', N: '0,0 0,6 4,0 4,6', O: '1,0 0,1.2 0,4.8 1,6 3,6 4,4.8 4,1.2 3,0 1,0', P: '0,0 0,6 2.8,6 4,5 4,3.8 2.8,2.8 0,2.8',
  R: '0,0 0,6 2.8,6 4,5 4,3.8 2.8,2.8 0,2.8|2,2.8 4,0', S: '4,5 3,6 1,6 0,5 0,4 1,3.2 3,2.8 4,2 4,1 3,0 1,0 0,1', T: '0,6 4,6|2,6 2,0', U: '0,6 0,1.2 1,0 3,0 4,1.2 4,6', V: '0,6 2,0 4,6', W: '0,6 1,0 2,4 3,0 4,6', Z: '0,6 4,6 0,0 4,0',
};
for (const [to, from, mark] of [['Š', 'S', '1,7.8 2,6.9 3,7.8'], ['Ž', 'Z', '1,7.8 2,6.9 3,7.8'], ['Č', 'C', '1,7.8 2,6.9 3,7.8'], ['Ć', 'C', '1.6,6.9 2.6,7.9']]) LETTERS[to] = `${LETTERS[from]}|${mark}`;

export function palace(m, KIND, turn = 0) {
  const f = frame(m, KIND, turn), { P, box, lathe } = f;
  // The map's ring round the house's middle, on the house's axes.
  const cos = Math.cos(turn), sin = Math.sin(turn), local = (ring, { x, z }) => ring.map(([a, b]) => [(a - x) * cos + (b - z) * sin, -(a - x) * sin + (b - z) * cos]);
  const face = (s, t0, t1, y0, y1, out, kind, tone) => { if (t1 - t0 > 0.005 && y1 - y0 > 0.005) m.quad(s.on(t0, y0, out), s.on(t1, y0, out), s.on(t1, y1, out), s.on(t0, y1, out), kind, [[t0, y0], [t1, y0], [t1, y1], [t0, y1]], tone); };
  let seed = 7;
  const chance = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return 20 + (seed >> 12) % 230; };

  // The wall of one storey, from t0 to t1 along a side and from y0 to y1, `out` before the side's line, with an opening
  // round every t of `at`: `half` wide either way, from `sill` to `head`, where a round one springs. The reveal is `deep`;
  // `panes` tells how the sash is divided. `trim` runs round it, `ledge` under it, `hood` over it ('flat', 'gable', 'round').
  function storey(s, t0, t1, y0, y1, o) {
    const { at = [], out = 0, kind = KIND.PLASTER, tone, half = 0.6, sill = y0 + 1, head = y1 - 1, round = false, deep = 0.28, glass = KIND.WINDOW, sash = [226, 222, 212], panes = [2, 3], trim = 0, trimTone = tone, ledge = 0, hood = null, key = false, n = 6, flush = false } = o;
    // Towards a yard nobody looks into, the window lies flat on the wall.
    if (flush) { face(s, t0, t1, y0, y1, out, kind, tone); for (const t of at) { if (trim) face(s, t - half - trim, t + half + trim, sill - trim, head + trim, out + 0.02, KIND.PLASTER, trimTone); m.quad(s.on(t - half, sill, out + 0.05), s.on(t + half, sill, out + 0.05), s.on(t + half, head, out + 0.05), s.on(t - half, head, out + 0.05), glass, [[0, 0], [panes[0], 0], panes, [0, panes[1]]], [...sash, chance()]); } return; }
    let from = t0;
    for (const t of [...at].sort((a, b) => a - b)) {
      const a = t - half, b = t + half, top = round ? head + half : head;
      face(s, from, a, y0, y1, out, kind, tone); from = b;
      face(s, a, b, y0, sill, out, kind, tone);
      const curve = round ? Array.from({ length: n + 1 }, (_, i) => [t - half * Math.cos(i / n * Math.PI), head + half * Math.sin(i / n * Math.PI)]) : [[a, head], [b, head]];
      for (let i = 0; i + 1 < curve.length; i++) { const [p, q] = [curve[i], curve[i + 1]]; m.quad(s.on(p[0], p[1], out), s.on(q[0], q[1], out), s.on(q[0], y1, out), s.on(p[0], y1, out), kind, [p, q, [q[0], y1], [p[0], y1]], tone); }
      // The reveal, all the way round, and the window at the back of it.
      const rim = [[a, sill], ...curve, [b, sill]];
      rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length]; m.quad(s.on(p[0], p[1], out), s.on(q[0], q[1], out), s.on(q[0], q[1], out - deep), s.on(p[0], p[1], out - deep), kind === KIND.STONE ? KIND.PLASTER : kind, null, trim ? trimTone : tone); });
      const lit = [...sash, chance()], st = (q, y) => [(q - a) / (2 * half) * panes[0], (y - sill) / (top - sill) * panes[1]], nor = m.normal(s.on(0, 0, 0), s.on(0, 0, 1));
      const v = rim.map(([q, y]) => m.vertex(s.on(q, y, out - deep), nor, glass, st(q, y), lit));
      for (let i = 1; i + 1 < v.length; i++) m.tri(v[0], v[i], v[i + 1]);
      if (trim) {
        const e = out + 0.07, wide = curve.map(([q, y]) => (round ? [t + (q - t) * (1 + trim / half), head + (y - head) * (1 + trim / half)] : [q + (q < t ? -trim : trim), y + trim]));
        face(s, a - trim, a, sill, head, e, KIND.PLASTER, trimTone); face(s, b, b + trim, sill, head, e, KIND.PLASTER, trimTone);
        for (let i = 0; i + 1 < curve.length; i++) m.quad(s.on(...curve[i], e), s.on(...curve[i + 1], e), s.on(...wide[i + 1], e), s.on(...wide[i], e), KIND.PLASTER, null, trimTone);
        if (key) s.strip(t - 0.16, t + 0.16, top - 0.02, top + trim + 0.22, e + 0.12, KIND.PLASTER, trimTone);
      }
      if (ledge) s.strip(a - trim - 0.08, b + trim + 0.08, sill - 0.16, sill, out + ledge, KIND.PLASTER, trimTone);
      if (hood) {
        const h = top + trim + 0.12, w = half + trim + 0.22;
        s.strip(t - w, t + w, h, h + 0.2, out + 0.3, KIND.PLASTER, trimTone);
        const crest = hood === 'gable' ? [[t - w, h + 0.2], [t, h + 0.2 + w * 0.42], [t + w, h + 0.2]] : hood === 'round' ? Array.from({ length: 7 }, (_, i) => [t - w * Math.cos(i / 6 * Math.PI), h + 0.2 + w * 0.42 * Math.sin(i / 6 * Math.PI)]) : null;
        if (crest) for (let i = 0; i + 1 < crest.length; i++) { const [p, q] = [crest[i], crest[i + 1]]; m.quad(s.on(...p, out + 0.3), s.on(...q, out + 0.3), s.on(q[0], q[1] - 0.17, out + 0.3), s.on(p[0], p[1] - 0.17, out + 0.3), KIND.PLASTER, null, trimTone); m.quad(s.on(...p, out), s.on(...q, out), s.on(...q, out + 0.3), s.on(...p, out + 0.3), KIND.PLASTER, null, trimTone); }
      }
    }
    face(s, from, t1, y0, y1, out, kind, tone);
  }
  // Bays: n places evenly from t0 to t1, in the middle of their fields.
  const bays = (t0, t1, n) => Array.from({ length: n }, (_, i) => t0 + (i + 0.5) * (t1 - t0) / n);

  // A column on its plinth, `out` before the side at t: 'leaf' for a capital with scrolls at its corners, 'plain' for a ring.
  function column(s, t, out, y0, y1, r, tone, { order = 'leaf', cap = tone, n = 10, plinth = 0.25, kind = KIND.PLASTER, half = false } = {}) {
    const [u, w] = s.at(t, out), high = y1 - y0, c = order === 'leaf' ? r * 2.3 : r * 0.9;
    // One that stands half in the wall shows only its outer half.
    if (half) {
      const profile = [[1.3, plinth], [1, plinth + r * 0.6], [0.98, high * 0.42], [0.86, high - c], [0.94, high - c * 0.8], [1.3, high - c * 0.2]];
      s.strip(t - r * 1.38, t + r * 1.38, y0, y0 + plinth, out + r * 1.38, KIND.PLASTER, tone);
      m.sheet(profile.length - 1, 6, (i, j) => { const a = i / 6 * Math.PI; return s.on(t - Math.cos(a) * r * profile[j][0], y0 + profile[j][1], out + Math.sin(a) * r * profile[j][0]); }, kind, (i, j) => [i / 6 * Math.PI * r, y0 + profile[j][1]], tone);
      s.strip(t - r * 1.4, t + r * 1.4, y1 - c * 0.2, y1, out + r * 1.4, KIND.PLASTER, cap);
      return;
    }
    box(u, w, y0, y0 + plinth, r * 1.38, r * 1.38, KIND.PLASTER, tone);
    lathe(u, w, y0 + plinth, [[r * 1.32, 0], [r * 1.32, r * 0.3], [r * 1.08, r * 0.5], [r, r * 0.8], [r * 0.98, high * 0.42], [r * 0.86, high - plinth - c]], kind, tone, n);
    if (order === 'leaf') {
      lathe(u, w, y1 - c, [[r * 0.94, 0], [r * 1.04, c * 0.36], [r * 0.95, c * 0.42], [r * 1.3, c * 0.86]], KIND.PLASTER, cap, n);
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(u + a * r * 0.98, w + b * r * 0.98, y1 - c * 0.42, y1 - c * 0.12, r * 0.26, r * 0.26, KIND.PLASTER, cap);
    } else lathe(u, w, y1 - c, [[r * 0.98, 0], [r * 0.98, c * 0.12], [r * 0.88, c * 0.2], [r * 0.9, c * 0.45], [r * 1.24, c * 0.75]], KIND.PLASTER, cap, n);
    box(u, w, y1 - c * 0.14, y1, r * 1.4, r * 1.4, KIND.PLASTER, cap);
  }
  // A flat one against the wall.
  function pilaster(s, t, half, y0, y1, out, tone, cap = tone) {
    s.strip(t - half, t + half, y0, y1, out, KIND.PLASTER, tone);
    s.strip(t - half * 1.18, t + half * 1.18, y0, y0 + 0.4, out + 0.07, KIND.PLASTER, tone);
    s.strip(t - half * 1.05, t + half * 1.05, y1 - half * 1.9, y1 - half * 0.35, out + 0.09, KIND.PLASTER, cap);
    s.strip(t - half * 1.28, t + half * 1.28, y1 - half * 0.35, y1, out + 0.17, KIND.PLASTER, cap);
  }
  // What a house carries over its columns, along one side: beam, frieze, brackets, the ledge over them; from y up to y + high.
  function entablature(s, t0, t1, y, high, out, tone, { step = 0.95, reach = 0.75 } = {}) {
    s.strip(t0, t1, y, y + high * 0.3, out, KIND.PLASTER, tone); s.strip(t0 - 0.06, t1 + 0.06, y + high * 0.3, y + high * 0.36, out + 0.1, KIND.PLASTER, tone);
    s.strip(t0, t1, y + high * 0.36, y + high * 0.68, out - 0.02, KIND.PLASTER, tone);
    const n = Math.max(1, Math.round((t1 - t0) / step));
    for (let i = 0; i < n; i++) { const t = t0 + (i + 0.5) * (t1 - t0) / n; s.strip(t - 0.14, t + 0.14, y + high * 0.68, y + high * 0.82, out + reach * 0.72, KIND.PLASTER, tone); }
    s.strip(t0 - reach, t1 + reach, y + high * 0.82, y + high, out + reach, KIND.PLASTER, tone);
    under(s, t0 - reach, t1 + reach, y + high * 0.82, out + reach, tone);
  }
  const under = (s, t0, t1, y, out, tone) => m.quad(s.on(t0, y, 0), s.on(t1, y, 0), s.on(t1, y, out), s.on(t0, y, out), KIND.PLASTER, null, tone);
  // A balustrade from t0 to t1: posts every few metres, turned balusters between them (drawn in the shader), a rail over all.
  function rail(s, t0, t1, y, out, tone, { high = 0.95, post = 3.2, thick = 0.16 } = {}) {
    const n = Math.max(1, Math.round((t1 - t0) / post)), step = (t1 - t0) / n;
    for (const e of [-thick * 0.55, thick * 0.55]) m.quad(s.on(t0, y + 0.12, out + e), s.on(t1, y + 0.12, out + e), s.on(t1, y + high - 0.13, out + e), s.on(t0, y + high - 0.13, out + e), KIND.RAIL, [[t0, 0], [t1, 0], [t1, 1], [t0, 1]], tone);
    bar(s, t0, t1, y, y + 0.13, out, thick, tone); bar(s, t0, t1, y + high - 0.14, y + high, out, thick * 1.25, tone);
    for (let i = 0; i <= n; i++) bar(s, t0 + i * step - 0.24, t0 + i * step + 0.24, y, y + high + 0.06, out, thick * 1.45, tone);
  }
  // A bar along a side, `thick` either way of its line.
  function bar(s, t0, t1, y0, y1, out, thick, tone, kind = KIND.PLASTER) {
    const q = (t, y, e) => s.on(t, y, out + e * thick);
    m.quad(q(t0, y0, 1), q(t1, y0, 1), q(t1, y1, 1), q(t0, y1, 1), kind, null, tone); m.quad(q(t0, y0, -1), q(t1, y0, -1), q(t1, y1, -1), q(t0, y1, -1), kind, null, tone);
    m.quad(q(t0, y1, -1), q(t1, y1, -1), q(t1, y1, 1), q(t0, y1, 1), kind, null, tone); m.quad(q(t0, y0, -1), q(t1, y0, -1), q(t1, y0, 1), q(t0, y0, 1), kind, null, tone);
    for (const t of [t0, t1]) m.quad(q(t, y0, -1), q(t, y0, 1), q(t, y1, 1), q(t, y1, -1), kind, null, tone);
  }
  const urn = (u, w, y, k, tone) => lathe(u, w, y, [[0.34, 0], [0.34, 0.12], [0.14, 0.3], [0.2, 0.42], [0.46, 0.85], [0.42, 1.05], [0.26, 1.18], [0.34, 1.3], [0.12, 1.5], [0.03, 1.72]].map(q => q.map(v => v * k)), KIND.PLASTER, tone, 10);
  // A figure in a robe, `high` tall, facing along (a, b), an arm out or both down.
  function figure(u, w, y, high, tone, { a = 0, b = -1, arm = 0, wings = false } = {}) {
    const k = high / 1.8, side = [-b, a];
    box(u, w, y, y + 0.16 * k, 0.34 * k, 0.34 * k, KIND.PLASTER, tone);
    lathe(u, w, y + 0.14 * k, [[0.30, 0], [0.26, 0.25], [0.21, 0.62], [0.24, 0.85], [0.17, 1.05], [0.23, 1.28], [0.19, 1.4], [0.07, 1.46], [0.07, 1.5], [0.115, 1.58], [0.12, 1.66], [0.08, 1.74], [0.01, 1.78]].map(q => q.map(v => v * k)), KIND.PLASTER, tone, 9);
    for (const e of [-1, 1]) {
      const from = [u + side[0] * e * 0.21 * k, w + side[1] * e * 0.21 * k], up = e === 1 ? arm : 0;
      for (let i = 0; i < 4; i++) { const h = (1.42 - (1 - 2 * up) * 0.13 * i) * k, d = (0.05 + 0.075 * i * (0.6 + up)) * k; box(from[0] + side[0] * e * d + a * 0.04 * i * k, from[1] + side[1] * e * d + b * 0.04 * i * k, y + h - 0.09 * k, y + h + 0.06 * k, 0.065 * k, 0.065 * k, KIND.PLASTER, tone); }
      if (wings) m.quad(P(from[0] - a * 0.1 * k, from[1] - b * 0.1 * k, y + 1.0 * k), P(from[0] - a * 0.12 * k + side[0] * e * 0.55 * k, from[1] - b * 0.12 * k + side[1] * e * 0.55 * k, y + 0.8 * k), P(from[0] - a * 0.2 * k + side[0] * e * 0.62 * k, from[1] - b * 0.2 * k + side[1] * e * 0.62 * k, y + 1.9 * k), P(from[0] - a * 0.1 * k, from[1] - b * 0.1 * k, y + 1.5 * k), KIND.PLASTER, null, tone);
    }
  }
  // Letters along a side, their middle at t: `high` tall, standing `out` before it. Who reads them sees the side run from
  // right to left.
  function letters(s, text, t, y, high, out, tone, { gap = 1.7, wide = 0.8, weight = 0.62, kind = KIND.PAINT } = {}) {
    const k = high / 6, w = k * wide, adv = c => (c === ' ' ? 2.6 : c === 'I' ? 1.2 : 4) * w + gap * w;
    let at = t - ([...text].reduce((l, c) => l + adv(c), 0) - gap * w) / 2;
    for (const c of text) {
      const shift = c === 'I' ? -1.4 * w : 0;
      for (const stroke of (LETTERS[c] ?? '').split('|').filter(Boolean)) {
        const pts = stroke.split(' ').map(q => q.split(',').map(Number)).map(([a, b]) => [2 * t - at - shift - a * w, y + b * k]);
        for (let i = 0; i + 1 < pts.length; i++) {
          const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l * weight * k / 2, (q[1] - p[1]) / l * weight * k / 2];
          m.quad(s.on(p[0] - d[0] + d[1], p[1] - d[1] - d[0], out), s.on(q[0] + d[0] + d[1], q[1] + d[1] - d[0], out), s.on(q[0] + d[0] - d[1], q[1] + d[1] + d[0], out), s.on(p[0] - d[0] - d[1], p[1] - d[1] + d[0], out), kind, null, tone);
        }
      }
      at += adv(c);
    }
  }
  // A dome over a ring: every row is the ring drawn in towards `c`, down to the share `end` of it. sharp: with an arris at each corner.
  function dome(ring, c, y, rise, kind, tone, { rows = 7, end = 0.12, sharp = false, swell = 1 } = {}) {
    const last = Math.acos(end), at = (p, j) => { const a = j / rows * last, k = Math.cos(a) ** swell; return P(c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, y + rise * Math.sin(a) / Math.sin(last)); };
    const reach = Math.max(...ring.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))), up = j => j / rows * last * (reach + rise) / 2;
    if (sharp) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.sheet(rows, 1, (q, j) => at(q ? b : a, j), kind, (q, j) => [up(j), (q - 0.5) * l * Math.cos(j / rows * last)], tone); });
    else { let run = 0; const along = ring.map((a, i) => { const was = run, b = ring[(i + 1) % ring.length]; run += Math.hypot(b[0] - a[0], b[1] - a[1]); return was; }); m.sheet(rows, ring.length, (i, j) => at(ring[i % ring.length], j), kind, (i, j) => [up(j), i === ring.length ? run : along[i]], tone); }
    f.lid(ring.map(p => [c[0] + (p[0] - c[0]) * end ** swell, c[1] + (p[1] - c[1]) * end ** swell]), y + rise, KIND.PAINT, tone);
  }
  // A roof with four slopes over a rectangle, its ridge along the longer way; `gable` leaves its ends upright.
  const hip = (u0, w0, u1, w1, y, rise, kind, tone, o = {}) => {
    const v = o.over ?? 0.5, [g0, g1] = o.gable ?? [false, false];
    return u1 - u0 > w1 - w0 ? slopes([[u0 - (g0 ? 0 : v), w0 - v], [u1 + (g1 ? 0 : v), w0 - v], [u1 + (g1 ? 0 : v), w1 + v], [u0 - (g0 ? 0 : v), w1 + v]], y, rise, kind, tone, o)
      : slopes([[u0 - v, w0 - (g0 ? 0 : v)], [u0 - v, w1 + (g1 ? 0 : v)], [u1 + v, w1 + (g1 ? 0 : v)], [u1 + v, w0 - (g0 ? 0 : v)]], y, rise, kind, tone, o);
  };
  // The same over any four corners a, b, c, d whose long sides are a-b and d-c.
  function slopes([a, b, c, d], y, rise, kind, tone, { gable = [false, false], wall = null, end = null } = {}) {
    const mid = (p, q, k = 0.5) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const st = q => (kind === KIND.SHEET ? q.map(([g, h]) => [h, g]) : q);   // the seams of sheet metal run up the slope
    const m0 = mid(a, d), m1 = mid(b, c), l = len(m0, m1), half = len(a, d) / 2, in_ = Math.min(end ?? half, l / 2) / l, r0 = gable[0] ? m0 : mid(m0, m1, in_), r1 = gable[1] ? m1 : mid(m1, m0, in_), up = Math.hypot(half, rise), at = (q, h) => P(q[0], q[1], h);
    for (const [p, q] of [[a, b], [d, c]]) m.quad(at(p, y), at(q, y), at(r1, y + rise), at(r0, y + rise), kind, st([[0, 0], [l, 0], [l - len(m1, r1), up], [len(m0, r0), up]]), tone);
    for (const [p, q, r, g] of [[a, d, r0, gable[0]], [b, c, r1, gable[1]]]) m.quad(at(p, y), at(q, y), at(r, y + rise), at(r, y + rise), g ? KIND.PLASTER : kind, g ? [[0, 0], [2 * half, 0], [half, up], [half, up]] : st([[0, 0], [2 * half, 0], [half, up], [half, up]]), g ? wall ?? tone : tone);
    return [r0, r1];
  }
  const chimney = (u, w, y0, y1, a, b, tone) => { box(u, w, y0, y1, a, b, KIND.PLASTER, tone); box(u, w, y1 - 0.35, y1 - 0.15, a + 0.09, b + 0.09, KIND.PLASTER, tone); };
  // A flat roof that wears the City's photograph of itself.
  function flat(ring, y, tone) { const at = ring.map(q => { const v = P(...q, y); return m.vertex(v, [0, 1, 0], KIND.PHOTO, [v[0], v[2]], tone); }); for (const t of cover(ring)) m.tri(...t.map(i => at[i])); }
  // Every side of a ring longer than `least`, with where it faces: 'n', 'e', 's' or 'w' on the house's own axes.
  const each = (ring, fn, least = 0.6) => f.sides(ring, (s, i) => { if (s.l > least) { const [a, b] = s.faces; fn(s, Math.abs(a) > Math.abs(b) ? (a > 0 ? 'e' : 'w') : b > 0 ? 's' : 'n', i); } });
  return { ...f, local, flat, each, face, storey, bays, column, pilaster, entablature, under, rail, bar, urn, figure, letters, dome, hip, slopes, chimney };
}
