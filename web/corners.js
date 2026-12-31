// Houses one finds one's way by in the old town: the glass tower on Ilica, the white house at the east end of the square, the
// Stone Gate with the way through it, two of Bollé's churches, the Sisters' convent in Frankopanska and the tiled Kallina
// house. Plans and heights are the City's 3D model's; the fronts are measured on the photographs of their cards
// (web/panel.js), roofs on the City's from the air. Sides no photograph shows are like the ones it does. web/venues.js draws
// them, all in one mesh with the town's other great houses.
import { modern } from './towers.js';
import { chapel, round } from './churches.js';
import { palace } from './palace.js';

const TILE = [164, 98, 72], DARK = [44, 42, 42], WHITE = [212, 210, 202], COPPER = [104, 138, 122];

// ---------- The tower on the square, 1 Ilica (1958) ----------
// Sixteen floors of blue glass between thin uprights, the lowest two drawn in, and round the roof the cage of the look-out.
export const NEBODER = { x: -99, z: 28, foot: [-99, 28], gids: [52001] };
export function neboderMesh(m, KIND) {
  const p = modern(m, KIND, 0.045), STEEL = [92, 98, 102], SPANDREL = [58, 74, 82], ROOF = [150, 146, 138], TOP = 62.6, FLOOR = 3.52;
  const main = [[-6.4, -12.3], [6.2, -12.3], [6.1, 13.0], [-7.5, 12.9]], stair = [[-11.7, 5.0], [-7.2, 5.0], [-7.4, 11.8], [-11.6, 11.7]];
  p.curtain(p.wider(main, -1.1), -1.5, 6.4, { floor: 4, bay: 1.6, band: 0.05, tone: DARK });
  p.lid(main, 6.4, KIND.PAINT, STEEL); p.curtain(main, 6.4, TOP, { floor: FLOOR, bay: 1.12, band: 0.27, tone: SPANDREL, kind: KIND.BLUE });
  p.sides(main, s => {
    const n = Math.round(s.l / 1.12), w = s.l / n;
    for (let i = 0; i <= n; i++) p.bar(s, i * w - 0.045, i * w + 0.045, 6.4, TOP, 0.08, 0.09, STEEL, KIND.PAINT);
    // The cage: posts leaning out a little, four rails between them.
    s.strip(-0.12, s.l + 0.12, TOP, TOP + 1.0, 0.14, KIND.PAINT, STEEL);
    for (let i = 0; i <= n; i++) { const t = i * w, q = (d, y, o) => s.on(t + d, y, o); m.quad(q(-0.04, TOP + 1, 0.12), q(0.04, TOP + 1, 0.12), q(0.04, 67.2, 0.75), q(-0.04, 67.2, 0.75), KIND.PAINT, null, STEEL); m.quad(q(0, TOP + 1, 0.06), q(0, TOP + 1, 0.18), q(0, 67.2, 0.81), q(0, 67.2, 0.69), KIND.PAINT, null, STEEL); }
    for (let k = 0; k < 5; k++) { const y = TOP + 1.5 + k * 0.9, out = 0.12 + (y - TOP - 1) / 3.6 * 0.63; p.bar(s, -out, s.l + out, y, y + 0.07, out, 0.035, STEEL, KIND.PAINT); }
  });
  p.curtain(stair, -1.5, 60, { floor: FLOOR, bay: 1.3, band: 0.5, tone: STEEL }); p.lid(stair, 60, KIND.PLASTER, ROOF);
  // On the roof the round-cornered café and the lift's machines.
  p.lid(main, TOP, KIND.PLASTER, ROOF); const cafe = [[-4.4, -6.4], [2.8, -6.4], [2.8, 6.6], [-4.4, 6.6]];
  p.curtain(cafe, TOP, 65.4, { floor: 2.8, bay: 1.4, band: 0.12, tone: STEEL }); p.slab(p.wider(cafe, 0.5), 65.4, 65.7, WHITE); p.box(-1, 3, 65.7, 67, 1.8, 2.2, KIND.PLASTER, ROOF);
  // Two storeys of the bank at its foot, dark glass under a white band.
  p.slab(p.wider(main, 0.25), 5.9, 6.4, STEEL, KIND.PAINT);
}

