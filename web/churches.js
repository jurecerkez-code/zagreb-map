// The city's great houses of prayer that its 3D model has as bare blocks: the Orthodox cathedral on the Flower Square, the
// basilica of the Heart of Jesus, Saint Blaise with its concrete dome, Saint Catherine in the Upper Town, the mosque, and
// Mirogoj, its church and the arcades to either side. Plans and heights are the City's 3D model's; fronts, domes and colours
// are measured on the photographs of their cards (web/panel.js), roofs on the City's from the air. Sides no photograph here
// shows are like the ones it does. web/venues.js draws them, all in one mesh with the town's other great houses.
import { palace } from './palace.js';

const GOLD = [204, 164, 72], COPPER = [92, 112, 101], DARK = [44, 42, 42], round = (cx, cw, r, n, from = 0, to = 2 * Math.PI) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (to - from > 6.28 ? n : n - 1); return [cx + r * Math.cos(a), cw + r * Math.sin(a)]; });

function chapel(m, KIND, turn) {
  const p = palace(m, KIND, turn);
  // A cross on a ball, its arms along u or along w.
  const cross = (u, w, y, h, tone = GOLD, along = 'w') => { p.lathe(u, w, y - 0.1, [[0.05, 0], [h * 0.09, h * 0.08], [0.05, h * 0.16]], KIND.PAINT, tone, 6); p.box(u, w, y, y + h, 0.05, 0.05, KIND.PAINT, tone); p.box(u, w, y + h * 0.62, y + h * 0.62 + 0.1, along === 'u' ? h * 0.26 : 0.05, along === 'u' ? 0.05 : h * 0.26, KIND.PAINT, tone); };
  // A gable standing on a side from t0 to t1: its wall, and the mouldings up its two slopes.
  function gable(s, t0, t1, y, rise, out, tone, trim, { deep = 0.4, high = 0.45, kind = KIND.PLASTER } = {}) {
    const mid = (t0 + t1) / 2, l = Math.hypot(mid - t0, rise);
    m.quad(s.on(t0, y, out), s.on(t1, y, out), s.on(mid, y + rise, out), s.on(mid, y + rise, out), kind, [[t0, y], [t1, y], [mid, y + rise], [mid, y + rise]], tone);
    for (const [a, b] of [[t0, mid], [mid, t1]]) {
      const ya = a === mid ? y + rise : y, yb = b === mid ? y + rise : y, q = (t, h, o) => s.on(t, h, out + o), k = high * l / Math.max(0.5, mid - t0);
      m.quad(q(a, ya - k * 0.2, deep), q(b, yb - k * 0.2, deep), q(b, yb + k * 0.8, deep), q(a, ya + k * 0.8, deep), KIND.PLASTER, null, trim);
      m.quad(q(a, ya - k * 0.2, 0), q(b, yb - k * 0.2, 0), q(b, yb - k * 0.2, deep), q(a, ya - k * 0.2, deep), KIND.PLASTER, null, trim);
      m.quad(q(a, ya + k * 0.8, -0.1), q(b, yb + k * 0.8, -0.1), q(b, yb + k * 0.8, deep), q(a, ya + k * 0.8, deep), KIND.PLASTER, null, trim);
    }
  }
  // Arches one can walk through, n of them from t0 to t1 between y0 and y1: `half` wide either way, springing at `spring`,
  // the wall over them `thick`, a post with its capital between every two.
  function arches(s, t0, t1, n, y0, y1, { half, spring, thick = 0.5, tone, trim = tone, out = 0, kind = KIND.PLASTER, k = 6 }) {
    const at = p.bays(t0, t1, n); let from = t0;
    const pier = (a, b) => { for (const o of [out, out - thick]) p.face(s, a, b, y0, y1, o, kind, tone); for (const t of [a, b]) m.quad(s.on(t, y0, out), s.on(t, y0, out - thick), s.on(t, spring, out - thick), s.on(t, spring, out), kind, null, tone); p.bar(s, a - 0.07, b + 0.07, spring - 0.3, spring, out - thick / 2, thick / 2 + 0.07, trim); };
    for (const t of at) {
      pier(from, t - half); from = t + half;
      const c = Array.from({ length: k + 1 }, (_, i) => [t - half * Math.cos(i / k * Math.PI), spring + half * Math.sin(i / k * Math.PI)]);
      for (let i = 0; i < k; i++) {
        const [a, b] = [c[i], c[i + 1]];
        for (const o of [out, out - thick]) m.quad(s.on(...a, o), s.on(...b, o), s.on(b[0], y1, o), s.on(a[0], y1, o), kind, [a, b, [b[0], y1], [a[0], y1]], tone);
        m.quad(s.on(...a, out), s.on(...b, out), s.on(...b, out - thick), s.on(...a, out - thick), KIND.PLASTER, null, trim);
      }
    }
    pier(from, t1);
  }
  return { ...p, cross, gable, arches };
}

