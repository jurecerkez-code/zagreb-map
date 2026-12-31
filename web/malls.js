// Arena Centar and Avenue Mall, built in three.js in place of the city model's flat blocks (web/venues.js draws them). Their
// plans are that model's own; the domes, the skylights, the red screens and the machines are read off the City's photograph,
// which their roofs wear; how far the screens and the towers rise over the roofs is judged by the length of their shadows.
// The fronts are typical ones.

// Triangles over a ring of [x, z], whichever way it runs (ear by ear).
export function cover(ring) {
  const area = ring.reduce((s, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return s + x * q - p * z; }, 0), left = ring.map((_, i) => i), out = [];
  if (area < 0) left.reverse();
  const turn = (a, b, c) => (ring[b][0] - ring[a][0]) * (ring[c][1] - ring[a][1]) - (ring[b][1] - ring[a][1]) * (ring[c][0] - ring[a][0]);
  while (left.length > 3) {
    const n = left.length;
    let i = left.findIndex((b, k) => { const a = left[(k + n - 1) % n], c = left[(k + 1) % n]; return turn(a, b, c) > 1e-6 && left.every(p => p === a || p === b || p === c || turn(a, b, p) < 0 || turn(b, c, p) < 0 || turn(c, a, p) < 0); });
    if (i < 0) i = left.findIndex((b, k) => Math.abs(turn(left[(k + n - 1) % n], b, left[(k + 1) % n])) <= 1e-6);
    if (i < 0) i = 0;
    out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
    left.splice(i, 1);
  }
  out.push(left);
  return out;
}

// Tools for a building of blocks: places in metres of the map, made about `at`.
export function kit(m, KIND, at) {
  const p = ([x, z], y) => [x - at.x, y, z - at.z], WHITE = [192, 192, 188];
  // Walls round a ring; each side unrolled by its length.
  function walls(ring, y0, y1, kind, tone) {
    let run = 0;
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.05) m.quad(p(a, y0), p(b, y0), p(b, y1), p(a, y1), kind, [[run, y0], [run + l, y0], [run + l, y1], [run, y1]], tone); run += l; });
  }
  function roof(ring, y, kind = KIND.PHOTO, tone = [150, 147, 140]) {
    const at0 = ring.map(q => m.vertex(p(q, y), [0, 1, 0], kind, q.map((v, k) => v - (k ? at.z : at.x)), tone));
    for (const t of cover(ring)) m.tri(...t.map(i => at0[i]));
  }
  // A ledge along the roof's edge: `rise` over it, `wide` inwards.
  function ledge(ring, y, rise, wide, tone) {
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.3) m.box(p([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y + rise / 2), [l / 2 + wide / 2, rise / 2, wide / 2], [(b[0] - a[0]) / l, (b[1] - a[1]) / l], KIND.PAINT, tone); });
  }
  // A block: glass up to `glass` metres, panels over it, the photograph on its roof.
  function block(ring, y0, y1, { tone = WHITE, glass = 0, kind = KIND.PANEL, rise = 0.9, edge = tone } = {}) {
    if (glass) walls(ring, y0, y0 + glass, KIND.GLASS);
    walls(ring, y0 + glass, y1, kind, tone);
    roof(ring, y1);
    if (rise) ledge(ring, y1, rise, 0.4, edge);
  }
  // Glass over a hall: corners a, b (one long side), c, d (the other), lifted by `up`, its ridge along the middle by `ridge`.
  function glazed(a, b, c, d, y, up = 0.9, ridge = 0.9) {
    const mid = (u, v, k = 0.5) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k], e = mid(a, d), f = mid(b, c), l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.hypot(d[0] - a[0], d[1] - a[1]) / 2;
    walls([a, b, c, d], y, y + up, KIND.PAINT, WHITE);
    m.quad(p(a, y + up), p(b, y + up), p(f, y + up + ridge), p(e, y + up + ridge), KIND.PANE, [[0, 0], [l, 0], [l, w], [0, w]]);
    m.quad(p(e, y + up + ridge), p(f, y + up + ridge), p(c, y + up), p(d, y + up), KIND.PANE, [[0, w], [l, w], [l, 2 * w], [0, 2 * w]]);
    for (const [s, t, r] of [[a, d, e], [b, c, f]]) m.quad(p(s, y + up), p(t, y + up), p(r, y + up + ridge), p(r, y + up + ridge), KIND.PAINT, null, WHITE);
  }
  // A round light: a drum and a dome of glass over it; open: how much of its middle is a plain lid.
  function dome([x, z], r, y, drum, rise, open = 0) {
    const N = 48, c = i => { const w = i / N * 2 * Math.PI; return [Math.sin(w), -Math.cos(w)]; }, on = (q, h, i) => p([x + q * c(i)[0], z + q * c(i)[1]], h);
    m.sheet(1, N, (i, j) => on(r + 0.9, j ? y : y + drum, i), KIND.PAINT, () => [0, 0], WHITE);
    m.sheet(1, N, (i, j) => on(j ? r : r + 0.9, y + drum, i), KIND.PAINT, () => [0, 0], WHITE);
    m.sheet(8, N, (i, j) => { const q = r * (1 - (1 - open) * j / 8); return on(q, y + drum + rise * (1 - (q / r) ** 2), i); }, KIND.PANE, (i, j) => [i / N * 24 * 2.3, r * (1 - open) * j / 8]);
    if (open) { const h = y + drum + rise * (1 - open * open); m.sheet(1, N, (i, j) => on(j ? 0.01 : r * open, h + (j ? 0.3 : 0.15), i), KIND.PAINT, () => [0, 0], [196, 192, 186]); }
  }
  // A machine on the roof: [x, z, half along, half across, height, turn].
  const machines = (list, y, tone = [176, 180, 182]) => { for (const [x, z, l, w, h, a = 0] of list) m.box(p([x, z], y + h / 2 + 0.3), [l, h / 2, w], [Math.cos(a), Math.sin(a)], KIND.PAINT, tone); };
  return { p, walls, roof, ledge, block, glazed, dome, machines, WHITE };
}