// ---------- The Feller-Stern house (1928, Peter Behrens) ----------
export const FELLER = { x: 124, z: 45, foot: [124, 45], gids: [89814] };
export function fellerMesh(m, KIND) {
  const p = modern(m, KIND, 0.23), own = ring => p.local(ring.map(([a, b]) => [a + FELLER.x, b + FELLER.z]), FELLER);
  const PLASTER = [214, 210, 198], SHADE = [186, 178, 162], BROWN = [142, 106, 66], RAIL = [66, 66, 66], BLUE = [132, 154, 170], SHOP = [38, 40, 44], ROOF = [120, 116, 110], SASH = [206, 206, 200];
  const plan = own([[-25.1, 4.0], [-23.8, -0.9], [-21.3, -11.7], [-19.7, -14.7], [-13.6, -12.9], [-2.1, -13.8], [21.0, -14.1], [23.7, -9.7], [22.4, 5.2], [21.0, 18.3], [-22.9, 6.1]]);
  const EAVE = 26.4, ROWS = [6.4, 10.4, 14.4, 18.3, 22.2], deep = p.wider(plan, -2.2);
  // Five rows of plain windows over the shops; a rail of steel before the first, a brown band with its balcony over it.
  const rows = (s, t0, t1, at, { from = 0, out = 0, half = 0.62, high = 2.0, flush = false } = {}) => { for (let k = from; k < ROWS.length; k++) p.storey(s, t0, t1, k ? ROWS[k] - 0.9 : 5.2, k + 1 < ROWS.length ? ROWS[k + 1] - 0.9 : EAVE, { at, out, half, sill: ROWS[k], head: ROWS[k] + high, tone: PLASTER, sash: SASH, panes: [2, 2], deep: 0.2, flush }); };
  const balcony = (s, t0, t1, y, out = 0.9) => { s.strip(t0, t1, y - 0.42, y, out, KIND.PAINT, BROWN); for (let k = 0; k < 4; k++) p.bar(s, t0, t1, y + 0.2 + k * 0.24, y + 0.25 + k * 0.24, out - 0.05, 0.025, RAIL, KIND.PAINT); for (let t = t0; t <= t1 + 0.01; t += (t1 - t0) / Math.max(1, Math.round((t1 - t0) / 2))) p.bar(s, t - 0.03, t + 0.03, y, y + 1.0, out - 0.05, 0.03, RAIL, KIND.PAINT); };
  p.each(plan, (s, to) => {
    const n = Math.max(1, Math.round(s.l / 2.7)), street = to === 's' || to === 'w';
    if (!street) { s.pane(0, s.l, -1.5, 5.2, 0, KIND.PLASTER, SHADE); rows(s, 0, s.l, p.bays(0, s.l, n), { flush: true }); return; }
    p.glazed(s, 0, s.l, -1.5, 4.1, { floor: 5.6, bay: 2.1, band: 0.06, tone: SHOP, out: -0.35 }); s.strip(0, s.l, 4.1, 5.2, 0.12, KIND.PAINT, WHITE); s.strip(0, s.l, 5.1, 5.35, 0.8, KIND.PAINT, SHOP);
    rows(s, 0, s.l, p.bays(0, s.l, n)); if (s.l > 4) { for (let k = 0; k < 4; k++) p.bar(s, 0.1, s.l - 0.1, 5.5 + k * 0.24, 5.55 + k * 0.24, 0.72, 0.025, RAIL, KIND.PAINT); balcony(s, s.l * (to === 's' ? 0.06 : 0.1), s.l * (to === 's' ? 0.94 : 0.62), 9.4); }
    if (to === 's') for (const [a, b] of [[0.1, 0.34], [0.42, 0.66], [0.74, 0.95]]) balcony(s, s.l * a, s.l * b, 21.4, 0.8);
    s.strip(-0.2, s.l + 0.2, EAVE, EAVE + 0.35, 0.5, KIND.PAINT, BROWN);
  }, 0.5);
  p.flat(plan, EAVE + 0.35, ROOF); p.walls(deep, EAVE, 30.9, KIND.PLASTER, SHADE); p.flat(deep, 30.9, ROOF);
  // The blind tower at the corner of the square, a blue strip and a brown one down its edge.
  const tower = own([[-25.35, 4.2], [-24.0, -1.0], [-15.8, 1.2], [-17.1, 6.3]]); p.walls(tower, 5.2, 32, KIND.PLASTER, PLASTER); p.lid(tower, 32, KIND.PLASTER, ROOF);
  p.each(tower, (s, to) => { if (to === 'w') { s.strip(s.l - 0.6, s.l + 0.2, 10, 31.2, 0.1, KIND.PAINT, BLUE); s.strip(-0.2, 0.6, 10, 31.2, 0.1, KIND.PAINT, PLASTER); } if (to === 's') { for (const t of [0.9, s.l - 0.9]) s.strip(t - 0.5, t + 0.5, 10, t < 2 ? 31.2 : 22, 0.1, KIND.PAINT, t < 2 ? BROWN : BLUE); for (const y of ROWS.slice(1)) p.win(s, s.l / 2 - 0.55, s.l / 2 + 0.55, y, y + 1.9, 0.05, SASH, [2, 2]); } });
}

