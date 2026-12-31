// The great museums of the Lower Town, built in three.js in place of the city model's plain blocks (web/venues.js draws them).
// The plan of each and the heights of its parts are the City's 3D model; its fronts are read off photographs (Wikimedia
// Commons, credited on its card), and the sides no photograph shows go on in the same order, plainer.
import { palace } from './palace.js';

// ---------- The Mimara (1895, built as a grammar school) ----------
export const MIMARA = { x: -788, z: 539.6, foot: [-771, 541], gids: [52749] };
export function mimaraMesh(m, KIND) {
  const p = palace(m, KIND, Math.PI / 2 + 0.0855), { rect } = p;
  const GREY = [170, 167, 165], LIGHT = [192, 189, 183], PALE = [205, 201, 192], WHITE = [232, 231, 226], SLATE = [120, 120, 122], DOOR = [52, 36, 30], GOLD = [222, 178, 74];
  const PLINTH = 2.2, BELT = 7.2, BEAM = 15.0, TOP = 17.3, sash = WHITE;
  // A front of the wings: a window with a flat arch below, two storeys above it between half-columns laid in courses.
  function wing(s, { columns = true, n = Math.round(s.l / 3.77), from = 0, to = s.l } = {}) {
    const at = p.bays(from, to, n);
    p.storey(s, 0, s.l, -1.5, PLINTH, { at, kind: KIND.STONE, tone: GREY, half: 0.45, sill: 0.35, head: 1.2, sash: [90, 90, 88], panes: [3, 2], flush: true });
    s.strip(0, s.l, PLINTH - 0.05, PLINTH + 0.2, 0.16, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, PLINTH + 0.2, BELT - 0.3, { at, kind: KIND.STONE, tone: GREY, half: 0.66, sill: 3.3, head: 5.5, sash, panes: [2, 3], trim: 0.2, trimTone: LIGHT, key: true, ledge: 0.14 });
    s.strip(-0.1, s.l + 0.1, BELT - 0.3, BELT, 0.28, KIND.PLASTER, LIGHT); p.under(s, 0, s.l, BELT - 0.3, 0.28, GREY);
    p.storey(s, 0, s.l, BELT, 11.6, { at, kind: KIND.STONE, tone: GREY, half: 0.66, sill: 8.2, head: 10.3, sash, panes: [2, 3], trim: 0.18, trimTone: LIGHT, key: true, ledge: 0.12 });
    p.storey(s, 0, s.l, 11.6, BEAM, { at: at.flatMap(t => [t - 0.58, t + 0.58]), kind: KIND.STONE, tone: GREY, half: 0.42, sill: 12.35, head: 14.4, sash, panes: [1, 2], trim: 0.12, trimTone: LIGHT });
    for (const t of at) { s.strip(t - 1.05, t + 1.05, 11.35, 11.95, 0.1, KIND.PLASTER, LIGHT); s.strip(t - 1.15, t + 1.15, 12.1, 12.27, 0.16, KIND.PLASTER, LIGHT); }
    for (let i = 0; i <= n; i++) {
      const t = Math.min(s.l - 0.45, Math.max(0.45, from + i * (to - from) / n));
      if (columns) p.column(s, t, 0.2, BELT, BEAM, 0.46, GREY, { order: 'plain', plinth: 0.9, kind: KIND.STONE, half: true }); else p.pilaster(s, t, 0.36, BELT, BEAM, 0.16, GREY);
    }
    p.entablature(s, 0, s.l, BEAM, TOP - BEAM, columns ? 0.45 : 0.2, GREY, { step: 1.26, reach: 0.55 });
    p.rail(s, 0.2, s.l - 0.2, TOP, 0.3, PALE, { post: 3.77 });
  }
  const plain = s => { const at = p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.9))); for (const [y0, y1, a, b] of [[-1.5, BELT, 3.2, 5.6], [BELT, 11.6, 8.2, 10.3], [11.6, TOP, 12.4, 14.5]]) p.storey(s, 0, s.l, y0, y1, { at, tone: PALE, half: 0.7, sill: a, head: b, sash, panes: [2, 3], trim: 0.15, trimTone: LIGHT, flush: true }); s.strip(0, s.l, TOP - 0.35, TOP, 0.4, KIND.PLASTER, LIGHT); };

  // The wings to the square, the pavilions at its corners, and the long ones that run back from them.
  for (const e of [-1, 1]) {
    const O = (a, b) => (e < 0 ? [-b, -a] : [a, b]), [f0, f1] = O(14.6, 52.4), [c0, c1] = O(52.4, 65.6);
    p.each(rect(f0, -6.9, f1, 6.3), (s, to) => { if (to === 'n') wing(s, { n: 10 }); else if (to === 's') plain(s); });
    p.flat(rect(f0, -6.9, f1, 6.3), TOP, SLATE); p.hip(f0 - 4, -6.0, f1 + 4, 5.6, TOP - 0.02, 2.9, KIND.SHEET, SLATE, { over: 0 });
    p.each(rect(c0, -12, c1, -2.2), (s, to) => { if (to !== 's') wing(s, { n: to === 'n' ? 3 : 2, from: 1.4, to: s.l - 1.4 }); });
    p.flat(rect(c0, -12, c1, -2.2), TOP, SLATE); p.hip(c0 + 0.9, -11.1, c1 - 0.9, -1.2, TOP, 3.0, KIND.SHEET, SLATE, { over: 0 });
    // Back along the side streets: the southern one leans a little inwards.
    const [a, b, c, d] = e < 0 ? [[-52.3, -2.2], [-65, -2.2], [-65.2, 75.5], [-52.2, 75.5]] : [[52, -2.2], [64.8, -2.2], [61.4, 75.3], [48, 74.4]], long = [a, b, c, d];
    p.each(long, (s, to) => { if (to === (e < 0 ? 'w' : 'e')) wing(s, { n: 20 }); else if (to === 's') wing(s, { n: 3, columns: false }); else if (to !== 'n') plain(s); });
    p.flat(long, TOP, SLATE); p.slopes([[a[0], a[1] + 4], [d[0], d[1] - 0.8], [c[0], c[1] - 0.8], [b[0], b[1] + 4]].map(([u, w], i) => [u + (i < 2 ? 1 : -1) * e * 0.8, w]), TOP, 2.9, KIND.SHEET, SLATE);
    // The block in the middle of it, a storey of roof higher.
    const mid = e < 0 ? rect(-66.9, 23.9, -46.4, 39.7) : rect(43, 24.6, 65.6, 38.2);
    p.each(mid, (s, to) => { if (to === (e < 0 ? 'w' : 'e')) wing(s, { n: 4, columns: false }); else plain(s); });
    p.flat(mid, TOP, SLATE); const h = p.wider(mid, -0.8); p.hip(Math.min(...h.map(q => q[0])), Math.min(...h.map(q => q[1])), Math.max(...h.map(q => q[0])), Math.max(...h.map(q => q[1])), TOP, 4.4, KIND.SHEET, SLATE, { over: 0 });
  }

  // The house in the middle: doors and niches, a low storey, a hall of tall windows between eight columns, the name over it.
  const hall = rect(-14.6, -10.4, 14.7, 12.3), F = 6.9, G = 11.0, H = 17.6, K = 20.4;
  p.each(hall, (s, to) => {
    if (to !== 'n') {
      const at = p.bays(1, s.l - 1, to === 's' ? 7 : 5);
      p.storey(s, 0, s.l, -1.5, 11, { kind: KIND.STONE, tone: GREY }); p.storey(s, 0, s.l, 11, H, { at: to === 's' ? at : [3], kind: KIND.STONE, tone: GREY, half: 0.7, sill: 12.4, head: 15, round: true, trim: 0.25, trimTone: LIGHT, sash });
      p.entablature(s, 0, s.l, H, K - H, 0.15, GREY, { step: 1.1, reach: 0.9 }); p.rail(s, 0, s.l, K, 0.2, PALE, { high: 1.2, post: 4 }); return;
    }
    const c = s.l / 2, E = [-10.4, -3.5, 3.5, 10.4].map(t => c + t), B = [-6.95, 0, 6.95].map(t => c + t), COL = [-11.9, -8.9, -5, -2, 2, 5, 8.9, 11.9].map(t => c + t);
    p.storey(s, 0, s.l, -1.5, 0.75, { kind: KIND.STONE, tone: PALE });
    // Between the doors two niches; at the ends two small windows.
    let from = 0;
    for (const [t, o] of [[E[0], { half: 0.58, sill: 2.7, head: 4.6, sash, panes: [2, 3], key: true }], [B[0], 1], [E[1], 2], [B[1], 1], [E[2], 2], [B[2], 1], [E[3], { half: 0.58, sill: 2.7, head: 4.6, sash, panes: [2, 3], key: true }]]) {
      const to_ = t === E[3] ? s.l : t + 1.75;
      p.storey(s, from, to_, 0.75, F - 1.3, { at: [t], kind: KIND.STONE, tone: LIGHT, trim: 0.24, trimTone: PALE, deep: 0.4, ...(o === 1 ? { half: 1.12, sill: 0.76, head: 3.65, round: true, glass: KIND.WINDOW, sash: DOOR, panes: [2, 3], key: true, deep: 0.7 } : o === 2 ? { half: 0.92, sill: 1.5, head: 3.5, round: true, glass: KIND.PLASTER, sash: LIGHT, deep: 0.5 } : o) });
      from = to_;
    }
    p.storey(s, 0, s.l, F - 1.3, F - 0.35, { kind: KIND.PLASTER, tone: GREY });
    for (const t of COL) s.strip(t - 0.42, t + 0.42, 0.4, F - 1.3, 0.18, KIND.STONE, LIGHT);
    s.strip(-0.35, s.l + 0.35, F - 0.35, F, 0.42, KIND.PLASTER, LIGHT); p.under(s, 0, s.l, F - 0.35, 0.42, GREY);
    p.storey(s, 0, s.l, F, G - 0.3, { at: [...E, ...B], kind: KIND.STONE, tone: GREY, half: 0.72, sill: 7.6, head: 9.9, sash, panes: [2, 3], trim: 0.2, trimTone: LIGHT, key: true, ledge: 0.14 });
    s.strip(-0.3, s.l + 0.3, G - 0.3, G, 0.62, KIND.PLASTER, LIGHT); p.under(s, 0, s.l, G - 0.3, 0.62, GREY);
    from = 0;
    for (const [t, big] of [[E[0], 0], [B[0], 1], [E[1], 0], [B[1], 1], [E[2], 0], [B[2], 1], [E[3], 0]]) {
      const to_ = t === E[3] ? s.l : t + (big ? 1.95 : 1.55);
      p.storey(s, from, to_, G, H, { at: [t], kind: KIND.STONE, tone: GREY, trim: big ? 0.3 : 0.22, trimTone: LIGHT, key: true, round: true, sash, half: big ? 1.18 : 0.62, sill: big ? 11.9 : 11.8, head: big ? 14.9 : 13.6, panes: big ? [3, 5] : [2, 3], deep: 0.45 });
      if (!big) { s.strip(t - 0.62, t + 0.62, 14.95, 16.6, 0.08, KIND.PLASTER, LIGHT); s.pane(t - 0.42, t + 0.42, 15.15, 16.35, 0.1, KIND.PLASTER, GREY); s.arch(t, 0.62, 16.68, 16.7, 0.1, KIND.PLASTER, LIGHT, 6); }
      from = to_;
    }
    for (const t of COL) p.column(s, t, 0.42, G, H, 0.4, PALE, { cap: LIGHT });
    for (const t of [0.9, s.l - 0.9]) s.strip(t - 0.9, t + 0.9, G, H, 0.2, KIND.STONE, GREY);
    p.entablature(s, 0, s.l, H, K - H, 0.62, GREY, { step: 0.72, reach: 1.0 });
    // The low wall over the ledge, grilles in it, and the gilded name.
    s.strip(0.4, s.l - 0.4, K, K + 0.35, 0.3, KIND.PLASTER, PALE);
    for (const [a, b] of [[0.4, 5.4], [s.l - 5.4, s.l - 0.4]]) p.bar(s, a, b, K + 0.35, K + 1.5, 0.05, 0.28, PALE);
    for (const [a, b] of [[5.4, c - 5.2], [c + 5.2, s.l - 5.4]]) p.rail(s, a, b, K + 0.3, 0.05, PALE, { high: 1.2, post: 9, thick: 0.2 });
    p.bar(s, c - 5.2, c + 5.2, K + 0.3, K + 2.35, 0.1, 0.45, PALE); p.bar(s, c - 5.35, c + 5.35, K + 2.35, K + 2.6, 0.1, 0.62, LIGHT);
    p.letters(s, 'MIMARA', c, K + 0.75, 1.15, 0.62, GOLD, { wide: 1.0, gap: 1.5, weight: 0.8, kind: KIND.PAINT });
    for (const t of [2.5, 5.1, s.l - 5.1, s.l - 2.5]) { const q = s.at(t, 0.05); p.box(...q, K + 1.5, K + 1.75, 0.42, 0.42, KIND.PLASTER, PALE); p.urn(...q, K + 1.75, 1.0, LIGHT); }
    // Low walls of black stone either side of the steps (web/furniture.js has those).
    for (const t of [c - 12, c + 12]) { p.box(...s.at(t, 3.4), -1.2, 1.35, 2.5, 0.3, KIND.PAINT, [38, 38, 40]); }
    p.letters(p.side(s.at(c + 9.5, 3.72), s.at(c + 14.5, 3.72)), 'MUZEJ MIMARA', 2.5, 0.85, 0.2, 0.02, GOLD);
  });
  p.flat(hall, K, SLATE); p.hip(-13.2, -8.8, 13.3, 11, K, 6.2, KIND.SHEET, SLATE, { over: 0, end: 7 });
  // Behind it in the yard: the way through, the old gymnasium across, two flat halls.
  const yard = (ring, top, roof) => { p.each(ring, s => p.storey(s, 0, s.l, -1.5, top, { at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.6))), tone: PALE, half: 0.65, sill: Math.max(1.2, top - 4), head: Math.max(2.4, top - 1.6), sash, panes: [2, 3], flush: true })); if (!roof) p.flat(ring, top, SLATE); };
  yard(rect(-19.2, 14.9, -9, 27.2), 6.5); yard(rect(9.1, 14.8, 18.9, 27.2), 6.5); yard(rect(-9, 12.2, 9, 30.1), 7.8); yard(rect(-5, 14.8, 5, 27.3), 12.2, 1); p.hip(-5, 14.8, 5, 27.3, 12.2, 2.6, KIND.SHEET, SLATE);
  yard(rect(-19.6, 30.1, 19.8, 44.3), 7.7, 1); p.hip(-19.6, 30.1, 19.8, 44.3, 7.7, 3.2, KIND.SHEET, SLATE); yard(rect(-6.6, 44.3, 7.1, 50.7), 7.7, 1); p.hip(-6.6, 40, 7.1, 50.7, 7.7, 2.9, KIND.SHEET, SLATE);
}

