// Seven more houses of the town as they are: Richter's three concrete towers by the Sava road, the Rudolf barracks, the Vojković
// palace of the History Museum, the National Home over its garden, the Music Institute, Löwy's Radovan house and the West
// Station. Plans and heights are the City's 3D model's; the fronts are measured on the photographs of their cards
// (web/panel.js), roofs on the City's from the air. Sides no photograph shows are like the ones it does. web/venues.js draws
// them, all in one mesh with the town's other great houses.
import { modern } from './towers.js';
import { chapel } from './churches.js';

const TILE = [168, 98, 72], DARK = [44, 42, 42], WHITE = [212, 210, 202];
const ownOf = (p, at) => ring => p.local(ring.map(([a, b]) => [a + at.x, b + at.z]), at);
// How far along a side its point nearest to (u, w) lies.
const along = (s, u, w) => { const [a, b] = s.at(0), [c, d] = s.at(s.l); return ((u - a) * (c - a) + (w - b) * (d - b)) / s.l; };

// ---------- Richter's towers (Vjenceslav Richter's rockets, Savska) ----------
// A net of raw concrete before twenty floors of loggias, and at each corner two legs that spread towards the ground.
export const RICHTER = { x: -1051, z: 1990, foot: [-1051, 1990], gids: [295552, 295553, 295554] };
export function richterMesh(m, KIND) {
  const p = modern(m, KIND), RAW = [130, 127, 120], PALE = [146, 143, 135], SHADE = [84, 85, 86], WIN = [88, 82, 78], ROOF = [132, 128, 120], FLOOR = 2.95, WAIST = 24;
  const leg = (s, t0, t1, top) => {
    // Flush with the net above, drawn away from the house below the waist, with the daylight between.
    const out = y => 0.95 + Math.max(0, (WAIST - y) / WAIST) * 1.9, q = (t, y, e = 0) => s.on(t, y, out(y) - e);
    for (const [y0, y1] of [[-1.5, WAIST], [WAIST, top]]) {
      m.quad(q(t0, y0), q(t1, y0), q(t1, y1), q(t0, y1), KIND.PLASTER, null, PALE);
      for (const t of [t0, t1]) m.quad(q(t, y0), y1 === top ? s.on(t, y0, 0) : q(t, y0, 0.7), y1 === top ? s.on(t, y1, 0) : q(t, y1, 0.7), q(t, y1), KIND.PLASTER, null, RAW);
    }
    m.quad(q(t0, -1.5, 0.7), q(t1, -1.5, 0.7), q(t1, WAIST, 0.7), q(t0, WAIST, 0.7), KIND.PLASTER, null, RAW);
    for (const y of [5.6, 11.5, 17.4]) s.strip(t0, t1, y, y + 0.7, out(y) - 0.1, KIND.PLASTER, RAW);
  };
  for (const [ring, top, rooms] of [
    [[[11.1, 10.1], [-12.3, 10.2], [-12.4, -10.1], [10.9, -10.2]], 65.5, [[-4.5, -2.1, 3.1, 1.9, 68.2], [-2.2, 1.9, 0.2, 5.5, 67]]],
    [[[64.4, 9.2], [41.4, 9.2], [41.2, -10.3], [64.4, -10.6]], 57.2, [[49, -2.6, 57, 3.3, 59.6]]],
    [[[-43.4, -10.1], [-43.6, 9.9], [-67, 9.9], [-67.2, -10.2]], 63, [[-58.8, -1.8, -50.9, 2.2, 66.5], [-56, 2.7, -53.5, 5.6, 65.1]]]]) {
    const n = Math.round((top - 4) / FLOOR), y0 = top - 1.4 - n * FLOOR;
    p.each(ring, (s, to) => {
      const L = s.l, broad = to === 's' || to === 'n', posts = broad ? [2.4, 4.9, 7.2, 10.4, 13.2, 15.6, 18.2] : [4.4, 7.6, 10.8, 14.2], at = posts.map(t => t * L / (broad ? 23.3 : 20.2));
      p.glazed(s, 0, L, y0, top - 1.4, { floor: FLOOR, bay: 1.35, band: 0.36, tone: WIN }); s.pane(0, L, -1.5, y0, 0, KIND.PLASTER, SHADE);
      // Blind fields beside the corners and between some of the posts, as the photograph has them.
      for (const [a, b] of broad ? [[at[0] + 0.2, at[1] - 0.9], [at[3] + 0.2, at[3] + 1.3], [at[4] + 0.2, at[5] - 0.9]] : [[1.2, at[0] - 0.2], [at[3] + 0.6, L - 1.2]]) s.pane(a, b, y0, top - 1.4, 0.1, KIND.PLASTER, SHADE);
      for (let k = 0; k <= n; k++) p.bar(s, 0, L, y0 + k * FLOOR - 0.12, y0 + k * FLOOR + 0.2, 0.55, 0.32, RAW);
      // The breast walls of the loggias.
      for (let k = 0; k < n; k++) for (const [a, b] of broad ? [[at[1], at[3]], [at[5], at[6]]] : [[at[0], at[3]]]) p.face(s, a, b, y0 + k * FLOOR + 0.42, y0 + k * FLOOR + 1.0, 0.7, KIND.PLASTER, (k * 7 + Math.round(a)) % 5 ? RAW : PALE);
      for (const t of at) s.strip(t - 0.14, t + 0.14, y0, top, 0.85, KIND.PLASTER, RAW);
      s.strip(-0.9, L + 0.9, top - 1.4, top, 0.95, KIND.PLASTER, PALE);
      for (const e of [0, 1]) leg(s, e ? L - 1.1 : -0.9, e ? L + 0.9 : 1.1, top - 1.4);
    });
    p.lid(p.wider(ring, 0.95), top, KIND.PLASTER, PALE); p.lid(p.wider(ring, -0.6), top + 0.02, KIND.PLASTER, ROOF);
    for (const [u0, w0, u1, w1, y] of rooms) { const room = p.rect(u0, w0, u1, w1); p.walls(room, top, y, KIND.PLASTER, RAW); p.lid(room, y, KIND.PLASTER, ROOF); }
  }
}