// ---------- The Stone Gate ----------
// The last of the Upper Town's gates: a square house over a vaulted way, which comes in from the west and goes out to the
// north. Inside, soot, tablets of thanks, and the candles before the picture that the fire of 1731 left whole.
export const GATE = { x: -154, z: -288, foot: [-153, -297], gids: [89872] };
export function gateMesh(m, KIND) {
  const p = palace(m, KIND, 0.14), own = ring => p.local(ring.map(([a, b]) => [a + GATE.x, b + GATE.z]), GATE);
  const OCHRE = [206, 184, 134], LOW = [196, 188, 172], SOOT = [92, 80, 68], STONE = [170, 162, 148], SASH = [66, 54, 44], EAVE = 13.1, IN = 4.3;
  const gate = own([[-0.6, -13.2], [13.4, -11.7], [11.3, 2.6], [-1.8, 1.0]]), house = own([[-12.1, -4.1], [-1.4, -2.7], [-0.5, 1.2], [-2.6, 14.0], [-15.1, 11.6]]);
  const inner = p.wider(gate, -0.9);
  // An opening with a flat arch, `half` wide either way: the wall round it, before and behind, and what one sees of its depth.
  function opening(s, t, half, spring, rise, y1, tone, deep) {
    const N = 10, c = Array.from({ length: N + 1 }, (_, i) => { const a = i / N * Math.PI; return [t - half * Math.cos(a), spring + rise * Math.sin(a)]; });
    for (const [out, col] of [[0, tone], [-deep, SOOT]]) {
      p.face(s, 0, t - half, -1.5, y1, out, KIND.PLASTER, col); p.face(s, t + half, s.l, -1.5, y1, out, KIND.PLASTER, col);
      for (let i = 0; i < N; i++) m.quad(s.on(...c[i], out), s.on(...c[i + 1], out), s.on(c[i + 1][0], y1, out), s.on(c[i][0], y1, out), KIND.PLASTER, [c[i], c[i + 1], [c[i + 1][0], y1], [c[i][0], y1]], col);
    }
    const rim = [[t - half, -1.5], ...c, [t + half, -1.5]];
    for (let i = 0; i + 1 < rim.length; i++) m.quad(s.on(...rim[i], 0), s.on(...rim[i + 1], 0), s.on(...rim[i + 1], -deep), s.on(...rim[i], -deep), KIND.PLASTER, null, SOOT);
    for (let i = 0; i < N; i++) { const wide = q => [t + (q[0] - t) * 1.13, spring + (q[1] - spring) * 1.16]; m.quad(s.on(...c[i], 0.07), s.on(...c[i + 1], 0.07), s.on(...wide(c[i + 1]), 0.07), s.on(...wide(c[i]), 0.07), KIND.PLASTER, null, STONE); }
  }
  p.each(gate, (s, to) => {
    const c = s.l / 2, up = { tone: OCHRE, sash: SASH, deep: 0.35, trim: 0.12, trimTone: STONE };
    if (to === 'w' || to === 'n') opening(s, to === 'w' ? c + 1.4 : c, 2.3, 1.7, 1.75, 5.2, LOW, 0.9); else { s.pane(0, s.l, -4, 5.2, 0, KIND.PLASTER, LOW); s.pane(0, s.l, -4, IN + 0.3, -0.9, KIND.PLASTER, SOOT); }
    p.storey(s, 0, s.l, 5.2, 9.0, { ...up, at: [s.l * 0.27, c, s.l * 0.78], half: 0.36, sill: 7.0, head: 7.8, panes: [1, 1] });
    p.storey(s, 0, s.l, 9.0, EAVE, { ...up, at: [c], half: 0.55, sill: 9.6, head: 11.2, panes: [2, 3] });
    // The strip of tiles over the arch.
    if (to === 'w' || to === 'n') { m.quad(s.on(-0.1, 5.2, 0.95), s.on(s.l + 0.1, 5.2, 0.95), s.on(s.l + 0.1, 6.3, 0), s.on(-0.1, 6.3, 0), KIND.TILES, [[0, 0], [s.l, 0], [s.l, 1.4], [0, 1.4]], TILE); s.strip(-0.1, s.l + 0.1, 5.05, 5.2, 0.95, KIND.PLASTER, LOW); }
    // Dora of the Stone Gate in her niche, on the side of the town.
    if (to === 'w') { const t = c - 2.7; s.arch(t, 0.42, 1.3, 2.9, 0.03, KIND.PLASTER, SOOT); const [u, w] = s.at(t, 0.18); p.figure(u, w, 1.35, 1.65, [104, 100, 92], { a: -1, b: 0 }); s.strip(t - 0.5, t + 0.5, 1.1, 1.3, 0.35, KIND.STONE, STONE); }
  }, 2);
  p.lid(inner, IN, KIND.PLASTER, SOOT);
  // The tablets, row over row, and the altar's grille and candles against the south wall.
  p.each(gate, (s, to) => {
    if (to !== 's' && to !== 'e') return;
    for (let i = 0; i < Math.floor((s.l - 2.4) / 0.62); i++) for (let k = 0; k < 5; k++) if ((i * 7 + k * 5) % 11 > 1 && !(to === 's' && Math.abs(i * 0.62 + 1.5 - s.l / 2) < 1.9)) m.quad(s.on(1.25 + i * 0.62, 0.9 + k * 0.5, -0.94), s.on(1.75 + i * 0.62, 0.9 + k * 0.5, -0.94), s.on(1.75 + i * 0.62, 1.32 + k * 0.5, -0.94), s.on(1.25 + i * 0.62, 1.32 + k * 0.5, -0.94), KIND.STONE, null, [[196, 190, 180], [150, 146, 142], [110, 100, 96]][(i + k * 2) % 3]);
    if (to !== 's') return;
    const c = s.l / 2, flat = (a, b, y0, y1, out, kind, tone) => m.quad(s.on(a, y0, out), s.on(b, y0, out), s.on(b, y1, out), s.on(a, y1, out), kind, null, tone);
    flat(c - 1.6, c + 1.6, 0, 3.6, -0.96, KIND.PLASTER, [70, 58, 48]); flat(c - 0.55, c + 0.55, 1.4, 2.9, -1.0, KIND.PAINT, [212, 170, 84]); flat(c - 0.36, c + 0.36, 1.62, 2.66, -1.02, KIND.PAINT, [92, 52, 44]);
    for (let i = 0; i < 14; i++) flat(c - 1.5 + i * 0.22, c - 1.43 + i * 0.22, 0.75 + (i % 3) * 0.1, 0.95 + (i % 3) * 0.1, -1.1, KIND.LAMP, [255, 190, 110]);
    for (let i = 0; i <= 16; i++) flat(c - 1.6 + i * 0.2, c - 1.575 + i * 0.2, 0, 3.2, -1.3, KIND.PAINT, [40, 38, 38]);
  }, 2);
  p.slopes([p.wider(gate, 0.7)[0], p.wider(gate, 0.7)[1], p.wider(gate, 0.7)[2], p.wider(gate, 0.7)[3]], EAVE, 7.2, KIND.TILES, TILE); p.lathe((gate[0][0] + gate[2][0]) / 2, (gate[0][1] + gate[2][1]) / 2, 20.2, [[0.05, 0], [0.05, 0.9], [0.28, 1.1], [0.05, 1.4], [0.02, 1.7]], KIND.PAINT, COPPER, 6);
  p.lid(p.wider(gate, 0.7), EAVE, KIND.PLASTER, LOW);
  // The house beside it, over the street's other bend.
  p.each(house, (s, to) => { const n = Math.max(1, Math.round(s.l / 3.2)), at = p.bays(0.4, s.l - 0.4, n), o = { at, tone: [204, 190, 158], sash: SASH, trimTone: WHITE, trim: 0.14 };
    p.storey(s, 0, s.l, -2, 4.6, { ...o, half: 0.6, sill: 1.4, head: 3.2 }); p.storey(s, 0, s.l, 4.6, 8.4, { ...o, half: 0.55, sill: 5.5, head: 7.3 }); p.storey(s, 0, s.l, 8.4, 12.4, { ...o, half: 0.55, sill: 9.3, head: 11.1 }); s.strip(-0.2, s.l + 0.2, 12.4, 12.7, 0.35, KIND.PLASTER, WHITE); }, 3);
  p.lid(house, 12.7, KIND.PLASTER, LOW); const [a, , , c, d] = house, b = own([[-0.3, -2.6]])[0]; p.slopes([a, b, c, d], 12.7, 3.6, KIND.TILES, TILE);
}