// ---------- The Orthodox cathedral of the Transfiguration (1866) ----------
export const TRANSFIGURATION = { x: -243, z: 52, foot: [-243, 52], gids: [52209] };
export function transfigurationMesh(m, KIND) {
  const p = chapel(m, KIND, -0.02);
  const STONE = [186, 174, 152], LIGHT = [200, 190, 170], ROOF = [114, 116, 108], HELM = [84, 106, 94], SASH = [54, 52, 50], DOOR = [66, 50, 40], EAVE = 13.4;
  // Small round-headed windows below, tall ones over a belt, flat posts between them, a row of little arches under the eaves.
  function front(s, n, { half = 0.6 } = {}) {
    if (s.l < 1.5) { p.storey(s, 0, s.l, -1.5, EAVE, { tone: STONE }); return; }
    const at = p.bays(0.4, s.l - 0.4, n), o = { at, tone: STONE, trimTone: LIGHT, sash: SASH, round: true };
    p.storey(s, 0, s.l, -1.5, 5.3, { ...o, kind: KIND.STONE, half: 0.42, sill: 2.1, head: 3.3, trim: 0.16, panes: [1, 2] }); s.strip(0, s.l, -1.5, 0.8, 0.14, KIND.PLASTER, LIGHT);
    s.strip(-0.08, s.l + 0.08, 5.3, 5.65, 0.16, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 5.65, 12.2, { ...o, half, sill: 6.3, head: 9.9, trim: 0.22, panes: [2, 5], ledge: 0.14 });
    for (let i = 0; i <= n; i++) { const t = i === 0 ? 0.3 : i === n ? s.l - 0.3 : (at[i - 1] + at[i]) / 2; s.strip(t - 0.3, t + 0.3, 0.8, 12.2, 0.12, KIND.PLASTER, LIGHT); s.strip(t - 0.4, t + 0.4, 11.4, 11.8, 0.2, KIND.PLASTER, LIGHT); }
    p.entablature(s, 0, s.l, 12.2, EAVE - 12.2, 0.1, LIGHT, { step: 0.62, reach: 0.4 });
  }
  const plan = [[-12.1, -6.6], [-7.4, -6.6], [-7.4, -6.2], [4.2, -6.2], [4.2, -7.7], [10.7, -7.7], [10.7, 8.2], [4.2, 8.2], [4.2, 7.0], [-7.4, 7.0], [-7.4, 7.5], [-12.1, 7.5]];
  p.each(plan, (s, to) => front(s, s.l > 13 ? 3 : s.l > 10 ? 3 : 1, { half: s.l > 5 && s.l < 7 ? 0.78 : 0.6 }), 0.1);
  const roof = (a, b, c, d, y, rise) => p.slopes([a, b, c, d], y, rise, KIND.SHEET, ROOF, { gable: [true, true], wall: STONE });
  roof([-7.4, -6.6], [10.9, -6.6], [10.9, 7.4], [-7.4, 7.4], EAVE, 3.1); roof([3.9, -8.0], [3.9, 8.5], [11, 8.5], [11, -8.0], EAVE, 2.9); roof([-12.5, -6.9], [-12.5, 7.8], [-7.1, 7.8], [-7.1, -6.9], EAVE, 2.1);
  for (const [a, b, rise] of [[[11, 8.3], [3.9, 8.3], 2.9], [[3.9, -7.8], [11, -7.8], 2.9], [[-7.1, 7.6], [-12.5, 7.6], 2.1], [[-12.5, -6.7], [-7.1, -6.7], 2.1]]) { const s = p.side(a, b); p.gable(s, 0, s.l, EAVE, rise, 0.04, STONE, LIGHT, { deep: 0.3, high: 0.34 }); s.disc(s.l / 2, EAVE + rise * 0.42, 0.42, 0.1, KIND.PLASTER, LIGHT); }
  // The apse, round, with a roof like a half tent.
  const apse = round(11.0, 0.3, 4.9, 8, -Math.PI / 2, Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const s = p.side(apse[i], apse[i + 1]), o = { at: i % 2 ? [s.l / 2] : [], tone: STONE, trimTone: LIGHT, sash: SASH, round: true };
    p.storey(s, 0, s.l, -1.5, 5.3, { ...o, half: 0.32, sill: 2.1, head: 3.3, panes: [1, 2] }); s.strip(0, s.l, 5.3, 5.65, 0.14, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 5.65, 11.7, { ...o, half: 0.42, sill: 6.5, head: 9.4, panes: [2, 4], trim: 0.14 }); s.strip(-0.1, 0.12, 0, 11.7, 0.1, KIND.PLASTER, LIGHT); s.strip(-0.1, s.l + 0.1, 11.7, 12.7, 0.34, KIND.PLASTER, LIGHT);
  }
  p.dome(round(10.8, 0.3, 5.3, 12, -Math.PI / 2, Math.PI / 2), [10.8, 0.3], 12.7, 2.9, KIND.SHEET, ROOF, { rows: 3, end: 0.06 });
  // The south door, towards the square, and the west one, under little gabled porches.
  for (const [s, t] of [[p.side([4.2, 7.0], [-7.4, 7.0]), 5.8], [p.side([-12.1, 7.5], [-12.1, -6.6]), 7.0]]) {
    s.strip(t - 2.1, t + 2.1, -1, 5.0, 0.9, KIND.PLASTER, STONE); s.arch(t, 0.95, 0.2, 3.0, 0.94, KIND.PAINT, DOOR); s.arch(t, 0.6, 3.1, 3.1, 0.97, KIND.PLASTER, LIGHT);
    for (const e of [-1, 1]) p.column(s, t + e * 1.6, 1.15, 0.1, 4.4, 0.2, LIGHT, { order: 'plain', n: 8 });
    s.strip(t - 2.3, t + 2.3, 4.6, 5.0, 1.45, KIND.PLASTER, LIGHT); p.gable(s, t - 2.35, t + 2.35, 5.0, 1.35, 1.1, STONE, LIGHT, { deep: 0.42, high: 0.26 });
    const a = s.at(t - 2.35, 0), b = s.at(t - 2.35, 1.2), c = s.at(t + 2.35, 1.2), d = s.at(t + 2.35, 0); p.slopes([a, b, c, d], 5.05, 1.35, KIND.SHEET, ROOF, { gable: [true, true], wall: STONE });
  }
  // The belfry over the west front: tall round openings, a gable on every side, and the helm the great earthquake paid for.
  const c = [-9.75, 0.55], bell = p.rect(-12.1, -1.8, -7.4, 2.9);
  p.each(bell, s => {
    p.storey(s, 0, s.l, EAVE, 17.2, { tone: STONE }); s.strip(-0.15, s.l + 0.15, 17.2, 17.6, 0.24, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 17.6, 22.9, { tone: STONE, at: [s.l / 2], half: 0.72, sill: 18.1, head: 21, round: true, trim: 0.24, sash: DARK, panes: [1, 9], glass: KIND.WINDOW, key: true });
    for (const t of [0.42, s.l - 0.42]) p.pilaster(s, t, 0.32, 17.6, 22.9, 0.16, LIGHT);
    p.entablature(s, 0, s.l, 22.9, 0.85, 0.1, LIGHT, { step: 0.6, reach: 0.42 }); p.gable(s, 0.1, s.l - 0.1, 23.75, 1.1, 0.3, STONE, LIGHT, { deep: 0.2, high: 0.2 });
  });
  p.lathe(...c, 23.75, [[3.1, 0], [2.35, 0.9], [2.1, 1.1]], KIND.SHEET, HELM, 8); p.walls(round(...c, 2.05, 8, Math.PI / 8, Math.PI / 8 + 2 * Math.PI), 24.8, 27.2, KIND.SHEET, HELM);
  for (let i = 0; i < 8; i++) { const ring = round(...c, 2.05, 8, Math.PI / 8, Math.PI / 8 + 2 * Math.PI), s = p.side(ring[i], ring[(i + 1) % 8]); s.arch(s.l / 2, 0.36, 25.3, 26.3, 0.05, KIND.PAINT, DARK); }
  p.lathe(...c, 27.2, [[2.4, 0], [2.35, 0.25], [2.0, 0.6], [1.75, 1.5], [1.2, 2.5], [0.8, 3.0], [0.72, 3.2], [0.66, 4.3], [0.9, 4.4], [0.55, 5.0], [0.18, 5.6], [0.06, 6.1]], KIND.SHEET, HELM, 8); p.cross(...c, 33.2, 1.9);
}

