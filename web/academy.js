// Four houses of the Green Horseshoe and beside it, built in three.js in place of the city's plain blocks (web/venues.js draws
// them): the Croatian Academy of Sciences and Arts, the National Museum of Modern Art in the Vranyczany palace, the old stock
// exchange that is the national bank now, and the old university library that keeps the State Archives. Plans and heights are
// the City's 3D model's; the fronts are measured on the photographs of their cards (web/panel.js), the roofs on the City's
// from the air. Sides no photograph here shows follow the ones it does.
import { palace } from './palace.js';

// ---------- The Croatian Academy of Sciences and Arts (1880) ----------
export const HAZU = { x: 97.8, z: 427, foot: [96, 419], gids: [52962] };
export function hazuMesh(m, KIND) {
  const p = palace(m, KIND, -0.117), { rect } = p;
  const BRICK = [156, 124, 104], STONE = [184, 170, 146], LIGHT = [196, 184, 162], SASH = [44, 40, 38], ROOF = [150, 150, 146], DOOR = [38, 30, 26];
  // Three bays of brick between bands of stone: round windows below, square ones over them, tall round ones for the great halls.
  function order(s, t0, t1, n, { out = 0, up = 0, wide = 0.74, flush = false, skip = false } = {}) {
    const at = p.bays(t0 + 0.7, t1 - 0.7, n), o = { out, at, sash: SASH, trimTone: STONE, flush };
    p.storey(s, t0, t1, -1.5, 2.0, { ...o, at: skip ? [] : at, kind: KIND.STONE, tone: STONE, half: 0.5, sill: 0.4, head: 1.2, panes: [2, 1], flush: true });
    p.storey(s, t0, t1, 2.0, 6.9, { ...o, tone: BRICK, half: wide, sill: skip ? 2.02 : 2.7, head: 5.3, round: true, trim: 0.22, key: true, sash: skip ? DOOR : SASH, panes: [2, 3], ledge: skip ? 0 : 0.12 });
    for (const y of [3.35, 4.5]) for (let i = 0; i <= n; i++) s.strip(i ? at[i - 1] + wide + 0.3 : t0, i < n ? at[i] - wide - 0.3 : t1, y, y + 0.22, out + 0.05, KIND.PLASTER, STONE);
    s.strip(t0 - 0.1, t1 + 0.1, 6.9, 7.3, out + 0.2, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, 7.3, 12.3, { ...o, tone: BRICK, half: 0.66, sill: 8.5, head: 10.75, panes: [2, 2], trim: 0.28, ledge: 0.18 });
    s.strip(t0 - 0.1, t1 + 0.1, 12.3, 12.7, out + 0.24, KIND.PLASTER, LIGHT); s.strip(t0, t1, 12.7, 13.9, out + 0.06, KIND.PLASTER, BRICK); for (const t of at) s.pane(t - 0.95, t + 0.95, 12.95, 13.65, out + 0.08, KIND.PLASTER, STONE); s.strip(t0 - 0.08, t1 + 0.08, 13.9, 14.15, out + 0.2, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, 14.15, 19.5 + up, { ...o, tone: BRICK, half: wide + 0.08, sill: 14.3, head: 17.5, round: true, trim: 0.2, key: true, panes: [2, 4] });
    for (let i = 0; i <= n; i++) { const t = i === 0 ? t0 + 0.45 : i === n ? t1 - 0.45 : (at[i - 1] + at[i]) / 2; s.strip(t - 0.4, t + 0.4, 14.15, 19.1, out + 0.14, KIND.PLASTER, BRICK); s.strip(t - 0.47, t + 0.47, 17.3, 17.65, out + 0.2, KIND.PLASTER, STONE); s.strip(t - 0.5, t + 0.5, 18.9, 19.5 + up, out + 0.24, KIND.PLASTER, STONE); }
    p.entablature(s, t0, t1, 19.5 + up, 2.4, out + 0.12, STONE, { step: 0.8, reach: 0.95 });
    // Dressed stones up the corners, long and short by turns.
    for (let k = 0; k < 20; k++) { const y = 2.05 + k * 0.51, l = k % 2 ? 0.55 : 0.95; for (const [a, b] of [[t0, t0 + l], [t1 - l, t1]]) s.pane(a, b, y, y + 0.45, out + 0.07, KIND.PLASTER, STONE); }
  }
  const plan = [[-19.4, 0.8], [-7.4, 0.8], [-7.4, -2.6], [7.3, -2.6], [7.3, 0.8], [19.2, 0.8], [19.2, 8.7], [17.6, 8.7], [17.6, 32.7], [7.3, 32.7], [7.3, 36.1], [-7.4, 36.1], [-7.4, 32.7], [-17.6, 32.7], [-17.6, 8.7], [-19.4, 8.7]];
  p.each(plan, (s, to, i) => {
    const mid = s.l > 14 && s.l < 16, up = mid ? 0.6 : 0;
    if (s.l < 4) { p.storey(s, 0, s.l, -1.5, 19.5, { tone: BRICK }); if (s.l > 3) p.entablature(s, 0, s.l, 19.5, 2.4, 0.12, STONE, { step: 0.8, reach: 0.95 }); return; }
    order(s, 0, s.l, s.l > 20 ? 7 : s.l > 9 ? 3 : 2, { up, wide: mid ? 0.92 : 0.74, skip: mid });
  });
  // The roofs of sheet metal, sloping in from every side to the flat one with its lights.
  const eaves = p.wider(plan, 1.05), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), top = plan.map(([u, w]) => [clamp(u, -12.4, 12.2), clamp(w, 6.4, 27.4)]);
  p.walls(eaves, 21.9, 26.2, KIND.SHEET, ROOF, top); p.flat(rect(-12.4, 6.4, 12.2, 27.4), 26.2, ROOF);
  for (const e of [-1, 1]) p.box(0 + e * 0, e < 0 ? -2.3 : 35.8, 22.4, 23.1, 7.5, 0.3, KIND.PLASTER, STONE);
  p.walls(rect(-6.9, 14.4, 6.9, 25.6), 26, 27.6, KIND.PAINT, [92, 96, 98]); p.hip(-6.9, 14.4, 6.9, 25.6, 27.6, 1.5, KIND.SKYLIGHT, [150, 160, 164], { over: 0.2, gable: [true, true], wall: [92, 96, 98] }); p.hip(-3.2, 7.3, 3.2, 10.4, 26.3, 0.9, KIND.SKYLIGHT, [150, 160, 164], { over: 0.1, gable: [true, true], wall: [92, 96, 98] });
  for (const u of [-3.6, 0, 3.6]) { p.box(u, 2.8, 23, 26.3, 0.5, 0.4, KIND.PLASTER, STONE); p.box(u, 2.8, 26.3, 26.7, 0.72, 0.6, KIND.PLASTER, STONE); }
  // The portico: four columns on broad steps, a balcony with a balustrade over them.
  const s = p.side([-6.3, -2.6], [6.3, -2.6]), c = 6.3;
  p.box(0, -4.3, -1.5, 1.95, 6.5, 1.8, KIND.STONE, STONE); for (let k = 0; k < 12; k++) p.box(0, -6.2 - k * 0.33, -1.5, 1.8 - k * 0.16, 8.4 + 0.1 * k, 0.17, KIND.PLASTER, LIGHT);
  for (const e of [-1, 1]) p.box(e * 7.6, -4.4, -1.5, 1.95, 1.1, 1.7, KIND.STONE, STONE);
  for (const t of [-5.9, -1.95, 1.95, 5.9]) { p.column(s, c + t, 2.95, 1.95, 7.2, 0.42, LIGHT, { order: 'plain', plinth: 0.5, n: 12 }); s.strip(c + t - 0.4, c + t + 0.4, 1.95, 7.2, 0.16, KIND.PLASTER, STONE); }
  p.box(0, -4.35, 7.2, 7.95, 6.5, 1.75, KIND.PLASTER, STONE); p.box(0, -4.4, 7.95, 8.2, 6.8, 2.0, KIND.PLASTER, LIGHT); p.rail(s, c - 6.4, c + 6.4, 8.2, 3.3, LIGHT);
  for (const e of [-1, 1]) { const q = p.side([e * 6.35, e > 0 ? -5.9 : -2.6], [e * 6.35, e > 0 ? -2.6 : -5.9]); p.rail(q, 0, q.l, 8.2, 0, LIGHT); }
  for (const [e, tone] of [[-0.6, [190, 40, 44]], [0.6, [34, 60, 140]]]) { const at = (o, y, k) => s.on(c + e + k, y, 3.4 + o); m.quad(at(0, 8.4, 0), at(0, 8.4, 0.06), at(1.7, 10.6, 0.06), at(1.7, 10.6, 0), KIND.PAINT, null, LIGHT); m.quad(at(0.5, 8.0, 0), at(1.6, 9.0, 0.1), at(1.6, 10.5, 0.1), at(0.5, 9.0, 0), KIND.PAINT, null, tone); }
}