// ---------- Arena Centar (2010) ----------
export const CENTAR = { x: -2930, z: 4730, foot: [-2930, 4606], gids: [298400, 298401, 298402] };
const RED = [150, 38, 38], GREY = [156, 158, 160];
const WEST = [[-3065.7, 4698], [-3054.6, 4706.9], [-3050.3, 4703.4], [-3049.2, 4704.2], [-3027.2, 4687.9], [-3034.5, 4675.3], [-2994.1, 4653.1], [-2989, 4662.9], [-2974, 4660.2], [-2958.3, 4655.1], [-2955, 4703], [-2966, 4706], [-2970, 4722], [-2964.9, 4772.4], [-2967.3, 4744.6], [-3096.8, 4755.6], [-3096.4, 4754.1], [-3086, 4753.5], [-3084.1, 4734.1], [-3098.3, 4723.8], [-3070.2, 4693.8]];
const EAST = [[-2907.6, 4675.9], [-2909.7, 4651.5], [-2879.9, 4654.6], [-2876, 4653.5], [-2869.2, 4633.1], [-2824.6, 4647.7], [-2832.1, 4670.5], [-2821.2, 4677], [-2797.6, 4690.5], [-2791.6, 4698.1], [-2772.2, 4697.7], [-2769.7, 4727.5], [-2766.7, 4762.8], [-2835.9, 4768.7], [-2885, 4773], [-2889.8, 4700.7], [-2905.3, 4702]];
const HALL = [[-2960.4, 4633.6], [-2911.5, 4630.7], [-2905.3, 4702], [-2889.8, 4700.7], [-2884.2, 4765.4], [-2964.9, 4772.4], [-2970, 4722], [-2966, 4706], [-2955, 4703]];
const DECK = [[-3098.1, 4770.8], [-3099.4, 4755.8], [-2967.2, 4744.6], [-2964.9, 4772.3], [-2915.6, 4767.9], [-2884.2, 4765.5], [-2881.6, 4772.7], [-2768, 4762.9], [-2762.5, 4827.4], [-2831.4, 4833.4], [-2833.5, 4809.1], [-2848.2, 4810.6], [-2847, 4826.6], [-2887, 4830.5], [-2894.9, 4838.6], [-2895.6, 4831], [-2991.1, 4839.2], [-2993.1, 4822.9], [-3007.9, 4824.2], [-3005.8, 4848.6], [-3090.9, 4855.6], [-3097, 4783.6]];
// The red screens over the four fronts to the park: outer edge from west to east.
export const SCREENS = [[[-3098.3, 4723.8], [-3070.2, 4693.8]], [[-3034.5, 4675.3], [-2994.1, 4653.1]], [[-2960.4, 4633.6], [-2911.5, 4630.7]], [[-2869.2, 4633.1], [-2824.6, 4647.7]]];
const ROOF = 14.1, TOP = 15.8, PARK = 5.2;                             // metres over the park at its north front
export function centarMesh(m, KIND) {
  const { p, block, dome, glazed, machines, ledge } = kit(m, KIND, CENTAR), LOW = -3, off = (x, z) => [-3105 + x / 4, 4610 + z / 4];
  block(WEST, LOW, ROOF, { tone: GREY, glass: 7.5 }); block(EAST, LOW, ROOF, { tone: GREY, glass: 7.5 });
  block(HALL, LOW, TOP, { tone: GREY, glass: 7.5, rise: 0.8, edge: RED });
  ledge([[-2772.2, 4697.7], [-2769.7, 4727.5], [-2766.7, 4762.8], [-2769.7, 4727.5]], ROOF, 1.3, 0.6, RED);
  block(DECK, LOW, PARK, { tone: [166, 164, 158], rise: 1.0 });
  // Halls on the car park's deck, by their corners in the photograph (a quarter of a metre a step).
  block([off(35, 712), off(285, 692), off(290, 762), off(38, 782)], PARK, 12.6, { tone: [186, 164, 154], rise: 0.5 });
  block([off(322, 690), off(610, 662), off(612, 764), off(326, 786)], PARK, 12.6, { tone: [176, 182, 188], rise: 0.5 });
  block([off(885, 640), off(1072, 624), off(1080, 734), off(888, 748)], PARK, 12.6, { tone: [186, 164, 154], rise: 0.5 });
  block([off(670, 710), off(770, 702), off(776, 806), off(680, 814)], PARK, 25, { tone: [88, 128, 94], rise: 0.8 });
  block([off(684, 640), off(752, 634), off(758, 702), off(690, 710)], PARK, 20, { tone: [88, 128, 94], rise: 0.6 });
  block([off(450, 852), off(1010, 800), off(1014, 850), off(456, 904)], PARK - 1, 9.6, { tone: [188, 188, 184], rise: 0.6 });
  // The screens: a red slope up from the roof, a frame of steel behind the signs, hoardings on it.
  SCREENS.forEach(([a, b], k) => {
    const y = k === 2 ? TOP : ROOF, l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [f[1], -f[0]], q = (s, out, h) => p([a[0] + f[0] * s + n[0] * out, a[1] + f[1] * s + n[1] * out], h);
    m.quad(q(0, -5.5, y), q(l, -5.5, y), q(l, 0.6, y + 4.6), q(0, 0.6, y + 4.6), KIND.PAINT, null, RED);
    m.quad(q(0, 0.6, y - 5.5), q(l, 0.6, y - 5.5), q(l, 0.6, y + 4.6), q(0, 0.6, y + 4.6), KIND.PANEL, [[0, 0], [l, 0], [l, 10.1], [0, 10.1]], RED);
    for (const s of [0, l]) m.quad(q(s, 0.6, y - 5.5), q(s, 0.6, y + 4.6), q(s, -5.5, y), q(s, 0, y - 5.5), KIND.PAINT, null, RED);
    for (let s = 1.5; s < l; s += 5.8) m.box(q(s, 1.4, (y + 5.4) / 2 - 1), [0.12, (y + 5.4) / 2 + 1, 0.12], f, KIND.METAL);
    for (const h of [y - 6, y - 0.5, y + 4.4]) m.box(q(l / 2, 1.4, h), [l / 2, 0.1, 0.1], f, KIND.METAL);
  });
  // The bent arcade between the two domes, its roof a shallow vault with dark lights in it.
  const arc = (pts, lights) => {
    const at = t => { const s = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(s)), u = s - i, [P0, P1, P2, P3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]; return [0, 1].map(k => 0.5 * (2 * P1[k] + (P2[k] - P0[k]) * u + (2 * P0[k] - 5 * P1[k] + 4 * P2[k] - P3[k]) * u * u + (3 * P1[k] - P0[k] - 3 * P2[k] + P3[k]) * u ** 3)); };
    const on = (t, w, lift = 0) => { const [x, z] = at(t), [ex, ez] = at(Math.min(1, t + 0.01)), [bx, bz] = at(Math.max(0, t - 0.01)), l = Math.hypot(ex - bx, ez - bz) || 1; return p(off(x - (ez - bz) / l * w * 4, z + (ex - bx) / l * w * 4), ROOF + (Math.abs(w) > 8.4 ? 0 : 1.4 + 1.3 * (1 - (w / 8.2) ** 2)) + lift); };
    const W = [-8.5, -8.2, -5, -2.5, 0, 2.5, 5, 8.2, 8.5];
    m.sheet(W.length - 1, 24, (i, j) => on(i / 24, W[j]), KIND.PAINT, () => [0, 0], [158, 157, 152]);
    for (const t of lights) m.sheet(4, 6, (i, j) => on(t + (i / 6 - 0.5) * 0.135, -2.3 + 4.6 * j / 4, 0.14), KIND.PANE, (i, j) => [i * 2.3, 1 + j * 1.2]);
  };
  arc([[292, 468], [360, 408], [450, 356], [560, 312]], [0.13, 0.42, 0.74]);
  arc([[790, 292], [890, 306], [985, 336], [1085, 386]], [0.07, 0.34, 0.66, 0.95]);
  dome([-3039.6, 4738], 11.4, ROOF, 1.3, 3.4); dome([-2816.3, 4718.7], 12.6, ROOF, 1.3, 3.0, 0.62);
  glazed(off(665, 262), off(676, 436), off(728, 432), off(717, 258), TOP, 1.1, 1.3);
  glazed(off(934, 392), off(940, 478), off(962, 476), off(956, 390), ROOF, 0.8, 0.5); glazed(off(944, 508), off(946, 544), off(984, 542), off(982, 506), ROOF, 0.8, 0.8);
  for (const [x, z, r] of [[341, 545, 2.9], [386, 555, 2.6], [446, 570, 4]]) dome(off(x, z), r, ROOF, 0.9, 1);
  const row = (list, l, w, h, a) => list.map(([x, z]) => [...off(x, z), l, w, h, a]);
  machines(row([[572, 505], [628, 500], [778, 462], [822, 460], [588, 590], [645, 585], [784, 575], [826, 566], [688, 580], [718, 572], [708, 490]], 4.6, 1.5, 2.3, 1.49), TOP);
  machines([...row([[132, 482]], 6, 2.4, 2.4, -0.7), ...row([[160, 522]], 5, 1.8, 2.2, -0.6), ...row([[405, 232], [350, 268]], 5, 1.9, 2.2, -0.5), ...row([[335, 335], [990, 270]], 4, 3.2, 3, -0.45), ...row([[915, 470]], 8, 1.4, 1.8, 1.5), ...row([[920, 565]], 4.6, 2, 2.6, 1.5), ...row([[1270, 440]], 7, 1.6, 2.2, 1.5), ...row([[935, 225], [1000, 215], [505, 505]], 4.5, 1.7, 2.4, 0.25), ...row([[150, 645], [240, 655]], 5, 1.5, 2, 1.5)], ROOF);
  return m.out();
}