// ---------- The basilica of the Heart of Jesus (1902) ----------
export const BASILICA = { x: 396, z: 469, foot: [396, 469], gids: [54244] };
export function basilicaMesh(m, KIND) {
  const p = chapel(m, KIND, -0.051), { rect } = p;
  const WALL = [160, 138, 122], TRIM = [172, 154, 138], SASH = [86, 76, 68], ROOF = [138, 86, 72], ZINC = [128, 130, 130], LOW = 14.2, EAVE = 19.4;
  // The hall under one great roof, five bays long.
  const hall = rect(-15.4, -12.6, 16.2, 12.8);
  p.each(hall, (s, to) => {
    if (to === 'w') return;
    const n = to === 'e' ? 0 : 5, at = n ? p.bays(1, s.l, n) : [], o = { at, tone: WALL, trimTone: TRIM, sash: SASH };
    p.storey(s, 0, s.l, -1.5, 9.4, { ...o, half: 0.8, sill: 3.2, head: 6.4, round: true, trim: 0.2, panes: [2, 4] }); s.strip(0, s.l, 9.4, 9.8, 0.2, KIND.PLASTER, TRIM);
    p.storey(s, 0, s.l, 9.8, 18.2, { ...o, half: 1.1, sill: 11.2, head: 15, round: true, trim: 0.24, panes: [3, 4] });
    for (let i = 0; i <= n && n; i++) { const t = Math.min(s.l - 0.6, Math.max(0.6, 1 + i * (s.l - 1) / n)); s.strip(t - 0.5, t + 0.5, -1, 18.2, 0.3, KIND.PLASTER, TRIM); }
    p.entablature(s, 0, s.l, 18.2, 1.2, 0.1, TRIM, { step: 1.1, reach: 0.5 });
  });
  p.slopes([[-21.4, -13], [16.6, -13], [16.6, 13.2], [-21.4, 13.2]], EAVE, 6.9, KIND.TILES, ROOF, { gable: [true, true], wall: WALL });
  // The choir, lower, with five sides to its end, and what stands round it.
  const choir = [[16.2, -6], [27.6, -5.9], [31.7, -2.2], [31.6, 2.7], [28, 6.3], [16.2, 6.1]], ridge = [[16.2, 0.1], [26.4, 0.1], [26.4, 0.1], [26.4, 0.1], [26.4, 0.1], [16.2, 0.1]];
  p.each(choir, s => { if (s.faces[0] < -0.9) return; p.storey(s, 0, s.l, 6, 17.6, { tone: WALL, trimTone: TRIM, sash: SASH, at: s.l > 9 ? p.bays(3, s.l, 2) : [s.l / 2], half: 0.85, sill: 9.6, head: 14, round: true, trim: 0.2, panes: [2, 5] }); s.strip(-0.2, s.l + 0.2, 17.6, 18.2, 0.4, KIND.PLASTER, TRIM); });
  p.walls(p.wider(choir, 0.4), 18.2, 24.4, KIND.TILES, ROOF, ridge);
  const low = [[16.2, -11.6], [30.3, -11.3], [37.1, -4.4], [37, 5], [30.2, 11.7], [16.2, 11.6]];
  p.each(low, s => { if (s.faces[0] < -0.9) return; p.storey(s, 0, s.l, -1.5, 6.9, { tone: WALL, trimTone: TRIM, sash: SASH, at: p.bays(0, s.l, Math.round(s.l / 3.4)), half: 0.6, sill: 2.2, head: 4.4, round: true, trim: 0.14 }); s.strip(0, s.l, 6.9, 7.3, 0.25, KIND.PLASTER, TRIM); }); p.lid(low, 7.2, KIND.PLASTER, ZINC);
  // The front on Palmotićeva: one order of tall posts, a balustrade over it from house to house.
  const s = p.side([-22.7, 13], [-22.7, -12.6]), at = u => 13 - u, c = at(0.1);
  const o = { tone: WALL, trimTone: TRIM, sash: SASH }, wins = [-10.6, -6.4, 6.4, 10.6].map(q => c + q);
  p.storey(s, 0, s.l, -1.5, 5.6, { ...o, at: wins, half: 0.55, sill: 2.2, head: 4, panes: [2, 2], trim: 0.18 });
  p.storey(s, 0, s.l, 5.6, 12.6, { ...o, at: [c - 10.6, c - 6.4, c - 2.9, c + 2.9, c + 6.4, c + 10.6], half: 0.62, sill: 6.6, head: 9.6, panes: [2, 4], trim: 0.2, hood: 'gable', ledge: 0.2 });
  s.strip(0, s.l, -1.5, 1, 0.3, KIND.PLASTER, TRIM);
  for (const q of [-12.3, -8.9, -8.1, -4.9, -4.2, 4.2, 4.9, 8.1, 8.9, 12.3]) p.pilaster(s, c + q, 0.33, 1, 12.6, 0.24, TRIM);
  s.strip(c - 1.7, c + 1.7, 5.9, 10.8, 0.3, KIND.PLASTER, TRIM); s.pane(c - 1.2, c + 1.2, 6.4, 9.9, 0.34, KIND.PLASTER, [150, 136, 126]); s.arch(c, 1.7, 10.8, 10.8, 0.34, KIND.PLASTER, TRIM); s.disc(c, 11.2, 0.8, 0.4, KIND.PLASTER, WALL);
  for (const [q, h] of [[0, 1.25], [-6.4, 0.001], [6.4, 0.001]]) if (h > 0.1) { s.strip(c + q - h - 0.6, c + q + h + 0.6, 0, 4.9, 0.4, KIND.PLASTER, TRIM); s.arch(c + q, h, 0.1, 3.3, 0.44, KIND.PAINT, [64, 48, 40]); p.gable(s, c + q - h - 0.8, c + q + h + 0.8, 4.9, 0.9, 0.42, WALL, TRIM, { deep: 0.3, high: 0.22 }); }
  p.entablature(s, 0, s.l, 12.6, 1.6, 0.2, TRIM, { step: 0.9, reach: 0.6 }); p.rail(s, 0, s.l, LOW, 0.5, TRIM, { post: 2.6 });
  // Between the towers, a little way back, the gable of the hall.
  const g = p.side([-21.6, 5.6], [-21.6, -5.5]), gc = g.l / 2; p.storey(g, 0, g.l, LOW - 0.2, 21, { ...o, at: [gc - 3, gc, gc + 3], half: 0.6, sill: 16, head: 18.4, trim: 0.18, panes: [2, 3] });
  for (const q of [-5, -1.6, 1.6, 5]) p.pilaster(g, gc + q, 0.3, LOW + 0.6, 20.4, 0.16, TRIM); s.strip(c - 5.5, c + 5.5, 20.4, 21, -0.85, KIND.PLASTER, TRIM);
  p.gable(g, 0, g.l, 21, 5.3, 0.06, WALL, TRIM, { deep: 0.4, high: 0.36 }); g.arch(gc, 0.55, 22.2, 23.4, 0.12, KIND.PAINT, DARK); p.figure(-21.5, 0.05, 26.5, 2.3, GOLD, { a: -1, b: 0, arm: 0.6 });
  // Two towers: a square storey with an arched cornice, an eight-sided one with an urn at each corner, a green cap and lantern.
  for (const w of [-9, 8.95]) {
    const u = -18.9, sq = rect(u - 3.45, w - 3.45, u + 3.45, w + 3.45), eight = r => round(u, w, r, 8, Math.PI / 8, Math.PI / 8 + 2 * Math.PI);
    p.each(sq, t => {
      const mid = t.l / 2;
      p.storey(t, 0, t.l, LOW - 0.3, 18, { ...o }); t.strip(-0.1, t.l + 0.1, 18, 18.4, 0.2, KIND.PLASTER, TRIM);
      p.storey(t, 0, t.l, 18.4, 25.6, { ...o, at: [mid], half: 0.95, sill: 19.6, head: 22.8, panes: [2, 5], sash: [120, 82, 52], trim: 0.24, hood: 'gable', ledge: 0.3 });
      for (const q of [0.55, 1.35, t.l - 1.35, t.l - 0.55]) p.pilaster(t, q, 0.3, 18.4, 25.4, 0.16, TRIM);
      // The cornice goes up and over a round field.
      p.storey(t, 0, t.l, 25.6, 28.2, { ...o }); for (const [a, b] of [[-0.35, mid - 2], [mid + 2, t.l + 0.35]]) t.strip(a, b, 25.4, 26, 0.45, KIND.PLASTER, TRIM);
      for (let i = 0; i < 8; i++) { const q = k => [mid - 2.15 * Math.cos(k / 8 * Math.PI), 26 + 2.15 * Math.sin(k / 8 * Math.PI)], [a, b] = [q(i), q(i + 1)], v = [0.86, 0.86], inn = ([x, y]) => [mid + (x - mid) * v[0], 26 + (y - 26) * v[1]]; m.quad(t.on(...inn(a), 0.4), t.on(...inn(b), 0.4), t.on(...b, 0.4), t.on(...a, 0.4), KIND.PLASTER, null, TRIM); m.quad(t.on(...a, 0), t.on(...b, 0), t.on(...b, 0.4), t.on(...a, 0.4), KIND.PLASTER, null, TRIM); }
      t.disc(mid, 26.8, 0.75, 0.1, KIND.PLASTER, TRIM); t.strip(-0.3, t.l + 0.3, 28.2, 28.7, 0.4, KIND.PLASTER, TRIM);
    });
    p.lid(p.wider(sq, 0.4), 28.7, KIND.PLASTER, TRIM);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.urn(u + a * 3.1, w + b * 3.1, 28.7, 1.15, TRIM);
    p.each(eight(2.95), t => { p.storey(t, 0, t.l, 28.7, 33.6, { ...o, at: [t.l / 2], half: 0.5, sill: 30, head: 31.8, round: true, trim: 0.16, sash: DARK, panes: [2, 3] }); t.strip(-0.1, 0.28, 28.7, 33.6, 0.14, KIND.PLASTER, TRIM); t.strip(t.l - 0.28, t.l + 0.1, 28.7, 33.6, 0.14, KIND.PLASTER, TRIM); t.strip(-0.2, t.l + 0.2, 33.6, 34.3, 0.45, KIND.PLASTER, TRIM); });
    p.lathe(u, w, 34.3, [[3.5, 0], [3.2, 0.3], [2.6, 1.1], [1.7, 1.7], [1.25, 2.0], [1.2, 2.2], [1.1, 4.0], [1.45, 4.15], [1.0, 4.9], [0.4, 5.6], [0.14, 6.3]], KIND.SHEET, COPPER, 8);
    for (let i = 0; i < 8; i++) { const r = eight(1.2), t = p.side(r[i], r[(i + 1) % 8]); t.arch(t.l / 2, 0.22, 36.8, 37.6, 0.08, KIND.PAINT, DARK); }
    p.cross(u, w, 40.5, 1.8);
  }
}

