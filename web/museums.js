// Two houses of art the city's model has as something else, built in three.js in its place (web/venues.js draws them):
// Meštrović's pavilion on Trg žrtava fašizma, a ring of pillars that the model gives as a drum of flats, and the Museum of
// Contemporary Art, 3 m high there. The pavilion's rings and heights are the model's own; its pillars, its bowl and its
// poles are measured on the photograph of its card (web/panel.js) and on the City's from the air. The museum's plan, its
// shafts and its glass sheds are read off the City's photograph, its heights off the length of their shadows; how its
// fronts are divided is typical.
import { kit } from './malls.js';

// ---------- Meštrović's pavilion (1938) ----------
export const PAVILION = { x: 772.45, z: 354.75, gids: [53919, 54073, 54196] };
export const RINGS = { pillars: 36, out: 19.15, wall: 15.7, floor: 0.95, lintel: 9.3, top: 14, second: [10.3, 15.1], dome: [7.6, 15.8, 16.7] };
const STONE = [205, 199, 186], PALE = [188, 182, 170], DARK = [30, 32, 33], N = 72;
export function pavilionMesh(m, KIND) {
  const R = RINGS, on = (r, y, a) => [Math.sin(a) * r, y, -Math.cos(a) * r], turn = i => i / N * 2 * Math.PI;
  // A band round the middle, from one [radius, height] to the next; its place on the surface in metres.
  const band = (a, b, kind, tone, parts = N) => m.sheet(1, parts, (i, j) => on(...(j ? b : a), i / parts * 2 * Math.PI), kind, (i, j) => [i / parts * 2 * Math.PI * R.out, j ? b[1] - a[1] : 0], tone);
  // Three steps, the floor of the walk behind the pillars, the wall and its ceiling.
  const steps = [[21.3, -1.2], [21.3, 0.32], [20.85, 0.32], [20.85, 0.64], [20.4, 0.64], [20.4, R.floor], [R.wall - 0.4, R.floor]];
  for (let i = 0; i + 1 < steps.length; i++) band(steps[i], steps[i + 1], KIND.STONE, STONE);
  band([R.wall, R.floor], [R.wall, R.lintel], KIND.STONE, PALE);
  band([R.wall, R.lintel], [R.out - 1.25, R.lintel], KIND.PAINT, [186, 180, 166]);
  // The heavy ring they carry: its soffit, its inner face, its drum of ashlar with a moulding at either end, and the roof.
  band([R.out - 1.25, R.lintel], [R.out, R.lintel], KIND.PAINT, PALE);
  band([R.out, R.lintel], [R.out, R.top - 0.42], KIND.STONE, STONE);
  band([R.out + 0.16, R.top - 0.42], [R.out + 0.2, R.top], KIND.PAINT, [150, 158, 140]);
  band([R.out, R.top - 0.42], [R.out + 0.16, R.top - 0.42], KIND.PAINT, PALE);
  m.sheet(1, N, (i, j) => on(j ? R.second[0] : R.out + 0.2, j ? R.top + 0.35 : R.top, turn(i)), KIND.ROOF, (i, j) => [j * 9, turn(i) * 13], [236, 238, 240]);
  band([R.second[0], R.top - 0.2], [R.second[0], R.second[1]], KIND.PAINT, PALE);
  band([R.second[0], R.second[1]], [R.dome[0], R.second[1]], KIND.PAINT, [178, 172, 160]);
  band([R.dome[0], R.second[1]], [R.dome[0], R.dome[1]], KIND.PAINT, PALE);
  // The shallow dome, of glass blocks in concrete.
  m.sheet(8, N, (i, j) => { const q = 1 - j / 8 * 0.999; return on(R.dome[0] * q, R.dome[1] + (R.dome[2] - R.dome[1]) * (1 - q * q), turn(i)); }, KIND.METAL, (i, j) => [turn(i) * 5, R.dome[0] * j / 8], [142, 134, 122]);
  // The pillars, and in the wall behind every one of them's gap a tall narrow window; three gaps are doors, to the fountain.
  const DOOR = 31.5;                                                      // the gap that looks north-west, at the fountain
  for (let k = 0; k < R.pillars; k++) {
    const a = (k + 0.5) / R.pillars * 2 * Math.PI, w = k / R.pillars * 2 * Math.PI, [x, , z] = on(R.out - 0.62, 0, a);
    m.box([x, (R.floor + R.lintel) / 2, z], [0.62, (R.lintel - R.floor) / 2, 0.47], [Math.sin(a), -Math.cos(a)], KIND.STONE, STONE);
    m.box([x, R.floor + 0.12, z], [0.7, 0.12, 0.55], [Math.sin(a), -Math.cos(a)], KIND.STONE, PALE);
    const door = Math.abs(k - DOOR) < 1.6, [wx, , wz] = on(R.wall, 0, w), half_ = door ? 0.95 : 0.3, y0 = door ? R.floor : 2.7, y1 = door ? 4.6 : 7.6;
    m.box([wx, (y0 + y1) / 2, wz], [0.05, (y1 - y0) / 2, half_], [Math.sin(w), -Math.cos(w)], KIND.PAINT, DARK);
  }
  // The fountain before it: a wide fluted bowl; and the three flagpoles between them.
  const [fx, fz] = [738.9 - PAVILION.x, 325 - PAVILION.z], bowl = [[6.35, -0.6], [6.35, 0.18], [6.05, 0.3], [6.1, 0.72], [6.55, 1.02], [6.55, 1.24], [6.0, 1.24], [5.9, 0.9]];
  for (let q = 0; q + 1 < bowl.length; q++) m.sheet(1, 96, (i, j) => { const [r, y] = bowl[q + j], a = i / 96 * 2 * Math.PI, f = q === 3 || (q === 2 && j) || (q === 4 && !j) ? 0.05 * (i % 2 ? 1 : -1) : 0; return [fx + Math.sin(a) * (r + f), y, fz - Math.cos(a) * (r + f)]; }, KIND.STONE, (i, j) => [i * 0.41, j * 0.4], STONE);
  m.sheet(1, 48, (i, j) => [fx + Math.sin(i / 24 * Math.PI) * 6 * j, 1.08, fz - Math.cos(i / 24 * Math.PI) * 6 * j], KIND.WATER);
  for (const [x, z] of [[754.1, 318.2], [756.2, 320.1], [758.1, 322]]) {
    m.sheet(6, 8, (i, j) => { const r = 0.09 - 0.05 * j / 6, a = i / 4 * Math.PI; return [x - PAVILION.x + Math.sin(a) * r, -0.5 + 13.5 * j / 6, z - PAVILION.z - Math.cos(a) * r]; }, KIND.METAL);
    m.box([x - PAVILION.x, 13.05, z - PAVILION.z], [0.07, 0.07, 0.07], [1, 0], KIND.METAL);
  }
}