// ---------- Avenue Mall (2007) ----------
export const AVENUE = { x: 100, z: 4070, foot: [30, 4070], gids: [298359, 125810, 125811, 125812, 125813, 125814, 125815, 125816, 125817, 125818] };
const BODY = [[101.4, 4004.7], [103, 4004.7], [103.2, 4010.8], [113.3, 4010.5], [130.3, 4018.2], [133.4, 4021.4], [142.6, 4037.3], [143.1, 4054.2], [145.9, 4054.1], [147.3, 4093.7], [143, 4093.7], [143, 4100.8], [151.4, 4100.6], [152.5, 4133.8], [91.3, 4136.3], [87.9, 4133.2], [62.2, 4134], [62.2, 4137], [50.9, 4137.4], [48.3, 4053.5], [46.8, 4006.7]];
const BOW = [[101.4, 4003.5], [145.7, 4002.1], [147.3, 4053], [141.1, 4053.3], [140.5, 4036.9], [131.9, 4021.1], [128.5, 4017.9], [112.1, 4010.3], [101.5, 4010.6]];
export function avenueMesh(m, KIND) {
  const { walls, block, glazed, machines, roof, ledge } = kit(m, KIND, AVENUE), H = 18.2, LOW = -4, at = (x, z) => [15 + x * 0.1214, 3992 + z * 0.1214], ring = (...q) => q.map(c => at(...c)), PALE = [190, 190, 186];
  block(BODY, LOW, H, { tone: PALE, glass: 9.5 });
  block(BOW, LOW, 20.4, { tone: [96, 98, 100], glass: 9.5, rise: 0.7 });
  // The office tower on the corner: floors of glass between white bands.
  const tower = [[46.8, 4006.7], [80.7, 4005.5], [81.9, 4039.6], [47.8, 4040.8]], TOWER = 38.9;
  walls(tower, LOW, TOWER, KIND.GLASS); roof(tower, TOWER);
  for (let y = H - 14.5; y < TOWER; y += 3.6) ledge(tower, y, 1.1, 0.5, PALE);
  ledge(tower, TOWER - 0.4, 1.5, 0.5, PALE);
  block([[88.3, 4037.8], [113.6, 4037.1], [115.3, 4094.6], [90.2, 4095.3]], H, 22.6, { tone: [120, 122, 124], rise: 0.4 });
  block([[107.4, 4102.1], [131.1, 4101.1], [151.7, 4100.6], [152.5, 4133.8], [108.7, 4135.6]], H - 1, 19.4, { tone: PALE });
  block([[86.9, 4102.9], [107.4, 4102.1], [108.6, 4135.6], [88, 4136.4]], H - 1, 23.3, { tone: PALE, rise: 0.5 });
  block([[55.1, 4111.9], [75.5, 4111.3], [75.3, 4103.2], [86.9, 4102.9], [87.9, 4133.2], [55.8, 4134.2]], H - 1, 21.9, { tone: PALE, rise: 0.5 });
  block([[48.9, 4072.4], [66, 4071.9], [65.3, 4046.6], [74.1, 4046.4], [75.1, 4077], [49.1, 4077.7]], H - 1, 23.5, { tone: PALE, rise: 0.4 });
  block([[48.1, 4047.1], [65.3, 4046.6], [66, 4071.9], [48.9, 4072.4]], H - 1, 25.5, { tone: PALE, rise: 0.5 });
  block([[112.4, 4010.8], [128.5, 4018.2], [131.9, 4021.4], [140.4, 4037], [112.9, 4037.7]], H - 1, 19.1, { tone: PALE, rise: 0.4 });
  glazed(...ring([545, 252], [548, 388], [705, 382], [702, 250]), H, 1.0, 1.1); glazed(...ring([735, 248], [740, 366], [806, 364], [802, 246]), H, 1.0, 0.5);
  glazed(...ring([812, 378], [818, 584], [948, 580], [944, 374]), H, 1.0, 1.2); glazed(...ring([822, 646], [830, 984], [962, 980], [952, 642]), H, 1.0, 1.2);
  glazed(...ring([522, 458], [536, 906], [612, 904], [598, 456]), H, 1.0, 0.7); glazed(...ring([612, 858], [612, 906], [760, 902], [758, 854]), H, 1.1, 0.5);
  const row = (list, l, w, h, a = 0) => list.map(([x, z]) => [...at(x, z), l, w, h, a]);
  const small = (list, y) => machines(row(list, 1.7, 1.0, 1.7), y);
  small([[460, 462], [462, 495], [462, 547], [462, 580], [462, 606], [464, 636], [446, 666]], 23.5); small([[466, 742], [466, 786], [466, 826], [470, 870], [470, 890]], H);
  small([[525, 928], [568, 930], [562, 1058], [564, 1094], [566, 1122]], 21.9);
  machines([...row([[1064, 700], [1068, 800]], 5.5, 1.5, 2.2, 1.55), ...row([[1016, 480]], 4.5, 1.3, 2, 1.5), ...row([[866, 1160]], 4, 2.4, 3.2)], H);
  machines([...row([[380, 170]], 6.4, 4, 3.4), ...row([[346, 235], [376, 235]], 1.2, 2.8, 2.2), ...row([[494, 250]], 7, 1, 2.4, 1.55), ...row([[425, 262]], 2, 4.4, 2.2)], TOWER);
  machines([...row([[628, 550], [668, 550], [708, 550]], 1.6, 4.6, 2.2), ...row([[684, 397], [788, 392], [782, 492], [790, 634], [796, 735], [618, 418]], 0.9, 0.7, 1.4)], 22.6);
  return m.out();
}