// ---------- Saint Blaise (1915) ----------
export const BLAISE = { x: -1293, z: 205, foot: [-1293, 205], gids: [52274] };
export function blaiseMesh(m, KIND) {
  const p = chapel(m, KIND, 0.09), { rect } = p;
  const WHITE = [204, 201, 196], STONE = [164, 150, 126], BRICK = [146, 120, 100], GREEN = [104, 122, 110], SASH = [70, 64, 58], TRIM = [190, 184, 174];
  // The foot of rough stone, from which everything rises.
  const foot = [[-16.7, -16.9], [8.1, -17.2], [14.4, -16.8], [16.4, -14.9], [16.6, 7.6], [16.6, 21.8], [-10.8, 22], [-10.8, 14.8], [-16.6, 14.8]];
  p.each(foot, (s, to) => {
    const n = Math.max(1, Math.round(s.l / 4.6)), at = p.bays(0, s.l, n);
    p.storey(s, 0, s.l, -1.5, 7.6, { kind: KIND.STONE, tone: STONE, at: s.l > 5 ? at : [], half: 0.62, sill: 4.2, head: 5.4, panes: [3, 1], sash: STONE.map(v => v * 0.7) }); s.strip(-0.1, s.l + 0.1, 7.6, 8.1, 0.12, KIND.STONE, STONE);
    if (to === 's' && s.l > 20) for (const q of [6.6, 16.4, 23.4]) { s.strip(q - 1.3, q + 1.3, -1, 3.7, 0.12, KIND.STONE, STONE); s.pane(q - 0.95, q + 0.95, 0, 3.2, 0.15, KIND.PAINT, [66, 92, 76]); }
  });
  p.lid(foot, 8.05, KIND.PLASTER, [150, 146, 138]);
  // Low rooms in the corners of the cross.
  for (const [a, b, c, d] of [[-16.6, -16.7, -8.4, -8.7], [8.1, -16.8, 16.4, -8.7], [-16.6, 7.6, -8.2, 14.7]]) { const r = rect(a, b, c, d); p.each(r, s => p.storey(s, 0, s.l, 8, 10.5, { tone: WHITE, at: p.bays(0, s.l, 3), half: 0.4, sill: 8.7, head: 9.5, sash: SASH, panes: [2, 1] })); p.band(r, 0.3, 10.5, 10.8, TRIM, KIND.PLASTER); p.lid(p.wider(r, 0.3), 10.8, KIND.SHEET, GREEN); }
  // Four arms, white, their gables' ends as wide as the arm.
  const arm = (r, eave, rise, along, front) => {
    p.each(r, (s, to) => {
      if (to !== front) { p.storey(s, 0, s.l, 8, eave, { tone: WHITE, at: s.l > 5 ? p.bays(0, s.l, 2) : [], half: 0.35, sill: 10.2, head: 11.4, round: true, sash: SASH, panes: [1, 2] }); return; }
      const c = s.l / 2;
      if (front === 's') {
        // The front: four tall slots side by side, blind ones to either hand.
        p.storey(s, 0, s.l, 8, eave, { tone: WHITE, at: [-1.95, -0.65, 0.65, 1.95].map(q => c + q), half: 0.42, sill: 9.6, head: 14.9, round: false, deep: 0.5, sash: SASH, panes: [2, 9] });
        for (const e of [-1, 1]) for (const q of [4.3, 5.4, 6.5]) s.pane(c + e * q - 0.12, c + e * q + 0.12, 10, 14.6, 0.02, KIND.PLASTER, [156, 154, 150]);
        for (const y of [9.4, 15.4]) s.strip(c - 2.7, c + 2.7, y - 0.12, y + 0.12, 0.1, KIND.PLASTER, TRIM);
      } else p.storey(s, 0, s.l, 8, eave, { tone: WHITE, at: [c], half: 2.3, sill: 8.8, head: 12.6, round: true, deep: 0.6, trim: 0.3, trimTone: TRIM, sash: SASH, panes: [6, 7], n: 10 });
      p.gable(s, 0, s.l, eave, rise, 0, WHITE, TRIM, { deep: 0.35, high: 0.3 });
    });
    const [a, b, c, d] = [r[0], r[1], r[2], r[3]], over = 0.35;
    if (along === 'w') p.slopes([[a[0] - over, a[1]], [d[0] - over, d[1]], [c[0] + over, c[1]], [b[0] + over, b[1]]], eave, rise, KIND.SHEET, GREEN, { gable: [true, true], wall: WHITE });
    else p.slopes([[a[0], a[1] - over], [b[0], b[1] - over], [c[0], c[1] + over], [d[0], d[1] + over]], eave, rise, KIND.SHEET, GREEN, { gable: [true, true], wall: WHITE });
  };
  arm(rect(-10.8, 14.7, 10.9, 22), 15.9, 4.8, 'w', 's'); arm(rect(-8.3, 8, 8.3, 14.7), 16.9, 3.8, 'w', '-'); arm(rect(-8.4, -17.2, 8.1, -9), 16.6, 3.8, 'w', 'n'); arm(rect(9, -8.7, 16.6, 7.6), 16.6, 3.8, 'u', 'e'); arm(rect(-16.7, -8.6, -9, 7.7), 16.6, 3.8, 'u', 'w');
  // The crossing, its corners cut, a ring of windows, and the flat dome of concrete under copper, eighteen metres wide.
  const core = [[-9.6, 7.4], [-9.7, -8.2], [-8, -10], [7.9, -10], [9.5, -8.3], [9.6, 7.4], [7.9, 8.9], [-7.8, 8.9]];
  p.walls(core, 8, 21.6, KIND.PLASTER, WHITE); p.band(core, 0.25, 21.6, 21.9, TRIM, KIND.PLASTER); p.lid(p.wider(core, 0.25), 21.9, KIND.SHEET, GREEN);
  const drum = round(0, -0.4, 9.15, 20);
  p.each(drum, s => { p.storey(s, 0, s.l, 21.8, 25.4, { tone: WHITE, at: [s.l / 2], half: 0.55, sill: 22.7, head: 24, round: true, deep: 0.4, sash: DARK, panes: [2, 3] }); s.strip(-0.1, s.l + 0.1, 25.4, 25.8, 0.35, KIND.PLASTER, TRIM); });
  p.dome(round(0, -0.4, 9.5, 24), [0, -0.4], 25.8, 4.0, KIND.SHEET, GREEN, { rows: 7, end: 0.05 }); p.cross(0, -0.4, 29.8, 1.7, [90, 96, 92]);
  // The little round chapel at the corner of the square.
  const small = round(13.3, 18.2, 2.55, 12); p.each(small, s => { p.storey(s, 0, s.l, 8, 10.6, { tone: WHITE, at: [s.l / 2], half: 0.3, sill: 8.9, head: 9.7, round: true, sash: DARK, panes: [1, 2] }); s.strip(0, s.l, 10.6, 10.85, 0.2, KIND.PLASTER, TRIM); }); p.dome(round(13.3, 18.2, 2.8, 14), [13.3, 18.2], 10.85, 1.1, KIND.SHEET, GREEN, { rows: 4, end: 0.06 });
  // The tower of brick, belted with stone, its bells behind copper.
  const T = rect(14.4, -22.2, 21.5, -14.9), tc = [17.95, -18.55];
  p.each(T, s => {
    const c = s.l / 2;
    p.storey(s, 0, s.l, -1.5, 36.6, { tone: BRICK, at: [] }); for (const y of [4.4, 9, 13.6, 18.2, 22.8, 27.4, 32]) s.strip(0, s.l, y, y + 0.28, 0.06, KIND.PLASTER, [164, 146, 130]);
    s.arch(c, 0.45, 24.2, 25.4, 0.04, KIND.PAINT, DARK);
    s.disc(c, 34.4, 1.25, 0.1, KIND.PAINT, [214, 212, 204], 20); s.disc(c, 34.4, 0.1, 0.14, KIND.PAINT, DARK, 8); for (const [a, l] of [[0.6, 0.7], [2.2, 1.0]]) { const q = (k, e) => s.on(c + Math.sin(a) * l * k + Math.cos(a) * e, 34.4 + Math.cos(a) * l * k - Math.sin(a) * e, 0.16); m.quad(q(0, -0.05), q(0, 0.05), q(1, 0.03), q(1, -0.03), KIND.PAINT, null, DARK); }
    s.strip(-0.35, s.l + 0.35, 36.6, 37.2, 0.4, KIND.PLASTER, [164, 146, 130]); p.rail(s, 0, s.l, 37.2, 0.2, [164, 146, 130], { high: 0.9, post: 1.8 });
    p.storey(s, 0.4, s.l - 0.4, 37.2, 43.6, { tone: GREEN, kind: KIND.SHEET, out: -0.3, at: [c], half: 1.3, sill: 38.2, head: 40.2, round: true, deep: 0.5, sash: DARK, panes: [1, 6], trim: 0.2, trimTone: [148, 140, 124] });
  });
  p.walls(p.wider(T, 0.5), 43.6, 46.4, KIND.SHEET, GREEN, [tc, tc, tc, tc]); p.band(p.wider(T, -0.2), 0.7, 43.4, 43.6, GREEN, KIND.SHEET); p.cross(...tc, 46.3, 1.9, [90, 96, 92]);
}