// ---------- Museum of Contemporary Art (2009) ----------
export const MSU = { x: 337.5, z: 3819, foot: [337, 3880], gids: [298334] };
// A place on the photograph (1400 points over 190 m) as metres; its roofs lie LEAN away from where they stand.
const LEAN = [-2, 2.2], at = (u, v) => [250 + u * 0.1357 - LEAN[0], 3720 + v * 0.1357 - LEAN[1]];
const box = (u0, v0, u1, v1) => { const [a, b] = at(u0, v0), [c, d] = at(u1, v1); return [a, b, c, d]; };
// Its three bars from north to south: the plan's corners, how high the roof, how high the underside; and the shafts in it.
export const BARS = [
  { plan: box(287, 408, 975, 738), top: 17, under: 4.8, shafts: [box(449, 440, 513, 626), box(672, 500, 738, 617)] },
  { plan: box(300, 738, 980, 846), top: 14.2, under: 0, shafts: [box(686, 780, 750, 832)] },
  { plan: box(303, 846, 985, 1090), top: 15.4, under: 4.8, shafts: [box(543, 846, 606, 994), box(692, 954, 753, 1052)] },
];
const SHEDS = [[378, 588, 446, 706, 17, 2.6], [523, 580, 556, 700, 17, 2.4], [756, 534, 852, 694, 17, 2.8], [464, 880, 536, 1000, 15.4, 2.6], [800, 884, 862, 1000, 15.4, 2.6]];
const PLANT = [[856, 650, 918, 706, 17, 2.4], [864, 886, 928, 930, 15.4, 2.2], [420, 746, 470, 826, 14.2, 2], [470, 762, 534, 806, 14.2, 1.6]];
export function msuMesh(m, KIND) {
  const { p, walls, ledge } = kit(m, KIND, MSU), WHITE = [214, 214, 210], SHEET = [128, 132, 135], rect = ([x0, z0, x1, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  for (const { plan, top, under, shafts } of BARS) {
    const [x0, z0, x1, z1] = plan, xs = [...new Set([x0, x1, ...shafts.flatMap(s => [s[0], s[2]])])].sort((a, b) => a - b), zs = [...new Set([z0, z1, ...shafts.flatMap(s => [s[1], s[3]])])].sort((a, b) => a - b);
    // The roof and the underside, but for the shafts; the photograph lies where the roofs lean to.
    const sees = (x, z) => [x - MSU.x + LEAN[0], z - MSU.z + LEAN[1]];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const c = [[xs[i], zs[j]], [xs[i], zs[j + 1]], [xs[i + 1], zs[j + 1]], [xs[i + 1], zs[j]]];
      if (shafts.some(s => xs[i] >= s[0] && xs[i + 1] <= s[2] && zs[j] >= s[1] && zs[j + 1] <= s[3])) continue;
      m.quad(...c.map(q => p(q, top)), KIND.PHOTO, c.map(q => sees(...q)), [92, 92, 90]);
      if (under) m.quad(...c.map(q => p(q, under)), KIND.PAINT, null, [150, 150, 148]);
    }
    ledge(rect(plan), top - 0.1, 0.55, 0.45, WHITE);
    for (const s of shafts) { ledge(rect([s[0] - 0.4, s[1] - 0.4, s[2] + 0.4, s[3] + 0.4]), top - 0.1, 0.5, 0.4, WHITE); walls(rect(s), top - 9, top, KIND.GLASS); m.quad(...rect(s).map(q => p(q, top - 9)), KIND.PAINT, null, [70, 70, 68]); }
    // The long fronts in grey sheet; the ends, glass between the white bands of the meander.
    const long = under || 0;
    for (const z of [z0, z1]) walls([[x0, z], [x1, z]], long, top, KIND.PANEL, SHEET);
    for (const [x, s] of [[x0, 1], [x1, -1]]) {
      walls([[x + s * 0.7, z0], [x + s * 0.7, z1]], under || -2, top, KIND.GLASS);
      const f = (za, zb, ya, yb) => m.box(p([x + s * 0.35, (za + zb) / 2], (ya + yb) / 2), [0.35, (yb - ya) / 2, (zb - za) / 2], [1, 0], KIND.PAINT, WHITE);
      f(z0, z1, top - 1.1, top);
      if (under) { f(z0, z1, under, under + 1.1); f(z0, z0 + 0.9, under, top); f(z1 - 0.9, z1, under, top); }
      else { f(z0, z0 + 0.9, -2, top); f(z1 - 0.9, z1, -2, top); }
      f(z0, z1, (top + (under || 0.5)) / 2 - 0.3, (top + (under || 0.5)) / 2 + 0.3);
    }
    // Under a raised bar the glazed hall stands back, on round posts.
    if (under) {
      const back = 5.5, [a, b, c, d] = [x0 + back, z0 + (z0 < 3800 ? back : 0), x1 - back, z1 - (z0 < 3800 ? 0 : back)];
      walls(rect([a, b, c, d]), -2, under, KIND.GLASS);
      const edge = z0 < 3800 ? z0 + 1.4 : z1 - 1.4;
      for (let x = x0 + 1.4; x < x1; x += (x1 - x0 - 2.8) / 11) m.box(p([x, edge], under / 2 - 1), [0.28, under / 2 + 1, 0.28], [1, 0], KIND.CONCRETE);
    }
  }
  // Saw-tooth sheds that let the north light in, and the machines beside them.
  for (const [u0, v0, u1, v1, y, h] of SHEDS) {
    const [x0, z0, x1, z1] = box(u0, v0, u1, v1), n = Math.max(3, Math.round((z1 - z0) / 2.2)), d = (z1 - z0) / n;
    walls(rect([x0, z0, x1, z1]), y, y + 0.5, KIND.PANEL, SHEET);
    for (let k = 0; k < n; k++) {
      const a = z0 + k * d, b = a + d, lo = y + 0.5, hi = y + h;
      m.quad(p([x0, a], lo), p([x1, a], lo), p([x1, a], hi), p([x0, a], hi), KIND.PANE, [[0, 0], [x1 - x0, 0], [x1 - x0, h], [0, h]]);
      m.quad(p([x0, a], hi), p([x1, a], hi), p([x1, b], lo), p([x0, b], lo), KIND.ROOF, [[0, 0], [x1 - x0, 0], [x1 - x0, d], [0, d]], [190, 194, 198]);
      for (const x of [x0, x1]) { const i = [m.vertex(p([x, a], lo), [1, 0, 0], KIND.PAINT, [0, 0], SHEET), m.vertex(p([x, a], hi), [1, 0, 0], KIND.PAINT, [0, 0], SHEET), m.vertex(p([x, b], lo), [1, 0, 0], KIND.PAINT, [0, 0], SHEET)]; m.tri(...i); }
    }
  }
  for (const [u0, v0, u1, v1, y, h] of PLANT) { const [x0, z0, x1, z1] = box(u0, v0, u1, v1); m.box(p([(x0 + x1) / 2, (z0 + z1) / 2], y + h / 2), [(x1 - x0) / 2, h / 2, (z1 - z0) / 2], [1, 0], KIND.PANEL, [168, 172, 175]); }
}
