// What people sit on and step off by the water and at the racecourse, drawn after the City's orthophoto of 2018: the
// floating stage of Bundek and the wooden steps round it, the rowers' four piers on Jarun and three bathing ones, and the
// stand of the Hipodrom. Places and sizes are measured in that picture; how high the rows of seats climb is not in it and
// is estimated (RISE). Built into the squares of web/furniture.js, so they cost no draw call of their own.

const OLD = [0.165, 0.147, 0.128], NEW = [0.360, 0.225, 0.115], PALE = [0.360, 0.345, 0.318], DARK = [0.075, 0.058, 0.046], CONCRETE = [0.300, 0.292, 0.276], TIN = [0.42, 0.44, 0.45], WHITE = [0.80, 0.81, 0.80];
const BOARDS = 19, STONE = 8;                                    // the shader's materials: a deck's boards, and stone
export const RISE = { bundek: 0.13, hipodrom: 0.38 };

// Decks on the water: their outline, metres, against the clock on the map; how high over the water; the way the boards run.
export const DECKS = [
  { ring: [658.1, 3096.7, 677.5, 3096.3, 679.4, 3100.6, 681.6, 3099.5, 690.4, 3115.6, 688.3, 3116.5, 690.2, 3120.7, 680.3, 3134.8, 676.4, 3133.9, 670.6, 3129.7, 665.1, 3123.6, 660.8, 3115.0, 658.6, 3106.4], up: 0.75, tone: OLD, along: [0.86, 0.51], rail: [1, 11] },
  { ring: [650.0, 3095.4, 662.2, 3098.6, 662.0, 3100.6, 650.0, 3098.1], up: 0.80, tone: OLD, along: [0.25, -0.97], bridge: true },
  { ring: [674.5, 3141.3, 677.9, 3132.1, 680.1, 3132.4, 677.2, 3142.1], up: 0.80, tone: OLD, along: [0.94, 0.34], bridge: true },
  ...[[-5041.2, 2860.8, -5004.0, 2884.0, -5007.0, 2888.9, -5044.1, 2865.5], [-5056.4, 2884.0, -5019.0, 2907.5, -5021.9, 2912.4, -5059.8, 2888.9],
    [-5072.5, 2909.2, -5034.6, 2932.0, -5037.8, 2936.8, -5075.7, 2913.6], [-5087.9, 2932.4, -5050.2, 2956.4, -5053.4, 2961.3, -5091.1, 2937.8]].map(ring => ({ ring, up: 0.30, tone: PALE, along: [-0.53, 0.85] })),
  ...[[-5233.1, 3135.4, -5207.4, 3151.4, -5208.9, 3154.0, -5234.4, 3137.5], [-5218.6, 3137.9, -5206.1, 3145.6, -5208.9, 3149.9, -5221.0, 3141.8], [-5249.0, 3156.8, -5237.9, 3163.9, -5239.4, 3165.6, -5250.3, 3158.9],
    [-5230.6, 3160.0, -5220.3, 3171.8, -5225.0, 3175.9, -5235.1, 3163.4], [-4179.0, 3823.3, -4171.2, 3818.7, -4170.0, 3820.0, -4177.7, 3825.8], [-4169.7, 3812.3, -4165.5, 3816.3, -4169.3, 3820.3, -4173.3, 3816.2]].map(ring => ({ ring, up: 0.35, tone: NEW, along: [0.72, 0.70] })),
];
// The steps round Bundek's stage: rows a metre apart on circles round one point; blocks of them by angle, degrees (0 east,
// 90 south), and by the radius they reach from and to. Between the blocks run the ways up.
export const ARENA = { x: 688.1, z: 3107.3, walk: 38.4, from: 41, to: 60,
  blocks: [[171.6, 194.5, 41, 59], [158.4, 168.4, 49, 59], [146.2, 156.0, 49, 59], [133.8, 143.6, 49, 59], [110.2, 131.0, 42, 59]], open: [132.6, 169.6, 49] };