// ---------- Saint Catherine (1632) ----------
export const CATHERINE = { x: -213, z: -188, foot: [-250, -190], up: 6.2, gids: [89520, 89564] };   // up: the drawn ground lies too low on the edge of the hill
export function catherineMesh(m, KIND) {
  const p = chapel(m, KIND, 0.12), { rect } = p;
  const WHITE = [212, 210, 206], TRIM = [198, 194, 188], STONE = [156, 142, 116], ROOF = [172, 104, 78], SASH = [90, 82, 74], FACE = -23.9, L = 19.7;
  const c0 = 1.85, body = rect(FACE + 0.6, -7.8, 13, 11.5), EAVE = 12.2;
  p.each(body, (s, to) => {
    if (to === 'w') return;
    const at = to === 'e' ? [] : p.bays(2, s.l - 8, 5);
    p.storey(s, 0, s.l, -1.5, EAVE - 0.6, { tone: WHITE, trimTone: TRIM, at, half: 1.05, sill: 8.0, head: 9.2, round: true, sash: SASH, panes: [3, 2], trim: 0.14 }); s.strip(0, s.l, EAVE - 0.6, EAVE, 0.4, KIND.PLASTER, TRIM);
    for (let i = 0; i <= 5 && at.length; i++) { const t = 2 + i * (s.l - 10) / 5; s.strip(t - 0.35, t + 0.35, -1, EAVE - 0.6, 0.35, KIND.PLASTER, WHITE); }
  });
  p.slopes([[FACE + 0.8, -8.3], [13.2, -8.3], [13.2, 12], [FACE + 0.8, 12]], EAVE, 9.4, KIND.TILES, ROOF, { gable: [true, false], wall: WHITE, end: 6 });
  // The rooms to the south, under a roof of their own.
  const room = rect(0.8, 11.5, 13.6, 17); p.each(room, (s, to) => { if (to !== 'n') p.storey(s, 0, s.l, -1.5, 8.6, { tone: WHITE, trimTone: TRIM, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.2))), half: 0.5, sill: 4.4, head: 6.2, sash: SASH, trim: 0.14 }); });
  m.quad(p.P(0.4, 17.5, 8.6), p.P(14, 17.5, 8.6), p.P(14, 11.4, 11.8), p.P(0.4, 11.4, 11.8), KIND.TILES, [[0, 0], [13.6, 0], [13.6, 6.9], [0, 6.9]], ROOF); for (const u of [0.8, 13.6]) m.quad(p.P(u, 17, 8.6), p.P(u, 11.5, 8.6), p.P(u, 11.5, 11.6), p.P(u, 17, 8.7), KIND.PLASTER, null, WHITE);
  // The bell turret on the end of the ridge.
  const tur = rect(9.8, 0.7, 12.2, 3.1); p.each(tur, s => { p.storey(s, 0, s.l, 17, 24.2, { tone: COPPER, kind: KIND.SHEET, at: [s.l / 2], half: 0.45, sill: 21.6, head: 22.9, round: true, sash: DARK, panes: [1, 5] }); }); p.lathe(11, 1.9, 24.2, [[1.95, 0], [1.6, 0.4], [1.3, 1.2], [0.6, 1.9], [0.55, 2.6], [0.75, 2.75], [0.3, 3.4], [0.06, 4.2]], KIND.SHEET, COPPER, 8); p.cross(11, 1.9, 28.3, 1.2);
  p.walls(p.wider(body, 0.2), -13, -1.4, KIND.STONE, STONE);
  // The white front on the square: flat posts, four saints and Saint Catherine in their niches, volutes up to the gable.
  const s = p.side([FACE, c0 + L / 2], [FACE, c0 - L / 2]), c = L / 2, wall = (t0, t1, y0, y1, o = {}) => p.storey(s, t0, t1, y0, y1, { tone: WHITE, trimTone: TRIM, ...o });
  wall(0, L, -1.5, 10.6); s.strip(0, L, -1.5, 0.7, 0.16, KIND.PLASTER, STONE); for (const t of [0, L]) m.quad(s.on(t, -1.5), s.on(t, -1.5, -0.8), s.on(t, 12.8, -0.8), s.on(t, 12.8), KIND.PLASTER, null, WHITE);
  for (const q of [9.15, 5.95, 2.75]) for (const e of [-1, 1]) { p.pilaster(s, c + e * q, 0.5, 0.7, 10.6, 0.18, WHITE); s.strip(c + e * q - 0.75, c + e * q - 0.55, 0.7, 10.6, 0.08, KIND.PLASTER, WHITE); }
  const saint = (t, y, high) => { s.arch(t, high * 0.31, y, y + high * 0.95, 0.03, KIND.PLASTER, [168, 160, 148]); s.strip(t - high * 0.4, t + high * 0.4, y - 0.3, y, 0.35, KIND.PLASTER, STONE); p.figure(...s.at(t, 0.16), y, high, [176, 164, 142], { a: -1, b: 0 }); };
  for (const q of [-7.55, -4.3, 4.3, 7.55]) saint(c + q, 4.7, 2.2);
  s.strip(c - 1.75, c + 1.75, -0.4, 5.5, 0.35, KIND.PLASTER, STONE); s.arch(c, 0.98, 0, 3.5, 0.39, KIND.PAINT, [46, 40, 36]); for (const e of [-1, 1]) { s.strip(c + e * 1.55 - 0.25, c + e * 1.55 + 0.25, 0, 4.9, 0.6, KIND.PLASTER, STONE); }
  s.strip(c - 2.3, c + 2.3, 5.2, 5.6, 0.9, KIND.PLASTER, STONE); p.gable(s, c - 2.3, c + 2.3, 5.6, 1.3, 0.4, STONE, STONE, { deep: 0.4, high: 0.24 }); s.strip(c - 0.6, c + 0.6, 7.6, 9.1, 0.2, KIND.PLASTER, STONE); s.pane(c - 0.42, c + 0.42, 7.8, 8.8, 0.24, KIND.PLASTER, WHITE);
  p.entablature(s, 0, L, 10.6, 1.2, 0.18, WHITE, { step: 30, reach: 0.45 }); wall(0, L, 11.8, 12.9, { out: 0.1 }); s.strip(-0.2, L + 0.2, 12.9, 13.3, 0.4, KIND.PLASTER, TRIM);
  // Above, the wall draws in along two curves.
  const edge = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [9.1 - 3.0 * Math.sin(k * Math.PI / 2) ** 0.8, 13.3 + 4.7 * (1 - Math.cos(k * Math.PI / 2))]; });
  for (let i = 0; i < 8; i++) for (const e of [-1, 1]) { const [a, b] = [edge[i], edge[i + 1]], q = (h, y, o) => s.on(c + e * h, y, o); m.quad(q(5.2, a[1], 0), q(a[0], a[1], 0), q(b[0], b[1], 0), q(5.2, b[1], 0), KIND.PLASTER, [[5.2, a[1]], a, b, [5.2, b[1]]], WHITE); m.quad(q(a[0], a[1], -0.7), q(a[0], a[1], 0.25), q(b[0], b[1], 0.25), q(b[0], b[1], -0.7), KIND.PLASTER, null, TRIM); m.quad(q(a[0] - 0.3, a[1], 0.25), q(a[0], a[1], 0.25), q(b[0], b[1], 0.25), q(b[0] - 0.3, b[1], 0.25), KIND.PLASTER, null, TRIM); }
  wall(c - 6.05, c + 6.05, 13.3, 18.0); for (const q of [5.55, 2.2]) for (const e of [-1, 1]) p.pilaster(s, c + e * q, 0.42, 13.3, 17.6, 0.18, WHITE);
  saint(c, 13.9, 2.5); s.strip(c - 1.4, c + 1.4, 17, 17.25, 0.4, KIND.PLASTER, TRIM); p.gable(s, c - 1.4, c + 1.4, 17.25, 0.55, 0.2, WHITE, TRIM, { deep: 0.2, high: 0.16 });
  p.entablature(s, c - 6.05, c + 6.05, 17.6, 0.9, 0.18, WHITE, { step: 30, reach: 0.4 }); p.gable(s, c - 6.4, c + 6.4, 18.5, 3.7, 0.12, WHITE, STONE, { deep: 0.45, high: 0.4 });
  m.quad(s.on(c - 6.4, 18.5, -0.7), s.on(c + 6.4, 18.5, -0.7), s.on(c, 22.2, -0.7), s.on(c, 22.2, -0.7), KIND.PLASTER, null, WHITE); p.face(s, c - 6.05, c + 6.05, 13, 18.5, -0.7, KIND.PLASTER, WHITE);
  for (const e of [-1, 1]) { s.strip(c + e * 9.1 - 0.5, c + e * 9.1 + 0.5, 13.3, 14.4, 0.2, KIND.PLASTER, TRIM); p.urn(...s.at(c + e * 9.1, -0.1), 14.4, 0.95, STONE); }
  p.cross(...s.at(c, -0.2), 22.5, 2.1, [70, 72, 74]);
}

