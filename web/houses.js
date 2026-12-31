// Three more great houses of the lower town, in three.js in place of the city's plain blocks: the Croatian Teachers' Home on
// the square of the theatre, Starčević's Home before the main station and the General Post Office in Jurišićeva. Plans and
// heights are the City's 3D model's; the fronts are measured on the photographs of their cards (web/panel.js), Starčević's
// Home on an old postcard, for the house still looks the same. web/venues.js draws them, all in one mesh with the others.
import { palace } from './palace.js';

const DARK = [44, 42, 42];

// ---------- The Croatian Teachers' Home (1889) ----------
export const TEACHERS = { x: -464, z: 429, foot: [-464, 429], gids: [54012] };
export function teachersMesh(m, KIND) {
  const p = palace(m, KIND, -0.025), { rect } = p;
  const OCHRE = [172, 152, 112], LOW = [154, 134, 100], TRIM = [184, 166, 130], FOOT = [168, 158, 142], SASH = [206, 200, 188], SLATE = [126, 128, 128], TILE = [160, 96, 72], DOME = [78, 92, 80], WHITE = [212, 208, 198];
  // One order for both fronts: dressed stone with blind arches, tall round windows under little gables, square ones over them.
  function order(s, t0, t1, n, { out = 0, plain = false, mid = false } = {}) {
    const at = p.bays(t0, t1, n), o = { out, at, sash: SASH, trimTone: TRIM, flush: plain };
    p.storey(s, t0, t1, -1.5, 1.3, { ...o, tone: FOOT, half: 0.5, sill: 0.2, head: 0.8, panes: [2, 1], sash: DARK, flush: true });
    p.storey(s, t0, t1, 1.3, 6.5, { ...o, kind: KIND.STONE, tone: LOW, half: 0.62, sill: 2.4, head: 4.7, panes: [2, 3], ledge: 0.2, at: mid ? [] : at });
    if (!plain && !mid) for (const t of at) { for (let i = 0; i < 7; i++) { const q = (k, r) => [t + r * -Math.cos(k / 7 * Math.PI), 4.1 + r * Math.sin(k / 7 * Math.PI)]; m.quad(s.on(...q(i, 1.05), out + 0.1), s.on(...q(i + 1, 1.05), out + 0.1), s.on(...q(i + 1, 1.45), out + 0.1), s.on(...q(i, 1.45), out + 0.1), KIND.PLASTER, null, TRIM); } }
    s.strip(t0 - 0.1, t1 + 0.1, 6.5, 7.1, out + 0.26, KIND.PLASTER, TRIM);
    p.storey(s, t0, t1, 7.1, 12.0, { ...o, tone: OCHRE, half: 0.6, sill: 7.95, head: 10.1, round: true, trim: 0.2, key: true, panes: [2, 3], hood: plain ? null : 'gable' });
    if (!plain) for (const t of at) p.rail(s, t - 0.75, t + 0.75, 7.1, out + 0.2, TRIM, { high: 0.8, post: 1.5, thick: 0.1 });
    s.strip(t0, t1, 12.0, 12.3, out + 0.1, KIND.PLASTER, TRIM);
    p.storey(s, t0, t1, 12.3, 16.0, { ...o, tone: OCHRE, half: 0.6, sill: 12.8, head: 15.1, trim: 0.2, panes: [2, 3], ledge: 0.2 });
    p.entablature(s, t0, t1, 16.0, 1.5, out + 0.12, TRIM, { step: 0.75, reach: 0.85 });
  }
  const posts = (s, out, ...at) => { for (const t of at) { p.pilaster(s, t, 0.34, 7.1, 16.0, out + 0.2, TRIM); s.strip(t - 0.45, t + 0.45, 1.3, 6.5, out + 0.16, KIND.STONE, LOW); } };
  const plan = [[-22.4, -16.4], [-6.9, -16.1], [-6.9, -2.6], [11.9, -2.1], [21.7, -2.1], [21.8, 16], [-22.2, 15.8]];
  p.each(plan, (s, to) => {
    if (to === 'n' || to === 'e') { order(s, 0, s.l, Math.max(1, Math.round(s.l / 3.4)), { plain: true }); return; }
    if (to === 's') { order(s, 0, s.l, 13); posts(s, 0, 0.5, 1.5, s.l - 1.5, s.l - 0.5); p.rail(s, 0, s.l, 17.6, 0.1, TRIM, { high: 1.3 }); return; }
    // The front on the square: three windows, the door between pairs of columns under the gable, three windows.
    const c = s.l / 2, w = 3.75; order(s, 0, c - w, 3); order(s, c + w, s.l, 3); order(s, c - w, c + w, 1, { out: 0.5, mid: true });
    for (const e of [-1, 1]) m.quad(s.on(c + e * w, -1.5), s.on(c + e * w, -1.5, 0.5), s.on(c + e * w, 17.5, 0.5), s.on(c + e * w, 17.5), KIND.PLASTER, null, OCHRE);
    posts(s, 0, 0.45, 1.45, s.l - 1.45, s.l - 0.45);
    for (const q of [-3.1, -2.0, 2.0, 3.1]) p.column(s, c + q, 0.75, 7.1, 16.0, 0.36, TRIM, { half: true, plinth: 1.6 });
    s.strip(c - 1.35, c + 1.35, 0, 5.9, 0.62, KIND.STONE, LOW); s.pane(c - 0.95, c + 0.95, 0, 4.9, 0.66, KIND.PAINT, [58, 42, 34]); for (const e of [-1, 1]) s.arch(c + e * 2.5, 0.5, 1.8, 4.2, 0.56, KIND.PLASTER, [120, 84, 58]);
    s.strip(c - 1.6, c + 1.6, 6.7, 7.1, 1.4, KIND.PLASTER, TRIM); p.rail(s, c - 1.6, c + 1.6, 7.1, 1.3, TRIM, { high: 0.9, post: 1.6 });
    p.letters(s, 'HRVATSKI UČITELJSKI DOM', c, 16.5, 0.42, 0.66, [120, 82, 60], { gap: 1.5 });
    // The gable, the low wall behind it with its white company, the balustrades to either side.
    const h = 17.5, g = 2.0; m.quad(s.on(c - w - 0.5, h, 0.62), s.on(c + w + 0.5, h, 0.62), s.on(c, h + g, 0.62), s.on(c, h + g, 0.62), KIND.PLASTER, null, OCHRE);
    for (const e of [-1, 1]) m.quad(s.on(c + e * (w + 0.7), h, 1.35), s.on(c, h + g + 0.15, 1.35), s.on(c, h + g + 0.55, 1.35), s.on(c + e * (w + 0.7), h + 0.38, 1.35), KIND.PLASTER, null, TRIM), m.quad(s.on(c + e * (w + 0.7), h + 0.38, 0.2), s.on(c, h + g + 0.55, 0.2), s.on(c, h + g + 0.55, 1.35), s.on(c + e * (w + 0.7), h + 0.38, 1.35), KIND.PLASTER, null, TRIM);
    s.strip(c - 3.7, c + 3.7, h, 20.3, -0.2, KIND.PLASTER, TRIM); s.strip(c - 3.9, c + 3.9, 20.3, 20.6, 0.05, KIND.PLASTER, TRIM); for (const q of [-3.3, -2.3, 2.3, 3.3]) s.strip(c + q - 0.22, c + q + 0.22, 18.4, 20.3, 0.03, KIND.PLASTER, WHITE);
    p.figure(...s.at(c, -0.5), 20.6, 2.1, WHITE, { a: -1, b: 0 }); for (const e of [-1, 1]) { p.figure(...s.at(c + e * 1.25, -0.5), 20.6, 1.3, WHITE, { a: -1, b: 0 }); const [u, q] = s.at(c + e * 2.9, -0.5); p.box(u, q, 20.6, 21.3, 0.3, 0.7, KIND.PLASTER, WHITE); p.figure(u, q + (e > 0 ? 0.3 : -0.3), 21.0, 0.9, WHITE, { a: -1, b: 0, wings: true }); }
    for (const [a, b] of [[0, c - 4], [c + 4, s.l]]) p.rail(s, a, b, 17.6, 0.1, TRIM, { high: 1.3 });
  });
  // The roofs: slate towards the streets, tiles towards the yard; the black-green dome on four corners over the door.
  const Y = 17.5; p.slopes([[-21.8, -15.9], [-21.8, 15.2], [-7.2, 15.2], [-7.2, -15.9]], Y, 3.6, KIND.SHEET, SLATE); p.slopes([[-21, 1.2], [21.3, 1.2], [21.3, 15.3], [-21, 15.3]], Y, 3.6, KIND.SHEET, SLATE);
  p.slopes([[4.2, -1.8], [4.2, 9], [11.8, 9], [11.8, -1.8]], Y, 2.6, KIND.TILES, TILE); for (const [u, w] of [[-14, -9.5], [-14, 9.5], [2, 6], [12, 6]]) p.chimney(u, w, 18, 22.2, 0.8, 0.5, TRIM);
  const base = rect(-21.0, -4.1, -13.2, 3.7); p.walls(base, Y, 20.7, KIND.SHEET, DOME); p.dome(p.wider(base, 0.15), [-17.1, -0.2], 20.7, 4.3, KIND.SHEET, DOME, { rows: 7, end: 0.2, sharp: true });
  p.box(-17.1, -0.2, 24.9, 25.1, 1.3, 1.3, KIND.SHEET, DOME); p.walls(rect(-18, -1.1, -16.2, 0.7), 25.1, 25.8, KIND.SHEET, DOME, rect(-18.5, -1.6, -15.7, 1.2)); p.box(-17.1, -0.2, 25.8, 26, 1.45, 1.45, KIND.SHEET, DOME); p.lathe(-17.1, -0.2, 26, [[0.3, 0], [0.1, 0.4], [0.3, 0.8], [0.3, 1.1], [0.05, 1.4], [0.03, 2.9]], KIND.PAINT, DOME, 8);
}