// ---------- The Rudolf barracks (1889) ----------
// Cream walls, everything round a window of brick, a stepped gable to the park and behind it the tower with its battlements.
export const RUDOLF = { x: -1583, z: 230, foot: [-1583, 230], gids: [13330] };
export function rudolfMesh(m, KIND) {
  const p = modern(m, KIND, 0.0885), g = chapel(m, KIND, 0.0885), FIELD = [214, 200, 162], BRICK = [158, 126, 90], RED = [150, 78, 56], SASH = [222, 220, 212], EAVE = 15.5, BAY = 3.06;
  const rows = [[-1.5, 4.9, 1.6, 3.35, 0.6, true], [4.9, 9.6, 6.0, 7.75, 0.6, true], [9.6, 14.1, 10.6, 12.8, 0.55, false]];
  const wall = (s, t0, t1, at, out = 0) => {
    for (const [y0, y1, sill, head, half, round] of rows) p.storey(s, t0, t1, y0, y1, { at, out, tone: FIELD, half, sill, head, round, trim: round ? 0.3 : 0.2, trimTone: BRICK, sash: SASH, panes: [2, 3], ledge: 0.12, n: 5 });
    s.strip(t0, t1, -1.5, 0.75, out + 0.14, KIND.STONE, [176, 160, 128]);
    for (const [y, h, o] of [[4.72, 0.26, 0.1], [9.45, 0.22, 0.1], [14.1, 1.0, 0.08], [14.7, 0.16, 0.3], [15.1, 0.4, 0.45]]) s.strip(t0 - (out ? 0 : 0.02), t1 + (out ? 0 : 0.02), y, y + h, out + o, KIND.PLASTER, BRICK);
    for (let t = t0 + 0.3; t < t1 - 0.2; t += 0.62) s.strip(t - 0.12, t + 0.12, 14.25, 14.7, out + 0.24, KIND.PLASTER, BRICK);
  };
  const body = p.rect(-7.0, -21.2, 7.7, 20.5), MID = -0.4;
  p.each(body, (s, to) => {
    if (to === 'n' || to === 's') { s.pane(0, s.l, -1.5, EAVE, 0, KIND.PLASTER, FIELD); return; }
    const c = along(s, 0, MID), half = 3.2, at = []; for (let k = 0; k < 6; k++) at.push(c - half - 1.7 - k * BAY, c + half + 1.7 + k * BAY);
    const mine = at.filter(t => t > 0.9 && t < s.l - 0.9); wall(s, 0, c - half, mine.filter(t => t < c)); wall(s, c + half, s.l, mine.filter(t => t > c));
    // Triangles of glass in the roof, one over every window.
    for (const t of mine) {
      const y = EAVE + 0.45, b = 0.95, q = (e, h, d) => s.on(t + e, h, -d), up = 2.0, back = d => EAVE + (d + 0.5) * 0.75;
      m.quad(q(-b, y, 0.35), q(b, y, 0.35), q(0, y + up, 0.35), q(0, y + up, 0.35), KIND.PAINT, null, [62, 52, 46]); m.quad(q(-b * 0.62, y + 0.2, 0.33), q(b * 0.62, y + 0.2, 0.33), q(0, y + up * 0.8, 0.33), q(0, y + up * 0.8, 0.33), KIND.GLASS, null, [150, 160, 170]);
      const d1 = (y + up - back(0)) / 0.75; for (const e of [-1, 1]) m.quad(q(e * b, y, 0.35), q(0, y + up, 0.35), q(0, y + up, d1), q(e * b, y, 0.4), KIND.TILES, null, TILE);
    }
    if (to === 'w') {
      // The middle of the front to the park: paired windows, over the eaves a stepped gable with its round window.
      const o = 0.35; wall(s, c - half, c + half, [c - 0.56, c + 0.56], o); for (const t of [c - half, c + half]) m.quad(s.on(t, -1.5, 0), s.on(t, -1.5, o), s.on(t, EAVE, o), s.on(t, EAVE, 0), KIND.PLASTER, null, FIELD);
      s.arch(c, 1.75, -1.5, 2.6, o + 0.32, KIND.PLASTER, RED); s.arch(c, 1.3, -1.5, 2.6, o + 0.36, KIND.PAINT, DARK);
      s.strip(c - half, c + half, EAVE, EAVE + 1.3, o, KIND.PLASTER, FIELD); g.gable(s, c - half, c + half, EAVE + 1.3, 5.2, o, FIELD, BRICK, { deep: 0.25, high: 0.42 });
      for (const [e, h] of [[2.35, 17.0], [1.75, 17.9], [-2.35, 17.0], [-1.75, 17.9]]) s.arch(c + e, 0.2, EAVE + 0.5, h, o + 0.05, KIND.PLASTER, [204, 184, 136]); s.arch(c, 0.24, 19.4, 20.4, o + 0.05, KIND.PAINT, DARK);
      s.strip(c - 1.25, c + 1.25, EAVE + 0.4, EAVE + 1.2, o + 0.08, KIND.PLASTER, BRICK); s.strip(c - 1.05, c + 1.05, EAVE + 0.55, EAVE + 1.05, o + 0.12, KIND.PLASTER, FIELD); s.disc(c, 17.9, 0.92, o + 0.08, KIND.PLASTER, BRICK); s.disc(c, 17.9, 0.68, o + 0.12, KIND.PAINT, WHITE); s.disc(c, 17.9, 0.5, o + 0.15, KIND.PAINT, DARK);
      const a = s.at(c - half, o), b = s.at(c + half, o), e = s.at(c + half, -7), f = s.at(c - half, -7); p.slopes([a, f, e, b], EAVE + 1.3, 5.2, KIND.TILES, TILE, { gable: [true, true], wall: FIELD });
    } else wall(s, c - half, c + half, [c - 1.4, c + 1.4]);
  });
  p.hip(-7.0, -21.2, 7.7, 20.5, EAVE, 6.0, KIND.TILES, TILE);
  for (const [w0, w1] of [[-28.9, -21.2], [20.5, 28.25]]) { const end = p.rect(-7.65, w0, 8.3, w1); p.each(end, s => wall(s, 0, s.l, p.bays(0.5, s.l - 0.5, Math.round(s.l / 3.2)))); p.hip(-7.65, w0, 8.3, w1, EAVE, 6.6, KIND.TILES, TILE); p.lid(end, EAVE - 0.02, KIND.PLASTER, BRICK); }
  for (const [u, w] of [[0.3, -8.5], [0.3, 9.5], [0.3, 11]]) p.chimney(u, w, 20, 22.6, 0.6, 0.45, BRICK);
  // The tower: brick over the roofs, battlements on brackets, a cut spire of red tiles with two vanes.
  const tower = p.rect(1.9, -3.7, 8.45, 2.9), crown = p.wider(tower, 0.4), spire = p.wider(tower, -0.75), C = [5.17, -0.4];
  p.each(tower, (s, to) => { const c = s.l / 2; if (to === 'e') { wall(s, 0, s.l, [c - 0.6, c + 0.6]); s.arch(c, 1.7, -1.5, 2.6, 0.32, KIND.PLASTER, RED); s.arch(c, 1.25, -1.5, 2.6, 0.36, KIND.PAINT, DARK); } s.pane(0, s.l, EAVE - 0.4, 22, 0.02, KIND.PLASTER, FIELD); for (const e of [-1.3, 0, 1.3]) { s.arch(c + e, 0.42, 18.4, 20.2, 0.05, KIND.PLASTER, BRICK); s.arch(c + e, 0.26, 18.5, 20.2, 0.08, KIND.PAINT, DARK); }
    for (let t = 0.3; t < s.l; t += 0.75) s.strip(t - 0.16, t + 0.16, 21.4, 22.3, 0.36, KIND.PLASTER, BRICK); });
  p.walls(crown, 22.3, 23.3, KIND.PLASTER, BRICK); p.lid(crown, 22.3, KIND.PLASTER, BRICK); p.lid(crown, 23.0, KIND.PLASTER, [120, 112, 100]);
  p.each(crown, s => { for (const t of [0.45, s.l * 0.36, s.l * 0.64, s.l - 0.45]) p.bar(s, t - 0.45, t + 0.45, 23.2, t < 1 || t > s.l - 1 ? 24.5 : 24.0, -0.25, 0.25, BRICK); });
  p.walls(spire, 23, 29.9, KIND.TILES, RED, p.wider(tower, -2.45)); p.lid(p.wider(tower, -2.45), 29.9, KIND.SHEET, [120, 110, 100]);
  p.each(spire, s => { const c = s.l / 2; s.strip(c - 0.75, c + 0.75, 23, 25.2, 0.15, KIND.PLASTER, FIELD); s.arch(c, 0.36, 23.4, 24.6, 0.2, KIND.PAINT, DARK); g.gable(s, c - 0.85, c + 0.85, 25.2, 1.0, 0.15, FIELD, RED, { deep: 0.15, high: 0.16 }); });
  for (const e of [-0.55, 0.55]) { p.mast(C[0], C[1] + e, 29.9, 33.4, 0.07, [DARK, DARK]); p.box(C[0], C[1] + e, 32.4, 32.9, 0.03, 0.32, KIND.PAINT, DARK); }
}