// ---------- The mosque (1987) ----------
export const MOSQUE = { x: 2650, z: 2453, foot: [2645, 2420], gids: [147652], see: 3000 };
export function mosqueMesh(m, KIND) {
  const p = chapel(m, KIND, 0), { P } = p;
  const WHITE = [208, 206, 200], SHELL = [90, 106, 90], BROWN = [92, 62, 46], BRICK = [186, 172, 142], FLOOR = [158, 150, 140], CAP = [98, 116, 104];
  // The hall of prayer: a wall of white slabs, a cornice that swells out over it.
  const hall = [[-16.7, -7.9], [-13.7, -9.1], [-11, -10.8], [-9.1, -13.2], [-7.9, -14.8], [-5.5, -15.6], [-2, -22.6], [3, -21.7], [6.7, -20.2], [11.3, -17.3], [15.5, -13.1], [18.3, -8.6], [20, -3.9], [20.9, 0.1], [16.9, 2], [8.3, 10.7], [6.4, 14.8], [3.7, 14.5], [-0.7, 13.2], [-6.6, 9.8], [-10.7, 6], [-12.4, 3.7], [-14.9, -0.9]];
  p.walls(hall, -2, 12.2, KIND.STONE, WHITE);
  const out = [[0.1, 12.0], [0.75, 12.3], [1.15, 13.0], [1.1, 13.9], [0.7, 14.6], [0, 14.8]];
  for (let j = 0; j + 1 < out.length; j++) p.walls(p.wider(hall, out[j][0]), out[j][1], out[j + 1][1], KIND.PLASTER, WHITE, p.wider(hall, out[j + 1][0]));
  p.lid(hall, 14.75, KIND.PLASTER, FLOOR);
  // Three shells round one middle, each a third of a dome and lower than the last; the light comes in between them.
  const C = [6.4, 0.5], BASE = 13.2, ribs = 14, rows = 9, ang = (u, w) => Math.atan2(w - C[1], u - C[0]);
  const shells = [[27.4, ang(4.5, 9.2), ang(0.6, -5.9) + 2 * Math.PI, 11.2], [24.9, ang(0.6, -5.9), ang(15.2, -2), 11.0], [22.4, ang(15.2, -2), ang(4.5, 9.2), 10.8]];
  for (const [top, a0, a1, r] of shells) {
    const n = Math.round((a1 - a0) / (2 * Math.PI) * 36), q = (a, j) => { const b = j / rows * Math.PI / 2; return P(C[0] + Math.cos(a) * r * Math.cos(b), C[1] + Math.sin(a) * r * Math.cos(b), BASE + (top - BASE) * Math.sin(b)); };
    m.sheet(rows, n, (i, j) => q(a0 + (a1 - a0) * i / n, j), KIND.SHEET, (i, j) => [j / rows * 16, i / n * (a1 - a0) * r * Math.max(0.2, Math.cos(j / rows * Math.PI / 2))], SHELL);
    for (const a of [a0, a1]) { const nor = [Math.sin(a), 0, -Math.cos(a)], v = [P(...C, BASE), ...Array.from({ length: rows + 1 }, (_, j) => q(a, j))].map(s => m.vertex(s, a === a0 ? nor : nor.map(k => -k), KIND.GLASS, [0, 0], [60, 66, 62])); for (let i = 1; i + 1 < v.length; i++) m.tri(v[0], v[i], v[i + 1]); }
    // A white rib over the open edge.
    for (const a of [a0, a1]) for (let j = 0; j < rows; j++) { const [s, t] = [q(a, j), q(a, j + 1)], up = v => v.map((k, i) => k + (i === 1 ? 0.35 : 0)); m.quad(s, t, up(t), up(s), KIND.PAINT, null, WHITE); }
  }
  // The way in: a steep little shell, cut open to the court.
  const D = [-6.6, -14.6], f = Math.atan2(-15.1, -13), TOP = 17.2, R = 3.5, wide = y => R * Math.sqrt(Math.max(0.0004, 1 - (y / TOP) ** 2.2));
  m.sheet(10, 14, (i, j) => { const y = TOP * (j / 10), a = f + Math.PI / 2 + Math.PI * i / 14; return P(D[0] + Math.cos(a) * wide(y) * 1.15, D[1] + Math.sin(a) * wide(y) * 1.15, y); }, KIND.SHEET, (i, j) => [j, i * 0.8], SHELL);
  const s = p.side([D[0] - Math.sin(f) * R, D[1] + Math.cos(f) * R], [D[0] + Math.sin(f) * R, D[1] - Math.cos(f) * R]), lay = s.faces[0] * Math.cos(f) + s.faces[1] * Math.sin(f) > 0 ? 1 : -1;
  for (let j = 0; j < 10; j++) { const [a, b] = [TOP * j / 10, TOP * (j + 1) / 10], k = y => wide(y); m.quad(s.on(R - k(a), a, -0.7 * lay), s.on(R + k(a), a, -0.7 * lay), s.on(R + k(b), b, -0.7 * lay), s.on(R - k(b), b, -0.7 * lay), KIND.PLASTER, null, WHITE); for (const e of [-1, 1]) m.quad(s.on(R + e * k(a), a, -0.7 * lay), s.on(R + e * k(a) * 1.15, a, 0.1 * lay), s.on(R + e * k(b) * 1.15, b, 0.1 * lay), s.on(R + e * k(b), b, -0.7 * lay), KIND.PAINT, null, [58, 60, 54]); }
  s.arch(R, 0.95, 0, 3.4, -0.62 * lay, KIND.PAINT, DARK); s.arch(R, 0.75, 9.2, 10.2, -0.62 * lay, KIND.PAINT, DARK); s.pane(R - 2.6, R + 2.6, 7.2, 7.6, -0.6 * lay, KIND.PLASTER, [150, 146, 138]);
  // The minaret, fifty metres, two balconies like open flowers and a needle over them.
  p.lathe(-18.1, -0.4, -2, [[2.2, 0], [2.05, 4], [1.75, 22], [1.55, 32.6]], KIND.STONE, WHITE, 16);
  for (const [y, k] of [[30.4, 1.18], [35.2, 0.95]]) p.lathe(-18.1, -0.4, y, [[1.45, 0], [2.0, 0.5], [2.45, 1.4], [2.5, 1.9], [2.35, 2.0], [2.3, 2.7], [2.15, 2.75], [1.5, 2.9]].map(([r, h]) => [r * k, h]), KIND.PLASTER, WHITE, 16);
  p.lathe(-18.1, -0.4, 33, [[1.35, 0], [1.3, 2.4]], KIND.PLASTER, WHITE, 14); p.lathe(-18.1, -0.4, 37.8, [[1.1, 0], [1.05, 3.4], [1.2, 3.5]], KIND.PLASTER, WHITE, 14); p.lathe(-18.1, -0.4, 41.3, [[1.2, 0], [0.75, 3.6], [0.05, 9.4]], KIND.SHEET, SHELL, 12);
  // The house of the community beside the court: windows in brown frames, a white band over them, small domes on its roof.
  const wing = [[-6.7, -48.4], [-5.8, -51.5], [-6.5, -66.5], [8.9, -67.2], [13.8, -75], [23.9, -75.4], [24.5, -62.9], [32.7, -63.2], [33.3, -50.9], [38, -51.1], [38.3, -42.7], [30.8, -42.4], [30.9, -39.9], [23.4, -39.6], [23.5, -37], [16, -36.7], [16.1, -34.2], [8.7, -33.9], [9.5, -18.6], [3, -21.7], [-1.6, -22.6], [-2.5, -44.4]];
  const lower = [[-11.5, -86.3], [3.5, -87], [5.8, -82.9], [8.9, -74.8], [9, -67.3], [-10.7, -66.3]], tall = [[3.2, -94.4], [22.9, -95.3], [23.9, -75.4], [6.2, -74.6], [5.8, -82.9], [3.7, -82.8]];
  for (const [ring, h] of [[wing, 8.5], [lower, 11.6], [tall, 13.1]]) {
    p.each(ring, t => { for (let y = 0, k = 0; y + 3 < h; y += 4.2, k++) { const y1 = Math.min(h - 2, y + 3.2); p.face(t, 0, t.l, y ? y - 0.99 : -2, y + 1, 0, KIND.STONE, BRICK); if (t.l > 2.4) p.storey(t, 0, t.l, y + 1, y1, { tone: BROWN, at: p.bays(0, t.l, Math.max(1, Math.round(t.l / 1.9))), half: 0.8, sill: y + 1.08, head: y1 - 0.08, deep: 0.12, sash: BROWN, panes: [1, 2] }); else p.face(t, 0, t.l, y + 1, y1, 0, KIND.PLASTER, BROWN); if (y1 > h - 2.3 || y + 7.2 >= h) { p.face(t, 0, t.l, y1, h, 0, KIND.STONE, WHITE); break; } } t.strip(-0.1, t.l + 0.1, h - 1.7, h + 0.3, 0.45, KIND.STONE, WHITE); }, 0.3);
    p.lid(ring, h, KIND.PLASTER, FLOOR);
  }
  for (const [u, w, r, y] of [[19.2, -40.9, 2.7, 8.5], [34, -46.7, 2.7, 8.5], [11.8, -38.2, 2.8, 8.5], [26.6, -43.8, 2.7, 8.5], [-1.2, -48.9, 4.7, 8.5], [4.5, -34.2, 2.1, 8.5], [4.2, -39, 2.1, 8.5], [4.8, -28.9, 2.1, 8.5]]) p.dome(round(u, w, r, 12), [u, w], y, r * 0.52, KIND.SHEET, CAP, { rows: 4, end: 0.08 });
  p.walls([[16.4, -62.6], [30, -63.1], [30.5, -49.7], [17.1, -49.2]], 8.5, 10.2, KIND.PLASTER, WHITE); p.slopes([[16.4, -62.6], [30, -63.1], [30.5, -49.7], [17.1, -49.2]], 10.2, 1, KIND.SHEET, CAP);
}