// ---------- The Vranyczany palace, the National Museum of Modern Art (1882) ----------
export const MODERNA = { x: 29.6, z: 430.3, foot: [38, 422], gids: [51774] };
export function modernaMesh(m, KIND) {
  const p = palace(m, KIND, -0.1194), { rect } = p;
  const STONE = [204, 194, 184], LIGHT = [212, 204, 194], SHADE = [186, 176, 166], SASH = [216, 210, 200], ROOF = [112, 112, 112], DARK = [40, 36, 34];
  // The order of both streets: dressed stone below, tall windows with gables and bows by turns, small ones under the eaves.
  function order(s, t0, t1, n, { out = 0, flush = false, first = 0 } = {}) {
    const at = p.bays(t0 + 0.4, t1 - 0.4, n), o = { out, at, sash: SASH, trimTone: LIGHT, flush };
    p.storey(s, t0, t1, -1.5, 1.7, { ...o, kind: KIND.STONE, tone: SHADE, half: 0.5, sill: 0.35, head: 1.05, panes: [2, 1], sash: DARK, flush: true });
    s.strip(t0, t1, 1.7, 1.9, out + 0.1, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, 1.9, 7.1, { ...o, kind: KIND.STONE, tone: STONE, half: 0.72, sill: 2.7, head: 5.2, round: true, panes: [2, 4], trim: 0.16, key: true, ledge: 0.14 });
    s.strip(t0 - 0.08, t1 + 0.08, 7.1, 7.35, out + 0.18, KIND.PLASTER, LIGHT); s.strip(t0, t1, 7.35, 7.95, out + 0.05, KIND.PLASTER, STONE); s.strip(t0 - 0.12, t1 + 0.12, 7.95, 8.2, out + 0.28, KIND.PLASTER, LIGHT);
    for (const [k, t] of at.entries()) p.storey(s, k ? (at[k - 1] + t) / 2 : t0, k + 1 < n ? (t + at[k + 1]) / 2 : t1, 8.2, 13.2, { ...o, at: [t], tone: STONE, half: 0.68, sill: 9.0, head: 11.9, trim: 0.22, ledge: 0.2, hood: flush ? null : (k + first) % 2 ? 'round' : 'gable' });
    for (const t of at) if (!flush) s.strip(t - 0.85, t + 0.85, 8.2, 8.85, out + 0.12, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, 13.2, 16.0, { ...o, tone: STONE, half: 0.56, sill: 13.8, head: 15.4, panes: [2, 2], trim: 0.18, ledge: 0.12 });
    if (flush) s.strip(t0, t1, 16, 17.5, out + 0.3, KIND.PLASTER, STONE); else p.entablature(s, t0, t1, 16.0, 1.5, out + 0.1, STONE, { step: 0.55, reach: 0.7 });
  }
  const crest = (s, t0, t1, out) => { const h = (t1 - t0) * 0.17, mid = (t0 + t1) / 2; m.quad(s.on(t0, 17.5, out), s.on(t1, 17.5, out), s.on(mid, 17.5 + h, out), s.on(mid, 17.5 + h, out), KIND.PLASTER, null, STONE); for (const [a, b] of [[[t0 - 0.4, 17.5], [mid, 17.7 + h]], [[mid, 17.7 + h], [t1 + 0.4, 17.5]]]) { m.quad(s.on(...a, out + 0.6), s.on(...b, out + 0.6), s.on(b[0], b[1] - 0.28, out + 0.6), s.on(a[0], a[1] - 0.28, out + 0.6), KIND.PLASTER, null, LIGHT); m.quad(s.on(...a, out + 0.6), s.on(...b, out + 0.6), s.on(...b, -5), s.on(...a, -5), KIND.SHEET, null, ROOF); } };
  const N = p.side([-53.2, -0.7], [-6.6, -0.7]), E = p.side([1.1, 6], [1.1, 51.4]);
  order(N, 0, 2.6, 1, {}); order(N, 2.6, 11.4, 3, { out: 0.7, first: 1 }); crest(N, 2.6, 11.4, 0.7); order(N, 11.4, 42.9, 9); order(N, 42.9, 46.6, 1, { out: 0.35 });
  order(E, 0, 3.7, 1, { out: 0.35 }); order(E, 3.7, 36.4, 9); order(E, 36.4, 45.4, 3, { out: 0.7, first: 1 }); crest(E, 36.4, 45.4, 0.7);
  for (const [s, a, b] of [[N, 38.5, 46.6], [E, 0, 8.1]]) p.rail(s, a, b, 17.5, 0.1, LIGHT);
  const yard = [[-14.7, 51.4], [-14.8, 37.5], [-16.4, 37.5], [-16.4, 21], [-21.1, 16.3], [-33.3, 16.2], [-33.3, 14.6], [-53.2, 14.6]];
  for (let i = 0; i + 1 < yard.length; i++) { const s = p.side(yard[i], yard[i + 1]); if (s.l > 5) order(s, 0, s.l, Math.round(s.l / 3.8), { flush: true }); else p.storey(s, 0, s.l, -1.5, 17.5, { tone: STONE }); }
  for (const s of [p.side([-53.2, 14.6], [-53.2, -0.7]), p.side([1.1, 51.4], [-14.7, 51.4])]) p.storey(s, 0, s.l, -1.5, 18.6, { tone: SHADE });
  // The roofs, low and grey, their ridges in the middle of the wings.
  p.hip(-53.2, -0.7, -5, 15.4, 17.5, 3.0, KIND.SHEET, ROOF, { gable: [true, true], wall: STONE, over: 0.4 }); p.hip(-15.6, 4, 1.1, 51.4, 17.5, 3.0, KIND.SHEET, ROOF, { gable: [true, true], wall: STONE, over: 0.4 });
  p.lathe(-10.6, 9.6, 19.4, [[2.1, 0], [2.1, 0.9], [0.2, 2.3]], KIND.SHEET, [122, 152, 146], 8);
  // ---- The corner: a gate below, and over it a loggia with pairs of columns before a niche, under a gable.
  const D = p.side([-1.9, -4.2], [4.1, 1.7]), c = D.l / 2, X = 0.2;
  for (const [a, b] of [[[-6.6, -0.7], [-3.1, -4.1]], [[4.1, 2.9], [1.1, 6]]]) { const s = p.side(a, b); p.storey(s, 0, s.l, -1.5, 7.1, { kind: KIND.STONE, tone: STONE }); p.storey(s, 0, s.l, 7.1, 16, { at: [s.l / 2], tone: STONE, half: 0.55, sill: 9, head: 11.9, sash: SASH, trim: 0.2, trimTone: LIGHT, hood: 'gable' }); p.entablature(s, 0, s.l, 16, 1.5, 0.1, STONE, { step: 0.55, reach: 0.7 }); }
  p.storey(D, -0.9, D.l + 0.9, -1.5, 7.1, { out: X, at: [c], kind: KIND.STONE, tone: SHADE, half: 1.5, sill: -1.4, head: 5.6, glass: KIND.PAINT, sash: DARK, deep: 1.6 });
  for (const e of [-1, 1]) { const q = p.side(...(e < 0 ? [D.at(-0.9, -1.6), D.at(-0.9, X)] : [D.at(D.l + 0.9, X), D.at(D.l + 0.9, -1.6)])); p.storey(q, 0, q.l, -1.5, 8.5, { kind: KIND.STONE, tone: SHADE }); }
  D.strip(-1.1, D.l + 1.1, 7.1, 7.4, X + 0.25, KIND.PLASTER, LIGHT); D.strip(-0.9, D.l + 0.9, 7.4, 8.3, X + 0.05, KIND.PLASTER, STONE); D.strip(-1.1, D.l + 1.1, 8.3, 8.6, X + 0.3, KIND.PLASTER, LIGHT);
  { const floor = [D.at(-1, X), D.at(D.l + 1, X), D.at(D.l + 1, -3), D.at(-1, -3)]; p.lid(floor, 8.6, KIND.PLASTER, LIGHT); p.lid(floor, 16.02, KIND.PLASTER, SHADE); }
  p.storey(D, 0.2, D.l - 0.2, 8.6, 16, { out: -2.4, at: [c], tone: LIGHT, half: 1.75, sill: 8.62, head: 13.2, round: true, deep: 1.3, glass: KIND.PLASTER, sash: STONE, trim: 0.3, trimTone: LIGHT, key: true, n: 10 });
  p.storey(D, c - 0.85, c + 0.85, 8.62, 12.2, { out: -3.6, at: [c], tone: STONE, half: 0.62, sill: 8.7, head: 11.6, sash: SASH, panes: [2, 3] }); { const h = 12.2; D.strip(c - 1.3, c + 1.3, h, h + 0.22, -3.2, KIND.PLASTER, LIGHT); m.quad(D.on(c - 1.3, h + 0.22, -3.2), D.on(c + 1.3, h + 0.22, -3.2), D.on(c, h + 0.8, -3.2), D.on(c, h + 0.8, -3.2), KIND.PLASTER, null, LIGHT); }
  for (const e of [-1, 1]) {
    for (const [d, o] of [[2.55, -0.55], [3.75, -0.55], [4.75, -1.9]]) { const [u, w] = D.at(c + e * d, o); p.box(u, w, 8.6, 9.7, 0.5, 0.5, KIND.PLASTER, STONE); p.column(D, c + e * d, o, 9.7, 16, 0.36, LIGHT, { n: 12 }); }
    p.rail(D, c + (e < 0 ? -4.9 : 2.9), c + (e < 0 ? -2.9 : 4.9), 8.6, X - 0.1, LIGHT); for (const d of [2.6, 3.8]) p.urn(...D.at(c + e * d, X + 0.1), 9.65, 0.55, [70, 62, 56]);
    const [u, w] = D.at(c + e * 3.9, -2.4); p.box(u, w, 17.5, 19.0, 1.2, 0.6, KIND.PLASTER, STONE); { const q = p.side(D.at(c + e * 3.9 - 1.2, -2), D.at(c + e * 3.9 + 1.2, -2)); p.rail(q, 0, 2.4, 19.0, 0, LIGHT, { high: 1.2, post: 2.4 }); }
  }
  p.rail(D, c - 2.0, c + 2.0, 8.6, X - 0.1, LIGHT);
  p.entablature(D, -1.0, D.l + 1.0, 16, 1.5, 0.1, STONE, { step: 0.55, reach: 0.75 });
  { const a = [-1.7, 17.5], b = [D.l + 1.7, 17.5], k = [c, 19.7]; m.quad(D.on(...a, -0.1), D.on(...b, -0.1), D.on(...k, -0.1), D.on(...k, -0.1), KIND.PLASTER, null, STONE); D.disc(c, 18.35, 0.5, 0.0, KIND.PLASTER, LIGHT, 12); D.disc(c, 18.35, 0.32, 0.03, KIND.PLASTER, STONE, 12); for (const [q, r] of [[a, k], [k, b]]) { m.quad(D.on(q[0], q[1] + 0.3, 0.85), D.on(r[0], r[1] + 0.3, 0.85), D.on(...r, 0.85), D.on(...q, 0.85), KIND.PLASTER, null, LIGHT); m.quad(D.on(...q, 0.85), D.on(...r, 0.85), D.on(...r, -0.1), D.on(...q, -0.1), KIND.PLASTER, null, SHADE); m.quad(D.on(q[0], q[1] + 0.3, 0.85), D.on(r[0], r[1] + 0.3, 0.85), D.on(r[0], r[1] + 0.3, -7), D.on(q[0], q[1] + 0.3, -7), KIND.SHEET, null, ROOF); } }
}