// ---------- The Vojković palace (1764, the Croatian History Museum) ----------
// Low wings and in their middle a front of three tall windows between pilasters, under a gable of two scrolls.
export const VOJKOVIC = { x: -384, z: -326, foot: [-370, -326], gids: [89237] };
export function vojkovicMesh(m, KIND) {
  const p = modern(m, KIND), own = ownOf(p, VOJKOVIC), FIELD = [218, 202, 184], TRIM = [232, 222, 208], STONE = [176, 160, 140], SASH = [74, 56, 46], WOOD = [70, 48, 36], EAVE = 10.2, HIGH = 11.4;
  const ring = own([[-16.7, 16.3], [-14.0, 1.8], [-2.6, 3.9], [-2.2, 2.8], [-0.5, -7.7], [-8.4, -9.1], [-6.6, -21.9], [17.4, -17.9], [13.6, 5.6], [10.8, 20.7], [10.5, 21.1]]);
  const wing = (s, t0, t1, street) => {
    const at = p.bays(t0 + 0.4, t1 - 0.4, Math.max(1, Math.round((t1 - t0) / 3.1))), o = { at, tone: FIELD, trimTone: TRIM, sash: SASH, flush: !street };
    p.storey(s, t0, t1, -2.5, 4.7, { ...o, half: 0.5, sill: 1.6, head: 3.0, trim: 0.16, panes: [2, 2] }); p.storey(s, t0, t1, 4.7, EAVE - 0.7, { ...o, half: 0.58, sill: 5.8, head: 7.9, trim: 0.2, ledge: 0.14, hood: street ? 'round' : null, panes: [2, 4] });
    s.strip(t0, t1, -2.5, 0.5, 0.1, KIND.STONE, STONE); s.strip(t0, t1, 4.6, 4.95, 0.14, KIND.PLASTER, TRIM); s.strip(t0 - 0.1, t1 + 0.1, EAVE - 0.7, EAVE, 0.42, KIND.PLASTER, TRIM);
  };
  p.each(ring, (s, to) => {
    if (to !== 'e' || s.l < 20) { wing(s, 0, s.l, to === 'e'); return; }
    const c = along(s, 14.8, -1.6), H = 4.7, o = 0.4, T = [c - 4.1, c - 1.62, c + 1.62, c + 4.1]; wing(s, 0, c - H, true); wing(s, c + H, s.l, true);
    p.storey(s, c - H, c + H, -2.5, 4.9, { at: [], out: o, tone: FIELD }); p.storey(s, c - H, c + H, 4.9, HIGH, { at: [c - 2.86, c, c + 2.86], out: o, tone: FIELD, trimTone: STONE, half: 0.72, sill: 5.5, head: 7.9, round: true, trim: 0.2, ledge: 0.2, sash: SASH, panes: [2, 4], deep: 0.35 });
    for (const t of [c - H, c + H]) m.quad(s.on(t, -2.5, 0), s.on(t, -2.5, o), s.on(t, HIGH, o), s.on(t, HIGH, -1.2), KIND.PLASTER, null, FIELD);
    for (const t of T) p.pilaster(s, t, 0.36, 4.95, 10.1, o + 0.14, TRIM, TRIM); for (const t of [c - 2.86, c, c + 2.86]) { const h = 9.05 + (t === c ? 0.25 : 0); for (let k = -4; k <= 4; k++) s.strip(t + k * 0.24 - 0.13, t + k * 0.24 + 0.13, h + 0.22 * Math.cos(k * 0.4), h + 0.2 + 0.22 * Math.cos(k * 0.4), o + 0.32, KIND.PLASTER, TRIM); }
    for (const [y, h, e] of [[10.1, 0.35, 0.22], [10.55, 0.35, 0.3], [10.9, 0.5, 0.75]]) s.strip(c - H - e * 0.5, c + H + e * 0.5, y, y + h, o + e, KIND.PLASTER, TRIM); s.strip(c - H, c + H, 4.75, 5.0, o + 0.1, KIND.PLASTER, TRIM);
    // The gate: a brown wooden door in a stone arch, a pair of columns turned outwards either side, the wave of a ledge over it.
    s.arch(c, 1.95, -2.5, 2.35, o + 0.12, KIND.PLASTER, STONE); s.arch(c, 1.6, -2.5, 2.35, o + 0.17, KIND.PAINT, WOOD); s.pane(c - 0.03, c + 0.03, -0.5, 3.8, o + 0.19, KIND.PAINT, DARK); for (const y of [1.0, 2.3]) s.pane(c - 1.5, c + 1.5, y, y + 0.08, o + 0.19, KIND.PAINT, DARK);
    for (const e of [-1, 1]) for (const d of [2.35, 2.95]) p.column(s, c + e * d, o + (d < 2.6 ? 0.62 : 0.3), -0.2, 4.0, 0.2, STONE, { n: 8 });
    for (let k = -10; k <= 10; k++) { const v = Math.abs(k) / 10, y = 4.0 + (v < 0.55 ? 0.72 * Math.cos(v / 0.55 * Math.PI / 2) : 0), t = c + k * 0.32; s.strip(t - 0.17, t + 0.17, y, y + 0.32, o + (v > 0.6 ? 0.95 : 0.6), KIND.PLASTER, STONE); }
    // The gable over the cornice: a middle with its oculus, a round top, a scroll either side.
    const N = 16, line = i => { const v = i / N, a = Math.abs(v * 2 - 1); return a > 0.62 ? 12.0 + 1.6 * ((1 - a) / 0.38) ** 1.7 + (a > 0.93 ? -0.25 : 0) : a > 0.55 ? 15.1 : 15.1 + 1.25 * Math.cos(a / 0.55 * Math.PI / 2); }, x = i => c - 4.5 + 9 * i / N;
    for (let i = 0; i < N; i++) {
      const [a, b, y0, y1] = [x(i), x(i + 1), line(i), line(i + 1)];
      m.quad(s.on(a, HIGH, o), s.on(b, HIGH, o), s.on(b, y1, o), s.on(a, y0, o), KIND.PLASTER, [[a, HIGH], [b, HIGH], [b, y1], [a, y0]], FIELD); m.quad(s.on(a, HIGH, o - 0.7), s.on(b, HIGH, o - 0.7), s.on(b, y1, o - 0.7), s.on(a, y0, o - 0.7), KIND.PLASTER, null, FIELD);
      m.quad(s.on(a, y0 - 0.3, o + 0.28), s.on(b, y1 - 0.3, o + 0.28), s.on(b, y1 + 0.06, o + 0.28), s.on(a, y0 + 0.06, o + 0.28), KIND.PLASTER, null, TRIM); m.quad(s.on(a, y0 + 0.06, o - 0.7), s.on(b, y1 + 0.06, o - 0.7), s.on(b, y1 + 0.06, o + 0.28), s.on(a, y0 + 0.06, o + 0.28), KIND.PLASTER, null, STONE);
    }
    s.disc(c, 13.2, 0.72, o + 0.1, KIND.PLASTER, STONE); s.disc(c, 13.2, 0.5, o + 0.14, KIND.PAINT, DARK); for (const e of [-2.05, 2.05]) s.pane(c + e - 0.2, c + e + 0.2, HIGH, 14.6, o + 0.08, KIND.PLASTER, TRIM);
    for (const [e, y] of [[0, 16.3], [-2.4, 15.05], [2.4, 15.05]]) { const [u, w] = s.at(c + e, o - 0.2); p.urn(u, w, y, e ? 0.42 : 0.55, STONE); }
    // Its own short roof back to the ridge.
    p.slopes([s.at(c - H, o - 0.5), s.at(c - H, -9), s.at(c + H, -9), s.at(c + H, o - 0.5)], HIGH, 4.4, KIND.TILES, TILE, { gable: [true, false], wall: FIELD });
  });
  p.lid(ring, EAVE - 0.05, KIND.PLASTER, TRIM);
  for (const arm of [[[18.0, -18.4], [11.0, 21.8], [-3.6, 19.2], [1.6, -21.0]], [[17.9, -18.3], [15.8, -5.2], [-9.0, -9.5], [-7.1, -22.5]], [[11.2, 21.8], [-17.3, 16.8], [-14.5, 1.2], [14.0, 6.2]]]) p.slopes(own(arm), EAVE, 5.8, KIND.TILES, TILE);
}

