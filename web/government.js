// Two houses of the state, built in three.js (web/venues.js draws them): the President's Office on Pantovčak, once Villa
// Zagorje, in place of the city model's block, and the two porticoes of Parliament before the model's own walls. The villa's
// plan and heights are the model's, its south front, where guests are received, is measured on the photograph of its card and
// its court on the City's from the air; no photograph here shows the other fronts, which are like that one. Parliament's
// porticoes stand on the model's plan, and every measure on them is read off the photograph of its card.
import { frame } from './sights.js';

// ---------- The President's Office (Richter and Ostrogović, 1964) ----------
export const VILLA = { x: -1490, z: -2737.2, foot: [-1486, -2717.6], gids: [90573] };
const MARBLE = [226, 224, 218], WOOD = [92, 58, 40], FRAME = [44, 46, 44], ROOF = 9.0, FLOOR = 3.3, BAND = 4.25;
export function villaMesh(m, KIND) {
  const f = frame(m, KIND, -0.2087), main = f.rect(-23.4, -14.75, 23.4, 14.75), room = [3, 13.4];
  // A level place that wears the City's photograph.
  const photo = (ring, y, tone) => m.quad(...ring.map(q => f.P(...q, y)), KIND.PHOTO, ring.map(q => { const p = f.P(...q, 0); return [p[0], p[2]]; }), tone);
  // A run of tall panes with curtains behind them and dark posts between, some of them open on the room.
  function panes(s, t0, t1, y0, y1, out, head = 0.75, seed = 1) {
    const n = Math.max(1, Math.round((t1 - t0) / 1.95)), w = (t1 - t0) / n;
    s.pane(t0, t1, y1 - head, y1, out, KIND.GLASS);
    for (let k = 0; k < n; k++) s.pane(t0 + k * w, t0 + (k + 1) * w, y0, y1 - head, out, (k * 7 + seed) % 5 ? KIND.CURTAIN : KIND.GLASS);
    for (let k = 0; k <= n; k++) s.strip(t0 + k * w - 0.09, t0 + k * w + 0.09, y0, y1, out + 0.12, KIND.PAINT, FRAME);
    s.strip(t0, t1, y1 - head - 0.05, y1 - head + 0.05, out + 0.08, KIND.PAINT, WOOD);
  }
  // Under everything the foot in the slope; the ground floor, set back in the shade of the one above.
  f.walls(f.rect(-34, -12.7, 34, 12.8), -7, 0, KIND.STONE, MARBLE);
  f.sides(f.rect(-23, -12.4, 23, 12.4), (s, i) => panes(s, 0.1, s.l - 0.1, 0, 2.9, 0.02, 0.35, i));
  f.walls(f.rect(-23, -12.4, 23, 12.4), 0, 2.95, KIND.PAINT, FRAME);
  f.lid(f.rect(-23.4, -14.75, 23.4, 14.75), 0.04, KIND.STONE, MARBLE);
  for (const e of [-1, 1]) f.walls(e < 0 ? f.rect(-34, -12.7, -23, 12.8) : f.rect(23, -12.7, 34, 12.8), 0, 2.95, KIND.STONE, MARBLE);
  // The white band that runs round the house and rails its two terraces.
  const under = (ring, y) => { const at = ring.map(q => m.vertex(f.P(...q, y), [0, -1, 0], KIND.PAINT, [0, 0], WOOD)); m.tri(at[0], at[1], at[2]); m.tri(at[0], at[2], at[3]); };
  const side = e => (e < 0 ? f.rect(-34, -12.7, -23.4, 12.8) : f.rect(23.4, -12.7, 34, 12.8));
  under(main, 2.95);
  f.walls(main, 2.95, BAND, KIND.PLASTER, MARBLE);
  for (const e of [-1, 1]) {
    const q = side(e); f.walls(q, 2.95, BAND, KIND.PLASTER, MARBLE); photo(q, FLOOR, MARBLE);
    f.walls(f.wider(q, -0.25), FLOOR, BAND, KIND.PLASTER, MARBLE); f.walls(q, BAND, BAND, KIND.PAINT, MARBLE, f.wider(q, -0.25));
  }
  // The floor above: glass all round, with a loggia let into the south side behind a white rail.
  const inner = f.rect(-23.1, -14.45, 23.1, 14.45);
  f.lid(main, FLOOR + 0.9, KIND.PAINT, MARBLE);
  f.sides(inner, (s, i) => {
    if (s.l < 40 || s.on(1, 0)[2] < 0) { panes(s, 0.1, s.l - 0.1, BAND, 8.1, 0.02, 0.8, i + 2); return; }
    // On this side u runs against t.
    panes(s, 0.1, 23.1 - room[1] - 1.9, BAND, 8.1, 0.02, 0.8, 3); panes(s, 23.1 - room[0], s.l - 0.1, BAND, 8.1, 0.02, 0.8, 5);
  });
  // Its walls: stone to the east, posts and panes to the west and at the back.
  const [r0, r1] = room, back = 9.2;
  f.box(r1 + 0.95, (back + 14.4) / 2, FLOOR, 8.15, 0.95, (14.4 - back) / 2, KIND.STONE, [206, 198, 184]);
  const west = f.side([r0, 14.4], [r0, back]), rear = f.side([r1, back], [r0, back]);
  panes(west, 0, west.l, FLOOR, 8.1, 0, 1.2, 4); panes(rear, 0, rear.l, FLOOR, 8.1, 0, 1.2, 2);
  const rail = f.side([r1, 14.65], [r0, 14.65]);
  for (let t = 0; t <= rail.l + 0.01; t += rail.l / 9) rail.strip(t - 0.05, t + 0.05, BAND, BAND + 0.62, 0.02, KIND.PAINT, MARBLE);
  rail.strip(0, rail.l, BAND + 0.6, BAND + 0.72, 0.06, KIND.PAINT, MARBLE);
  // The roof over it all, its ceiling of dark wood with round lights, a white edge.
  under(f.rect(-23.7, -15, 23.7, 15), 8.15);
  for (let k = 0; k < 4; k++) { const c = f.P(r0 + 1.5 + k * 2.5, 12.2, 8.12), v = Array.from({ length: 16 }, (_, i) => m.vertex([c[0] + 0.72 * Math.cos(i * Math.PI / 8), c[1], c[2] + 0.72 * Math.sin(i * Math.PI / 8)], [0, -1, 0], KIND.LAMP, [0, 0], [214, 208, 192])); for (let i = 1; i < 15; i++) m.tri(v[0], v[i + 1], v[i]); }
  const roof = f.rect(-23.7, -15, 23.7, 15);
  f.walls(roof, 8.15, ROOF + 0.12, KIND.PLASTER, MARBLE); f.walls(roof, ROOF + 0.12, ROOF + 0.12, KIND.PAINT, MARBLE, f.wider(roof, -0.4)); f.walls(f.wider(roof, -0.4), ROOF - 0.1, ROOF + 0.12, KIND.PAINT, MARBLE);
  photo(f.wider(roof, -0.4), ROOF - 0.1, [150, 147, 140]);
  f.box(17.6, -8.9, ROOF - 0.1, ROOF + 1.7, 2.6, 4.4, KIND.PANEL, [178, 178, 172]); f.box(18.7, 9.6, ROOF - 0.1, ROOF + 0.55, 2.4, 3.2, KIND.PANEL, [168, 164, 152]);
  // Where guests are received: a court of pale slabs, among them squares laid in a maze of lighter and darker stone, and
  // strips of paving that run out into the lawn.
  const court = f.rect(-21, 14.75, 22.6, 26.6), y = 0.3;
  f.walls(court, -2, y, KIND.STONE, MARBLE); photo(court, y, [206, 196, 178]);
  f.box(0.8, 15.9, -1, y + 0.02, 21.8, 1.15, KIND.STONE, [224, 212, 188]);
  for (const [u, w] of [[-13.6, 19.6], [-10.4, 19.8], [-8.1, 19.6], [0, 18.6], [7.4, 21.0], [10.4, 21.8], [8.6, 26.0], [-3.2, 24.2], [3.4, 23.4]]) for (let k = 0; k < 5; k++) f.box(u, w, y - 0.05, y + 0.015 + k * 0.006, 1.15 - k * 0.22, 1.15 - k * 0.22, KIND.PAINT, k % 2 ? [120, 116, 108] : [224, 220, 208]);
  for (let k = 0; k < 6; k++) f.box(-9.4 + 0.3 * k, 27.6 + 0.95 * k, -1.5, 0.12, 4.3 - 0.42 * k, 0.2, KIND.STONE, [206, 196, 176]);
  // Five poles along the drive; what flies on them, web/lamps.js tells.
  for (const [x, z] of [[-1516.9, -2717.4], [-1516.5, -2714.6], [-1515.9, -2711.7], [-1515.4, -2708.9], [-1514.8, -2706]]) { const dx = x - VILLA.x, dz = z - VILLA.z, c = Math.cos(0.2087), q = Math.sin(0.2087); f.lathe(dx * c - dz * q, dx * q + dz * c, -4, [[0.06, 0], [0.04, 9.9], [0.08, 9.95], [0.01, 10.1]], KIND.PAINT, [214, 216, 214], 6); }
}