// ---------- The stock exchange of Viktor Kovačić, the Croatian National Bank (1927) ----------
export const HNB = { x: 549.65, z: 126.7, foot: [541, 124], gids: [53706] };
export function hnbMesh(m, KIND) {
  const p = palace(m, KIND, -1.2336);
  const STONE = [212, 200, 182], LIGHT = [220, 210, 194], SHADE = [186, 172, 152], SASH = [48, 42, 38], ROOF = [104, 104, 102], WHITE = [212, 208, 200], TILE = [150, 84, 64];
  const BEAM = 13.8, EAVE = 19.5, ATTIC = 22.6;
  const crown = (s, t0, t1) => {
    s.strip(t0, t1, EAVE, EAVE + 0.4, 0.4, KIND.PLASTER, LIGHT); s.strip(t0 - 0.9, t1 + 0.9, EAVE + 0.4, EAVE + 0.85, 0.9, KIND.PLASTER, LIGHT); s.strip(t0 - 1.1, t1 + 1.1, EAVE + 0.85, EAVE + 1.2, 1.15, KIND.PLASTER, LIGHT); p.under(s, t0 - 0.9, t1 + 0.9, EAVE + 0.4, 0.9, SHADE);
    p.face(s, t0, t1, EAVE + 1.2, ATTIC, -0.3, KIND.STONE, STONE); m.quad(s.on(t0 - 1, EAVE + 1.2, 1.1), s.on(t1 + 1, EAVE + 1.2, 1.1), s.on(t1, EAVE + 1.2, -0.3), s.on(t0, EAVE + 1.2, -0.3), KIND.PLASTER, null, LIGHT); p.bar(s, t0, t1, ATTIC, ATTIC + 0.25, -0.35, 0.3, [52, 48, 46]);
  };
  // ---- The front: a porch as deep as a room between two walls, four Ionic columns in it.
  const F = p.side([-9.2, 0], [9.2, 0]), c = 9.2, H = 7.35, DEEP = 4.6;
  for (const [a, b] of [[0, c - H], [c + H, 18.4]]) { p.storey(F, a, b, -1.5, BEAM, { kind: KIND.STONE, tone: STONE }); F.strip((a + b) / 2 - 0.72, (a + b) / 2 + 0.72, 2.3, 4.0, 0.06, KIND.PAINT, [152, 118, 58]); F.pane((a + b) / 2 - 0.6, (a + b) / 2 + 0.6, 2.42, 3.88, 0.07, KIND.PAINT, [176, 142, 76]); p.letters(F, 'HRVATSKA', (a + b) / 2, 3.1, 0.17, 0.09, [60, 44, 24]); p.letters(F, 'NARODNA BANKA', (a + b) / 2, 2.75, 0.15, 0.09, [60, 44, 24]); }
  for (const e of [-1, 1]) { const q = p.side(...(e < 0 ? [[-H, 0], [-H + 0.5, DEEP]] : [[H - 0.5, DEEP], [H, 0]])); p.storey(q, 0, q.l, -0.5, BEAM, { kind: KIND.STONE, tone: SHADE }); }
  const back = p.side([-H, DEEP], [H, DEEP]), at = [-3.35, 0, 3.35].map(t => H + t), dark = { sash: SASH, tone: STONE, trimTone: LIGHT };
  p.storey(back, 0, 2 * H, 0.4, 4.7, { ...dark, at, kind: KIND.STONE, half: 0.95, sill: 0.55, head: 3.75, panes: [2, 4], trim: 0.22 }); p.storey(back, 0, 2 * H, 4.7, 10.7, { ...dark, at, half: 0.8, sill: 5.9, head: 9.0, panes: [1, 1], trim: 0.28, ledge: 0.24, hood: 'gable' }); p.storey(back, 0, 2 * H, 10.7, BEAM, { ...dark, at, half: 0.8, sill: 11.2, head: 13.1, panes: [1, 2], trim: 0.2, ledge: 0.16 });
  p.lid([[-H, 0], [H, 0], [H, DEEP], [-H, DEEP]], BEAM, KIND.PLASTER, SHADE); p.box(0, DEEP / 2, -1.5, 0.45, H, DEEP / 2, KIND.PLASTER, LIGHT); for (let k = 0; k < 3; k++) p.box(0, -0.3 - 0.35 * k, -1.5, 0.3 - 0.15 * k, H, 0.18, KIND.PLASTER, LIGHT);
  for (const t of [-4.9, -1.64, 1.64, 4.9]) {
    p.column(F, c + t, -0.95, 0.45, BEAM, 0.62, LIGHT, { order: 'plain', n: 16, kind: KIND.STONE });
    for (const o of [-0.27, -1.63]) for (const e of [-1, 1]) { F.disc(c + t + e * 0.66, 13.05, 0.46, o, KIND.PLASTER, LIGHT, 14); F.disc(c + t + e * 0.66, 13.05, 0.28, o + (o > -1 ? 0.03 : -0.03), KIND.PLASTER, SHADE, 12); F.disc(c + t + e * 0.66, 13.05, 0.14, o + (o > -1 ? 0.05 : -0.05), KIND.PLASTER, LIGHT, 10); }
    p.box(...F.at(c + t, -0.95), 13.0, 13.55, 0.66, 0.66, KIND.PLASTER, LIGHT);
  }
  F.strip(0, 18.4, BEAM, BEAM + 1.05, 0.06, KIND.PLASTER, STONE); F.strip(-0.2, 18.6, BEAM + 1.05, BEAM + 1.3, 0.28, KIND.PLASTER, LIGHT); p.storey(F, 0, 18.4, BEAM + 1.3, EAVE, { kind: KIND.STONE, tone: STONE }); crown(F, 0, 18.4);
  for (const t of [-4.1, 0, 4.1]) { const [u, w] = F.at(c + t, -0.8); p.lathe(u, w, ATTIC, [[0.07, 0], [0.05, 6.4]], KIND.PAINT, [96, 72, 56], 5); p.lathe(u, w, ATTIC + 6.3, [[0.02, 0], [0.16, 0.12], [0.16, 0.24], [0.02, 0.36]], KIND.PAINT, [60, 46, 40], 6); }
  m.quad(F.on(c + 0.08, ATTIC + 4.4, -0.8), F.on(c + 2.7, ATTIC + 4.2, -0.6), F.on(c + 2.7, ATTIC + 4.75, -0.6), F.on(c + 0.08, ATTIC + 4.95, -0.8), KIND.PAINT, null, [36, 70, 160]); m.quad(F.on(c + 0.08, ATTIC + 4.95, -0.8), F.on(c + 2.7, ATTIC + 4.75, -0.6), F.on(c + 2.7, ATTIC + 5.3, -0.6), F.on(c + 0.08, ATTIC + 5.5, -0.8), KIND.PAINT, null, [226, 226, 224]); m.quad(F.on(c + 0.08, ATTIC + 5.5, -0.8), F.on(c + 2.7, ATTIC + 5.3, -0.6), F.on(c + 2.7, ATTIC + 5.85, -0.6), F.on(c + 0.08, ATTIC + 6.05, -0.8), KIND.PAINT, null, [200, 36, 44]);
  // ---- The two streets: four rows of windows, the second under gables.
  const street = (s, n) => {
    const q = p.bays(1.2, s.l - 0.6, n), o = { ...dark, at: q };
    p.storey(s, 0, s.l, -1.5, 1.2, { ...o, kind: KIND.STONE, half: 0.55, sill: 0.2, head: 0.85, panes: [2, 1], flush: true }); s.strip(0, s.l, 1.2, 1.4, 0.12, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 1.4, 5.6, { ...o, kind: KIND.STONE, half: 0.7, sill: 2.1, head: 4.6, trim: 0.16, ledge: 0.14 }); s.strip(0, s.l, 5.6, 5.9, 0.22, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 5.9, 11.0, { ...o, kind: KIND.STONE, half: 0.74, sill: 6.7, head: 9.5, trim: 0.22, ledge: 0.24, hood: 'gable' });
    p.storey(s, 0, s.l, 11.0, 14.6, { ...o, kind: KIND.STONE, half: 0.7, sill: 11.8, head: 13.8, trim: 0.18, ledge: 0.14 }); s.strip(0, s.l, 14.6, 14.95, 0.26, KIND.PLASTER, LIGHT);
    p.storey(s, 0, s.l, 14.95, EAVE, { ...o, kind: KIND.STONE, half: 0.7, sill: 16.0, head: 18.1, trim: 0.18, ledge: 0.14 }); crown(s, 0, s.l);
  };
  street(p.side([9.2, 0], [25.4, 40]), 12); street(p.side([-28.8, 48], [-9.2, 0]), 14);
  const inner = [[15.7, 44], [4.6, 15], [-4.6, 15], [-8.6, 24], [-19.1, 52.1]], outer = [[25.4, 40], [9.2, 0], [-9.2, 0], [-28.8, 48]];
  for (let i = 0; i + 1 < inner.length; i++) { const s = p.side(inner[i], inner[i + 1]); p.storey(s, 0, s.l, -1.5, ATTIC, { at: s.l > 9 ? p.bays(0, s.l, Math.round(s.l / 3.6)) : [], tone: SHADE, half: 0.7, sill: 16, head: 18.1, sash: SASH, flush: true }); }
  for (const s of [p.side([25.4, 40], [15.7, 44]), p.side([-19.1, 52.1], [-28.8, 48])]) p.storey(s, 0, s.l, -1.5, ATTIC, { tone: STONE });
  for (const ring of [[outer[1], outer[0], inner[0], inner[1]], [outer[2], outer[1], inner[1], inner[2]], [outer[3], outer[2], inner[2], inner[3], inner[4]]]) p.flat(ring, ATTIC + 0.05, ROOF);
  // The round hall behind the porch, under a roof like a wheel with a lantern of glass.
  const drum = r => Array.from({ length: 24 }, (_, i) => [0.4 + r * Math.sin(i / 24 * 2 * Math.PI), 33 - r * Math.cos(i / 24 * 2 * Math.PI)]);
  p.walls(drum(11.3), -1.5, 17, KIND.PLASTER, STONE); p.band(drum(11.3), 0.4, 16.6, 17, LIGHT, KIND.PLASTER); p.walls(drum(11.6), 17, 20.4, KIND.SHEET, [128, 108, 84], drum(4.1)); p.walls(drum(4.1), 20.4, 21.2, KIND.PAINT, [120, 140, 140]); p.walls(drum(4.1), 21.2, 24, KIND.SKYLIGHT, [150, 176, 176], drum(0.1));
  // ---- The houses that go on along the street behind it, under tiled roofs.
  const house = (ring, street_) => { p.each(ring, (s, to, i) => { for (let y = 0; y < 5; y++) p.storey(s, 0, s.l, y ? 0.4 + y * 3.8 : -1.5, 4.2 + y * 3.8, { at: s.l > 4 ? p.bays(0.4, s.l - 0.4, Math.round(s.l / 3.2)) : [], kind: y ? KIND.PLASTER : KIND.STONE, tone: y ? WHITE : SHADE, half: 0.62, sill: 1.6 + y * 3.8, head: 3.5 + y * 3.8, sash: [214, 208, 196], trim: y ? 0.16 : 0, trimTone: LIGHT, flush: !street_(s) }); if (street_(s)) p.entablature(s, 0, s.l, 18.3, 1.1, 0.08, WHITE, { step: 0.9, reach: 0.6 }); }); };
  const west = s => s.faces[0] < -0.8 && s.l > 9, end = s => west(s) || s.faces[1] > 0.7 && s.l > 5;
  house([[-28.8, 48], [-17.6, 52.8], [-26.7, 75.1], [-38, 70.6]], west); p.slopes([[-29.4, 47.8], [-38.6, 70.4], [-26.2, 75.3], [-17.1, 53]], 19.4, 4.2, KIND.TILES, TILE, { gable: [true, true], wall: WHITE });
  house([[-38, 70.6], [-26.7, 75.1], [-37, 84.2], [-44.4, 102.4], [-45.7, 109.7], [-51.6, 103.9]], end); p.slopes([[-38.6, 70.4], [-52.4, 104], [-43.6, 103], [-26.2, 75.3]], 19.4, 4.2, KIND.TILES, TILE, { gable: [true, true], wall: WHITE });
  house([[-23, 84.3], [-17.3, 97.5], [-45.7, 109.7], [-44.4, 102.4], [-23.8, 93.3], [-26.9, 86]], end); p.slopes([[-16.8, 97.8], [-46, 110.4], [-49.4, 102.6], [-20.2, 90]], 19.4, 4.2, KIND.TILES, TILE, { gable: [true, true], wall: WHITE });
}