// ---------- The Evangelical church (1884, Hermann Bollé) ----------
// Yellow and red brick: a cross of short arms, a choir of five sides to the north, the tower to the south.
export const EVANGELICAL = { x: -421, z: 429, foot: [-421, 429], gids: [53612] };
export function evangelicalMesh(m, KIND) {
  const p = chapel(m, KIND, -0.025), { rect } = p, BRICK = [168, 138, 108], RED = [140, 92, 72], SASH = [44, 42, 44], SPIRE = [142, 98, 84], EAVE = 12.4;
  // Twin lights below, tall ones above, red bands and a row of little brick arches under the eaves, a buttress at each corner.
  function wall(s, n, eave, { posts = true } = {}) {
    const at = p.bays(0.5, s.l - 0.5, n), o = { at, tone: BRICK, trimTone: RED, sash: SASH, round: true, trim: 0.18 }, low = eave > 10 ? 5.6 : 4.6;
    p.storey(s, 0, s.l, -1.5, low, { ...o, half: 0.34, sill: 2.0, head: low - 1.6, panes: [1, 3] }); s.strip(0, s.l, -1.5, 0.7, 0.12, KIND.STONE, [150, 142, 130]); s.strip(-0.02, s.l + 0.02, low, low + 0.28, 0.08, KIND.PLASTER, RED);
    p.storey(s, 0, s.l, low + 0.28, eave - 1.1, { ...o, half: 0.46, sill: low + 0.9, head: eave - 2.3, panes: [2, 4] });
    s.strip(0, s.l, eave - 1.1, eave - 0.75, 0.1, KIND.PLASTER, RED); s.strip(0, s.l, eave - 0.75, eave - 0.35, 0.04, KIND.PLASTER, BRICK); for (let t = 0.25; t < s.l; t += 0.5) s.strip(t - 0.12, t + 0.12, eave - 0.75, eave - 0.35, 0.14, KIND.PLASTER, RED); s.strip(-0.15, s.l + 0.15, eave - 0.35, eave, 0.3, KIND.PLASTER, RED);
    if (posts) for (const t of [0.45, s.l - 0.45]) { s.strip(t - 0.4, t + 0.4, -1.5, eave - 3.4, 0.62, KIND.PLASTER, BRICK); m.quad(s.on(t - 0.45, eave - 3.4, 0.68), s.on(t + 0.45, eave - 3.4, 0.68), s.on(t + 0.45, eave - 2.5, 0), s.on(t - 0.45, eave - 2.5, 0), KIND.TILES, null, TILE); }
  }
  p.each(rect(-9.4, -4.9, 8.3, 4.7), (s, to) => wall(s, to === 'e' || to === 'w' ? 2 : 3, EAVE)); p.each([[-5.4, 4.7], [-5.4, -8.6], [4.1, -8.6], [4.1, 4.7]], (s, to) => { if (to !== 's') wall(s, to === 'n' ? 1 : 3, EAVE, { posts: to === 'n' }); });
  p.slopes([[-9.9, -5.3], [8.8, -5.3], [8.8, 5.1], [-9.9, 5.1]], EAVE, 6.0, KIND.TILES, TILE, { gable: [true, true], wall: BRICK }); p.slopes([[-5.8, -9.0], [-5.8, 9.2], [4.5, 9.2], [4.5, -9.0]], EAVE, 6.1, KIND.TILES, TILE, { gable: [true, true], wall: BRICK });
  // Four low rooms in the corners of the cross, each under half a pyramid.
  for (const [u0, w0, u1, w1, h] of [[-9.0, 4.7, -5.3, 8.8, 8.9], [4.4, 4.7, 8.2, 8.4, 8.9], [-9.2, -8.4, -5.4, -4.8, 4.2], [4.1, -8.7, 7.9, -5.0, 4.2]]) {
    const r = rect(u0, w0, u1, w1); p.each(r, s => (h > 5 ? wall(s, 2, h, { posts: false }) : (p.storey(s, 0, s.l, -1.5, h, { at: [s.l / 2], tone: BRICK, trimTone: RED, sash: SASH, half: 0.4, sill: 1.6, head: 2.6, round: true, trim: 0.14, panes: [1, 2] }), s.strip(-0.1, s.l + 0.1, h - 0.3, h, 0.2, KIND.PLASTER, RED)))); p.hip(u0, w0, u1, w1, h, h > 5 ? 2.3 : 1.4, KIND.TILES, TILE, { over: 0.3 });
  }
  // The choir.
  const choir = [[2.2, -8.6], [2.2, -11.0], [0.4, -12.7], [-2.2, -12.7], [-4.0, -10.9], [-4.0, -8.6]]; p.each(choir, (s, to) => { if (to !== 's') wall(s, 1, 11.0, { posts: false }); }); p.dome(p.wider(choir, 0.35), [-0.9, -8.9], 11.0, 3.6, KIND.TILES, TILE, { rows: 1, end: 0.03 });
  // The tower: five storeys, a clock, twin bells' lights, four small gables and the slender spire of glazed tiles.
  const body = rect(-2.8, 8.2, 2.3, 13.2), c = [-0.25, 10.7], TOP = 22.1;
  p.each(body, (s, to) => {
    const t = s.l / 2, o = { tone: BRICK, trimTone: RED, sash: SASH, round: true, trim: 0.18 };
    if (to === 's') { p.storey(s, 0, s.l, -1.5, 5.2, { ...o, at: [t], half: 0.95, sill: 0, head: 2.7, glass: KIND.PAINT, sash: [70, 52, 42], panes: [2, 2], deep: 0.5, trim: 0.4 }); p.gable(s, t - 1.9, t + 1.9, 4.2, 1.9, 0.5, BRICK, RED, { deep: 0.2, high: 0.25 }); }
    else p.storey(s, 0, s.l, -1.5, 5.2, { ...o, at: [t], half: 0.45, sill: 1.4, head: 3.4, panes: [1, 3] });
    p.storey(s, 0, s.l, 5.2, 11.6, { ...o, at: [t], half: 0.55, sill: 6.8, head: 9.4, panes: [2, 4] }); s.strip(-0.08, s.l + 0.08, 11.6, 12.3, 0.16, KIND.PLASTER, RED);
    p.storey(s, 0, s.l, 12.3, 17.1, { ...o, at: [t - 0.62, t + 0.62], half: 0.36, sill: 12.9, head: 14.2, panes: [1, 2] }); s.disc(t, 16.0, 0.72, 0.1, KIND.PAINT, RED); s.disc(t, 16.0, 0.6, 0.14, KIND.PAINT, [226, 222, 208]);
    p.storey(s, 0, s.l, 17.1, TOP - 0.9, { ...o, at: [t - 0.85, t + 0.85], half: 0.45, sill: 17.7, head: 19.7, glass: KIND.PAINT, sash: [38, 36, 36], panes: [1, 1] });
    s.strip(-0.12, s.l + 0.12, TOP - 0.9, TOP - 0.5, 0.14, KIND.PLASTER, RED); for (let q = 0.3; q < s.l; q += 0.55) s.strip(q - 0.13, q + 0.13, TOP - 0.5, TOP - 0.2, 0.22, KIND.PLASTER, RED); s.strip(-0.3, s.l + 0.3, TOP - 0.2, TOP, 0.34, KIND.PLASTER, RED);
    for (const q of [0.4, s.l - 0.4]) s.strip(q - 0.42, q + 0.42, -1.5, 10.2, 0.5, KIND.PLASTER, BRICK), s.strip(q - 0.36, q + 0.36, 12.3, TOP - 0.9, 0.08, KIND.PLASTER, RED);
    p.gable(s, t - 1.5, t + 1.5, TOP, 3.0, 0.1, RED, SPIRE, { deep: 0.2, high: 0.2 });
  });
  const eight = q => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * 2 * Math.PI; return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q]; });
  p.lid(p.wider(body, 0.3), TOP, KIND.PLASTER, RED); p.walls(p.wider(body, 0.2), TOP, TOP + 2.4, KIND.TILES, SPIRE, p.wider(body, -0.9)); p.walls(eight(2.35), TOP + 0.4, 34.4, KIND.TILES, SPIRE, eight(0.1)); p.cross(c[0], c[1], 34.3, 1.5, [60, 60, 60], 'u');
}