// ---------- Starčević's Home, the city library (1895) ----------
export const STARCEVIC = { x: 34, z: 803, foot: [34, 803], gids: [54303] };
export function starcevicMesh(m, KIND) {
  const p = palace(m, KIND, -0.02);
  const FIELD = [160, 146, 124], STONE = [186, 176, 156], SASH = [70, 62, 54], ROOF = [92, 94, 96], TILE = [104, 100, 98], BRONZE = [96, 108, 98];
  // Twin windows under one arch on the second floor, tall round ones on the first, arcades of shops below.
  function order(s, t0, t1, at, { out = 0, plain = false, corner = false } = {}) {
    const o = { out, at, sash: SASH, trimTone: STONE, flush: plain }, tone = corner ? STONE : FIELD;
    p.storey(s, t0, t1, -1.5, 5.3, { ...o, kind: KIND.STONE, tone: STONE, half: 0.98, sill: 0.3, head: 3.5, round: true, trim: 0.24, key: true, panes: [2, 4], glass: KIND.WINDOW });
    s.strip(t0 - 0.08, t1 + 0.08, 5.3, 5.8, out + 0.26, KIND.PLASTER, STONE);
    p.storey(s, t0, t1, 5.8, 10.3, { ...o, tone, kind: corner ? KIND.STONE : KIND.PLASTER, half: 0.72, sill: 6.7, head: 8.9, round: true, trim: 0.24, key: true, panes: [2, 4] }); if (!plain) for (const t of at) p.rail(s, t - 0.9, t + 0.9, 5.8, out + 0.24, STONE, { high: 0.85, post: 1.8, thick: 0.1 });
    s.strip(t0 - 0.06, t1 + 0.06, 10.3, 10.65, out + 0.2, KIND.PLASTER, STONE);
    const twin = at.flatMap(t => [t - 0.48, t + 0.48]); p.storey(s, t0, t1, 10.65, 14.2, { ...o, at: twin, tone, kind: corner ? KIND.STONE : KIND.PLASTER, half: 0.38, sill: 11.4, head: 13.0, round: true, trim: 0.1, panes: [1, 3], ledge: 0.16 });
    p.entablature(s, t0, t1, 14.2, 1.6, out + 0.1, STONE, { step: 0.7, reach: 0.8 });
  }
  const plan = [[-15.9, -4.4], [2.3, -4.4], [2.3, -11.5], [15.6, -11.7], [15.9, 10.4], [-15.8, 10.8]];
  p.each(plan, (s, to) => {
    const main = to === 's' || (to === 'e' && s.l > 15), c = s.l / 2;
    if (!main) { order(s, 0, s.l, p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.4))), { plain: true }); return; }
    const w = to === 's' ? 5.0 : 4.6, k = to === 's' ? 5.3 : 3.9;
    // A pier at each corner, two windows, the middle with three close together, two windows, a pier.
    order(s, 0, w, [w / 2], { out: 0.25, corner: true }); order(s, s.l - w, s.l, [s.l - w / 2], { out: 0.25, corner: true });
    order(s, w, c - k, to === 's' ? p.bays(w, c - k, 2) : p.bays(w, c - k, 1)); order(s, c + k, s.l - w, to === 's' ? p.bays(c + k, s.l - w, 2) : p.bays(c + k, s.l - w, 1)); order(s, c - k, c + k, to === 's' ? [c - 3, c, c + 3] : [c - 2.3, c, c + 2.3]);
    for (const [a, b] of [[0, w], [s.l - w, s.l]]) for (const t of [a, b]) if (t > 0 && t < s.l) m.quad(s.on(t, -1.5), s.on(t, -1.5, 0.25), s.on(t, 15.8, 0.25), s.on(t, 15.8), KIND.PLASTER, null, STONE);
    for (const [a, b] of [[0, w], [s.l - w, s.l]]) { s.strip(a, b, 15.8, 17.5, 0.2, KIND.PLASTER, STONE); s.strip(a - 0.1, b + 0.1, 17.5, 17.75, 0.35, KIND.PLASTER, STONE); }
    p.rail(s, w, s.l - w, 15.9, 0.1, STONE, { high: 1.1, post: 3 });
    // The company on the corners: one standing with her torch, one seated to either hand.
    for (const t of [w / 2, s.l - w / 2]) { p.figure(...s.at(t, -0.6), 17.75, 2.7, BRONZE, { a: s.faces[0], b: s.faces[1], arm: 0.9 }); for (const e of [-1, 1]) p.figure(...s.at(t + e * 1.5, -0.6), 17.75, 1.5, BRONZE, { a: s.faces[0], b: s.faces[1], arm: 0.4 }); }
    if (to === 'e') { for (const e of [-1, 1]) p.column(s, c + e * 2, 1.6, 0, 5.2, 0.28, STONE, { order: 'plain' }); s.strip(c - 2.6, c + 2.6, 5.3, 5.9, 2.1, KIND.PLASTER, STONE); p.rail(s, c - 2.6, c + 2.6, 5.9, 2.0, STONE, { high: 1, post: 2.6 }); }
  });
  // A low black roof, lights in it, and the great dome of scales on four corners, its lantern, the winged one on top.
  const inner = p.wider(plan, -0.4); p.lid(inner, 16.2, KIND.PLASTER, ROOF); for (const [u, w] of [[-11, 5], [-8, 0], [10.5, 6], [10.5, 0], [10.5, -6]]) p.box(u, w, 16.2, 16.6, 0.9, 0.9, KIND.PAINT, [120, 128, 132]);
  const cu = 0.6, cw = 2.6, r = 4.6, foot = p.rect(cu - r, cw - r, cu + r, cw + r); p.walls(p.wider(foot, 0.5), 16.2, 17.9, KIND.PLASTER, STONE); p.lid(p.wider(foot, 0.5), 17.9, KIND.PLASTER, STONE);
  p.dome(foot, [cu, cw], 17.9, 7.4, KIND.TILES, TILE, { rows: 9, end: 0.17, sharp: true, swell: 0.9 });
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 9; i++) { const q = j => { const g = j / 9 * Math.acos(0.17), k = Math.cos(g) ** 0.9; return [cu + a * r * k, cw + b * r * k, 17.9 + 7.4 * Math.sin(g) / Math.sin(Math.acos(0.17))]; }, [A, B] = [q(i), q(i + 1)], v = [-b * 0.28, a * 0.28], o = [a * 0.16, b * 0.16]; m.quad(p.P(A[0] - v[0] + o[0], A[1] - v[1] + o[1], A[2] + 0.12), p.P(A[0] + v[0] + o[0], A[1] + v[1] + o[1], A[2] + 0.12), p.P(B[0] + v[0] + o[0], B[1] + v[1] + o[1], B[2] + 0.12), p.P(B[0] - v[0] + o[0], B[1] - v[1] + o[1], B[2] + 0.12), KIND.SHEET, null, BRONZE); }
  p.box(cu, cw, 25.2, 25.6, 1.15, 1.15, KIND.PLASTER, BRONZE); p.lathe(cu, cw, 25.6, [[0.62, 0], [0.62, 2.5]], KIND.PAINT, DARK, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; p.lathe(cu + 0.9 * Math.cos(a), cw + 0.9 * Math.sin(a), 25.6, [[0.12, 0], [0.12, 2.5]], KIND.PLASTER, BRONZE, 6); }
  p.lathe(cu, cw, 28.1, [[1.2, 0], [1.2, 0.3], [1.0, 0.8], [0.55, 1.3], [0.3, 1.5], [0.3, 1.8]], KIND.SHEET, BRONZE, 10); p.figure(cu, cw, 29.8, 2.6, BRONZE, { a: 0, b: 1, arm: 0.9, wings: true });
}