// The Hipodrom's stand: its front corner to the west, the way its front runs, its length; ten rows from the pit in front of
// them to the walk behind them, cut in two by a stair.
export const STAND = { x: -134.2, z: 3278.8, along: [0.9896, -0.1436], long: 29.8, pit: 3, rows: 10, row: 0.8, walk: 3, blocks: [[1.6, 13.4], [15.2, 27.2]] };

// A sheet of boards or stone through a ring, level, with its edge below it.
function sheet(b, ring, y, deep, tone, what, along, triangulate) {
  const n = ring.length / 2, on = k => [ring[2 * k] * along[0] + ring[2 * k + 1] * along[1], ring[2 * k + 1] * along[0] - ring[2 * k] * along[1]];
  let area = 0;
  for (let k = 0; k < n; k++) { const q = (k + 1) % n; area += ring[2 * k] * ring[2 * q + 1] - ring[2 * q] * ring[2 * k + 1]; }
  for (let i = 0; i < n; i++) {
    const [p, q] = area > 0 ? [(i + 1) % n, i] : [i, (i + 1) % n], [ax, az, bx, bz] = [ring[2 * p], ring[2 * p + 1], ring[2 * q], ring[2 * q + 1]], l = Math.hypot(bx - ax, bz - az) || 1;
    b.quad([[ax, y - deep, az], [bx, y - deep, bz], [bx, y, bz], [ax, y, az]], [-(bz - az) / l, 0, (bx - ax) / l], tone.map(c => c * 0.7), what === BOARDS ? 0 : what, [[0, 0], [l, 0], [l, 1], [0, 1]]);
  }
  for (const t of triangulate(ring)) {
    const up = (ring[2 * t[1] + 1] - ring[2 * t[0] + 1]) * (ring[2 * t[2]] - ring[2 * t[0]]) - (ring[2 * t[1]] - ring[2 * t[0]]) * (ring[2 * t[2] + 1] - ring[2 * t[0] + 1]);
    for (const k of up > 0 ? t : [t[0], t[2], t[1]]) { b.pos.push(ring[2 * k], y, ring[2 * k + 1]); b.nor.push(0, 1, 0); b.col.push(...tone); b.what.push(what); b.uv.push(...on(k)); }
  }
}
// Posts under an edge and, where people could step off it, a rail over it.
function edge(b, [ax, az], [bx, bz], y, down, rail) {
  const l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / (rail ? 2 : 4)));
  for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m; b.bar([x, y - down, z], [x, y + (rail ? 1.05 : -0.05), z], rail ? 0.03 : 0.10, rail ? TIN : DARK, rail ? 2 : 1, 6); }
  if (rail) for (const h of [0.4, 0.72, 1.05]) b.bar([ax, y + h, az], [bx, y + h, bz], h > 1 ? 0.028 : 0.012, TIN, 2, 5);
}
function deckInto(b, { ring, up, tone, along, rail, bridge }, ground, triangulate, water) {
  const n = ring.length / 2, P = k => [ring[2 * (k % n)], ring[2 * (k % n) + 1]];
  const low = water(ring.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0) / n, ring.reduce((s, v, i) => s + (i % 2 ? v : 0), 0) / n);
  sheet(b, ring, low + up, 0.22, tone, BOARDS, along, triangulate);
  for (let k = 0; k < n; k++) edge(b, P(k), P(k + 1), low + up, up + 1.2, false);
  if (rail) for (let k = 0; k < rail[1] - 3; k++) edge(b, P(k), P(k + 1), low + up, 0, true);
  if (bridge) { edge(b, P(0), P(1), low + up, 0, true); edge(b, P(2), P(3), low + up, 0, true); }
}
// One step of an amphitheatre between two radii: its tread, its riser towards the middle, and a bench along its back.
function arc(b, { x, z }, a0, a1, r0, r1, y, rise, tone, seat) {
  const m = Math.max(1, Math.ceil((a1 - a0) / 3)), at = (a, r, h) => { const t = a * Math.PI / 180; return [x + r * Math.cos(t), h, z + r * Math.sin(t)]; };
  for (let k = 0; k < m; k++) {
    const p = a0 + (a1 - a0) * k / m, q = a0 + (a1 - a0) * (k + 1) / m, t = (p + q) / 2 * Math.PI / 180, inwards = [-Math.cos(t), 0, -Math.sin(t)], s = (q - p) * Math.PI / 180;
    const flat = (r, R, h, c, w) => b.quad([at(q, r, h), at(p, r, h), at(p, R, h), at(q, R, h)], [0, 1, 0], c, w, [[s * r * (k + 1), 0], [s * r * k, 0], [s * r * k, R - r], [s * r * (k + 1), R - r]]);
    flat(r0, r1, y, tone, BOARDS);
    b.quad([at(p, r0, y - rise), at(q, r0, y - rise), at(q, r0, y), at(p, r0, y)], inwards, tone.map(c => c * 0.6), 0);
    if (seat) { flat(r1 - 0.42, r1 - 0.04, y + 0.42, DARK, 1); b.quad([at(p, r1 - 0.42, y + 0.32), at(q, r1 - 0.42, y + 0.32), at(q, r1 - 0.42, y + 0.42), at(p, r1 - 0.42, y + 0.42)], inwards, DARK, 1); }
  }
}
function arenaInto(b, ground, cut, level) {
  const A = ARENA, water = level(672, 3115), base = water + 0.8, R = RISE.bundek, at = (a, r) => { const t = a * Math.PI / 180; return [A.x + r * Math.cos(t), A.z + r * Math.sin(t)]; };
  arc(b, A, 110.2, 194.5, A.walk, A.from, base, 1.4, OLD, false);
  arc(b, A, ...A.open.slice(0, 2), A.from, A.open[2], base + 0.02, 0.1, OLD.map(c => c * 1.12), false);
  for (const [a0, a1, r0, r1] of A.blocks) for (let r = r0; r < r1; r++) arc(b, A, a0, a1, r, r + 1, base + R * (r - A.from + 1), R * (r === r0 ? r - A.from + 1.5 : 1), OLD, true);
  // The ways up between the blocks, a plank walk over each, and the walk behind the last row with its rail.
  const ways = [[168.4, 171.6], [156.0, 158.4], [143.6, 146.2], [131.0, 133.8]];
  for (const [a0, a1] of ways) for (let r = A.from; r < 59; r++) arc(b, A, a0, a1, r, r + 1, base + R * (r - A.from + 0.5), R * 1.5, OLD, false);
  const top = base + R * 18.5;
  arc(b, A, 110.2, 194.5, 59, A.to, top, R, OLD, false);
  for (let a = 110.2; a < 194; a += 2.8) {
    const p = at(a, A.to), q = at(Math.min(194.5, a + 2.8), A.to), l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    b.quad([[q[0], water - 0.3, q[1]], [p[0], water - 0.3, p[1]], [p[0], top, p[1]], [q[0], top, q[1]]], [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], OLD.map(c => c * 0.7), 1);
    edge(b, p, q, top, 0, true);
  }
  for (const a of [110.2, 194.5]) {                              // its two ends, closed with boards under the steps
    const p = at(a, A.walk), q = at(a, A.to), t = a * Math.PI / 180, s = a < 150 ? 1 : -1;
    const c = [[p[0], water - 0.3, p[1]], [q[0], water - 0.3, q[1]], [q[0], top, q[1]], [p[0], base, p[1]]];
    b.quad(s > 0 ? c : c.reverse(), [s * Math.sin(t), 0, -s * Math.cos(t)], OLD.map(v => v * 0.7), 1);
  }
}
function standInto(b, ground) {
  const S = STAND, [ux, uz] = S.along, vx = -uz, vz = ux, at = (s, d, y) => [S.x + ux * s + vx * d, y, S.z + uz * s + vz * d], R = RISE.hipodrom;
  const g = Math.min(ground(S.x, S.z), ground(...[0, 2].map(i => at(S.long, 14, 0)[i]))), front = g + 1.3, deep = S.pit + S.rows * S.row + S.walk, top = front + S.rows * R;
  // A block between two distances along the front and two back from it: its top and the four sides that show.
  const block = (s0, s1, d0, d1, y0, y1, tone, what = STONE) => {
    const l = s1 - s0, w = d1 - d0;
    b.quad([at(s0, d1, y1), at(s1, d1, y1), at(s1, d0, y1), at(s0, d0, y1)], [0, 1, 0], tone, what, [[0, 0], [l, 0], [l, w], [0, w]]);
    b.quad([at(s1, d0, y0), at(s0, d0, y0), at(s0, d0, y1), at(s1, d0, y1)], [-vx, 0, -vz], tone, what, [[l, 0], [0, 0], [0, 1], [l, 1]]);
    b.quad([at(s0, d1, y0), at(s1, d1, y0), at(s1, d1, y1), at(s0, d1, y1)], [vx, 0, vz], tone, what, [[0, 0], [l, 0], [l, 1], [0, 1]]);
    b.quad([at(s0, d0, y0), at(s0, d1, y0), at(s0, d1, y1), at(s0, d0, y1)], [-ux, 0, -uz], tone, what, [[0, 0], [w, 0], [w, 1], [0, 1]]);
    b.quad([at(s1, d1, y0), at(s1, d0, y0), at(s1, d0, y1), at(s1, d1, y1)], [ux, 0, uz], tone, what, [[0, 0], [w, 0], [w, 1], [0, 1]]);
  };
  block(0, S.long, 0, S.pit, g - 0.4, front, CONCRETE);
  for (const [s0, s1] of S.blocks) block(s0, s1, 0, 0.18, front, front + 0.95, CONCRETE);            // the wall before the first row
  for (let k = 0; k < S.rows; k++) {
    const d = S.pit + k * S.row, y = front + (k + 1) * R;
    block(0, S.long, d, d + S.row, g - 0.4, y, CONCRETE);
    for (const [s0, s1] of S.blocks) {
      block(s0, s1, d + 0.42, d + 0.76, y + 0.38, y + 0.44, k === S.rows - 1 ? [0.24, 0.10, 0.07] : TIN, 0);
      for (let s = s0 + 0.5; s < s1; s += 2.4) block(s, s + 0.06, d + 0.5, d + 0.68, y, y + 0.38, DARK, 0);
    }
  }
  block(0, S.long, deep - S.walk, deep, g - 0.4, top, CONCRETE);
  const rail = (s0, d0, y0, s1, d1, y1) => {
    const m = Math.max(1, Math.round(Math.hypot(s1 - s0, d1 - d0) / 2));
    for (let k = 0; k <= m; k++) { const f = k / m, y = y0 + (y1 - y0) * f, s = s0 + (s1 - s0) * f, d = d0 + (d1 - d0) * f; b.bar(at(s, d, y), at(s, d, y + 1.05), 0.028, WHITE, 0, 5); }
    for (const h of [0.55, 1.05]) b.bar(at(s0, d0, y0 + h), at(s1, d1, y1 + h), 0.025, WHITE, 0, 5);
  };
  for (const s of [0.06, S.long - 0.06]) { rail(s, 0.1, front, s, S.pit, front); rail(s, S.pit, front, s, deep - S.walk, top); rail(s, deep - S.walk, top, s, deep - 0.1, top); }
  rail(0.06, deep - 0.1, top, S.long - 0.06, deep - 0.1, top);
}

// Each of them, by the point whose square builds it.
const THINGS = [...DECKS.map(d => [d.ring[0], d.ring[1], (b, ground, cut, water) => deckInto(b, d, ground, cut, water)]), [650, 3130, arenaInto], [STAND.x, STAND.z, standInto]];
export function shoresInto(b, i, j, side, ground, triangulate, water) {
  for (const [x, z, into] of THINGS) if (Math.floor(x / side) === i && Math.floor(z / side) === j) into(b, ground, triangulate, water);
}