// ---------- The Museum of Arts and Crafts (1888) ----------
export const MUO = { x: -673, z: 406, foot: [-655, 407], gids: [53704, 53928, 54038, 53633] };
export function muoMesh(m, KIND) {
  const p = palace(m, KIND, 1.654), { rect } = p;
  const WALL = [214, 194, 142], OCHRE = [198, 158, 104], RED = [156, 98, 74], LIGHT = [220, 206, 164], WHITE = [214, 210, 200], TILE = [142, 84, 66], RIDGE = [92, 84, 74], SASH = [70, 44, 38], DOOR = [46, 36, 30];
  const PLINTH = 1.9, BELT = 7.0, EAVE = 17.9;
  // The order every front keeps, n bays from t0 to t1: `grand` for the ends and the middle, with pilasters on pedestals over a
  // storey of dressed stone, plain for the stretches between.
  function front(s, t0, t1, n, { grand = true, out = 0, flush = false, skip = -1 } = {}) {
    const at = p.bays(t0 + (grand ? 1.0 : 0.3), t1 - (grand ? 1.0 : 0.3), n), low = grand ? OCHRE : WALL, o = { out, sash: SASH, trimTone: LIGHT, flush }, ground = at.filter((_, i) => i !== skip);
    p.storey(s, t0, t1, -1.5, PLINTH, { ...o, at: ground, kind: KIND.STONE, tone: OCHRE, half: 0.5, sill: 0.5, head: 1.35, panes: [2, 1], sash: [60, 56, 50], flush: true });
    s.strip(t0, t1, PLINTH - 0.1, PLINTH + 0.1, out + 0.12, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, PLINTH + 0.1, BELT - 0.35, { ...o, at: ground, kind: KIND.STONE, tone: low, half: 0.62, sill: 3.05, head: 5.05, round: true, panes: [2, 3], trim: 0.2, key: true, ledge: 0.14 });
    s.strip(t0 - 0.1, t1 + 0.1, BELT - 0.35, BELT, out + 0.32, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, BELT, 12.4, { ...o, at, tone: WALL, half: 0.62, sill: 8.0, head: 10.45, round: true, panes: [2, 3], trim: 0.24, key: true, ledge: 0.14 });
    if (!grand) s.strip(t0, t1, 12.35, 12.55, out + 0.14, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, 12.4, 16, { ...o, at, tone: WALL, half: 0.58, sill: 13.35, head: 15.3, panes: [2, 3], trim: 0.16, ledge: 0.16 });
    // The frieze: red terracotta by turns with a swag.
    p.storey(s, t0, t1, 16, 17.15, { out, tone: WALL }); s.strip(t0, t1, 15.9, 16.02, out + 0.1, KIND.PLASTER, LIGHT);
    for (let k = 0, q = Math.max(2, Math.round((t1 - t0) / 1.9)); k < q; k++) { const t = t0 + (k + 0.5) * (t1 - t0) / q; if (k % 2) s.pane(t - 0.7, t + 0.7, 16.3, 16.9, out + 0.03, KIND.PLASTER, RED); else for (const [e, y] of [[-0.5, 16.75], [-0.25, 16.5], [0, 16.42], [0.25, 16.5], [0.5, 16.75]]) s.pane(t + e - 0.14, t + e + 0.14, y - 0.09, y + 0.12, out + 0.04, KIND.PLASTER, RED); }
    s.strip(t0 - 0.35, t1 + 0.35, 17.15, 17.45, out + 0.35, KIND.PLASTER, LIGHT); s.strip(t0 - 0.75, t1 + 0.75, 17.45, EAVE, out + 0.8, KIND.PLASTER, LIGHT); p.under(s, t0 - 0.75, t1 + 0.75, 17.45, out + 0.8, LIGHT);
    if (!grand) return;
    const between = [t0 + 0.45, t0 + 1.25, ...at.slice(1).map((t, i) => (t + at[i]) / 2), t1 - 1.25, t1 - 0.45];
    for (const t of between) {
      s.strip(t - 0.4, t + 0.4, BELT, 8.8, out + 0.22, KIND.PLASTER, OCHRE); s.pane(t - 0.3, t + 0.3, 7.35, 8.45, out + 0.24, KIND.PLASTER, RED);
      s.strip(t - 0.3, t + 0.3, 8.8, 15.35, out + 0.14, KIND.PLASTER, OCHRE); s.strip(t - 0.36, t + 0.36, 8.8, 9.15, out + 0.2, KIND.PLASTER, OCHRE); s.strip(t - 0.38, t + 0.38, 15.35, 15.95, out + 0.22, KIND.PLASTER, RED); s.pane(t - 0.26, t + 0.26, 11.2, 11.65, out + 0.17, KIND.PLASTER, RED);
    }
  }
  // A roof that swings out at its foot, steep above.
  function bell(ring, y, rise, end, along) {
    const r = p.wider(ring, 0.75), i = p.wider(ring, -0.7); p.walls(r, y, y + 0.95, KIND.TILES, TILE, i); p.lid(r, y - 0.02, KIND.PLASTER, LIGHT);
    const [a, b, c, d] = along ? i : [i[1], i[2], i[3], i[0]], top = p.slopes([a, b, c, d], y + 0.95, rise - 0.95, KIND.TILES, TILE, { end });
    for (const q of top) p.lathe(...q, y + rise - 0.15, [[0.16, 0], [0.07, 0.35], [0.05, 1.2], [0.2, 1.35], [0.04, 1.6], [0.02, 2.4]], KIND.PAINT, [48, 46, 46], 6);
    return top;
  }
  const dormer = (u, w, y, a, b) => { const s = p.side([u + b * 0.4 + a * 0.02, w - a * 0.4 + b * 0.02], [u - b * 0.4 + a * 0.02, w + a * 0.4 + b * 0.02]); s.strip(0, s.l, y, y + 0.9, 0.25, KIND.PLASTER, RIDGE); s.pane(0.14, s.l - 0.14, y + 0.12, y + 0.78, 0.27, KIND.PAINT, [36, 34, 34]); s.arch(s.l / 2, 0.42, y + 0.9, y + 0.9, 0.25, KIND.PAINT, RIDGE, 5); };
  const stack = (u, w, y) => { p.box(u, w, y - 1.5, y, 1.25, 0.42, KIND.TILES, [150, 82, 62]); p.box(u, w, y, y + 0.18, 1.4, 0.55, KIND.PLASTER, [166, 96, 74]); for (let k = -2; k < 3; k++) p.box(u + k * 0.5, w, y + 0.18, y + 0.55, 0.13, 0.36, KIND.PLASTER, [150, 82, 62]); p.box(u, w, y + 0.55, y + 0.68, 1.35, 0.5, KIND.PLASTER, [166, 96, 74]); };

  // ---- The long front to the theatre.
  const C = 0.35;
  const row = p.side([C - 31.4, -6], [C + 31.4, -6]);
  for (const [a, b] of [[0, 14.1], [48.7, 62.8]]) front(row, a, b, 4, { grand: false, skip: a ? 0 : 3 });
  for (const t of [13.2 - 0.95, 48.7 + 1.85]) { row.arch(t, 0.95, 0.9, 4.6, 0.06, KIND.PLASTER, LIGHT); row.arch(t, 0.74, 0.9, 4.6, 0.1, KIND.PAINT, DOOR); for (let k = 0; k < 5; k++) p.box(...row.at(t, 0.35 + 0.28 * (4 - k)), -1, 0.18 * (k + 1), 1.1, 0.15 + 0.14 * (4 - k), KIND.STONE, WHITE); }
  p.walls(p.wider(rect(C - 33, -6, C + 33, 6.4), 0), EAVE - 0.4, EAVE, KIND.PLASTER, LIGHT);
  for (const e of [-1, 1]) {
    const U = (a, b) => rect(Math.min(C + e * a, C + e * b), -6, Math.max(C + e * a, C + e * b), 6.4);
    p.hip(...(e < 0 ? [C - 34, -6, C - 12, 6.4] : [C + 12, -6, C + 34, 6.4]), EAVE, 4.4, KIND.TILES, TILE, { over: 0.75, gable: [true, true], wall: TILE });
    stack(C + e * 26.5, 0.4, 24.0); stack(C + e * 18.6, 0.4, 24.0); for (const t of [21, 27.5]) dormer(C + e * t, -4.6, EAVE + 1.4, 0, -1);
    // Behind it the same wall, to the yard.
    p.each(U(17, 31.6), (s, to) => { if (to === 's') front(s, 0, s.l, 4, { grand: false, flush: true }); });
    // The house at the corner under its steep roof, three bays to the side street.
    const end = rect(...(e < 0 ? [-42.1, -6.6, -31.1, 7.1] : [31.9, -6.6, 42.7, 7.2]));
    p.each(end, (s, to) => { if (to === 'n') front(s, 0, s.l, 2); else if (to === (e < 0 ? 'w' : 'e')) front(s, 0, s.l, 3); else p.storey(s, 0, s.l, -1.5, EAVE, { tone: WALL }); });
    const top = bell(end, EAVE, 8.3, 6.0, false); stack(top[0][0], top[0][1] + 5, 23.6);
    dormer((end[0][0] + end[1][0]) / 2, -4.9, EAVE + 2.4, 0, -1); dormer(e < 0 ? -40.4 : 41, 0.3, EAVE + 2.4, e, 0);
  }
  const mid = p.side([C - 17.3, -7.4], [C + 17.3, -7.4]);
  front(mid, 0, 9.7, 2); front(mid, mid.l - 9.7, mid.l, 2);
  for (const u of [C - 17.3, C + 17.3]) p.walls([[u, -7.4], [u, -5.9]], -1.5, EAVE, KIND.PLASTER, WALL);
  bell(rect(C - 17.3, -7.4, C + 17.3, 6.8), EAVE, 9.0, 6.6, true); for (const e of [-1, 1]) dormer(C + e * 12.6, -5.7, EAVE + 2.6, 0, -1);
  p.each(rect(C - 17.3, -7, C + 17.3, 8.9), (s, to) => { if (to === 's') front(s, 0, s.l, 8, { grand: false, flush: true }); });
  // ---- Its middle: the portal between white columns, and over the eaves a gable of the Renaissance.
  const body = rect(C - 7.65, -10.5, C + 7.65, -5); p.each(body, (s, to) => {
    if (to === 's') return;
    if (to !== 'n') { front(s, 0, s.l, 1, { flush: true }); return; }
    const c = s.l / 2;
    front(s, 0, s.l, 3, { skip: 1 });
    p.storey(s, c - 1.5, c + 1.5, 0.3, 5.9, { out: 0.1, at: [c], kind: KIND.STONE, tone: LIGHT, half: 1.05, sill: 0.35, head: 3.7, round: true, glass: KIND.WINDOW, sash: DOOR, panes: [2, 4], deep: 0.7, trim: 0.22, trimTone: WHITE });
    for (const e of [-1, 1]) { p.box(...s.at(c + e * 2.05, 1.2), -1, 1.7, 0.5, 0.5, KIND.STONE, WHITE); p.column(s, c + e * 2.05, 1.2, 1.7, 5.9, 0.3, WHITE); s.strip(c + e * 2.05 - 0.4, c + e * 2.05 + 0.4, -1, 5.9, 0.45, KIND.PLASTER, WHITE); }
    for (let k = 0; k < 3; k++) p.box(...s.at(c, 1.0 + 0.3 * (2 - k)), -1, 0.13 * (k + 1), 1.7, 0.5 + 0.15 * (2 - k), KIND.STONE, WHITE);
    s.strip(c - 2.6, c + 2.6, 5.9, 6.7, 1.65, KIND.PLASTER, WHITE); s.strip(c - 2.85, c + 2.85, 6.7, 6.95, 1.9, KIND.PLASTER, WHITE); p.under(s, c - 2.6, c + 2.6, 5.9, 1.65, WHITE);
    s.strip(c - 1.0, c + 1.0, 6.95, 9.4, 0.5, KIND.PLASTER, WHITE); s.disc(c, 8.1, 0.72, 0.55, KIND.PLASTER, LIGHT); for (const e of [-1, 1]) { s.disc(c + e * 1.35, 7.6, 0.6, 0.4, KIND.PLASTER, WHITE); p.urn(...s.at(c + e * 2.4, 1.3), 6.95, 0.75, WHITE); }
    s.strip(c - 1.3, c + 1.3, 9.4, 9.6, 0.65, KIND.PLASTER, WHITE); { const v = [[-1.3, 9.6], [1.3, 9.6], [0, 10.5]].map(([a, y]) => m.vertex(s.on(c + a, y, 0.62), m.normal(s.on(0, 0, 0), s.on(0, 0, 1)), KIND.PLASTER, [a, y], WHITE)); m.tri(...v); }
    s.strip(c - 1.55, c + 1.55, 11.05, 12.3, 0.16, KIND.PLASTER, WHITE); s.pane(c - 1.4, c + 1.4, 11.2, 12.15, 0.18, KIND.PLASTER, LIGHT); p.letters(s, 'MUZEJ', c, 11.8, 0.24, 0.2, RED); p.letters(s, 'ZA UMJETNOST I OBRT', c, 11.35, 0.22, 0.2, RED);
    // The gable: a wall with a niche and a statue in it, scrolls at its shoulders, a smaller storey on top.
    p.bar(s, 0, s.l, EAVE, EAVE + 1.05, 0.2, 0.35, WALL); p.bar(s, 0, s.l, EAVE + 1.05, EAVE + 1.25, 0.2, 0.5, LIGHT);
    const Y = EAVE + 1.25, back = p.side(s.at(s.l, -0.35), s.at(0, -0.35));
    p.storey(s, c - 3.2, c + 3.2, Y, 24.3, { out: 0.2, at: [c], tone: WALL, half: 1.25, sill: 19.95, head: 22.1, round: true, deep: 0.5, glass: KIND.PLASTER, sash: LIGHT, trim: 0.2, trimTone: LIGHT }); p.storey(back, c - 3.2, c + 3.2, Y, 24.3, { tone: WALL });
    for (const e of [-1, 1]) {
      const q = p.side(s.at(c + 3.2 * e, e > 0 ? -0.35 : 0.2), s.at(c + 3.2 * e, e > 0 ? 0.2 : -0.35)); p.storey(q, 0, q.l, Y, 24.3, { tone: WALL });
      s.strip(c + e * 2.55 - 0.32, c + e * 2.55 + 0.32, Y, 23.7, 0.34, KIND.PLASTER, OCHRE); s.strip(c + e * 2.55 - 0.38, c + e * 2.55 + 0.38, 23.2, 23.7, 0.4, KIND.PLASTER, WHITE);
      for (const [d, y, r] of [[4.35, 20.75, 1.3], [3.75, 22.6, 0.62], [5.3, 19.75, 0.55]]) for (const o of [0.24, -0.2]) s.disc(c + e * d, y, r, o, KIND.PLASTER, WHITE); s.disc(c + e * 4.35, 20.75, 0.85, 0.27, KIND.PLASTER, LIGHT); s.disc(c + e * 4.35, 20.75, 0.5, 0.3, KIND.PLASTER, WHITE);
      const [u, w] = s.at(c + e * 6.95, -0.1); p.box(u, w, Y, Y + 0.7, 0.55, 0.5, KIND.PLASTER, WHITE); p.lathe(u, w, Y + 0.7, [[0.5, 0], [0.22, 0.25], [0.34, 0.6], [0.2, 0.9], [0.09, 2.4], [0.2, 2.6], [0.03, 3.0]], KIND.PLASTER, WHITE, 6);
      p.lathe(...s.at(c + e * 2.7, 0), 24.75, [[0.28, 0], [0.3, 0.5], [0.12, 0.9], [0.03, 1.9]], KIND.PLASTER, WHITE, 6); for (const o of [0.24, -0.2]) s.disc(c + e * 1.75, 25.5, 0.62, o, KIND.PLASTER, WHITE);
    }
    p.bar(s, c - 3.6, c + 3.6, 24.3, 24.75, -0.05, 0.6, LIGHT); p.bar(s, c - 1.35, c + 1.35, 24.75, 27.0, -0.05, 0.4, WHITE); s.pane(c - 0.95, c + 0.95, 25.0, 26.7, 0.37, KIND.PLASTER, WALL); p.bar(s, c - 1.6, c + 1.6, 27.0, 27.25, -0.05, 0.5, WHITE);
    for (const o of [0.4, -0.5]) s.arch(c, 1.4, 27.25, 27.25, o, KIND.PLASTER, WHITE); p.lathe(...s.at(c, -0.05), 28.5, [[0.3, 0], [0.1, 0.25], [0.24, 0.6], [0.03, 1.5]], KIND.PLASTER, WHITE, 6);
    p.box(...s.at(c, -0.05), 19.95, 20.25, 1.0, 0.24, KIND.PLASTER, WHITE); p.figure(...s.at(c, 0), 20.25, 2.45, WHITE); for (const e of [-1, 1]) p.figure(...s.at(c + e * 0.75, 0.12), 20.25, 1.25, WHITE);
  });
  // ---- The wings round the yards.
  for (const [ring, flank, far] of [[rect(-40.1, 7.1, -28.8, 39.7), 'w', false], [rect(29.7, 7.2, 41.1, 55.8), 'e', true]]) {
    p.each(ring, (s, to) => { if (to === flank) front(s, 0, s.l, Math.round(s.l / 3.6), { grand: false }); else if (to !== 'n') front(s, 0, s.l, Math.max(1, Math.round(s.l / 4.4)), { grand: false, flush: true }); });
    p.hip(ring[0][0], 1, ring[1][0], far ? 62 : 39.7, EAVE, 4.4, KIND.TILES, TILE, { over: 0.75, gable: [true, false], wall: TILE });
    stack((ring[0][0] + ring[1][0]) / 2, 22, 24); if (far) stack((ring[0][0] + ring[1][0]) / 2, 42, 24);
  }
  const south = rect(29.6, 55.8, 42.8, 69); p.each(south, (s, to) => front(s, 0, s.l, 3, { flush: to === 'w' })); bell(south, EAVE, 8.3, 6.2, true);
  const hall = rect(-22.4, 26.3, 23, 39.1), old = { tone: WALL, half: 0.7, sash: SASH, panes: [2, 3], flush: true };
  p.each(hall, s => p.storey(s, 0, s.l, -1.5, 11.9, { ...old, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 4))), sill: 7.2, head: 9.6 })); p.hip(-22.4, 26.3, 23, 39.1, 11.9, 4.4, KIND.TILES, TILE, { gable: [true, true], wall: WALL });
  for (const [ring, top, rise] of [[rect(-40.1, 39.7, -28.6, 65.6), 7.6, 4.4], [rect(-28.6, 47.8, 29.6, 61.3), 4.6, 5.5]]) { p.each(ring, s => p.storey(s, 0, s.l, -1.5, top, { ...old, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.8))), sill: 1.4, head: 3.4 })); p.hip(ring[0][0], ring[0][1], ring[2][0], ring[2][1], top, rise, KIND.TILES, TILE); }
  p.each(rect(23, 39.1, 29.7, 49.2), s => p.storey(s, 0, s.l, -1.5, 16.4, { tone: WALL })); p.flat(rect(23, 39.1, 29.7, 49.2), 16.4, RIDGE);
  for (const [ring, top] of [[rect(-5, 6.4, 6, 17.7), 11.2], [rect(-1.7, 17.7, 2.6, 26.3), 4.4], [rect(5.8, 39.1, 17.9, 47.8), 4.4]]) { p.each(ring, s => p.storey(s, 0, s.l, -1.5, top, { tone: WALL })); p.flat(ring, top, RIDGE); }
}