// ---------- Saints Cyril and Methodius (1886, Bollé) ----------
export const CYRIL = { x: -307, z: -233, foot: [-300, -236], gids: [89085] };
export function cyrilMesh(m, KIND) {
  const p = chapel(m, KIND, 0.045), CREAM = [212, 196, 164], TRIM = [192, 170, 132], SASH = [52, 50, 52], ROSE = [168, 124, 108], MOSAIC = [94, 100, 122], GOLD = [196, 158, 84], EAVE = 12.2;
  const plan = [[8.9, -9.1], [8.9, 1.2], [8.9, 4.5], [-2.9, 4.4], [-3.0, 1.8], [-7.8, 0.4], ...round(-9.0, -4.8, 4.9, 7, Math.PI * 0.6, Math.PI * 1.4), [-8.2, -9.6]];
  p.each(plan, (s, to) => {
    if (to === 'e' && s.l > 6) return;
    const n = Math.round(s.l / 3.6), o = { at: n ? p.bays(0, s.l, n) : [], tone: CREAM, trimTone: TRIM, sash: SASH, round: true, trim: 0.16 };
    p.storey(s, 0, s.l, -1.5, 5.4, { ...o, at: [] }); s.strip(0, s.l, 5.4, 5.7, 0.12, KIND.PLASTER, TRIM); p.storey(s, 0, s.l, 5.7, EAVE - 0.5, { ...o, half: 0.5, sill: 7, head: 9.8, panes: [2, 4] }); s.strip(-0.1, s.l + 0.1, EAVE - 0.5, EAVE, 0.32, KIND.PLASTER, TRIM);
  }, 0.4);
  p.slopes([[-8.4, -9.8], [8.0, -9.6], [8.4, 1.6], [-8.0, 0.8]], EAVE, 6.9, KIND.TILES, TILE, { gable: [true, true], wall: CREAM }); p.slopes([[0.6, -9.6], [0.6, 5], [6, 5.2], [6, -9.6]], EAVE, 3.4, KIND.TILES, TILE, { gable: [true, false], wall: CREAM });
  p.dome(round(-9.0, -4.8, 5.2, 12, Math.PI * 0.55, Math.PI * 1.45), [-8.2, -4.7], EAVE, 5.2, KIND.TILES, TILE, { rows: 4, end: 0.05 });
  // The front on the street: a stepped portal, a wheel over two lights in one great arch, two saints in mosaic, a gable of three.
  const s = p.side([8.9, -9.2], [8.9, 1.25]), c = s.l / 2, L = s.l;
  s.pane(0, L, -1.5, 14.4, 0.25, KIND.PLASTER, CREAM); for (const t of [0, L]) m.quad(s.on(t, -1.5, 0.25), s.on(t, -1.5, -0.8), s.on(t, 14.4, -0.8), s.on(t, 14.4, 0.25), KIND.PLASTER, null, CREAM);
  p.gable(s, -0.2, L + 0.2, 14.4, 5.0, 0.25, CREAM, TRIM, { deep: 0.45, high: 0.42 }); s.strip(-0.2, L + 0.2, 13.9, 14.4, 0.7, KIND.PLASTER, TRIM); s.strip(-0.1, L + 0.1, 6.6, 7.0, 0.55, KIND.PLASTER, TRIM); s.strip(-0.1, L + 0.1, -1.5, 0.9, 0.42, KIND.STONE, TRIM);
  s.strip(c - 2.1, c + 2.1, 0, 5.4, 0.72, KIND.PLASTER, CREAM); for (let k = 0; k < 4; k++) s.arch(c, 1.72 - k * 0.22, 0, 3.2, 0.75 + k * 0.02, KIND.PLASTER, k % 2 ? ROSE : TRIM); s.arch(c, 0.95, 0, 3.2, 0.86, KIND.PAINT, [92, 60, 38]); s.strip(c - 0.95, c + 0.95, 3.1, 3.28, 0.92, KIND.PAINT, DARK); s.pane(c - 0.03, c + 0.03, 0, 3.1, 0.93, KIND.PAINT, DARK);
  p.gable(s, c - 2.3, c + 2.3, 5.4, 1.9, 0.75, MOSAIC, TRIM, { deep: 0.3, high: 0.3 }); s.disc(c, 6.2, 0.42, 0.82, KIND.PAINT, GOLD);
  for (const t of [c - 3.6, c + 3.6]) s.arch(t, 0.3, 2.3, 4.4, 0.3, KIND.PAINT, SASH);
  s.arch(c, 1.95, 7.4, 10.8, 0.32, KIND.PLASTER, TRIM); s.arch(c, 1.6, 7.4, 10.8, 0.36, KIND.PLASTER, CREAM); s.disc(c, 10.9, 1.25, 0.42, KIND.PLASTER, TRIM); s.disc(c, 10.9, 1.1, 0.46, KIND.PAINT, SASH); for (let i = 0; i < 6; i++) s.disc(c + 0.68 * Math.cos(i * Math.PI / 3), 10.9 + 0.68 * Math.sin(i * Math.PI / 3), 0.3, 0.5, KIND.PLASTER, [120, 124, 132]); s.disc(c, 10.9, 0.3, 0.5, KIND.PLASTER, [120, 124, 132]);
  for (const t of [c - 0.62, c + 0.62]) s.arch(t, 0.46, 7.5, 8.9, 0.42, KIND.PAINT, SASH);
  for (const t of [c - 3.6, c + 3.6]) { s.arch(t, 0.95, 7.5, 11.0, 0.32, KIND.PLASTER, TRIM); s.arch(t, 0.72, 7.7, 11.0, 0.36, KIND.PAINT, GOLD); s.arch(t, 0.36, 7.8, 10.6, 0.4, KIND.PAINT, MOSAIC); s.disc(t, 10.95, 0.3, 0.42, KIND.PAINT, [206, 176, 146]); }
  for (const q of [-1, 0, 1]) { s.arch(c + q * 1.15, 0.48, 15.0, q ? 16.1 : 16.9, 0.3, KIND.PLASTER, TRIM); s.arch(c + q * 1.15, 0.34, 15.0, q ? 16.1 : 16.9, 0.34, KIND.PAINT, q ? MOSAIC : GOLD); }
  const top = s.at(c, 0.2); p.cross(top[0], top[1], 19.9, 1.9, [226, 220, 206]); for (const t of [0.1, L - 0.1]) { const [u, w] = s.at(t, 0.1); p.lathe(u, w, 14.6, [[0.5, 0], [0.4, 0.5], [0.62, 1.0], [0.5, 1.6], [0.05, 1.9]], KIND.PLASTER, TRIM, 8); }
  // The tower, south of the front: its bell's storey, four gables, the green spire with a small onion.
  const body = [[4.45, 1.25], [9.0, 1.25], [9.0, 5.8], [4.45, 5.8]], C = [6.72, 3.52];
  p.each(body, e => { const t = e.l / 2; e.pane(0, e.l, -1.5, 14.4, 0.02, KIND.PLASTER, CREAM); for (const y of [6.6, 13.9]) e.strip(-0.1, e.l + 0.1, y, y + 0.45, 0.3, KIND.PLASTER, TRIM); e.arch(t, 0.34, 8.2, 11, 0.06, KIND.PAINT, SASH);
    p.storey(e, 0, e.l, 14.4, 22.4, { at: [t - 0.6, t + 0.6], half: 0.44, sill: 16.2, head: 19.4, round: true, trim: 0.14, tone: CREAM, trimTone: TRIM, glass: KIND.PAINT, sash: [44, 42, 42], panes: [1, 1] }); e.strip(-0.3, e.l + 0.3, 22.4, 23.0, 0.35, KIND.PLASTER, TRIM); p.gable(e, 0.2, e.l - 0.2, 23, 2.4, 0.05, CREAM, COPPER, { deep: 0.3, high: 0.25 }); e.disc(t, 23.8, 0.55, 0.1, KIND.PAINT, WHITE); });
  p.lid(p.wider(body, 0.3), 23, KIND.PAINT, COPPER); p.walls(p.wider(body, 0.1), 23, 27.2, KIND.SHEET, COPPER, p.wider(body, -1.5)); p.lathe(C[0], C[1], 27.1, [[1.0, 0], [0.95, 0.9], [1.25, 1.2], [1.35, 1.9], [0.9, 2.8], [0.35, 3.8], [0.08, 5.6]], KIND.PAINT, COPPER, 10); p.cross(C[0], C[1], 32.6, 1.8);
}