// ---------- The National Home, Opatička 18 (1839) ----------
// Its front looks east over the garden: a porch of four columns with a balcony on it, three round windows, a flat gable.
export const HOME = { x: -164, z: -501, foot: [-164, -501], gids: [89281] };
export function homeMesh(m, KIND) {
  const p = modern(m, KIND), g = chapel(m, KIND), own = ownOf(p, HOME), FIELD = [216, 210, 198], TRIM = [230, 226, 216], SASH = [226, 226, 222], IRON = [62, 62, 62], EAVE = 17.6;
  const main = own([[-0.5, -12.0], [3.8, -12.7], [3.1, -16.5], [12.4, -18.4], [19.5, 16.5], [4.7, 16.4]]), street = own([[-19.4, -12.8], [-5.7, -15.4], [-5.1, -11.5], [-0.5, -12.0], [0.9, -2.0], [-7.1, -0.5], [-4.7, 12.9], [-14.6, 14.6], [-16.9, 1.3]]);
  const order = (s, t0, t1, at, flush) => {
    const o = { at, tone: FIELD, trimTone: TRIM, sash: SASH, flush };
    p.storey(s, t0, t1, -5, 3.3, { ...o, half: 0.62, sill: 0.9, head: 1.5, round: true, trim: 0.12, panes: [2, 1] }); p.storey(s, t0, t1, 3.3, 8.4, { ...o, half: 0.62, sill: 4.4, head: 6.9, round: true, trim: 0.14, panes: [2, 4] });
    p.storey(s, t0, t1, 8.4, 13.7, { ...o, half: 0.62, sill: 9.4, head: 12.1, trim: 0.18, ledge: 0.12, panes: [2, 4] }); p.storey(s, t0, t1, 13.7, EAVE, { ...o, half: 0.55, sill: 14.7, head: 16.0, trim: 0.14, panes: [2, 2] });
    for (const [y, h, e] of [[3.2, 0.3, 0.12], [8.3, 0.35, 0.12], [13.5, 0.3, 0.14], [EAVE - 0.5, 0.5, 0.5]]) s.strip(t0 - e * 0.3, t1 + e * 0.3, y, y + h, e, KIND.PLASTER, TRIM);
  };
  p.each(main, (s, to) => {
    if (to !== 'e') { order(s, 0, s.l, p.bays(0.4, s.l - 0.4, Math.max(1, Math.round(s.l / 3.2))), true); return; }
    const c = s.l / 2, H = 6.6, o = 0.55, three = [c - 3.7, c, c + 3.7]; order(s, 0, c - H, p.bays(0.8, c - H - 0.3, 3), false); order(s, c + H, s.l, p.bays(c + H + 0.3, s.l - 0.8, 3), false);
    const mid = { at: three, out: o, tone: FIELD, trimTone: TRIM, sash: SASH };
    p.storey(s, c - H, c + H, -5, 3.4, { ...mid, at: [] }); p.storey(s, c - H, c + H, 3.4, 8.6, { ...mid, tone: [206, 174, 146], half: 1.0, sill: 3.9, head: 7.2, trim: 0.18, panes: [4, 4] }); p.storey(s, c - H, c + H, 8.6, 14.4, { ...mid, half: 0.95, sill: 8.9, head: 11.7, round: true, trim: 0.2, panes: [4, 4], n: 8 });
    for (const t of [c - H, c + H]) m.quad(s.on(t, -5, 0), s.on(t, -5, o), s.on(t, 14.4, o), s.on(t, 14.4, 0), KIND.PLASTER, null, FIELD); s.pane(c - H, c + H, 14.4, 15.0, o, KIND.PLASTER, FIELD); s.strip(c - H - 0.2, c + H + 0.2, 14.4, 14.9, o + 0.35, KIND.PLASTER, TRIM);
    g.gable(s, c - H - 0.2, c + H + 0.2, 14.9, 2.7, o, FIELD, TRIM, { deep: 0.45, high: 0.4 }); s.arch(c, 1.3, 15.4, 15.4, o + 0.06, KIND.GLASS, [120, 130, 140]);
    // The porch: two arches carry it, four columns stand on it, iron rails before both floors.
    const D = 3.1, W = 7.2; g.arches(s, c - W, c + W, 3, -5, 3.3, { half: 1.75, spring: 0.6, thick: 0.6, tone: FIELD, trim: TRIM, out: D });
    const deck = (y, h) => { s.strip(c - W - 0.15, c + W + 0.15, y - h, y, D + 0.15, KIND.PLASTER, TRIM); p.under(s, c - W, c + W, y - h, D, TRIM); }, iron = y => { for (const k of [0.08, 0.98]) p.bar(s, c - W, c + W, y + k, y + k + 0.06, D - 0.05, 0.03, IRON, KIND.PAINT); for (let i = 0; i < 16; i++) { const a = c - W + i * W / 8, b = a + W / 8; for (const [y0, y1] of [[y + 0.1, y + 0.98], [y + 0.98, y + 0.1]]) m.quad(s.on(a, y0, D - 0.05), s.on(b, y1, D - 0.05), s.on(b, y1 + 0.05, D - 0.05), s.on(a, y0 + 0.05, D - 0.05), KIND.PAINT, null, IRON); }
      for (const t of [c - W, c + W]) for (const k of [0.08, 0.5, 0.98]) m.quad(s.on(t, y + k, o), s.on(t, y + k, D), s.on(t, y + k + 0.06, D), s.on(t, y + k + 0.06, o), KIND.PAINT, null, IRON); };
    deck(3.55, 0.35); iron(3.55); for (const t of [c - W + 0.5, c - 2.3, c + 2.3, c + W - 0.5]) p.column(s, t, D - 0.5, 3.55, 8.0, 0.36, TRIM, { order: 'plain', n: 12, plinth: 0.2 });
    for (const t of [c - W, c + W]) m.quad(s.on(t, -5, 0), s.on(t, -5, D), s.on(t, 3.4, D), s.on(t, 3.4, 0), KIND.PLASTER, null, FIELD);
    deck(8.75, 0.75); iron(8.75);
  });
  p.lid(main, EAVE - 0.05, KIND.PLASTER, TRIM); p.slopes(own([[12.9, -19.0], [20.1, 17.1], [4.4, 17.3], [-1.2, -16.4]]), EAVE, 5.7, KIND.TILES, TILE);
  // Towards Opatička a low house of two storeys.
  p.each(street, (s, to) => {
    const at = p.bays(0.4, s.l - 0.4, Math.max(1, Math.round(s.l / 3.2))), flush = to !== 'w', o = { at, tone: [214, 200, 164], trimTone: TRIM, sash: SASH, flush };
    p.storey(s, 0, s.l, -2, 4.6, { ...o, half: 0.6, sill: 1.5, head: 3.3, trim: 0.16 }); p.storey(s, 0, s.l, 4.6, 9.2, { ...o, half: 0.6, sill: 5.6, head: 7.8, trim: 0.18, hood: flush ? null : 'flat', panes: [2, 3] });
    s.strip(0, s.l, 4.45, 4.75, 0.1, KIND.PLASTER, TRIM); s.strip(-0.2, s.l + 0.2, 9.2, 9.8, 0.42, KIND.PLASTER, TRIM);
  });
  p.lid(street, 9.75, KIND.PLASTER, TRIM); p.slopes(own([[-19.9, -13.2], [-15.0, 15.1], [-4.2, 13.4], [-9.2, -15.2]]), 9.8, 3.8, KIND.TILES, TILE); p.slopes(own([[-19.8, -13.2], [-5.2, -15.9], [-3.2, -6.9], [-18, -4.2]]), 9.8, 3.4, KIND.TILES, TILE); p.slopes(own([[-12, -8.4], [0.6, -10.6], [1.6, -1.6], [-11, 0.4]]), 9.8, 3.2, KIND.TILES, TILE);
}