// ---------- The old university library, the Croatian State Archives (1913) ----------
export const ARHIV = { x: -551.2, z: 776, foot: [-551, 808], gids: [52744, 52743] };
export function arhivMesh(m, KIND) {
  const p = palace(m, KIND, 3.1071), { rect } = p, C = 0.45;
  const STONE = [196, 182, 158], LIGHT = [208, 196, 174], SHADE = [170, 152, 126], WHITE = [214, 210, 202], SASH = [216, 208, 190], COPPER = [118, 132, 92], GREEN = [124, 168, 142], DARK = [44, 42, 40];
  const BASE = 2.5, CAP = 15.5, TOP = 18.3;
  // Tall windows from the plinth to the beam between flat pilasters: the order that goes all the way round.
  function order(s, n, { t0 = 0, t1 = s.l, doors = false } = {}) {
    const at = p.bays(t0 + 0.75, t1 - 0.75, n);
    p.storey(s, t0, t1, -1.5, BASE, { at, kind: KIND.STONE, tone: SHADE, half: 0.7, sill: 0.4, head: 1.8, sash: DARK, panes: [3, 2], flush: true }); s.strip(t0, t1, BASE - 0.12, BASE + 0.1, 0.32, KIND.PLASTER, LIGHT);
    p.storey(s, t0, t1, BASE + 0.1, CAP, { at, tone: STONE, half: 0.98, sill: 2.95, head: 15.0, sash: SASH, panes: [3, 10], deep: 0.45, trim: 0.12, trimTone: LIGHT });
    for (const t of at) for (let k = 1; k < 5; k++) s.pane(t - 0.98, t + 0.98, 2.95 + k * 2.41 - 0.11, 2.95 + k * 2.41 + 0.11, -0.36, KIND.PLASTER, LIGHT);
    for (let i = 0; i <= n; i++) {
      const t = i === 0 ? t0 + 0.62 : i === n ? t1 - 0.62 : (at[i - 1] + at[i]) / 2;
      s.strip(t - 0.62, t + 0.62, BASE + 0.1, CAP - 0.75, 0.24, KIND.PLASTER, STONE); s.strip(t - 0.72, t + 0.72, CAP - 0.75, CAP - 0.3, 0.34, KIND.PLASTER, LIGHT); s.strip(t - 0.82, t + 0.82, CAP - 0.3, CAP, 0.42, KIND.PLASTER, LIGHT); for (const e of [-1, 1]) s.disc(t + e * 0.6, CAP - 0.5, 0.22, 0.44, KIND.PLASTER, LIGHT, 8);
    }
    p.entablature(s, t0, t1, CAP, 1.75, 0.26, STONE, { step: 0.95, reach: 0.95 }); p.bar(s, t0, t1, CAP + 1.75, TOP, -0.2, 0.2, LIGHT);
  }
  const plan = [[-12, -26.6], [12, -26.6], [13, -25.6], [13.2, -23.1], [32.8, -23.1], [32.8, -19.8], [39.3, -19.8], [39.3, 11.9], [32.6, 11.9], [32.6, 21.6], [9.7, 21.6], [9.7, 26.2], [-9.7, 26.2], [-9.7, 21.6], [-32.6, 21.6], [-32.6, 11.9], [-39.3, 11.9], [-39.3, -19.8], [-32.8, -19.8], [-32.8, -23.1], [-13.2, -23.1], [-13, -25.6]].map(([u, w]) => [u + C, w]);
  p.each(plan, s => { if (s.l > 5) order(s, Math.max(1, Math.round(s.l / 3.85))); else { p.storey(s, 0, s.l, -1.5, CAP, { tone: STONE }); p.entablature(s, 0, s.l, CAP, 1.75, 0.26, STONE, { step: 0.95, reach: 0.95 }); p.bar(s, 0, s.l, CAP + 1.75, TOP, -0.2, 0.2, LIGHT); } });
  for (const [a, b, c, d] of [[-39.3, -19.8, -29.6, 11.9], [25.4, -19.8, 39.3, 11.9], [-32.8, -23.1, 32.8, -17.2], [-32.6, 9.8, 32.6, 21.6], [-9.7, 21.6, 9.7, 26.2], [-18.9, -17.2, -15.9, 9.8]]) p.flat(rect(a + C, b, c + C, d), 17.5, SHADE);
  for (const [a, b] of [[-29.6, -18.9], [15.5, 25.4]]) { const yard = rect(a + C, -17.2, b + C, 9.8), ring = [yard[0], yard[3], yard[2], yard[1]]; ring.forEach((q, i) => { const s = p.side(q, ring[(i + 1) % 4]); for (let k = 0; k < 4; k++) p.storey(s, 0, s.l, k ? 1 + k * 4.1 : -1.5, 5.1 + k * 4.1, { at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.6))), tone: LIGHT, half: 0.8, sill: 2 + k * 4.1, head: 4.4 + k * 4.1, sash: SASH, flush: true }); }); }
  // ---- The gable to the park: Croatia's scholars and arts in stone.
  const S = p.side([C - 12, -26.6], [C + 12, -26.6]), c = 12, W = 14.3, Y = 17.25, R = 6.6;
  { const tri = [[c - W, Y], [c + W, Y], [c, Y + R]].map(([t, y]) => m.vertex(S.on(t, y, 0.05), m.normal(S.on(0, 0, 0), S.on(0, 0, 1)), KIND.PLASTER, [t, y], STONE)); m.tri(...tri); }
  for (const e of [-1, 1]) {
    const f = q => [c + e * W * (1 - q) + e * 0.9 * (1 - q), Y + R * q], A = f(0), B = f(1);
    m.quad(S.on(A[0], A[1] + 0.75, 1.25), S.on(B[0], B[1] + 0.75, 1.25), S.on(...B, 1.25), S.on(...A, 1.25), KIND.PLASTER, null, LIGHT); m.quad(S.on(...A, 1.25), S.on(...B, 1.25), S.on(...B, 0), S.on(...A, 0), KIND.PLASTER, null, SHADE); m.quad(S.on(A[0], A[1] + 0.75, 1.25), S.on(B[0], B[1] + 0.75, 1.25), S.on(B[0], B[1] + 0.75, -8), S.on(A[0], A[1] + 0.75, -8), KIND.SHEET, null, SHADE);
    for (let k = 1; k < 15; k++) { const [t, y] = f(k / 15); S.strip(t - 0.16, t + 0.16, y - 0.35, y, 1.0, KIND.PLASTER, LIGHT); }
    S.strip(c + e * 3.9 - 0.7, c + e * 3.9 + 0.7, Y, Y + R * (1 - 4.6 / W) - 0.2, 0.3, KIND.PLASTER, STONE);
  }
  p.figure(...S.at(c, 0.35), Y + 0.35, 4.2, LIGHT, { arm: 0.8 }); for (const e of [-1, 1]) { for (const [t, h] of [[0.95, 3.4], [1.75, 3.3], [2.5, 3.0], [5.4, 1.9], [6.6, 1.5]]) p.figure(...S.at(c + e * t, 0.35), Y + 0.35, h, LIGHT); }
  // ---- The white hall that rises over the middle, with a globe on the wings of owls at each corner.
  const hall = [[-12.6, -20.2], [12.6, -20.2], [12.6, -1.4], [-12.6, -1.4]].map(([u, w]) => [u + C, w]);
  p.walls(rect(C - 15.5, -18.9, C + 15.5, -2.7), 12, 28.4, KIND.PLASTER, WHITE);
  p.each(hall, (s, to) => {
    const long = to === 'n' || to === 's', at = long ? [2.1, 3.9, 5.7, s.l - 5.7, s.l - 3.9, s.l - 2.1] : p.bays(2, s.l - 2, 6);
    p.storey(s, 0, s.l, 12, 24.2, { at, tone: WHITE, half: 0.6, sill: 20.2, head: 22.6, sash: SASH, panes: [2, 3], out: long ? 0 : 3.0 }); s.strip(0, s.l, 24.2, 24.6, (long ? 0 : 3) + 0.2, KIND.PLASTER, LIGHT); p.storey(s, 0, s.l, 24.6, 28.4, { tone: WHITE, out: long ? 0 : 3 }); s.pane(2, s.l - 2, 25.2, 27.8, (long ? 0 : 3) + 0.03, KIND.PLASTER, LIGHT);
    p.entablature(s, 0, s.l, 28.2, 1.7, (long ? 0 : 3) + 0.15, WHITE, { step: 1.5, reach: 1.5 });
  });
  for (const a of [-1, 1]) for (const w of [-17.4, -4.2]) {
    const u = C + a * 14.4, pier = rect(u - 1.75, w - 1.75, u + 1.75, w + 1.75); p.walls(pier, 12, 30, KIND.PLASTER, WHITE); p.band(pier, 0.2, 29.6, 30, LIGHT, KIND.PLASTER); p.band(pier, 0.12, 28.7, 28.9, SHADE, KIND.PLASTER); p.lid(p.wider(pier, 0.2), 30, KIND.PLASTER, LIGHT);
    p.each(pier, s => { s.disc(1.75, 26.4, 0.62, 0.08, KIND.PLASTER, LIGHT, 12); s.disc(1.75, 26.4, 0.42, 0.11, KIND.PLASTER, WHITE, 12); s.strip(0.7, 0.98, 23.6, 27.0, 0.1, KIND.PLASTER, SHADE); });
    p.box(u, w, 30, 30.35, 1.45, 1.45, KIND.PAINT, GREEN);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = [u + x * 0.72, w + z * 0.72]; p.lathe(...q, 30.35, [[0.62, 0], [0.72, 0.7], [0.62, 1.7], [0.5, 2.0], [0.52, 2.5], [0.3, 2.8]], KIND.PAINT, GREEN, 8); }
    p.lathe(u, w, 32.2, [[0.9, 0], [1.38, 0.55], [1.5, 1.1], [1.34, 1.7], [0.85, 2.2], [0.05, 2.45]], KIND.PAINT, [142, 186, 158], 12);
  }
  // Its roof of green copper, bent like a chest's lid.
  let last = rect(C - 12.6, -20.2, C + 12.6, -1.4), low = 29.9; for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2, d = 9.0 * (1 - Math.cos(a)), y = 29.9 + 2.75 * Math.sin(a), ring = rect(C - 12.6 + d * 1.0, -20.2 + d, C + 12.6 - d * 1.0, -1.4 - d); p.walls(last, low, y, KIND.SHEET, COPPER, ring); last = ring; low = y; } p.lid(last, low, KIND.SHEET, COPPER);
  // The reading room behind it, lit from above.
  p.flat(rect(C - 15.9, -1.4, C + 15.5, 11.3), 12.6, SHADE); for (const u of [-10, 0, 10]) p.hip(C + u - 3.4, 2.4, C + u + 3.4, 9.2, 12.65, 1.6, KIND.SKYLIGHT, [128, 142, 146], { over: 0 });
}