// ---------- The General Post Office (1904) ----------
export const POST = { x: 297, z: 52, foot: [297, 100], gids: [90380] };
export function postMesh(m, KIND) {
  const p = palace(m, KIND, 0.085), { rect } = p;
  const BRICK = [140, 98, 86], PALE = [176, 164, 150], WHITE = [200, 194, 182], SASH = [206, 204, 196], ROOF = [112, 80, 70], TILE = [152, 100, 80], GREY = [150, 148, 142];
  const RED = { kind: KIND.PLASTER, tone: BRICK };
  // Pairs and rows of windows, round above and square on the first floor; panels of pale plaster between strips of brick;
  // battlements with white caps.
  function order(s, t0, t1, n, { out = 0, plain = false, head = true } = {}) {
    const at = p.bays(t0 + 0.6, t1 - 0.6, n), step = n > 1 ? at[1] - at[0] : t1 - t0, o = { out, at, sash: SASH, trimTone: BRICK, flush: plain };
    p.storey(s, t0, t1, -1.5, 5.2, { ...o, tone: PALE, half: 0.72, sill: 0.9, head: 3.3, round: true, trim: 0.36, panes: [2, 4], sash: [96, 96, 92] });
    s.strip(t0, t1, -1.5, 0.7, out + 0.14, KIND.STONE, GREY); s.strip(t0, t1, 5.2, 5.5, out + 0.16, KIND.PLASTER, WHITE);
    p.storey(s, t0, t1, 5.5, 10.0, { ...o, ...RED, half: 0.58, sill: 6.5, head: 9.0, trim: 0.14, trimTone: WHITE, panes: [2, 3], ledge: 0.16 });
    p.storey(s, t0, t1, 10.0, 14.4, { ...o, ...RED, half: 0.56, sill: 11.0, head: 13.0, round: true, trim: 0.14, trimTone: PALE, panes: [2, 3], ledge: 0.16 });
    s.strip(t0, t1, 14.4, 14.75, out + 0.2, KIND.PLASTER, WHITE);
    p.storey(s, t0, t1, 14.75, 18.6, { ...o, ...RED, half: 0.54, sill: 15.3, head: 17.2, round: true, trim: 0.14, trimTone: PALE, panes: [2, 3], ledge: 0.16 });
    if (!plain) for (const [y0, y1] of [[5.7, 9.8], [10.4, 14.2], [15, 18.3]]) for (const t of [at[0] - step / 2, ...at.map(q => q + step / 2)]) s.pane(Math.max(t0 + 0.3, t - 0.26), Math.min(t1 - 0.3, t + 0.26), y0, y1, out + 0.03, KIND.PLASTER, PALE);
    if (!plain) for (const t of at) { s.pane(t - 0.55, t + 0.55, 5.75, 6.2, out + 0.03, KIND.PLASTER, PALE); s.pane(t - 0.5, t + 0.5, 10.25, 10.7, out + 0.03, KIND.PLASTER, PALE); }
    if (!head) return;
    s.strip(t0 - 0.05, t1 + 0.05, 18.6, 18.9, out + 0.24, KIND.PLASTER, WHITE); s.strip(t0, t1, 18.9, 20.1, out + 0.1, KIND.PLASTER, PALE);
    if (!plain) { const k = Math.round((t1 - t0) / 0.9); for (let i = 0; i < k; i++) { const t = t0 + (i + 0.5) * (t1 - t0) / k; s.pane(t - 0.2, t + 0.2, 18.95, 19.9, out + 0.13, KIND.PLASTER, BRICK); } for (let i = 0; i <= Math.round((t1 - t0) / 4); i++) { const t = t0 + i * (t1 - t0) / Math.round((t1 - t0) / 4); s.strip(Math.max(t0, t - 0.4), Math.min(t1, t + 0.4), 20.1, 20.7, out + 0.16, KIND.PLASTER, WHITE); } }
    s.strip(t0, t1, 20.1, 20.25, out + 0.2, KIND.PLASTER, WHITE);
  }
  const front = [-40.4, 42.3], plan = [[-40.2, -21.6], [-24.4, -21.6], [-28, 13.9], [24.9, 14.1], [24, -6.9], [39.2, -8.6], [42.3, 14.2], [42.3, 24.8], [-40.4, 24.6]];
  p.each(plan, (s, to) => {
    if (to === 's' && s.l > 60) {
      // Corner, recess, the long middle under its three gables, recess, corner.
      const L = s.l, cut = [0, 8.4, 24, L - 24, L - 8.4, L]; [[2, 0.5], [5, 0], [12, 0.5], [5, 0], [2, 0.5]].forEach(([n, out], i) => { order(s, cut[i], cut[i + 1], n, { out }); });
      for (const t of [cut[1], cut[2], cut[3], cut[4]]) m.quad(s.on(t, -1.5), s.on(t, -1.5, 0.5), s.on(t, 20.2, 0.5), s.on(t, 20.2), KIND.PLASTER, null, BRICK);
      const c = L / 2; for (const q of [-8.4, 0, 8.4]) {
        const t = c + q, w = 3.0, y = 20.1, h = q ? 7.6 : 8.6; m.quad(s.on(t - w, y, 0.5), s.on(t + w, y, 0.5), s.on(t, y + h, 0.5), s.on(t, y + h, 0.5), KIND.PLASTER, null, PALE);
        for (const e of [-1, 1]) m.quad(s.on(t + e * w, y, -0.3), s.on(t, y + h, -0.3), s.on(t, y + h, 0.8), s.on(t + e * w, y, 0.8), KIND.PLASTER, null, WHITE), m.quad(s.on(t + e * w, y - 0.3, 0.8), s.on(t, y + h - 0.6, 0.8), s.on(t, y + h, 0.8), s.on(t + e * w, y + 0.3, 0.8), KIND.PLASTER, null, BRICK);
        s.disc(t, y + 2.7, 1.05, 0.56, KIND.PLASTER, BRICK); s.disc(t, y + 2.7, 0.78, 0.6, KIND.PAINT, DARK); p.box(...s.at(t, 0.2), y + h - 0.5, y + h + 1.6, 0.3, 0.3, KIND.PLASTER, WHITE); p.lathe(...s.at(t, 0.2), y + h + 1.6, [[0.42, 0], [0.12, 0.9], [0.2, 1.1], [0.03, 1.7]], KIND.PLASTER, WHITE, 6);
        // The little roof that runs back from the gable into the great one.
        const a = s.at(t - w, 0.3), b = s.at(t - w, -5.5), d = s.at(t + w, 0.3), g = s.at(t + w, -5.5); p.slopes([a, b, g, d], y, h - 0.6, KIND.TILES, TILE, { gable: [true, true], wall: PALE });
      }
      for (const [q, w] of [[c, 3.6]]) { s.strip(q - w, q + w, 5.3, 5.7, 1.1, KIND.PLASTER, WHITE); s.arch(q, 1.3, 0.2, 3.2, 0.72, KIND.PAINT, [58, 48, 42]); }
    } else if (to === 'w' && s.l > 40) { order(s, 0, 9, 3, { out: 0.5 }); order(s, 9, s.l - 9, 9); order(s, s.l - 9, s.l, 3, { out: 0.5 }); }
    else if (to === 'e' && Math.abs(s.a[0]) > 35) order(s, 0, s.l, Math.round(s.l / 3), {}); else order(s, 0, s.l, Math.max(1, Math.round(s.l / 3.6)), { plain: true });
  }, 1.5);
  // Steep roofs of dark tiles over the three wings, higher in the middle of the front.
  const Y = 20; p.slopes([[-40, 13.6], [41.9, 13.8], [41.9, 24.2], [-40, 24]], Y, 6.4, KIND.TILES, ROOF); p.slopes([[-39.8, -21.4], [-39.9, 20], [-28.4, 20], [-26, -21.4]], Y, 6.2, KIND.TILES, TILE); p.slopes([[25.2, -7], [25.4, 20], [41.8, 20], [39, -8.4]], Y, 6.2, KIND.TILES, TILE);
  p.walls(rect(-13, 14.2, 15, 23.8), Y, Y + 8.9, KIND.TILES, ROOF, rect(-8.5, 18.8, 10.5, 19.2)); p.lid(rect(-8.5, 18.8, 10.5, 19.2), Y + 8.9, KIND.TILES, ROOF);
  // What stands in the yard: the hall of counters, the wing between, the long house at the back.
  for (const [r, h, tone] of [[rect(-28.4, -3.2, -4.3, 3.6), 18, GREY], [rect(6.7, -3.2, 24.8, 3.6), 17, GREY], [rect(-28.4, 3.6, 24.8, 13.9), 8.6, GREY]]) { p.each(r, s => p.storey(s, 0, s.l, -1.5, h, { tone, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.4))), half: 0.6, sill: h - 4, head: h - 1.6, flush: true })); p.lid(r, h, KIND.PLASTER, [132, 130, 126]); }
  const wing = rect(-4.3, -3.4, 6.7, 14.1); p.each(wing, (s, to) => { if (to !== 's') order(s, 0, s.l, Math.round(s.l / 3), { plain: true }); }); p.slopes([[-4.7, -3.8], [-4.7, 16], [7.1, 16], [7.1, -3.8]], Y, 5, KIND.TILES, ROOF);
  const back = [[-24.4, -21.6], [-4.1, -23.9], [37.2, -28.8], [39.6, -8.5], [24, -6.7], [18.8, -6.1], [18, -13.4], [-3.1, -15.7], [-24.5, -13]]; p.each(back, s => { p.storey(s, 0, s.l, -1.5, 12, { tone: PALE, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.2))), half: 0.8, sill: 7, head: 9.4, flush: true, sash: DARK, panes: [3, 2] }); p.storey(s, 0, s.l, 12, 18.6, { tone: PALE, at: p.bays(0, s.l, Math.max(1, Math.round(s.l / 3.2))), half: 0.8, sill: 14, head: 16.6, flush: true, sash: DARK, panes: [3, 2] }); s.strip(0, s.l, 18.6, 19.1, 0.15, KIND.PLASTER, WHITE); }); p.lid(back, 18.7, KIND.PLASTER, [128, 126, 122]);
}