// ---------- The Ethnographic Museum (1903, built as the Trade Museum) ----------
export const ETNO = { x: -630, z: 523.6, foot: [-624, 523], gids: [51114] };
export function etnoMesh(m, KIND) {
  const p = palace(m, KIND, Math.PI / 2 - 0.0103), { rect } = p;
  const BEIGE = [196, 184, 158], LIGHT = [206, 196, 172], SASH = [76, 44, 34], TILE = [150, 92, 74], DARK = [52, 56, 60], GOLD = [206, 164, 76], ZINC = [120, 116, 110];
  const BELT = 7.0, TOP = 14.9, wide = { half: 1.12, sash: SASH, panes: [3, 4], deep: 0.32 };
  // One stretch of the front: broad windows below in dressed stone, the like above between piers with a wreath on each.
  function front(s, t0, t1, n, { out = 0, top = TOP, wall = 0.95 } = {}) {
    const at = p.bays(t0, t1, n), step = (t1 - t0) / n;
    p.storey(s, t0, t1, -1.5, 1.5, { out: out + 0.12, kind: KIND.STONE, tone: LIGHT });
    p.storey(s, t0, t1, 1.5, BELT - 0.45, { ...wide, out, at, kind: KIND.STONE, tone: BEIGE, sill: 2.1, head: 5.5, ledge: 0.16 });
    s.strip(t0, t1, BELT - 0.45, BELT - 0.2, out + 0.18, KIND.PLASTER, LIGHT); s.strip(t0 - 0.1, t1 + 0.1, BELT - 0.2, BELT, out + 0.36, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, BELT, top - 1.1, { ...wide, out, at, tone: BEIGE, sill: 8.4, head: 11.7, ledge: 0.14, trim: 0.14, trimTone: LIGHT });
    for (const t of at) { s.strip(t - 1.1, t + 1.1, 12.1, 13.3, out + 0.07, KIND.PLASTER, LIGHT); s.arch(t, 0.42, 12.5, 13.1, out + 0.12, KIND.PLASTER, BEIGE, 6); s.disc(t, 12.55, 0.42, out + 0.12, KIND.PLASTER, BEIGE, 10); for (const e of [-1, 1]) s.pane(t + e * 0.82 - 0.2, t + e * 0.82 + 0.2, 12.3, 13.05, out + 0.1, KIND.PLASTER, BEIGE); }
    for (let i = 0; i <= n; i++) {
      const t = Math.min(t1 - 0.42, Math.max(t0 + 0.42, t0 + i * step));
      s.strip(t - 0.4, t + 0.4, BELT, 13.6, out + 0.1, KIND.PLASTER, LIGHT); s.pane(t - 0.26, t + 0.26, 7.4, 11.9, out + 0.12, KIND.PLASTER, BEIGE);
      s.disc(t, 12.7, 0.44, out + 0.2, KIND.PLASTER, LIGHT, 12); s.disc(t, 12.7, 0.24, out + 0.22, KIND.PLASTER, BEIGE, 10); for (let k = 0; k < 3; k++) s.strip(t - 0.26, t + 0.26, 8.0 + k * 0.17, 8.09 + k * 0.17, out + 0.17, KIND.PLASTER, LIGHT);
    }
    p.entablature(s, t0, t1, top - 1.1, 1.1, out + 0.12, BEIGE, { step: 0.85, reach: 0.7 });
    p.bar(s, t0, t1, top, top + wall, out + 0.1, 0.18, BEIGE); for (let t = t0 + 0.6; t < t1 - 0.5; t += 0.85) s.pane(t - 0.3, t + 0.3, top + 0.25, top + wall - 0.2, out + 0.3, KIND.PLASTER, LIGHT);
    for (let i = 0; i <= n; i++) { const [u, w] = s.at(t0 + i * step, out + 0.1); p.box(u, w, top, top + wall + 0.12, 0.42, 0.3, KIND.PLASTER, LIGHT); p.box(u, w, top + wall + 0.12, top + wall + 0.5, 0.26, 0.34, KIND.PLASTER, BEIGE); }
  }
  const s = p.side([-22.9, 0], [23.1, 0]), c = 23.1;
  front(s, 6.9, 17.3, 3); front(s, 28.9, 39.2, 3);
  for (const [a, b] of [[0, 6.9], [39.2, 46]]) { front(s, a, b, 1, { out: 0.9, top: TOP + 0.9, wall: 1.1 }); for (const t of [a, b]) p.walls([s.at(t, 0), s.at(t, 0.9)], -1.5, TOP + 2, KIND.PLASTER, BEIGE); }
  // ---- The middle: two piers that rise over the eaves, the great window between them under a bowed ledge.
  const L = c - 5.8, R = c + 5.8, out = 0.55;
  p.storey(s, L, R, -1.5, BELT - 0.1, { out, at: [c], kind: KIND.STONE, tone: BEIGE, half: 1.55, sill: 0.15, head: 5.1, sash: SASH, panes: [3, 3], deep: 0.8 });
  p.letters(s, 'ETNOGRAFSKI MUZEJ', c, 5.75, 0.36, out + 0.05, GOLD, { gap: 2, weight: 0.8 });
  m.quad(s.on(c - 2.3, 5.45, out), s.on(c + 2.3, 5.45, out), s.on(c + 2.5, 5.3, out + 1.9), s.on(c - 2.5, 5.3, out + 1.9), KIND.LIGHTS, [[0, 0], [4.6, 0], [4.8, 1.9], [0, 1.9]]);
  s.strip(L - 0.2, R + 0.2, BELT - 0.4, BELT, out + 0.7, KIND.PLASTER, LIGHT); p.under(s, L, R, BELT - 0.4, out + 0.7, LIGHT);
  p.storey(s, L, R, BELT, 16.2, { out, at: [c], tone: BEIGE, half: 2.45, sill: 8.0, head: 11.3, round: true, sash: SASH, panes: [6, 7], deep: 0.5, trim: 0.3, trimTone: LIGHT, n: 10 });
  for (const e of [-1, 1]) s.strip(c + e * 0.95 - 0.22, c + e * 0.95 + 0.22, 8.0, 13.2, out - 0.1, KIND.PLASTER, LIGHT);
  s.strip(c - 2.45, c + 2.45, 11.2, 11.65, out - 0.05, KIND.PLASTER, LIGHT); s.strip(c - 0.95, c + 0.95, 13.2, 15.2, out + 0.3, KIND.PLASTER, LIGHT); s.pane(c - 0.7, c + 0.7, 13.6, 14.9, out + 0.33, KIND.PLASTER, BEIGE);
  // The balcony with its grille of stone.
  s.strip(c - 3, c + 3, BELT, BELT + 0.15, out + 0.85, KIND.PLASTER, LIGHT); s.strip(c - 3, c + 3, BELT + 0.95, BELT + 1.1, out + 0.85, KIND.PLASTER, LIGHT); s.pane(c - 3, c + 3, BELT + 0.15, BELT + 0.95, out + 0.5, KIND.PAINT, [92, 86, 76]);
  for (let k = 0; k < 5; k++) { const a = c - 3 + 1.2 * k, q = (t, y) => s.on(a + t, BELT + 0.15 + y, out + 0.82); s.pane(a - 0.08, a + 0.08, BELT + 0.15, BELT + 0.95, out + 0.84, KIND.PLASTER, LIGHT); for (const [x0, x1] of [[0, 1.2], [1.2, 0]]) m.quad(q(x0, 0), q(x0 + 0.1, 0), q(x1 + 0.1, 0.8), q(x1, 0.8), KIND.PLASTER, null, LIGHT); }
  for (const e of [-1, 1]) {
    const t = c + e * 4.45;
    s.strip(t - 1.05, t + 1.05, BELT, 16.2, out + 0.65, KIND.PLASTER, BEIGE); s.strip(t - 1.2, t + 1.2, BELT, 9.1, out + 0.95, KIND.PLASTER, LIGHT); s.strip(t - 1.3, t + 1.3, 9.1, 9.3, out + 1.05, KIND.PLASTER, LIGHT);
    s.pane(t - 0.7, t + 0.7, 9.6, 13.2, out + 0.68, KIND.PLASTER, LIGHT); s.disc(t, 14.3, 0.72, out + 0.75, KIND.PLASTER, LIGHT, 14); s.disc(t, 14.3, 0.42, out + 0.78, KIND.PLASTER, BEIGE, 12); s.strip(t - 0.6, t + 0.6, 13.0, 13.3, out + 0.95, KIND.PLASTER, LIGHT);
    for (let k = 0; k < 4; k++) s.pane(t - 0.42 + k * 0.28 - 0.05, t - 0.42 + k * 0.28 + 0.05, 11.4, 12.9, out + 0.7, KIND.PLASTER, BEIGE);
    p.entablature(s, t - 1.05, t + 1.05, 16.1, 0.95, out + 0.7, BEIGE, { step: 0.6, reach: 0.75 });
    const [u, w] = s.at(t, out + 0.05); p.box(u, w, 17.05, 18.5, 0.85, 0.85, KIND.PLASTER, BEIGE); p.box(u, w, 18.5, 18.65, 0.98, 0.98, KIND.PLASTER, LIGHT);
    p.lathe(u, w, 18.65, [[0.5, 0], [0.42, 0.15], [0.3, 0.55], [0.36, 0.85], [0.56, 1.05], [0.62, 1.4], [0.5, 1.55], [0.1, 1.6]], KIND.PAINT, [40, 50, 48], 10); p.lathe(u, w, 19.68, [[0.6, 0], [0.63, 0.05], [0.6, 0.1]], KIND.PAINT, GOLD, 10); p.lathe(u, w, 18.95, [[0.42, 0], [0.44, 0.04], [0.42, 0.08]], KIND.PAINT, GOLD, 10);
  }
  for (let k = 0; k < 8; k++) { const f = q => [c - 3.4 + 6.8 * q / 8, 16.0 + 0.95 * Math.sin(q / 8 * Math.PI)], [a, b] = [f(k), f(k + 1)]; for (const [y0, y1, o] of [[-1.2, 0, out + 0.1], [0, 0.45, out + 0.75]]) { m.quad(s.on(a[0], a[1] + y0, o), s.on(b[0], b[1] + y0, o), s.on(b[0], b[1] + y1, o), s.on(a[0], a[1] + y1, o), KIND.PLASTER, null, y0 ? BEIGE : LIGHT); m.quad(s.on(a[0], a[1] + y1, 0), s.on(b[0], b[1] + y1, 0), s.on(b[0], b[1] + y1, o), s.on(a[0], a[1] + y1, o), KIND.PLASTER, null, LIGHT); m.quad(s.on(a[0], a[1] + y0, 0), s.on(b[0], b[1] + y0, 0), s.on(b[0], b[1] + y0, o), s.on(a[0], a[1] + y0, o), KIND.PLASTER, null, BEIGE); } }
  // Croatia on her throne with those who keep her crafts, over the ledge.
  p.box(...s.at(c, out - 0.2), 16.4, 17.7, 1.7, 0.6, KIND.PLASTER, LIGHT); p.figure(...s.at(c, out - 0.1), 17.7, 2.7, LIGHT); for (const e of [-1, 1]) { p.figure(...s.at(c + e * 0.95, out + 0.05), 17.4, 2.0, LIGHT, { arm: 0.3 }); p.figure(...s.at(c + e * 1.75, out + 0.05), 17.1, 1.6, LIGHT); }
  p.walls(rect(-5.8 + 0.2, -0.5, 5.8 + 0.2, 3.5), 14, 16.6, KIND.PLASTER, BEIGE);
  // The dome, black with a gilded band, over the hall behind.
  const ring = Array.from({ length: 24 }, (_, i) => [0.1 + 4.5 * Math.sin(i / 24 * 2 * Math.PI), 5.0 - 4.5 * Math.cos(i / 24 * 2 * Math.PI)]);
  p.walls(ring, 14, 18.6, KIND.PLASTER, DARK); p.band(ring, 0.12, 18.25, 18.5, GOLD, KIND.PAINT); p.dome(p.wider(ring, 0.05), [0.1, 5], 18.6, 4.1, KIND.SHEET, DARK, { rows: 7, end: 0.05 });
  for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * 2 * Math.PI, d = p.side([0.1 + 4.5 * Math.sin(a - 0.05), 5 - 4.5 * Math.cos(a - 0.05)], [0.1 + 4.5 * Math.sin(a + 0.05), 5 - 4.5 * Math.cos(a + 0.05)]); d.disc(d.l / 2, 19.0, 0.2, 0.09, KIND.PAINT, GOLD, 8); }
  // ---- The long red roof behind it all, and the wings to the yard.
  const F = 1.3, G = 14.2, H = 17.7, y0 = 15.1, y1 = 23, at = (u, w, y) => p.P(u, w, y), up = Math.hypot(G - F, y1 - y0);
  m.quad(at(-22.9, F, y0), at(23.4, F, y0), at(23.4, G, y1), at(-22.9, G, y1), KIND.TILES, [[0, 0], [46.3, 0], [46.3, up], [0, up]], TILE); m.quad(at(-22.9, H, 20.8), at(23.4, H, 20.8), at(23.4, G, y1), at(-22.9, G, y1), KIND.TILES, [[0, 0], [46.3, 0], [46.3, 4.2], [0, 4.2]], TILE);
  p.lid(rect(-22.9, 0, 23.1, F + 0.4), TOP + 0.15, KIND.PAINT, ZINC);
  const body = [[-22.9, 0.2], [23.2, 0.2], [23.6, 28.7], [14.4, 23.5], [14.4, 17.3], [5, 17.4], [5, 24.8], [-3.9, 24.8], [-3.9, 17.6], [-12, 17.6], [-12, 28.3], [-22.9, 28.3]];
  p.each(body, (q, to) => { if (to === 'n') return; p.storey(q, 0, q.l, -1.5, to === 's' || q.l < 9 ? 20.8 : 15.4, { at: to === 's' ? p.bays(0, q.l, Math.max(1, Math.round(q.l / 3.4))) : [], tone: BEIGE, half: 0.75, sill: 9, head: 11.4, sash: SASH, panes: [2, 3], flush: true }); });
  for (const e of [-22.9, 23.4]) m.quad(at(e, 0.2, 15.1), at(e, H, 15.1), at(e, H, 20.8), at(e, G, y1), KIND.PLASTER, null, BEIGE);
  p.hip(-3.9, 12, 5, 24.8, 20.8, 2.2, KIND.TILES, TILE, { gable: [true, true], wall: BEIGE }); p.flat(rect(-22.9, 17.6, -12, 28.3), 19.5, ZINC);
  p.lid([[14.4, 17.3], [23.5, 17.4], [23.6, 28.7], [14.4, 23.5]], 21.2, KIND.TILES, TILE);
}