// ---------- The Croatian Music Institute, Gundulićeva 6 (1876, its front of 1895) ----------
export const MUSIC = { x: -419, z: 91, foot: [-419, 91], gids: [54904] };
export function musicMesh(m, KIND) {
  const p = modern(m, KIND), g = chapel(m, KIND), own = ownOf(p, MUSIC), FIELD = [172, 156, 122], TRIM = [190, 174, 140], LOW = [150, 136, 108], SASH = [212, 212, 208], EAVE = 15.2;
  const ring = own([[-12.3, -6.6], [-8.8, -6.7], [-8.9, -12.3], [-5.7, -12.4], [-5.8, -13.0], [11.8, -13.3], [12.3, 12.1], [-8.3, 13.3], [-8.5, 6.9], [-12.0, 7.0]]);
  p.each(ring, (s, to) => {
    const L = s.l, c = L / 2;
    if (to !== 'e') { const at = p.bays(0.4, L - 0.4, Math.max(1, Math.round(L / 3.4))), o = { at, tone: [204, 192, 160], trimTone: TRIM, sash: SASH, flush: true }; p.storey(s, 0, L, -1.5, 5.2, { ...o, half: 0.6, sill: 1.4, head: 3.4 }); p.storey(s, 0, L, 5.2, EAVE, { ...o, half: 0.7, sill: 6.4, head: 10, round: true, panes: [2, 4] }); return; }
    // Seven bays: a square window at each end, five round ones between pilasters under the gable.
    const B = L / 7, at = p.bays(0, L, 7), mid = at.slice(1, 6), o = { tone: FIELD, trimTone: TRIM, sash: SASH };
    p.storey(s, 0, L, -1.5, 5.3, { ...o, at, tone: LOW, half: 0.85, sill: 0.3, head: 3.2, round: true, trim: 0.2, key: true, sash: [70, 60, 52], panes: [2, 3], deep: 0.4 }); for (let y = 0.1; y < 5; y += 0.62) s.strip(0, L, y, y + 0.05, 0.03, KIND.PLASTER, [118, 106, 84]); s.strip(-0.05, L + 0.05, 5.0, 5.5, 0.28, KIND.PLASTER, TRIM);
    p.storey(s, 0, B, 5.5, 13, { ...o, at: [at[0]], half: 0.72, sill: 6.5, head: 9.7, trim: 0.24, ledge: 0.2, hood: 'gable', panes: [2, 4] }); p.storey(s, L - B, L, 5.5, 13, { ...o, at: [at[6]], half: 0.72, sill: 6.5, head: 9.7, trim: 0.24, ledge: 0.2, hood: 'gable', panes: [2, 4] });
    p.storey(s, B, L - B, 5.5, 13, { ...o, at: mid, out: 0.2, half: 0.86, sill: 6.3, head: 9.7, round: true, trim: 0.22, key: true, panes: [2, 4] }); for (let k = 1; k <= 6; k++) p.pilaster(s, k * B, 0.32, 5.5, 13, 0.45, TRIM, TRIM); for (const t of mid) { p.rail(s, t - 1.1, t + 1.1, 5.5, 0.34, TRIM, { high: 0.75, post: 2.2, thick: 0.1 }); s.strip(t - 0.55, t + 0.55, 11.5, 12.4, 0.3, KIND.PLASTER, TRIM); }
    p.entablature(s, 0, L, 13, 2.2, 0.25, TRIM, { step: 0.75, reach: 0.65 }); g.gable(s, B - 0.6, L - B + 0.6, EAVE, 2.7, 0.35, FIELD, TRIM, { deep: 0.6, high: 0.5 }); s.disc(c, 16.1, 0.62, 0.42, KIND.PLASTER, TRIM);
    const [u, w] = s.at(c, 0.9); p.flag(u, w, 11.8, [[176, 34, 38], [222, 222, 218], [34, 62, 138]], { high: 1.5, long: 1.9, dir: [0.8, 0.6] }); p.bar(s, c - 0.03, c + 0.03, 9.9, 12.0, 0.9, 0.03, DARK, KIND.PAINT);
    p.slopes([s.at(B - 0.6, 0.2), s.at(B - 0.6, -9), s.at(L - B + 0.6, -9), s.at(L - B + 0.6, 0.2)], EAVE, 2.7, KIND.SHEET, [92, 112, 100], { gable: [true, true], wall: FIELD });
  });
  p.lid(ring, EAVE - 0.05, KIND.PLASTER, TRIM); p.slopes(own([[11.2, -13.4], [11.7, 12.2], [-8.9, 13.6], [-9.4, -13.0]]), EAVE, 6.2, KIND.TILES, TILE, { gable: [true, true], wall: [204, 192, 160] }); p.slopes(own([[-12.8, -7.1], [-12.5, 7.5], [0.4, 7.2], [0.2, -7.3]].map(q => q)), EAVE, 4.6, KIND.TILES, TILE);
}