// ---------- The Sisters of Mercy and Saint Vincent's (1845) ----------
// Seventy-five metres of the same three storeys along Frankopanska, in their middle the church's front with its deep niche.
export const VINCENT = { x: -593, z: 200, foot: [-600, 200], gids: [52377] };
export function vincentMesh(m, KIND) {
  const p = chapel(m, KIND, 0.1295), own = ring => p.local(ring.map(([a, b]) => [a + VINCENT.x, b + VINCENT.z]), VINCENT);
  const FIELD = [202, 188, 158], TRIM = [218, 208, 184], LOW = [152, 136, 114], CREAM = [214, 198, 154], SASH = [222, 218, 206], ROOF = [150, 94, 72], EAVE = 16.2;
  function wall(s, plain) {
    const n = Math.max(1, Math.round(s.l / 3.9)), at = p.bays(0.3, s.l - 0.3, n), o = { at, tone: FIELD, trimTone: TRIM, sash: SASH, flush: plain };
    p.storey(s, 0, s.l, -2, 2.4, { ...o, tone: LOW, half: 0.5, sill: 0.9, head: 1.3, round: !plain, trim: 0.1, sash: DARK, panes: [2, 1] }); s.strip(-0.02, s.l + 0.02, 2.4, 2.65, 0.1, KIND.PLASTER, TRIM);
    p.storey(s, 0, s.l, 2.65, 7.1, { ...o, half: 0.65, sill: 3.5, head: 5.7, trim: 0.2 }); s.strip(-0.02, s.l + 0.02, 7.1, 7.45, 0.12, KIND.PLASTER, TRIM);
    p.storey(s, 0, s.l, 7.45, 12.2, { ...o, half: 0.65, sill: 8.4, head: 10.6, trim: 0.2, hood: plain ? null : 'flat' }); s.strip(-0.02, s.l + 0.02, 12.2, 12.45, 0.1, KIND.PLASTER, TRIM);
    p.storey(s, 0, s.l, 12.45, EAVE - 0.6, { ...o, half: 0.62, sill: 13.1, head: 14.7, trim: 0.16 }); s.strip(-0.3, s.l + 0.3, EAVE - 0.6, EAVE, 0.45, KIND.PLASTER, TRIM);
  }
  const north = own([[-8.2, -36.9], [14.4, -40.0], [15.9, -30.5], [9.4, -29.6], [6.4, -7.2], [4.6, -3.4], [-12.5, -2.8]]), south = own([[-14.1, 9.0], [1.6, 11], [4.1, 11.5], [0.4, 39.0], [-17.8, 36.9]]);
  for (const ring of [north, south]) p.each(ring, (s, to) => wall(s, to !== 'w' && to !== 'n'));
  for (const ring of [north, south]) p.lid(ring, EAVE - 0.05, KIND.PLASTER, TRIM);
  const roof = (ring, rise, o) => p.slopes(own(ring), EAVE, rise, KIND.TILES, ROOF, o);
  roof([[-8.8, -37.4], [-13.1, -2.6], [5.9, -2.6], [10.1, -37.6]], 5.2); roof([[8, -39.6], [8, -29.2], [16.4, -30.1], [14.9, -40.5]], 3.2); roof([[-14.7, 8.8], [-18.4, 37.4], [0.9, 39.5], [4.7, 11]], 5.2);
  // The church behind its front: low, plain, a round apse towards the garden.
  const nave = own([[-13, -2.9], [14.8, -4.6], [14.4, 10.8], [-13.8, 9]]); p.each(nave, s => p.storey(s, 0, s.l, -2, 15.2, { at: p.bays(1, s.l - 1, Math.max(1, Math.round(s.l / 6))), tone: CREAM, trimTone: TRIM, sash: SASH, half: 0.8, sill: 6.8, head: 10.6, round: true, trim: 0.16, flush: true, panes: [2, 4] })); p.slopes(nave, 15.2, 4.9, KIND.TILES, ROOF, { gable: [true, false], wall: CREAM });
  const mid = own([[15.2, 4.6]])[0], apse = round(mid[0], mid[1], 6.0, 10, -Math.PI / 2, Math.PI / 2); for (let i = 0; i < 9; i++) p.side(apse[i], apse[i + 1]).pane(0, 2 * 6.0 * Math.sin(Math.PI / 18), -2, 9.8, 0, KIND.PLASTER, CREAM); p.dome(round(mid[0], mid[1], 6.3, 10, -Math.PI / 2, Math.PI / 2), mid, 9.8, 3, KIND.TILES, ROOF, { rows: 3, end: 0.05 });
  // The front: a gable with shoulders, a niche three storeys high with a flight of steps, the tower over its point.
  const [a, b] = own([[-16.5, 7.2], [-15.4, -3.6]]), s = p.side(a, b), L = s.l, c = L / 2, T = 0.35; const O = s.faces[0] < 0 ? s : p.side(b, a);
  const ARCH = 2.5, SPRING = 7.4, y1 = 14.6, N = 12, curve = Array.from({ length: N + 1 }, (_, i) => [c - ARCH * Math.cos(i / N * Math.PI), SPRING + ARCH * Math.sin(i / N * Math.PI)]), q = (t, y, o) => O.on(t, y, o + T);
  for (const [t0, t1] of [[0, c - ARCH], [c + ARCH, L]]) m.quad(q(t0, -2, 0), q(t1, -2, 0), q(t1, y1, 0), q(t0, y1, 0), KIND.PLASTER, [[t0, -2], [t1, -2], [t1, y1], [t0, y1]], CREAM);
  for (let i = 0; i < N; i++) { const [g, h] = [curve[i], curve[i + 1]], wide = v => [c + (v[0] - c) * 1.13, SPRING + (v[1] - SPRING) * 1.13]; m.quad(q(...g, 0), q(...h, 0), q(h[0], y1, 0), q(g[0], y1, 0), KIND.PLASTER, [g, h, [h[0], y1], [g[0], y1]], CREAM); m.quad(q(...g, 0.08), q(...h, 0.08), q(...wide(h), 0.08), q(...wide(g), 0.08), KIND.PLASTER, null, TRIM); }
  const rim = [[c - ARCH, -2], ...curve, [c + ARCH, -2]]; for (let i = 0; i + 1 < rim.length; i++) m.quad(q(...rim[i], 0), q(...rim[i + 1], 0), q(...rim[i + 1], -2.2), q(...rim[i], -2.2), KIND.PLASTER, null, TRIM);
  O.arch(c, ARCH, -2, SPRING, T - 2.2, KIND.PLASTER, TRIM); O.arch(c, 1.3, 1.1, 4.4, T - 2.14, KIND.PLASTER, CREAM); O.arch(c, 1.0, 1.1, 4.4, T - 2.1, KIND.PAINT, [62, 50, 42]); O.disc(c, 7.6, 0.75, T - 2.12, KIND.PLASTER, CREAM); O.disc(c, 7.6, 0.58, T - 2.08, KIND.PAINT, DARK);
  for (let k = 0; k < 7; k++) { const y = -0.1 + k * 0.17, e = T + 0.2 - k * 0.3; m.quad(O.on(c - ARCH, y - 0.17, e), O.on(c + ARCH, y - 0.17, e), O.on(c + ARCH, y, e), O.on(c - ARCH, y, e), KIND.STONE, null, [172, 166, 154]); m.quad(O.on(c - ARCH, y, e), O.on(c + ARCH, y, e), O.on(c + ARCH, y, e - 0.32), O.on(c - ARCH, y, e - 0.32), KIND.STONE, null, [188, 182, 170]); }
  for (const t of [0, L]) m.quad(O.on(t, -2, T), O.on(t, -2, -2.4), O.on(t, 17.2, -2.4), O.on(t, 17.2, T), KIND.PLASTER, null, CREAM);
  p.gable(O, 0, L, y1, 7.4, T, CREAM, TRIM, { deep: 0.35, high: 0.42 }); for (const e of [0.75, L - 0.75]) { O.strip(e - 0.75, e + 0.75, -2, 9.2, T + 0.3, KIND.PLASTER, CREAM); O.strip(e - 0.85, e + 0.85, 9.2, 9.6, T + 0.5, KIND.PLASTER, TRIM); O.strip(e - 0.62, e + 0.62, 9.6, 16.4, T + 0.22, KIND.PLASTER, CREAM); O.strip(e - 0.85, e + 0.85, 16.4, 16.9, T + 0.5, KIND.PLASTER, TRIM); }
  O.arch(c, 0.62, 11.6, 13.9, T + 0.04, KIND.PLASTER, TRIM); O.arch(c, 0.42, 11.8, 13.9, T + 0.08, KIND.PAINT, DARK); O.disc(c, 18.6, 0.95, T + 0.42, KIND.PLASTER, TRIM); O.disc(c, 18.6, 0.6, T + 0.46, KIND.PAINT, [120, 116, 108]);
  const [cu, cw] = O.at(c, T - 1.3), h = 1.95, body = [[cu - h, cw - h], [cu + h, cw - h], [cu + h, cw + h], [cu - h, cw + h]];
  p.each(body, e => { const t = e.l / 2; p.storey(e, 0, e.l, 17, 26.2, { at: [t], half: 0.52, sill: 21.6, head: 24.0, round: true, trim: 0.2, tone: TRIM, trimTone: CREAM, glass: KIND.PAINT, sash: [46, 44, 44], panes: [1, 1] }); e.strip(-0.12, e.l + 0.12, 20.6, 20.95, 0.16, KIND.PLASTER, CREAM); e.disc(t, 26.3, 0.72, 0.09, KIND.PAINT, [236, 232, 220]); e.disc(t, 26.3, 0.6, 0.12, KIND.PAINT, [214, 208, 190]); p.gable(e, -0.1, e.l + 0.1, 26.2, 2.2, 0.03, TRIM, CREAM, { deep: 0.25, high: 0.22 }); });
  const eight = r => Array.from({ length: 8 }, (_, i) => { const g = (i + 0.5) / 8 * 2 * Math.PI; return [cu + Math.cos(g) * r, cw + Math.sin(g) * r]; });
  p.lid(body, 26.2, KIND.PAINT, COPPER); p.walls(eight(1.95), 26.4, 37.6, KIND.SHEET, [112, 124, 112], eight(0.08)); p.cross(cu, cw, 37.8, 2.0, [54, 52, 52]);
}