// ---------- Parliament's two porticoes (1911) ----------
export const SABOR = { x: -246, z: -352.8, foot: [-250.5, -352] };
// Each by the middle of its front on the model's wall and how far its doorstep lies over or under the square before the
// house, for the street falls to the south; and the way that wall runs, south to north.
export const PORTICOES = [[-243.17, -371.95, 0.7], [-247.92, -333.65, -1.05]], WALL = [0.158, -0.987];
export function saborMesh(m, KIND) {
  const f = frame(m, KIND), CREAM = [232, 222, 200], WHITE = [238, 232, 218], BEIGE = [222, 200, 172], BLACK = [26, 27, 28], GOLD = [196, 152, 60], HALF = 12.6;
  for (const [cx, cz, step] of PORTICOES) {
    const from = m.count(), at = t => [cx - SABOR.x + WALL[0] * t, cz - SABOR.z + WALL[1] * t], s = f.side(at(-HALF), at(HALF)), mid = HALF;
    // A block standing out from the wall: its front, its two ends, its top.
    const slab = (u0, u1, y0, y1, out, kind, tone) => s.strip(mid + u0, mid + u1, y0, y1, out, kind, tone);
    // The two flanks, a window on each floor, the middle one under a gable, an oval one in the attic.
    for (const e of [-1, 1]) {
      const [a, b] = e < 0 ? [-HALF, -8] : [8, HALF], c = (a + b) / 2;
      slab(a, b, -1.5, 4.5, 0.75, KIND.STONE, CREAM); slab(a, b, 4.5, 14.2, 0.7, KIND.PLASTER, CREAM); slab(a, b, 14.2, 17.9, 0.6, KIND.PLASTER, CREAM);
      slab(a - 0.15, b + 0.15, 4.45, 4.7, 0.95, KIND.PAINT, CREAM); slab(a - 0.1, b + 0.1, 5.95, 6.15, 0.85, KIND.PAINT, CREAM);
      slab(a - 0.4, b + 0.4, 14.2, 14.75, 1.3, KIND.PAINT, WHITE); slab(a - 0.2, b + 0.2, 16.9, 17.15, 0.95, KIND.PAINT, WHITE);
      for (const [y0, y1] of [[1.7, 3.9], [6.3, 8.6], [11.0, 13.1]]) {
        s.pane(mid + c - 0.95, mid + c + 0.95, y0 - 0.2, y1 + 0.2, 0.78, KIND.PAINT, WHITE); s.pane(mid + c - 0.75, mid + c + 0.75, y0, y1, 0.8, KIND.CURTAIN);
        for (const q of [[c - 0.03, c + 0.03, y0, y1], [c - 0.75, c + 0.75, y0 + (y1 - y0) * 0.6, y0 + (y1 - y0) * 0.6 + 0.06]]) s.pane(mid + q[0], mid + q[1], q[2], q[3], 0.83, KIND.PAINT, WHITE);
        slab(c - 1.05, c + 1.05, y0 - 0.25, y0 - 0.1, 0.95, KIND.PAINT, WHITE);
      }
      slab(c - 1.45, c + 1.45, 9.35, 9.55, 1.05, KIND.PAINT, WHITE);
      for (const g of [-1, 1]) m.quad(...[[c + g * 1.5, 9.5], [c, 10.3], [c, 10.55], [c + g * 1.5, 9.7]].map(([u, y]) => s.on(mid + u, y, 1.05)), KIND.PAINT, null, WHITE);
      s.disc(mid + c, 9.05, 0.5, 0.82, KIND.PAINT, WHITE);
      s.disc(mid + c, 16.0, 0.72, 0.64, KIND.PAINT, WHITE); s.disc(mid + c, 16.0, 0.48, 0.67, KIND.GLASS);
    }
    // Below, four piers of dressed stone with three pairs of iron doors between, gilded, up three steps.
    slab(-8.05, 8.05, -1.5, 4.55, 2.05, KIND.STONE, CREAM);
    for (const [u0, u1] of [[-8.05, -6.15], [-3.6, -1.9], [1.9, 3.6], [6.15, 8.05]]) { slab(u0, u1, -1.5, 4.4, 2.4, KIND.STONE, CREAM); slab(u0 - 0.08, u1 + 0.08, -1.5, 1.0, 2.48, KIND.STONE, [206, 200, 190]); }
    slab(-8.05, 8.05, 3.85, 4.5, 2.38, KIND.STONE, CREAM);
    for (const [u0, u1] of [[-5.87, -3.8], [-1.67, 1.67], [3.8, 5.87]]) {
      const c = (u0 + u1) / 2, w = u1 - u0;
      s.pane(mid + u0, mid + u1, 0.35, 3.8, 2.09, KIND.PAINT, BLACK);
      for (const [a, b, y0, y1] of [[c - 0.02, c + 0.02, 0.4, 3.7], ...[-1, 1].flatMap(e => [[c + e * w * 0.25 - w * 0.2, c + e * w * 0.25 + w * 0.2, 3.05, 3.1], [c + e * w * 0.25 - w * 0.2, c + e * w * 0.25 + w * 0.2, 0.85, 0.9]])]) s.pane(mid + a, mid + b, y0, y1, 2.12, KIND.PAINT, GOLD);
      for (const e of [-1, 1]) { s.disc(mid + c + e * w * 0.24, 1.55, w * 0.13, 2.13, KIND.PAINT, GOLD, 10); s.disc(mid + c + e * w * 0.24, 1.55, w * 0.075, 2.15, KIND.PAINT, BLACK, 10); for (let k = -2; k <= 2; k++) s.pane(mid + c + e * w * 0.25 + k * w * 0.075 - 0.025, mid + c + e * w * 0.25 + k * w * 0.075 + 0.025, 3.15, 3.6, 2.12, KIND.PAINT, GOLD); }
    }
    for (const [k, w] of [[0, 9.4], [1, 8.9], [2, 8.4]].entries()) slab(-w[1], w[1], -1.5, 0.12 + 0.12 * k, 3.6 - 0.35 * k, KIND.STONE, [206, 204, 200]);
    // The balcony over them, with grilles in its parapet.
    slab(-8.3, 8.3, 4.5, 4.75, 2.75, KIND.PAINT, WHITE); slab(-8.1, 8.1, 4.75, 6.0, 2.5, KIND.PLASTER, WHITE); slab(-8.25, 8.25, 6.0, 6.2, 2.65, KIND.PAINT, WHITE);
    for (const u of [-5.5, -4.2, -1.2, 0, 1.2, 4.2, 5.5]) { s.pane(mid + u - 0.42, mid + u + 0.42, 5.1, 5.75, 2.53, KIND.PAINT, [60, 58, 52]); s.disc(mid + u, 5.42, 0.13, 2.56, KIND.PAINT, GOLD, 8); }
    // The wall behind the columns, three tall windows of many panes in it.
    slab(-8.05, 8.05, 6.2, 14.1, 1.78, KIND.PLASTER, CREAM);
    for (const [u, w] of [[-4.33, 0.83], [0, 1.2], [4.36, 0.83]]) {
      s.pane(mid + u - w - 0.35, mid + u + w + 0.35, 7.1, 12.7, 1.81, KIND.PLASTER, WHITE); s.pane(mid + u - w, mid + u + w, 7.4, 12.2, 1.84, KIND.PAINT, [122, 146, 146]);
      for (let k = 0; k <= 3; k++) s.pane(mid + u - w + k * w * 2 / 3 - 0.03, mid + u - w + k * w * 2 / 3 + 0.03, 7.4, 12.2, 1.87, KIND.PAINT, [150, 130, 86]);
      for (let k = 0; k <= 6; k++) s.pane(mid + u - w, mid + u + w, 7.4 + k * 0.8 - 0.03, 7.4 + k * 0.8 + 0.03, 1.87, KIND.PAINT, [150, 130, 86]);
      s.pane(mid + u - 0.45, mid + u + 0.45, 6.2, 7.0, 1.83, KIND.PAINT, [44, 54, 50]);
    }
    // Four columns with rolled capitals, the beam they carry, the gable with its little window.
    for (const u of [-6.95, -2.74, 2.74, 6.95]) {
      const p = s.on(mid + u, 6.2, 2.12);
      f.lathe(p[0], p[2], 6.2, [[0.82, 0], [0.82, 0.16], [0.72, 0.3], [0.62, 0.42], [0.6, 2.6], [0.53, 6.9], [0.6, 7.0], [0.6, 7.2]], KIND.PLASTER, WHITE, 14);
      slab(u - 0.72, u + 0.72, 13.35, 13.62, 2.72, KIND.PAINT, WHITE);
      for (const e of [-1, 1]) for (const o of [2.74]) { s.disc(mid + u + e * 0.62, 13.3, 0.33, o, KIND.PAINT, WHITE, 10); s.disc(mid + u + e * 0.62, 13.3, 0.13, o + 0.03, KIND.PAINT, [176, 166, 146], 8); }
      slab(u - 0.8, u + 0.8, 13.62, 13.9, 2.78, KIND.PAINT, WHITE);
    }
    slab(-8.2, 8.2, 13.9, 15.1, 2.6, KIND.PLASTER, WHITE); slab(-8.8, 8.8, 15.1, 15.6, 3.15, KIND.PAINT, WHITE);
    for (let u = -8.1; u < 8.2; u += 1.35) slab(u - 0.2, u + 0.2, 14.82, 15.1, 2.95, KIND.PAINT, WHITE);
    const v = [[-7.9, 15.55], [7.9, 15.55], [0, 18.1]].map(([u, y]) => m.vertex(s.on(mid + u, y, 2.6), [WALL[1], 0, -WALL[0]], KIND.PLASTER, [u, y], WHITE)); m.tri(...v);
    s.arch(mid, 0.8, 15.75, 15.95, 2.63, KIND.PAINT, WHITE); s.arch(mid, 0.55, 15.8, 15.95, 2.66, KIND.GLASS);
    for (const e of [-1, 1]) {
      const q = (u, y, o) => s.on(mid + e * u, y, o);
      m.quad(q(8.8, 15.55, 3.15), q(0, 18.15, 3.15), q(0, 18.6, 3.15), q(8.8, 15.95, 3.15), KIND.PAINT, null, WHITE); m.quad(q(8.8, 15.55, 2.55), q(0, 18.15, 2.55), q(0, 18.15, 3.15), q(8.8, 15.55, 3.15), KIND.PAINT, null, WHITE);
      m.quad(q(8.9, 15.98, 3.2), q(0, 18.63, 3.2), q(0, 18.63, -2.2), q(8.9, 15.98, -2.2), KIND.PAINT, null, [104, 128, 112]);
    }
    // The lamps on their brackets at the corners, and Parliament's plate by the doors.
    for (const e of [-1, 1]) { const p = s.on(mid + e * 12.1, 0, 2.0); f.lathe(p[0], p[2], 3.1, [[0.05, 0], [0.16, 0.12], [0.26, 0.75], [0.3, 0.8], [0.1, 1.05], [0.03, 1.2]], KIND.PAINT, BLACK, 6); slab(e * 12.1 - 0.05, e * 12.1 + 0.05, 2.9, 3.05, 2.1, KIND.PAINT, BLACK); }
    s.pane(mid - 3.45, mid - 2.05, 1.95, 2.35, 2.44, KIND.PAINT, GOLD);
    // The cornices of both meet the one line the whole house has, wherever their doors are.
    m.bend(from, y => step + y * (18 - step) / 18);
  }
  const staffs = m.count();
  // The staffs of the two flags at the southern one (web/lamps.js HUNG).
  for (const [x, z, turn] of [[-252.7, -334.1, 0.127], [-252.6, -328.4, -0.35]]) {
    const q = (k, y, o) => [x - SABOR.x + Math.cos(turn) * k + o, y, z - SABOR.z + Math.sin(turn) * k];
    m.quad(q(-0.1, 8.55, -0.03), q(-0.1, 8.55, 0.03), q(2.3, 5.2, 0.03), q(2.3, 5.2, -0.03), KIND.PAINT, null, WHITE);
    m.quad(q(-0.1, 8.6, 0), q(-0.1, 8.5, 0), q(2.3, 5.15, 0), q(2.3, 5.25, 0), KIND.PAINT, null, WHITE);
  }
  m.bend(staffs, y => y + PORTICOES[1][2]);
}