// ---------- The Radovan house (1933, Slavko Löwy) ----------
// Nine floors of long windows on a bare wall, a ribbon of glass before the stairs, the top one drawn back under a slab.
export const RADOVAN = { x: -382, z: 254, foot: [-382, 254], gids: [52347] };
export function radovanMesh(m, KIND) {
  const p = modern(m, KIND, -0.394), own = ownOf(p, RADOVAN), FIELD = [166, 153, 137], WALL = [186, 176, 160], SASH = [214, 214, 208], ROOF = [128, 124, 114], TOP = 32.2, FLOOR = 3.02;
  const body = own([[-5.4, 11.1], [-8.4, 4.0], [4.6, -1.4], [7.6, 5.7]]), wing = own([[-7.4, -10.9], [2.3, -11.1], [2.5, -0.5], [-6.9, 3.4]]);
  const wide = (s, a, b, y, n) => { s.strip(a - 0.12, b + 0.12, y - 0.14, y, 0.14, KIND.PLASTER, FIELD); p.win(s, a, b, y, y + 1.5, 0.03, SASH, [n, 1]); };
  p.each(body, (s, to) => {
    const L = s.l; s.pane(0, L, -1.5, TOP, 0, KIND.PLASTER, FIELD);
    if (to === 's') {
      // From the street corner: the narrow window, the wide one, the glass of the stairs.
      const a = along(s, ...own([[-5.4, 11.1]])[0]) < L / 2, T = t => (a ? t : L - t), span = (t0, t1) => [Math.min(T(t0), T(t1)), Math.max(T(t0), T(t1))];
      for (let k = 0; k < 9; k++) { const y = 5.6 + k * FLOOR; wide(s, ...span(1.3, 4.1), y, 3); wide(s, ...span(5.5, 9.1), y, 4); }
      const [g0, g1] = span(10.9, 12.5); p.glazed(s, g0, g1, 4.6, TOP + 2, { floor: 1.0, bay: 0.8, band: 0.08, tone: [92, 88, 82], out: 0.05 }); s.strip(g0 - 0.12, g0, 4.6, TOP + 2.6, 0.12, KIND.PLASTER, FIELD); s.strip(g1, g1 + 0.12, 4.6, TOP + 2.6, 0.12, KIND.PLASTER, FIELD);
    } else if (to === 'w') for (let k = 0; k < 9; k++) { const y = 5.6 + k * FLOOR; wide(s, 0.9, 3.3, y, 2); s.strip(4.1, L + 0.05, y - 0.95, y - 0.75, 1.0, KIND.PLASTER, FIELD); p.bar(s, 4.1, L, y - 0.75, y + 0.15, 0.95, 0.05, FIELD); p.win(s, 4.5, L - 0.5, y - 0.7, y + 1.5, 0.03, SASH, [3, 1]); }
    if (to === 's' || to === 'w') { p.glazed(s, 0.2, L - 0.2, -1.5, 3.6, { floor: 5.1, bay: 1.9, band: 0.05, tone: DARK, out: 0.04 }); s.strip(-0.1, L + 0.1, 3.6, 4.1, 0.6, KIND.PAINT, [74, 66, 60]); }
  });
  // The terrace at the top, its slab on the wall of the stairs.
  p.lid(body, TOP, KIND.PLASTER, ROOF); const inn = p.wider(body, -1.4); p.curtain(inn, TOP, 34.8, { floor: 2.6, bay: 1.3, band: 0.12, tone: SASH }); p.slab(p.wider(body, 0.15), 34.8, 35.2, FIELD); p.sides(body, s => { p.bar(s, 0, s.l, TOP, TOP + 0.9, -0.1, 0.1, FIELD); for (const t of [0.2, s.l - 0.2]) p.bar(s, t - 0.15, t + 0.15, TOP, 34.8, -0.2, 0.15, FIELD); });
  p.each(wing, (s, to) => { s.pane(0, s.l, -1.5, 21.9, 0, KIND.PLASTER, WALL); const n = Math.max(1, Math.round(s.l / 3.4)); for (let k = 0; k < 5; k++) for (const t of p.bays(0, s.l, n)) wide(s, t - 1.05, t + 1.05, 5.6 + k * 3.2, 3); if (to === 'w') { p.glazed(s, 0.2, s.l - 0.2, -1.5, 3.6, { floor: 5.1, bay: 1.9, band: 0.05, tone: DARK, out: 0.04 }); s.strip(0, s.l, 3.6, 4.1, 0.6, KIND.PAINT, [74, 66, 60]); } });
  p.roofed(wing, 21.9, WALL, { floor: ROOF, high: 0.6, thick: 0.25 }); const stairs = own([[-2.1, -11], [2.3, -11.1], [2.5, -0.5], [-1.9, 1.3]]); p.walls(stairs, 21.9, 24.6, KIND.PLASTER, WALL); p.lid(stairs, 24.6, KIND.PLASTER, ROOF);
}