// ---------- The Kallina house (1904) ----------
// Zagreb's own Art Nouveau: glazed tiles, white above and yellow below, blue frames, and at the corner three round balconies.
export const KALLINA = { x: -414, z: 305, foot: [-414, 305], gids: [54522] };
export function kallinaMesh(m, KIND) {
  const p = palace(m, KIND, -0.03), own = ring => p.local(ring.map(([a, b]) => [a + KALLINA.x, b + KALLINA.z]), KALLINA);
  const TILES = [222, 220, 214], BLUE = [130, 178, 200], YELLOW = [186, 170, 118], GROUND = [176, 164, 136], IRON = [50, 46, 44], GOLD = [168, 154, 118], EAVES = [92, 94, 86], SASH = [226, 224, 214], EAVE = 17.4;
  const ring = own([[-18.6, -2.0], [7.6, -13.0], [8.1, -13.2], [11.1, -11.4], [11.15, -10.8], [11.9, 10.7], [-3.2, 11.2], [-3.4, 6.2], [1.9, 6.1], [1.9, 4.4], [-13.7, 9.5]]);
  const iron = (s, t0, t1, y, out) => { s.strip(t0, t1, y - 0.16, y, out, KIND.PAINT, IRON); for (const h of [0.1, 0.55, 0.95]) p.bar(s, t0, t1, y + h, y + h + 0.05, out - 0.05, 0.025, IRON, KIND.PAINT); for (let t = t0; t <= t1 + 0.01; t += 0.16) m.quad(s.on(t - 0.018, y, out - 0.05), s.on(t + 0.018, y, out - 0.05), s.on(t + 0.018, y + 0.95, out - 0.05), s.on(t - 0.018, y + 0.95, out - 0.05), KIND.PAINT, null, IRON); };
  // One order for both streets: shops, then a storey half blue and half gold, two white ones, a frieze of small blue tiles.
  function order(s, n, street = true) {
    const L = s.l, at = p.bays(0.5, L - 0.5, n), o = { at, sash: SASH, flush: !street, deep: 0.22 }, top = street ? TILES : [206, 198, 180];
    p.storey(s, 0, L, -1.5, 4.5, street ? { ...o, tone: YELLOW, half: 0.95, sill: 0.5, head: 3.4, glass: KIND.WINDOW, sash: DARK, panes: [1, 1] } : { ...o, tone: top, half: 0.6, sill: 1.4, head: 3.2 });
    if (street) { s.strip(0, L, 4.5, 4.85, 0.3, KIND.PAINT, IRON); }
    p.storey(s, 0, L, 4.85, 8.7, { ...o, tone: street ? GROUND : top, half: 0.62, sill: 5.9, head: 8.0, panes: [2, 3] });
    for (const [a, b] of [[8.7, 12.7], [12.7, 16.5]]) { p.storey(s, 0, L, a, b, { ...o, tone: top, half: 0.62, sill: a + 0.95, head: a + 3.1, panes: [2, 3] }); if (street) for (const t of at) { for (const e of [-0.86, 0.86]) s.pane(t + e - 0.2, t + e + 0.2, a + 0.95, a + 3.35, 0.03, KIND.PAINT, BLUE); s.pane(t - 0.62, t + 0.62, a + 3.1, a + 3.35, 0.03, KIND.PAINT, BLUE); s.strip(t - 1.05, t + 1.05, a + 0.72, a + 0.92, 0.32, KIND.PAINT, EAVES); } }
    if (!street) { s.strip(-0.1, L + 0.1, 16.5, EAVE, 0.4, KIND.PLASTER, top); return; }
    // The blue belt between the windows of the first floor, its brown edge, the lines of tiles over the windows.
    let from = 0; for (const t of [...at, L + 0.8]) { if (t - 0.8 > from) { s.pane(from, t - 0.8, 5.5, 7.1, 0.03, KIND.PAINT, BLUE); s.strip(from, t - 0.8, 7.1, 7.32, 0.07, KIND.PAINT, [104, 62, 46]); } from = t + 0.8; }
    for (const t of at) { s.strip(t - 1.05, t + 1.05, 5.62, 5.84, 0.32, KIND.PAINT, EAVES); for (let k = -3; k <= 3; k++) for (const y of [12.3, 16.05]) s.pane(t + k * 0.3 - 0.07, t + k * 0.3 + 0.07, y, y + 0.22, 0.03, KIND.PAINT, BLUE); }
    s.strip(0, L, 16.5, 16.9, 0.1, KIND.PLASTER, TILES); s.strip(-0.3, L + 0.3, 16.9, EAVE, 1.0, KIND.PAINT, EAVES); p.under(s, -0.3, L + 0.3, 16.9, 1.0, [150, 142, 124]);
  }
  const w1 = ring[1], e0 = ring[4], sides = []; p.each(ring, s => sides.push(s), 0.4);
  // The corner: seven narrow sides of a round bay, windows in the middle three, a balcony before each floor.
  const O = [w1, e0].reduce((v, q) => [v[0] + q[0] / 2, v[1] + q[1] / 2], [0, 0]), in_ = [O[0] - 1.6, O[1] + 1.9], R = Math.hypot(w1[0] - in_[0], w1[1] - in_[1]), A0 = Math.atan2(w1[1] - in_[1], w1[0] - in_[0]), A1 = Math.atan2(e0[1] - in_[1], e0[0] - in_[0]), bay = Array.from({ length: 8 }, (_, i) => { const a = A0 + (A1 - A0) * i / 7, k = R + (Math.hypot(e0[0] - in_[0], e0[1] - in_[1]) - R) * i / 7 + 0.5 * Math.sin(i / 7 * Math.PI); return [in_[0] + Math.cos(a) * k, in_[1] + Math.sin(a) * k]; });
  for (const s of sides) { const [u, w] = s.at(s.l / 2, 0), [fa, fb] = s.faces; if (Math.hypot(u - O[0], w - O[1]) < 3.2) continue; order(s, Math.max(1, Math.round(s.l / (fb < -0.5 || fa > 0.9 ? 2.9 : 3.3))), s.l > 15 && (fb < -0.5 || fa > 0.9)); }
  for (let i = 0; i < 7; i++) {
    const s = p.side(bay[i], bay[i + 1]), L = s.l, mid = i >= 2 && i <= 4;
    s.pane(0, L, -1.5, 4.5, 0, KIND.PLASTER, YELLOW); if (mid) s.pane(0, L, 0.1, 3.4, 0.04, KIND.GLASS, [40, 42, 44]); s.strip(-0.05, L + 0.05, 4.5, 4.85, 0.45, KIND.PAINT, IRON);
    for (const [a, b] of [[4.85, 8.7], [8.7, 12.7], [12.7, 17.0]]) { s.pane(0, L, a, b, 0, KIND.PLASTER, GOLD); if (mid) m.quad(s.on(0, a + 0.15, 0.05), s.on(L, a + 0.15, 0.05), s.on(L, a + 3.2, 0.05), s.on(0, a + 3.2, 0.05), KIND.WINDOW, [[0, 0], [1, 0], [1, 4], [0, 4]], [...SASH, 90]); else s.pane(0, L, a + 1.3, a + 3.0, 0.03, KIND.PAINT, i === 0 || i === 6 ? BLUE : [78, 88, 92]); s.pane(0, L, a + 3.2, a + 3.4, 0.04, KIND.PAINT, BLUE); }
    for (const y of [4.95, 8.8, 12.8]) iron(s, -0.12, L + 0.12, y, 0.95);
    s.strip(-0.3, L + 0.3, 17.0, 17.6, 1.1, KIND.PAINT, EAVES); s.strip(-0.02, L + 0.02, 17.6, 18.5, 0.5, KIND.PLASTER, EAVES);
  }
  p.lid(bay, 18.5, KIND.PLASTER, EAVES); for (const i of [0, 2, 5, 7]) { const [u, w] = bay[i]; p.lathe(u, w, 18.3, [[0.3, 0], [0.3, 0.8], [0.46, 0.9], [0.46, 1.0], [0.28, 1.05], [0.42, 1.35], [0.3, 1.7], [0.04, 1.85]], KIND.PAINT, [122, 140, 142], 8); }
  // The roof: two arms of red tiles.
  const [g0, g1, g2, g3] = own([[-19, -2.8], [11, -14.2], [12.6, -2.2], [-14.2, 10]]); p.slopes([g0, g1, g2, g3], EAVE, 5.0, KIND.TILES, TILE); const [h0, h1, h2, h3] = own([[12.1, -13], [12.7, 11.3], [0.9, 11.6], [1.5, -9]]); p.slopes([h0, h1, h2, h3], EAVE, 5.0, KIND.TILES, TILE); p.lid(ring, EAVE - 0.1, KIND.PLASTER, EAVES);
}