// ---------- Mirogoj (1879–1929) ----------
export const MIROGOJ = { x: 576, z: -2516, foot: [578, -2516], gids: [84770, 84771, 84772, 84773], see: 3000 };
// How high the arcades' walls end over the church's own ground, stretch by stretch: the City's model, metres. The street falls
// to the south. [from w, to w, top], and the pavilions between them: [middle w, top of the square house, top of its dome].
export const ARCADES = [[-130.7, -101.6, 12.2], [-92.1, -63, 11.3], [-53.5, -24.6, 11.1], [23.8, 52.5, 9.2], [62.4, 91.3, 8.2], [101, 129.9, 7.2], [139.6, 168.3, 7.0], [178, 207.2, 5.1], [216.7, 245.7, 4.0], [255.3, 284.3, 3.1], [293.8, 323.8, 2.4]];
export const PAVILIONS = [[-135.5, 15.6, 21.6], [-96.9, 13.9, 20.2], [-58.3, 12.9, 19.3], [-19.6, 11.9, 17.6], [18.9, 12.2, 18.9], [57.5, 11.2, 18], [96.1, 10.1, 16.8], [134.8, 9.0, 15.1], [173.1, 8.2, 13.8], [211.9, 6.5, 12.4], [250.6, 5.1, 12], [289, 4.3, 11.3]];
export function mirogojMesh(m, KIND) {
  const p = chapel(m, KIND, 0), { rect } = p;
  const BRICK = [150, 110, 94], STONE = [190, 184, 170], GREEN = [92, 118, 107], IVY = [74, 88, 54], OCHRE = [182, 158, 112], ROOF = [160, 166, 170], TILE = [164, 100, 76], SASH = [60, 56, 52];
  const vase = (u, w, y) => p.lathe(u, w, y, [[0.34, 0], [0.16, 0.35], [0.46, 0.85], [0.28, 1.2], [0.03, 1.7]], KIND.PLASTER, STONE, 6);
  // ---- the arcades: a wall under ivy towards the street, arches towards the graves, a walk between them
  const HIGH = 8.8, east = w => -23.0 - 0.0116 * (w - 20), west = w => east(w) - 5.6;
  for (const [w0, w1, top] of ARCADES) {
    const y0 = top - HIGH, floor = y0 + 0.5, sill = top - 1.0, e = p.side([east(w0), w0], [east(w1), w1]), o = p.side([west(w1), w1], [west(w0), w0]), s = e.faces[0] > 0 ? e : p.side([east(w1), w1], [east(w0), w0]), out = o.faces[0] < 0 ? o : p.side([west(w0), w0], [west(w1), w1]);
    p.arches(s, 0, s.l, 7, floor, sill, { half: 1.55, spring: floor + 3.7, thick: 0.55, tone: BRICK, trim: STONE });
    p.face(s, 0, s.l, y0 - 3, floor, 0, KIND.STONE, STONE); s.strip(0, s.l, sill - 0.45, sill, 0.35, KIND.PLASTER, STONE); p.rail(s, 0, s.l, sill, 0.05, STONE, { post: 4.1, high: 1 });
    p.face(out, 0, out.l, y0 - 3, y0 + 1, 0.05, KIND.STONE, STONE); p.face(out, 0, out.l, y0 + 1, sill - 0.45, 0, KIND.PLASTER, IVY); out.strip(0, out.l, sill - 0.45, sill, 0.3, KIND.PLASTER, STONE); p.rail(out, 0, out.l, sill, 0.05, STONE, { post: 4.1, high: 1 });
    for (let i = 0; i <= 7; i++) out.strip(Math.max(0, i * out.l / 7 - 0.45), Math.min(out.l, i * out.l / 7 + 0.45), y0 + 1, sill - 0.45, 0.22, KIND.PLASTER, i % 2 ? IVY.map(v => v * 0.86) : IVY);
    // The back of the walk, painted, with a field for a grave in every bay, its floor and the zinc over it.
    const back = p.side([west(w0) + 0.5, w0], [west(w1) + 0.5, w1]); p.face(back, 0, back.l, floor, sill, 0, KIND.PLASTER, OCHRE); for (let i = 0; i < 7; i++) { const t = (i + 0.5) * back.l / 7, k = back.faces[0] > 0 ? 0.06 : -0.06; back.arch(t, 1.05, floor + 0.4, floor + 2.6, k, KIND.PLASTER, STONE); back.arch(t, 0.7, floor + 0.6, floor + 2.4, k * 1.5, KIND.PLASTER, [96, 92, 88]); }
    const q = (u, w, y) => p.P(u, w, y); m.quad(q(west(w0), w0, floor), q(east(w0), w0, floor), q(east(w1), w1, floor), q(west(w1), w1, floor), KIND.PLASTER, null, [150, 142, 130]);
    m.quad(q(west(w0), w0, sill - 0.1), q(east(w0), w0, sill - 0.1), q(east(w1), w1, sill - 0.1), q(west(w1), w1, sill - 0.1), KIND.PLASTER, null, [172, 160, 138]); p.slopes([[west(w0) + 0.4, w0], [west(w1) + 0.4, w1], [east(w1) - 0.4, w1], [east(w0) - 0.4, w0]], sill + 0.05, 0.55, KIND.SHEET, ROOF, { gable: [true, true], wall: STONE });
  }
  // A pavilion every thirty-nine metres, with a green dome on a square house.
  for (const [w, house, top] of PAVILIONS) {
    const u = (east(w) + west(w)) / 2 - 0.2, y1 = house - 2.0, y0 = y1 - 8.4, sq = rect(u - 4.6, w - 4.7, u + 4.6, w + 4.7), small = rect(u - 2.6, w - 2.6, u + 2.6, w + 2.6);
    p.each(sq, (s, to) => {
      const c = s.l / 2, front = to === 'e' || to === 'w';
      p.storey(s, 0, s.l, y0 - 3, y1 - 0.6, { tone: BRICK, trimTone: STONE, at: front ? [c] : [], half: 1.5, sill: y0 + 0.4, head: y0 + 4.2, round: true, trim: 0.35, key: true, deep: 0.8, sash: DARK, panes: [4, 6] });
      for (const t of [0.5, 2.1, s.l - 2.1, s.l - 0.5]) p.pilaster(s, t, 0.36, y0, y1 - 0.6, 0.18, STONE); for (const y of [y0 + 1.6, y0 + 3.2]) for (const [a, b] of [[0, c - 2], [c + 2, s.l]]) s.strip(a, b, y, y + 0.3, 0.06, KIND.PLASTER, STONE);
      s.strip(-0.2, s.l + 0.2, y1 - 0.6, y1, 0.45, KIND.PLASTER, STONE); if (front) p.gable(s, c - 2.9, c + 2.9, y1, 1.5, 0.12, BRICK, STONE, { deep: 0.35, high: 0.28 });
    });
    p.lid(sq, y1, KIND.SHEET, ROOF); p.walls(small, y1, house, KIND.PLASTER, STONE); p.band(small, 0.3, house - 0.3, house, STONE, KIND.PLASTER); p.lid(p.wider(small, 0.3), house, KIND.PLASTER, STONE);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) vase(u + a * 4.1, w + b * 4.1, y1);
    const r = 2.55, h = top - house - 1.7; p.lathe(u, w, house, [[r, 0], [r, 0.8]], KIND.PLASTER, STONE, 16); p.lathe(u, w, house + 0.8, [[r + 0.25, 0], [r + 0.05, 0.25], [r * 0.93, h * 0.42], [r * 0.72, h * 0.72], [r * 0.4, h * 0.92], [0.22, h]], KIND.SHEET, GREEN, 16); p.lathe(u, w, house + 0.8 + h, [[0.24, 0], [0.12, 0.3], [0.3, 0.55], [0.04, 0.95]], KIND.PAINT, GREEN, 6);
  }
  // ---- the two curved wings from the pavilions to the church, open to both sides
  const curve = [[[-20.4, -22.4], [-20.3, -16.6]], [[-16.4, -22.3], [-16, -16.5]], [[-13.2, -21.6], [-13.9, -15.7]], [[-10.5, -20.3], [-12.4, -14.2]], [[-8.3, -18.3], [-11.7, -12.3]], [[-6.7, -15.6], [-11.5, -10.2]], [[-5.8, -12.2], [-11.5, -8.2]], [[-5.7, -8.5], [-11.5, -6.4]]];
  for (const e of [1, -1]) {
    const at = curve.map(q => q.map(([u, w]) => [u, e * w])), sill = 9.2, floor = 1.5;
    for (let i = 0; i + 1 < at.length; i++) {
      for (const k of [0, 1]) {
        let s = p.side(at[i][k], at[i + 1][k]); const c = [(at[i][0][0] + at[i][1][0]) / 2, (at[i][0][1] + at[i][1][1]) / 2], g = s.at(s.l / 2, 0); if ((g[0] - c[0]) * s.faces[0] + (g[1] - c[1]) * s.faces[1] < 0) s = p.side(at[i + 1][k], at[i][k]);
        const half = Math.min(1.35, s.l * 0.36); p.arches(s, 0, s.l, 1, floor, sill, { half, spring: floor + 4.4, thick: 0.5, tone: k ? IVY : BRICK, trim: STONE, k: 6 }); p.face(s, 0, s.l, -2, floor, 0, KIND.STONE, STONE); s.strip(0, s.l, sill - 0.45, sill, 0.3, KIND.PLASTER, STONE); p.rail(s, 0, s.l, sill, 0.05, STONE, { post: 4, high: 1 });
      }
      const q = ([u, w], y) => p.P(u, w, y); for (const [y, kind, tone] of [[floor, KIND.PLASTER, [150, 142, 130]], [sill + 0.1, KIND.SHEET, ROOF]]) m.quad(q(at[i][0], y), q(at[i][1], y), q(at[i + 1][1], y), q(at[i + 1][0], y), kind, [[0, 0], [5.9, 0], [5.9, 3], [0, 3]], tone);
    }
  }
  // ---- the church of Christ the King: a square house, a drum with sixteen windows, the green dome, four turrets round it
  const nave = rect(-6.6, -6.6, 9.2, 6.8), cu = 1.2, cw = 0;
  p.each(nave, (s, to) => { const c = s.l / 2; p.storey(s, 0, s.l, -2, 14.4, { tone: BRICK, trimTone: STONE, at: to === 'e' || to === 'w' ? [] : [c - 3.6, c, c + 3.6], half: 0.75, sill: 6.4, head: 10.4, round: true, trim: 0.25, sash: SASH, panes: [2, 5] }); s.strip(0, s.l, -2, 1.6, 0.2, KIND.STONE, STONE); s.strip(-0.3, s.l + 0.3, 14.4, 15.2, 0.5, KIND.PLASTER, STONE); p.rail(s, 0, s.l, 15.2, 0.2, STONE); }); p.lid(nave, 15.2, KIND.SHEET, ROOF);
  const drum = round(cu, cw, 6.05, 16);
  p.lathe(cu, cw, 15.2, [[6.9, 0], [6.9, 1.2], [6.4, 1.4]], KIND.PLASTER, STONE, 32);
  p.each(drum, (s, to, i) => { p.storey(s, 0, s.l, 16.4, 22.4, { tone: BRICK, trimTone: STONE, at: i % 2 ? [s.l / 2] : [], half: 0.5, sill: 17.6, head: 20.4, round: true, trim: 0.2, sash: SASH, panes: [2, 4] }); s.strip(-0.02, 0.34, 16.6, 22.2, 0.2, KIND.PLASTER, STONE); s.strip(s.l - 0.34, s.l + 0.02, 16.6, 22.2, 0.2, KIND.PLASTER, STONE); s.strip(-0.12, s.l + 0.12, 22.2, 23.3, 0.42, KIND.PLASTER, STONE); });
  p.lathe(cu, cw, 23.3, [[6.45, 0], [6.25, 0.6]], KIND.PLASTER, BRICK, 32); p.lathe(cu, cw, 23.9, [[6.5, 0], [6.42, 0.3], [6.25, 1.5], [5.75, 3.0], [4.8, 4.5], [3.5, 5.7], [1.9, 6.5], [0.5, 6.85]], KIND.SHEET, GREEN, 32); p.lathe(cu, cw, 30.7, [[0.75, 0], [0.7, 0.3], [0.3, 0.5], [0.42, 0.85], [0.1, 1.2]], KIND.PAINT, GREEN, 10); p.cross(cu, cw, 31.8, 2.2, GREEN);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI, r = 6.15; p.lathe(cu + Math.cos(a) * r, cw + Math.sin(a) * r, 25.6, [[0.02, 0], [0.32, 0.12], [0.36, 0.45], [0.02, 0.72]], KIND.PAINT, [78, 102, 92], 6); }
  for (const [u, w] of [[-5.3, -6.7], [-5.4, 6.6], [7.8, -6.5], [7.8, 6.7]]) {
    const r = rect(u - 1.5, w - 1.5, u + 1.5, w + 1.5); p.each(r, s => { p.storey(s, 0, s.l, 9, 16.6, { tone: BRICK, trimTone: STONE, at: [s.l / 2], half: 0.36, sill: 14, head: 15.2, round: true, trim: 0.16, sash: SASH, panes: [1, 2] }); s.strip(-0.1, s.l + 0.1, 12.6, 12.95, 0.2, KIND.PLASTER, STONE); s.strip(-0.2, s.l + 0.2, 16.6, 17.2, 0.3, KIND.PLASTER, STONE); });
    p.lathe(u, w, 17.2, [[1.75, 0], [1.5, 0.15], [1.45, 0.9], [1.55, 1.0], [1.4, 1.5], [0.95, 2.05], [0.4, 2.35], [0.15, 2.6]], KIND.PLASTER, STONE, 12); p.cross(u, w, 19.7, 1.1, STONE);
  }
  // The portico to the street: four columns on a flight of steps, the words over them, the gable with Christ between angels.
  const P0 = -12.7, s = p.side([P0, 5.9], [P0, -6.3]), c = s.l / 2, Y = 1.9;
  p.walls(rect(P0, -6.3, -6.6, 5.9), -2, Y, KIND.STONE, STONE); p.lid(rect(P0, -6.3, -6.6, 5.9), Y, KIND.PLASTER, STONE); for (let k = 0; k < 11; k++) p.box(P0 - 0.2 - k * 0.32, -0.2, -2, Y - 0.17 * (k + 1), 0.17, 2.0, KIND.PLASTER, STONE);
  for (const q of [-5.4, -1.85, 1.85, 5.4]) p.column(s, c + q, -0.55, Y, 9.0, 0.48, STONE, { order: 'plain', n: 12 });
  const inn = p.side([-6.62, 5.9], [-6.62, -6.3]); p.face(inn, 0, inn.l, Y, 9, 0.02, KIND.PLASTER, OCHRE); inn.arch(c, 1.2, Y, Y + 3.6, 0.1, KIND.PAINT, DARK); for (const q of [-3.7, 3.7]) inn.arch(c + q, 0.6, Y + 1.2, Y + 3, 0.1, KIND.PAINT, DARK);
  for (const w of [-6.3, 5.9]) p.box(-9.7, w > 0 ? w - 0.3 : w + 0.3, Y, 9, 3.0, 0.3, KIND.PLASTER, IVY);
  p.box(-9.65, -0.2, 9, 11, 3.1, 6.15, KIND.PLASTER, STONE); s.strip(-0.3, s.l + 0.3, 10.8, 11.15, 0.6, KIND.PLASTER, STONE); s.strip(0, s.l, 9.0, 9.25, 0.14, KIND.PLASTER, STONE); p.letters(s, 'KRALJU VJEKOVA KOJEMU SVE ŽIVI', c, 9.65, 0.62, 0.1, [92, 84, 72], { gap: 1.6 });
  p.gable(s, -0.3, s.l + 0.3, 11.15, 3.0, 0.02, STONE, STONE, { deep: 0.55, high: 0.45 }); 
  { const y = 11.15, r = 3.1, a = p.P(P0 - 0.4, -6.7, y), b = p.P(-6.6, -6.7, y), d = p.P(P0 - 0.4, 6.3, y), e = p.P(-6.6, 6.3, y), g = p.P(P0 - 0.4, -0.2, y + r), h = p.P(-6.6, -0.2, y + r); m.quad(a, b, h, g, KIND.TILES, [[0, 0], [6.5, 0], [6.5, 7.2], [0, 7.2]], TILE); m.quad(d, e, h, g, KIND.TILES, [[0, 0], [6.5, 0], [6.5, 7.2], [0, 7.2]], TILE); }
  p.figure(P0 - 0.2, -0.2, 11.3, 1.9, STONE, { a: -1, b: 0, arm: 0.5 }); for (const e of [-1, 1]) p.figure(P0 - 0.2, -0.2 + e * 2.2, 11.3, 1.2, STONE, { a: -1, b: 0, wings: true }); p.cross(P0 - 0.1, -0.2, 14.4, 1.5, STONE);
  // Behind, towards the graves: the choir and the low hall of farewell under red tiles.
  const choir = rect(9.2, -4.9, 14.9, 5.1), low = rect(9.2, -9.2, 19.1, 9.6);
  p.each(low, (s, to) => { if (to !== 'w') { p.storey(s, 0, s.l, -2, 7.6, { tone: BRICK, trimTone: STONE, at: p.bays(0.6, s.l - 0.6, Math.round(s.l / 3.4)), half: 0.8, sill: 1.6, head: 4.4, round: true, trim: 0.24, sash: SASH, panes: [2, 4] }); s.strip(-0.2, s.l + 0.2, 7.6, 8.2, 0.4, KIND.PLASTER, STONE); } }); p.walls(p.wider(low, 0.4), 8.2, 10.2, KIND.TILES, TILE, rect(9.2, -4.9, 14.9, 5.1));
  p.each(choir, (s, to) => { if (to !== 'w') { p.storey(s, 0, s.l, 8, 12.6, { tone: BRICK, trimTone: STONE, at: p.bays(0, s.l, 3), half: 0.5, sill: 10.7, head: 11.7, sash: SASH, round: false }); s.strip(-0.2, s.l + 0.2, 12.6, 13.1, 0.35, KIND.PLASTER, STONE); } }); p.hip(9.2, -4.9, 14.9, 5.1, 13.1, 1.9, KIND.TILES, TILE);
}