// ---------- The West Station (1862, the city's first) ----------
// A long low hall between two square houses, ochre with every opening framed in brick red; a roof on iron posts by the rails.
export const WEST = { x: -1787, z: 408, foot: [-1787, 400], gids: [13215, 13214] };
export function westMesh(m, KIND) {
  const p = modern(m, KIND, 0.086), FIELD = [186, 162, 118], TRIM = [134, 84, 68], STONE = [150, 142, 128], SASH = [122, 62, 40], EAVES = [92, 88, 82], ZINC = [150, 152, 148];
  const hall = [[-34.7, -4.2], [-5.3, -4.2], [-5.3, -5.4], [6.8, -5.4], [6.8, -4.2], [35.8, -4.2], [35.8, 8.7], [6.5, 8.7], [6.5, 9.3], [-5.3, 9.3], [-5.3, 8.7], [-34.7, 8.7]], ends = [p.rect(-47, -9.1, -34.7, 10.1), p.rect(35.8, -9.1, 48.25, 10.2)];
  const base = (s, y) => { s.strip(0, s.l, -1.5, 0.8, 0.12, KIND.STONE, STONE); s.strip(0, s.l, y - 0.55, y - 0.4, 0.05, KIND.PLASTER, TRIM); s.strip(-0.02, s.l + 0.02, y - 0.3, y, 0.9, KIND.PAINT, EAVES); p.under(s, 0, s.l, y - 0.3, 0.9, EAVES); for (let t = 0.7; t < s.l; t += 1.5) p.bar(s, t - 0.07, t + 0.07, y - 0.75, y - 0.3, 0.4, 0.4, EAVES, KIND.PAINT); };
  p.each(hall, s => {
    if (s.l < 2) { s.pane(0, s.l, -1.5, 6, 0, KIND.PLASTER, FIELD); return; }
    const at = p.bays(0.4, s.l - 0.4, Math.max(1, Math.round(s.l / 3.25))); p.storey(s, 0, s.l, -1.5, 6, { at, tone: FIELD, trimTone: TRIM, sash: SASH, half: 0.66, sill: 0.5, head: 2.95, round: false, trim: 0.32, panes: [2, 3], deep: 0.25 });
    for (const t of at) { s.disc(t, 4.75, 0.24, 0.05, KIND.PLASTER, TRIM); s.disc(t, 4.75, 0.15, 0.08, KIND.PAINT, DARK); for (let k = -3; k <= 3; k++) s.strip(t + k * 0.28 - 0.15, t + k * 0.28 + 0.15, 3.2 + 0.2 * Math.cos(k * 0.45), 3.55 + 0.2 * Math.cos(k * 0.45), 0.13, KIND.PLASTER, TRIM); }
    base(s, 6);
  }, 0.3);
  for (const ring of ends) p.each(ring, (s, to) => {
    const at = p.bays(1.4, s.l - 1.4, to === 'n' || to === 's' ? 3 : 5), o = { at, tone: FIELD, trimTone: TRIM, sash: SASH, half: 0.5, trim: 0.24, panes: [2, 3] };
    p.storey(s, 0, s.l, -1.5, 5.2, { ...o, sill: 0.9, head: 3.6 }); s.strip(-0.05, s.l + 0.05, 5.0, 5.5, 0.16, KIND.PLASTER, [198, 150, 80]); s.strip(-0.05, s.l + 0.05, 5.5, 5.62, 0.2, KIND.PLASTER, EAVES); p.storey(s, 0, s.l, 5.2, 10.4, { ...o, sill: 6.3, head: 8.5, hood: 'round' }); base(s, 10.4);
    for (const t of [0.12, s.l - 0.12]) s.strip(t - 0.14, t + 0.14, 0.8, 9.8, 0.05, KIND.PLASTER, TRIM);
  });
  p.hip(-35.2, -4.2, 36.3, 8.7, 6, 3.4, KIND.TILES, TILE, { over: 0.9, gable: [true, true], wall: FIELD }); p.hip(-5.3, -5.4, 6.8, 2.2, 6, 3.3, KIND.TILES, TILE, { over: 0.9 });
  p.slopes([[-6.2, -6.3], [-6.2, 10], [7.6, 10], [7.6, -6.3]], 6, 3.35, KIND.TILES, TILE); for (const [u0, u1] of [[-47, -34.7], [35.8, 48.25]]) p.hip(u0, -9.1, u1, 10.15, 10.4, 4.0, KIND.TILES, TILE, { over: 0.9 });
  for (const [u, w, y] of [[-26, 2, 10.4], [-15, 3.4, 10], [-4, 2.4, 10.4], [9, 2, 10.4], [19, 3.2, 10.2], [28, 3, 10.2], [-42.5, -4, 14.8], [-43, 2, 14.8], [42, -4, 15], [42, 4, 15]]) p.chimney(u, w, y - 3, y + 0.9, 0.45, 0.6, TRIM);
  // The platform's roof.
  p.slab(p.rect(-47.2, 9.2, 48.5, 14.1), 4.15, 4.4, ZINC, KIND.SHEET); for (let u = -45; u < 48; u += 5.7) { p.box(u, 13.3, 0, 4.15, 0.09, 0.09, KIND.PAINT, [74, 84, 76]); p.box(u, 12.8, 3.6, 3.75, 0.05, 0.7, KIND.PAINT, [74, 84, 76]); }
}
