// The city's great houses of the twentieth century and after: hotels, office towers, the City Hall, the concert hall and the
// bus station, which the city's 3D model has as bare blocks. Built in three.js to the model's own plans and heights; what is
// glass, what is wall, the rows and the colours are read off the photographs of their cards (web/panel.js) and the City's
// from the air. Sides no photograph here shows are like the ones it does. web/venues.js draws them, all in one mesh.
import { palace } from './palace.js';

const SASH = [44, 42, 42], WHITE = [212, 212, 206], CLOTH = { blue: [34, 62, 138], red: [176, 34, 38], white: [222, 222, 218] };

// What these houses share, on top of palace(): walls of glass counted in floors and bays, plain windows, flat roofs.
export function modern(m, KIND, turn = 0) {
  const p = palace(m, KIND, turn);
  let along = 0, seed = 11;
  const chance = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return 20 + (seed >> 12) % 230; };
  // A curtain wall on one side: `band` is the share of every floor that is not glass, `tone` the colour of that and of the posts.
  function glazed(s, t0, t1, y0, y1, { floor = 3.4, bay = 1.5, band = 0.3, tone = [120, 122, 122], kind = KIND.OFFICE, out = 0 } = {}) {
    const n = Math.max(1, Math.round((t1 - t0) / bay)), k = Math.max(1, Math.round((y1 - y0) / floor));
    m.quad(s.on(t0, y0, out), s.on(t1, y0, out), s.on(t1, y1, out), s.on(t0, y1, out), kind, [[along, 0], [along + n, 0], [along + n, k], [along, k]], [...tone, Math.round(band * 255)]);
    along += n + 3;
  }
  const curtain = (ring, y0, y1, o) => p.sides(ring, s => { if (s.l > 0.25) glazed(s, 0, s.l, y0, y1, o); });
  // A window flat on its wall, its sash divided `a` by `b`.
  const win = (s, t0, t1, y0, y1, out = 0.04, tone = SASH, [a, b] = [2, 1]) => m.quad(s.on(t0, y0, out), s.on(t1, y0, out), s.on(t1, y1, out), s.on(t0, y1, out), KIND.WINDOW, [[0, 0], [a, 0], [a, b], [0, b]], [...tone, chance()]);
  // A flat roof with a low wall round it.
  function roofed(ring, y, tone, { high = 0.8, cap = tone, thick = 0.4, floor = [128, 126, 120], kind = KIND.PLASTER } = {}) {
    const inn = p.wider(ring, -thick);
    p.walls(ring, y, y + high, kind, tone); p.walls(ring, y + high, y + high, kind, cap, inn); p.walls(inn, y, y + high, kind, tone); p.lid(inn, y, KIND.PLASTER, floor);
  }
  // A slab: its rim, its top and what one sees of it from below.
  function slab(ring, y0, y1, tone, kind = KIND.PLASTER) { p.walls(ring, y0, y1, kind, tone); p.lid(ring, y1, kind, tone); p.lid(ring, y0, kind, tone.map(v => v * 0.8)); }
  const mast = (u, w, y0, y1, r, tones) => { const n = tones.length, h = (y1 - y0) / n; tones.forEach((t, i) => p.lathe(u, w, y0 + i * h, [[r * (1 - 0.6 * i / n), 0], [r * (1 - 0.6 * (i + 1) / n), h]], KIND.PAINT, t, 6)); };
  // A flag hanging from its pole at (u, w), a little blown to one side.
  function flag(u, w, y, stripes, { high = 2.6, long = 1.3, dir = [0, 1] } = {}) {
    const h = high / stripes.length;
    stripes.forEach((tone, i) => { const q = (a, b) => p.P(u + dir[0] * a, w + dir[1] * a, y - b - 0.22 * a); m.quad(q(0.05, h * (i + 1)), q(long, h * (i + 1)), q(long, h * i), q(0.05, h * i), KIND.PAINT, null, tone); });
  }
  return { ...p, glazed, curtain, win, roofed, slab, mast, flag };
}
const COLOURS = [CLOTH.red, CLOTH.white, CLOTH.blue];

// ---------- Hotel Westin (1975) ----------
// Seventeen rows of rooms in a slab of cream concrete, each window set half a field from the one below it.
export const WESTIN = { x: -855, z: 687, foot: [-855, 687], gids: [52656, 52657, 52658, 52728, 52729, 52730, 52659, 52660, 52662, 52663, 52664, 52665, 52661] };
export function westinMesh(m, KIND) {
  const p = modern(m, KIND, 0.4515), { rect } = p, CREAM = [204, 195, 168], SHADE = [174, 165, 142], PEBBLE = [148, 126, 112], ROOF = [138, 134, 126], RIB = [74, 52, 42];
  const FOOT = 11.2, ROWS = 17, H = 2.5, EAVE = FOOT + ROWS * H, TOP = 55.4, main = rect(-34.5, -9.5, 34.7, 7.8);
  // The low houses at its foot: walls of brown pebbles, dark ribbed glass in them, pale flat roofs.
  for (const [ring, h] of [[[[-923.9, 726.6], [-914.6, 707.5], [-874.1, 727.2], [-883.4, 746.1]], 8.6], [[[-867.1, 757.5], [-848.8, 719.9], [-828.5, 729.8], [-846.6, 767.3]], 10.1],
    [[[-910.4, 709.5], [-892.9, 673.4], [-886, 672.2], [-889.4, 679], [-887.6, 683.4], [-888.8, 689.6], [-900.7, 714.2]], 7.4], [[[-854.5, 713.9], [-849.1, 702.8], [-833.8, 708.5], [-830.1, 712], [-836.8, 725.8]], 7.8],
    [[[-900.7, 714.2], [-886.4, 684.7], [-850.6, 702.1], [-858.4, 718.2], [-850, 722.2], [-858.2, 739.1], [-875.8, 730.7], [-874.1, 727.2]], 9.4], [[[-886.3, 684.8], [-884.6, 681.4], [-848.9, 698.6], [-850.6, 702.1]], 8.1]]) {
    const own = p.local(ring, WESTIN);
    p.walls(own, -2, h, KIND.STONE, PEBBLE); p.roofed(own, h, PEBBLE, { floor: ROOF, high: 0.6 });
    p.sides(own, s => { if (s.l > 9) { p.glazed(s, 1.6, s.l - 1.6, 0.6, 3.6, { floor: 3, bay: 0.8, band: 0.06, tone: RIB, out: 0.05 }); s.strip(1.2, s.l - 1.2, 3.6, 4.1, 0.35, KIND.PLASTER, SHADE); } });
  }
  // The slab stands on a cream band, over a dark gap.
  const under = p.wider(main, -1.2);
  p.curtain(under, -1.5, 8.9, { floor: 5, bay: 2.6, band: 0.12, tone: RIB }); p.slab(p.wider(main, 0.5), 8.9, FOOT, CREAM);
  p.walls(main, FOOT, TOP, KIND.PLASTER, CREAM);
  p.each(main, (s, to) => {
    const wide = to === 'n' || to === 's';
    if (wide) {
      const N = 17, step = (s.l - 1.6) / N;
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < N; i++) {
        const y = FOOT + r * H, t = 0.8 + (i + (r % 2 ? 0.5 : 0.06)) * step; if (t + 2.9 > s.l) continue;
        p.win(s, t + 0.35, t + 2.85, y + 0.95, y + 2.2, 0.03, [78, 70, 60], [2, 1]);
        s.strip(t - 0.3, t + 0.3, y + 0.35, y + 2.45, 0.42, KIND.PLASTER, CREAM); s.strip(t + 0.3, t + 2.9, y + 0.3, y + 0.85, 0.24, KIND.PLASTER, CREAM);
      }
    } else {
      for (const t of [0.35, s.l * 0.36, s.l * 0.64, s.l - 0.35]) s.strip(t - 0.35, t + 0.35, FOOT, EAVE, 0.45, KIND.PLASTER, CREAM);
      s.pane(s.l * 0.36 + 0.4, s.l * 0.64 - 0.4, FOOT, EAVE, 0.02, KIND.PLASTER, SHADE);
      for (let r = 0; r < ROWS; r++) { const y = FOOT + r * H; for (const [c, w] of [[s.l * 0.18, 1.45], [s.l * 0.5, 0.75], [s.l * 0.82, 1.45]]) { p.win(s, c - w, c + w, y + 0.9, y + 2.15, 0.06, [78, 70, 60], [w > 1 ? 3 : 1, 1]); s.strip(c - w - 0.1, c + w + 0.1, y + 0.72, y + 0.88, 0.2, KIND.PLASTER, CREAM); } }
    }
    s.pane(0.6, s.l - 0.6, EAVE + 0.1, EAVE + 0.95, 0.06, KIND.PAINT, [52, 48, 44]); s.strip(-0.2, s.l + 0.2, EAVE + 0.95, TOP + 0.4, 0.3, KIND.PLASTER, CREAM);
  });
  p.roofed(main, TOP, CREAM, { floor: ROOF, high: 0.5 });
  // The stairs at its west end, and the hall and the machines on its roof.
  const stair = rect(-40.1, -4.1, -34.5, 4.3); p.walls(stair, -2, TOP - 1.2, KIND.PLASTER, SHADE); p.roofed(stair, TOP - 1.2, SHADE, { floor: ROOF });
  const crown = rect(-15, -7.8, 19.1, 5.8); p.curtain(crown, TOP, 58.6, { floor: 3.4, bay: 1.7, band: 0.2, tone: SHADE }); p.roofed(crown, 58.6, CREAM, { floor: ROOF });
  const core = rect(-11, -1, 7.8, 5.7); p.walls(core, 58.6, 61.4, KIND.PLASTER, SHADE); p.roofed(core, 61.4, SHADE, { floor: ROOF, high: 0.6 }); p.mast(4, 2.4, 61.4, 70, 0.14, [[150, 150, 150]]);
}

// ---------- The Vatroslav Lisinski concert hall (1973) ----------
// A box of dark glass between white bands, and over the great hall a barrel of copper, higher to one side.
export const LISINSKI = { x: 227, z: 1347, foot: [227, 1347], gids: [294630] };
export function lisinskiMesh(m, KIND) {
  const p = modern(m, KIND, -0.0327), { rect } = p, BAND = [214, 212, 204], GREY = [132, 138, 142], FRAME = [72, 76, 80], COPPER = [98, 104, 98], ROOF = [142, 138, 128];
  const box = rect(-35.9, -29.2, 34.6, 26.8), inside = p.wider(box, -2.6), TOP = 18.2;
  p.curtain(inside, -1.5, 4.2, { floor: 6, bay: 2.4, band: 0.04, tone: FRAME });
  p.each(box, s => { for (let t = 1.2; t < s.l; t += 5.2) s.strip(t - 0.22, t + 0.22, -1.5, 4.2, -0.3, KIND.PLASTER, BAND); });
  p.slab(p.wider(box, 0.35), 4.2, 5.4, BAND);
  const glass = { bay: 1.45, band: 0.05, tone: FRAME, floor: 1.9 };
  p.curtain(box, 5.4, 9.2, glass); p.band(box, 0.12, 9.2, 10.3, GREY); p.curtain(box, 10.3, 16.9, { ...glass, floor: 2.2 });
  p.slab(p.wider(box, 0.5), 16.9, TOP, BAND); p.roofed(p.wider(box, 0.5), TOP, BAND, { high: 0.5, floor: ROOF, thick: 0.6 });
  // The barrel: across it, the share of its width and the height over the roof; it runs from the south to the north.
  const U0 = -28.6, U1 = 30.0, W0 = -24.0, W1 = 21.8, bow = [[0, 0], [0, 4.2], [0.1, 7.1], [0.2, 9.2], [0.3, 10.6], [0.4, 11.4], [0.5, 11.3], [0.6, 10.3], [0.7, 8.5], [0.8, 6.0], [0.9, 3.1], [1, 0]];
  let run = 0;
  for (let i = 0; i + 1 < bow.length; i++) {
    const [[a, h], [b, k]] = [bow[i], bow[i + 1]], u = U0 + a * (U1 - U0), v = U0 + b * (U1 - U0), l = Math.hypot(v - u, k - h);
    m.quad(p.P(u, W0, TOP + h), p.P(v, W0, TOP + k), p.P(v, W1, TOP + k), p.P(u, W1, TOP + h), KIND.SHEET, [[run, W0], [run + l, W0], [run + l, W1], [run, W1]], COPPER);
    if (v > u) for (const w of [W0 + 0.02, W1 - 0.02]) m.quad(p.P(u, w, TOP), p.P(v, w, TOP), p.P(v, w, TOP + k), p.P(u, w, TOP + h), KIND.SHEET, [[0, u], [0, v], [k, v], [h, u]], COPPER.map(c => c * 0.78));
    for (const w of [W0 - 0.15, W1 - 0.25]) m.quad(p.P(u, w, TOP + h + 0.12), p.P(v, w, TOP + k + 0.12), p.P(v, w + 0.4, TOP + k + 0.12), p.P(u, w + 0.4, TOP + h + 0.12), KIND.SHEET, null, [74, 78, 74]);
    run += l;
  }
  // At the south-west corner a white balcony, and before the west front the low porch in its white frame.
  p.each(box, (s, to) => {
    if (to === 's') { const [a, b] = s.at(0)[0] < 0 ? [0.8, 11] : [s.l - 11, s.l - 0.8]; s.strip(a, b, 12.6, 13.7, 1.9, KIND.PLASTER, BAND); m.quad(s.on(a, 12.6, 0), s.on(b, 12.6, 0), s.on(b, 12.6, 1.9), s.on(a, 12.6, 1.9), KIND.PLASTER, null, GREY); p.bar(s, a, b, 14.55, 14.65, 1.85, 0.04, GREY); for (let t = a; t <= b; t += 1.7) p.bar(s, t - 0.03, t + 0.03, 13.7, 14.6, 1.85, 0.03, GREY); }
    if (to === 'w') { const mid = s.l / 2, a = mid - 13, b = mid + 13; s.strip(a, b, 3.4, 6.2, 4.4, KIND.PLASTER, BAND); m.quad(s.on(a, 3.4, 0), s.on(b, 3.4, 0), s.on(b, 3.4, 4.4), s.on(a, 3.4, 4.4), KIND.PLASTER, null, GREY); for (const t of [a, b]) p.bar(s, t - 0.35, t + 0.35, -1.5, 3.4, 4.0, 0.35, BAND); p.letters(s, 'VATROSLAV LISINSKI', mid, 4.3, 0.95, 4.46, [60, 60, 62]); }
  });
}

// ---------- The City Hall (1958) ----------
// Pale stone, long rows of windows, a flat roof on posts over the terrace, and the council's chamber before it on pillars.
export const HALL = { x: -72, z: 1324, foot: [-72, 1307], gids: [294640] };
export function hallMesh(m, KIND) {
  const p = modern(m, KIND, -0.0277), { rect } = p, STONE = [206, 196, 172], GREY = [118, 120, 122], FRAME = [206, 210, 212], ROOF = [146, 142, 134], CORD = [172, 166, 152];
  const west = rect(-62.1, -18.7, 21.5, 16.7), east = rect(21.5, -18.7, 60.7, 16.7), courts = [rect(-44.9, -6.5, -17.3, 8.8), rect(-12.3, -6.5, 19.5, 8.8)];
  const rows = [6.6, 10.6, 14.6, 18.7], row = (s, t0, t1, y) => { p.glazed(s, t0, t1, y, y + 2.2, { floor: 2.2, bay: 1.3, band: 0.07, tone: FRAME, kind: KIND.BLUE, out: 0.03 }); s.strip(t0 - 0.1, t1 + 0.1, y - 0.16, y, 0.16, KIND.PLASTER, CORD); };
  for (const [ring, top] of [[west, 22.2], [east, 25]]) {
    p.walls(p.wider(ring, -0.9), -2, 4.6, KIND.STONE, GREY); p.lid(ring, 4.6, KIND.PLASTER, CORD); p.walls(ring, 4.6, top, KIND.STONE, STONE);
    p.each(ring, (s, to) => {
      if ((ring === west && to === 'e') || (ring === east && to === 'w')) return;
      p.glazed(s, 2, s.l - 2, 0.6, 3.6, { floor: 3, bay: 1.6, band: 0.08, tone: SASH, out: -0.86 });
      for (const y of rows) row(s, to === 'e' ? 3.2 : 2.2, s.l - 2.2, y);
      if (to === 'n' || to === 's') for (let t = 2.2 + 5.2; t < s.l - 3; t += 5.2) for (const y of rows) s.pane(t - 0.2, t + 0.2, y, y + 2.2, 0.05, KIND.PLASTER, STONE);
    });
  }
  // The west part's roof goes round the two courts, whose walls are glass and stone by turns.
  for (const r of [rect(-62.1, -18.7, 21.5, -6.5), rect(-62.1, 8.8, 21.5, 16.7), rect(-62.1, -6.5, -44.9, 8.8), rect(-17.3, -6.5, -12.3, 8.8), rect(19.5, -6.5, 21.5, 8.8)]) p.lid(r, 22.2, KIND.PLASTER, ROOF);
  for (const c of courts) { p.lid(c, 0.4, KIND.PAINT, [74, 92, 50]); p.curtain(c, 0.4, 22.2, { floor: 4.05, bay: 1.3, band: 0.44, tone: CORD }); }
  p.each(west, (s, to) => { if (to !== 'e') p.bar(s, 0, s.l, 22.2, 23.0, -0.2, 0.2, STONE); });
  p.roofed(east, 25, STONE, { high: 0.5, floor: ROOF });
  // The top floor stands back under its roof.
  const attic = rect(26.5, -13.5, 56.2, 11.8), roof = rect(21.0, -20.2, 62.4, 18.2);
  p.curtain(attic, 25, 28.0, { floor: 3, bay: 1.6, band: 0.06, tone: FRAME }); p.slab(roof, 28.0, 28.6, ROOF);
  p.each(p.wider(east, -0.5), s => { for (let t = 0.3; t < s.l; t += 6.2) p.bar(s, t - 0.08, t + 0.08, 25.4, 28.0, 0, 0.08, GREY); });
  for (const [a, b, c, d] of [[-52, -18, -42, 10], [30, -6, 38, 0]]) { p.walls(rect(a, b, c, d), a < 0 ? 22.2 : 28.6, a < 0 ? 25 : 30.2, KIND.PLASTER, CORD); p.lid(rect(a, b, c, d), a < 0 ? 25 : 30.2, KIND.PLASTER, ROOF); }
  // The chamber.
  const room = rect(60.7, -8.4, 80.9, 8.8);
  p.walls(room, 4.4, 10.9, KIND.STONE, STONE); p.lid(room, 4.4, KIND.PLASTER, CORD); p.roofed(room, 10.9, STONE, { high: 0.35, floor: ROOF, cap: GREY });
  for (const u of [66, 73, 79.4]) for (const w of [-7, 7.4]) p.box(u, w, -1.5, 4.4, 0.28, 0.28, KIND.PAINT, [66, 60, 56]);
  p.curtain(rect(60.7, -4.4, 68, 4.8), 1.8, 4.4, { floor: 3, bay: 1.5, band: 0.05, tone: SASH }); p.box(71, 0.2, -1.5, 1.8, 9.6, 5.4, KIND.PLASTER, GREY);
  for (let k = 0; k < 11; k++) p.box(80.8 + k * 0.34, 0.2, -1.5, 1.65 - k * 0.16, 0.18, 5.2, KIND.PLASTER, [150, 148, 142]);
  [[CLOTH.blue], COLOURS, [CLOTH.blue]].forEach((c, i) => { const w = -3.4 + i * 3.4; p.mast(79.6, w, 11, 18.6, 0.07, [[170, 172, 174]]); p.flag(79.6, w, 18.3, c.length > 1 ? c : [...c, ...c], { high: 3.0, long: 1.2 }); });
}

// ---------- Hotel Dubrovnik (1929, the glass wing 1982) ----------
export const DUBROVNIK = { x: -45, z: 90, foot: [-54, 40], gids: [55261] };
export function dubrovnikMesh(m, KIND) {
  const p = modern(m, KIND), BROWN = [156, 136, 122], DARK = [108, 92, 82], PATTERN = [168, 158, 142], PALE = [202, 194, 178], WOOD = [220, 214, 200], ROOF = [128, 122, 114], TILE = [160, 104, 84], GLASS = [128, 134, 136];
  const old = [[-7.2, -58.4], [20.5, -52.9], [15.8, -21], [-12.2, -25.1]], BASE = 5.4, WAIST = 10.4, CORNICE = 21.0;
  p.sides(old, s => {
    const n = Math.round(s.l / 4), shops = p.bays(0.3, s.l - 0.3, n), w = (s.l - 0.6) / n;
    p.storey(s, 0, s.l, -1.5, BASE, { at: shops, tone: PATTERN, half: w / 2 - 0.55, sill: 0.15, head: 4.5, sash: [60, 72, 68], panes: [3, 3], deep: 0.35 });
    // The first floor in stone of two colours, laid in a net of diamonds, eight-sided windows in its meshes.
    p.face(s, 0, s.l, BASE, WAIST, 0.02, KIND.STONE, PATTERN); s.strip(0, s.l, BASE, BASE + 0.22, 0.2, KIND.PLASTER, PALE); s.strip(0, s.l, WAIST - 0.25, WAIST, 0.22, KIND.PLASTER, PALE);
    const mid = (BASE + WAIST) / 2, oct = (t, r, out, kind, tone, st) => { const v = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4, x = r * Math.cos(a), y = r * Math.sin(a); return m.vertex(s.on(t + x, mid + y, out), m.normal(s.on(0, 0, 0), s.on(0, 0, 1)), kind, st ? [1 + x / r, 1 + y / r] : [x, y], tone); }); for (let i = 1; i < 7; i++) m.tri(v[0], v[i], v[i + 1]); };
    for (const t of shops) {
      oct(t, 1.45, 0.06, KIND.PLASTER, PALE); oct(t, 1.16, 0.08, KIND.WINDOW, [92, 74, 62, 90 + Math.round(t * 7) % 120], true);
      for (const e of [-1, 1]) for (const k of [-1, 1]) { const a = [t + e * 1.2, mid + k * 1.05], b = [t + e * w / 2, mid + k * 2.1]; m.quad(s.on(a[0] - 0.24, a[1], 0.05), s.on(a[0] + 0.24, a[1], 0.05), s.on(b[0] + 0.24, b[1], 0.05), s.on(b[0] - 0.24, b[1], 0.05), KIND.PLASTER, null, PALE); }
      for (const k of [-1.35, 0, 1.35]) { const c = t + w / 2; if (c < s.l - 0.8) m.quad(s.on(c - 0.45, mid + k, 0.05), s.on(c, mid + k - 0.55, 0.05), s.on(c + 0.45, mid + k, 0.05), s.on(c, mid + k + 0.55, 0.05), KIND.PLASTER, null, PALE); }
    }
    // Three rows of rooms, the cornice, and two floors that stand back.
    const q = p.bays(0.9, s.l - 0.9, Math.round((s.l - 1.8) / 2.4)), H = (CORNICE - WAIST) / 3;
    for (let k = 0; k < 3; k++) p.storey(s, 0, s.l, WAIST + k * H, WAIST + (k + 1) * H, { at: q, tone: BROWN, half: 0.62, sill: WAIST + k * H + 0.95, head: WAIST + k * H + 2.75, sash: WOOD, panes: [2, 2], deep: 0.2, ledge: 0.1 });
    s.strip(-0.6, s.l + 0.6, CORNICE, CORNICE + 0.35, 0.7, KIND.PLASTER, DARK); s.strip(-1.1, s.l + 1.1, CORNICE + 0.35, CORNICE + 0.8, 1.2, KIND.PLASTER, DARK); p.under(s, -1, s.l + 1, CORNICE + 0.35, 1.2, DARK);
  });
  for (const [d, y0, y1] of [[-1.5, CORNICE + 0.8, 24.6], [-3.6, 24.6, 27.8]]) {
    const ring = p.wider(old, d); p.lid(p.wider(old, d < -2 ? -1.5 : 1.1), y0, KIND.PLASTER, d < -2 ? ROOF : DARK);
    p.sides(ring, s => { p.storey(s, 0, s.l, y0, y1, { at: p.bays(0.8, s.l - 0.8, Math.round((s.l - 1.6) / 2.4)), tone: BROWN, half: 0.55, sill: y0 + 0.75, head: y0 + 2.35, sash: WOOD, panes: [2, 2], deep: 0.18 }); s.strip(-0.3, s.l + 0.3, y1 - 0.3, y1, 0.4, KIND.PLASTER, DARK); });
  }
  const top = p.wider(old, -3.6); p.lid(p.wider(top, 0.4), 27.8, KIND.TILES, TILE);
  const high = p.wider(old, -8.2); p.curtain(high, 27.8, 31, { floor: 3.2, bay: 1.4, band: 0.25, tone: [186, 186, 182] }); p.roofed(high, 31, [186, 186, 182], { high: 0.5, floor: [176, 176, 172] });
  // The tower behind the corner, stepped at its shoulders.
  const f = [Math.cos(0.17), Math.sin(0.17)], c = [-1.6, -50.6];
  for (const [a, b, y0, y1] of [[2.9, 3.0, 27.6, 34.4], [2.3, 2.4, 34.4, 36.0], [1.5, 1.6, 36.0, 37.0]]) m.box([c[0], (y0 + y1) / 2, c[1]], [a, (y1 - y0) / 2, b], f, KIND.PLASTER, BROWN);
  for (const e of [-1, 1]) m.box([c[0] + f[1] * e * 3.02, 31.8, c[1] - f[0] * e * 3.02], [0.5, 0.95, 0.04], f, KIND.PAINT, [70, 70, 72]);
  p.mast(-5.2, -55.4, 24.6, 33, 0.07, [[190, 190, 188]]);
  p.sides(p.wider(old, -1.5), s => { if (s.faces[1] < -0.8) p.letters(s, 'HOTEL DUBROVNIK', s.l / 2 + 2, 28.6, 1.5, 0.1, [196, 160, 92]); });
  // The new wing: mirror glass, its street side in teeth.
  const teeth = [[-14.2, 21.9], [-14.5, 19.2], [-13.7, 16.7], [-14.8, 15.1], [-12.4, 13.5], [-13, 12.6], [-13.9, 12.6], [-13.7, 10.2], [-12.8, 10.3], [-12.6, 8.6], [-13.7, 8.5], [-13.5, 6.1], [-12.4, 6.2], [-12.3, 4.6], [-13.3, 4.6], [-13.1, 2.2], [-12.1, 2.3], [-11.9, 0.6], [-13, 0.5], [-12.8, -1.7], [-11.8, -1.6], [-11.6, -3.5], [-12.5, -3.6], [-12.3, -5.9], [-11.4, -5.8], [-11.3, -7.4], [-12.3, -7.5], [-12.1, -9.7], [-11.1, -9.6], [-10.9, -11.4], [-12.2, -11.5], [-11.9, -13.9], [-10.7, -13.8], [-10.6, -15.3], [-11.8, -15.5], [-11.6, -18], [-10.4, -17.9], [-9.3, -24.7]];
  const wing = [...teeth, [15.4, -21.1], [8.6, 25.3]], GL = { floor: 3.4, bay: 0.8, band: 0.14, tone: GLASS };
  p.sides(wing, s => { if (s.l < 0.3) return; if (s.faces[0] > 0.6) { p.storey(s, 0, s.l, -1.5, 27.4, { tone: [186, 184, 176] }); for (let k = 0; k < 7; k++) for (const t of p.bays(1, s.l - 1, 11)) p.win(s, t - 0.7, t + 0.7, 5 + k * 3.3, 6.6 + k * 3.3); } else { p.glazed(s, 0, s.l, -1.5, 3.9, { floor: 5.4, bay: 1.2, band: 0.05, tone: SASH }); p.glazed(s, 0, s.l, 3.9, 27.4, GL); } });
  p.roofed(wing, 27.4, GLASS, { high: 0.5, thick: 0.15, floor: ROOF });
  const crown = [[-4.3, -13.5], [5.2, -12.1], [1.2, 14.9], [-8.3, 13.5]]; p.curtain(crown, 27.4, 31, { ...GL, bay: 1.2 }); p.roofed(crown, 31, GLASS, { floor: ROOF, high: 0.5 });
}

// ---------- Vjesnik (1972) ----------
export const VJESNIK = { x: -1375.5, z: 2143, foot: [-1375, 2143], gids: [295896, 295898] };
export function vjesnikMesh(m, KIND) {
  const p = modern(m, KIND, 0.069), { rect } = p, IRON = [56, 44, 40], CONCRETE = [166, 158, 146], ROOF = [124, 122, 116];
  const tower = rect(-7.15, -18.3, 7.15, 18.3), base = p.local([[-1390.3, 2157.8], [-1381.6, 2163.2], [-1366, 2164], [-1363.4, 2123], [-1381.5, 2122], [-1408.9, 2123.9], [-1411.2, 2155.7]], VJESNIK);
  p.curtain(p.wider(base, -2), -1.5, 3.9, { floor: 5.4, bay: 2.2, band: 0.2, tone: CONCRETE }); p.slab(p.wider(base, 0.7), 3.9, 4.9, CONCRETE); p.curtain(p.wider(base, -0.8), 4.9, 7.8, { floor: 3, bay: 1.8, band: 0.05, tone: SASH });
  p.sides(p.wider(base, 0.4), s => p.bar(s, 0, s.l, 5.7, 5.8, 0, 0.03, SASH)); p.slab(p.wider(base, 0.9), 7.8, 8.8, CONCRETE); p.roofed(p.wider(base, 0.9), 8.8, CONCRETE, { high: 0.25, floor: ROOF });
  p.walls(p.wider(tower, -1.8), 8.8, 12.6, KIND.CONCRETE, CONCRETE); p.lid(tower, 12.6, KIND.PAINT, IRON);
  // Sixteen floors, brown glass and dark panels by turns, thin pale posts before them.
  p.curtain(tower, 12.6, 60.4, { floor: 48 / 16, bay: 1.1, band: 0.5, tone: IRON, kind: KIND.BRONZE }); p.walls(tower, 60.4, 61.9, KIND.PAINT, IRON);
  p.sides(tower, s => { const n = Math.round(s.l / 1.1); for (let i = 0; i <= n; i++) s.strip(i * s.l / n - 0.045, i * s.l / n + 0.045, 12.6, 61.9, 0.14, KIND.PAINT, [128, 122, 116]); });
  p.roofed(tower, 61.6, IRON, { floor: ROOF, high: 0.3 }); p.box(0, 3, 61.6, 64.2, 4, 8, KIND.PLASTER, CONCRETE);
  // The paper's name over both ends, red on white.
  p.each(tower, (s, to) => { if (to !== 'n' && to !== 's') return; const q = s.l / 2; for (const t of [q - 4, q, q + 4]) p.bar(s, t - 0.06, t + 0.06, 61.9, 63, -0.6, 0.06, SASH); p.bar(s, q - 4.9, q + 4.9, 62.8, 65.1, -0.5, 0.18, [226, 226, 222], KIND.PAINT); p.letters(s, 'VJESNIK', q, 63.2, 1.45, -0.3, [186, 30, 40], { weight: 0.95 }); });
}

// ---------- Zagrepčanka (1976) ----------
// Three slabs side by side, a little bowed: white posts from foot to top along their sides, blank white ends.
export const ZAGREPCANKA = { x: -1160, z: 1630, foot: [-1158, 1630], gids: [295074, 295075, 295076] };
export function zagrepcankaMesh(m, KIND) {
  const p = modern(m, KIND), MARBLE = [212, 212, 208], PANEL = [150, 154, 156], ROOF = [138, 136, 130];
  const slabs = [[91, [[-4.4, -28], [4.9, -28.6], [6.4, -9], [7.6, 9], [9.3, 29.4], [-0.4, 30.1], [-2.3, 12], [-3.4, -6]]], [66.9, [[7.2, -11.2], [9.4, -11.3], [11.5, -18.2], [14.4, -24.7], [22.1, -20.9], [18.3, -11.7], [16, -2], [15.4, 5.6], [15.9, 20], [17.2, 33.8], [11, 34.2], [9, 29.3]]],
    [73.3, [[-17.7, 22.2], [-14.2, 14.4], [-12.9, 10.4], [-10.9, -2.4], [-11, -9.8], [-12.7, -32.4], [-6.5, -32.8], [-4.3, -27], [-3.4, -6], [-2.3, 12.4], [-4.7, 12.8], [-8.4, 23], [-10, 26.1]]]];
  for (const [top, ring] of slabs) {
    p.sides(ring, s => {
      const long = Math.abs(s.faces[0]) > 0.8 && !(s.l < 5 && Math.abs(s.faces[0]) < 0.95);
      if (!long) { p.face(s, 0, s.l, -2, top, 0, KIND.STONE, MARBLE); return; }
      p.glazed(s, 0, s.l, 4.4, top - 1.2, { floor: 3.25, bay: 1.22, band: 0.36, tone: PANEL }); p.glazed(s, 0, s.l, -2, 4.4, { floor: 6.4, bay: 2.4, band: 0.05, tone: SASH, out: -0.4 }); p.face(s, 0, s.l, top - 1.2, top, 0.05, KIND.PLASTER, MARBLE);
      const n = Math.max(1, Math.round(s.l / 2.45)); for (let i = 0; i <= n; i++) s.strip(i * s.l / n - 0.24, i * s.l / n + 0.24, -2, top + 0.2, 0.62, KIND.PLASTER, MARBLE);
    });
    p.roofed(ring, top - 0.4, MARBLE, { high: 0.7, floor: ROOF });
  }
  for (const [u, w, y, a, b, h] of [[1.2, -14, 90.6, 1.8, 6, 2.4], [2.8, 12, 90.6, 1.8, 7, 2.2], [12.6, 8, 66.5, 1.4, 6, 2], [-8, -8, 72.9, 1.6, 7, 2.2]]) p.box(u, w, y, y + h, a, b, KIND.PLASTER, PANEL);
  p.mast(1.5, -10, 93, 104, 0.2, [[190, 60, 50], [220, 220, 216], [190, 60, 50]]);
}

// ---------- Cibona (1987) ----------
// Mirror glass in a brown net round a drum of three heights, cut in two by a brown shaft that stands over it all.
export const CIBONA = { x: -1074.3, z: 1100, foot: [-1074, 1100], gids: [283420, 283421] };
export function cibonaMesh(m, KIND) {
  const p = modern(m, KIND, 0.4516), { rect } = p, NET = [90, 68, 60], SHAFT = [104, 72, 64], ROOF = [124, 120, 114];
  // Half a drum, from the shaft's side round to it again.
  function half(cu, cw, r, y0, y1, side) {
    const N = 28, edge = side * 1.75 - cw, a0 = Math.asin(Math.abs(edge) / r) * (edge * side > 0 ? 1 : -1), at = (i, y, q = r) => { const a = a0 + (Math.PI - 2 * a0) * i / N; return p.P(cu + q * Math.cos(a), cw + side * q * Math.sin(a), y); }, l = r * (Math.PI - 2 * a0);
    m.sheet(1, N, (i, j) => at(i, j ? y1 : y0), KIND.OFFICE, (i, j) => [Math.round(l / 1.45) * i / N, j ? Math.round((y1 - y0) / 1.72) : 0], [...NET, 20]);
    m.sheet(1, N, (i, j) => at(i, y1, j ? 0.5 : r), KIND.PLASTER, () => [0, 0], ROOF);
    m.sheet(1, N, (i, j) => at(i, y1 + (j ? 0.7 : 0)), KIND.PAINT, () => [0, 0], NET);
  }
  half(1.3, 0.8, 12.1, 4.2, 79.7, 1); half(-0.9, 0.2, 10.6, 4.2, 73.4, -1); half(0, 0, 9.2, 73.4, 78.6, -1); half(0, 0, 7.9, 78, 85.4, -1); half(0, 0, 7.9, 79.7, 85.4, 1);
  const shaft = rect(-11.4, -1.75, 11.3, 1.8); p.walls(shaft, -1.5, 86.6, KIND.PLASTER, SHAFT); p.lid(shaft, 86.6, KIND.PLASTER, SHAFT);
  p.each(shaft, (s, to) => { if (to === 'e' || to === 'w') for (let y = 6; y < 84; y += 3.44) s.pane(s.l / 2 - 0.45, s.l / 2 + 0.45, y, y + 1.7, 0.04, KIND.GLASS); });
  p.box(-7.6, 0, 86.6, 88.4, 2.6, 1.5, KIND.PLASTER, SHAFT);
  // The foot: dark glass standing back, the first floor's rim over it; and the aerial on the shaft.
  const round = r => Array.from({ length: 28 }, (_, i) => [0.4 + r * Math.cos(i / 14 * Math.PI), 0.4 + r * Math.sin(i / 14 * Math.PI)]);
  p.curtain(round(10.6), -1.5, 4.2, { floor: 6, bay: 1.6, band: 0.05, tone: NET }); p.lid(round(11.6), 4.2, KIND.PAINT, NET);
  p.lathe(-7.6, 0, 88.4, [[0.9, 0], [0.9, 1.4], [1.4, 1.5], [1.4, 2.0], [0.4, 2.2]], KIND.PAINT, [190, 44, 40], 10); p.mast(-7.6, 0, 90.6, 100, 0.18, [[200, 60, 52], [220, 220, 216], [200, 60, 52]]);
}

// ---------- Eurotower (2006) ----------
export const EUROTOWER = { x: -570, z: 1580, foot: [-570, 1622], gids: [295372] };
export function eurotowerMesh(m, KIND) {
  const p = modern(m, KIND), STEEL = [122, 128, 132], DARK = [54, 58, 62], ROOF = [120, 118, 114], G = { floor: 3.75, bay: 1.35, band: 0.13, tone: STEEL };
  const tower = [[-14.9, 25.2], [12.4, 23.7], [14.3, 59.4], [-13, 61]], block = [[-19.6, -64.7], [7.7, -66.1], [10.6, -14.5], [-16.9, -13.1]];
  for (const [ring, waist, top, notch] of [[tower, 34, 92.6, [78, 81.8]], [block, 13, 46.4, [36, 39.8]]]) {
    // The lower floors stand back from the upper ones; the top one is an open cage of steel.
    p.curtain(p.wider(ring, -1.3), -1.5, waist, G); p.slab(ring, waist, waist + 0.5, DARK); p.curtain(ring, waist + 0.5, top, G);
    p.sides(ring, s => {
      s.pane(s.l * 0.2, s.l * 0.62, notch[0], notch[1], 0.05, KIND.PAINT, DARK); p.glazed(s, s.l * 0.2, s.l * 0.62, notch[0] + 0.4, notch[1] - 0.6, { ...G, tone: DARK, out: 0.07 }); s.strip(s.l * 0.2 - 0.3, s.l * 0.62 + 0.3, notch[1], notch[1] + 0.45, 0.25, KIND.PAINT, DARK);
      for (let y = waist + 0.5; y < top; y += 3.75) s.strip(0, s.l, y - 0.06, y + 0.06, 0.16, KIND.PAINT, STEEL);
      for (let t = 0; t <= s.l + 0.1; t += s.l / 9) p.bar(s, t - 0.1, t + 0.1, top, top + 4.6, -0.12, 0.1, STEEL, KIND.PAINT);
      for (const y of [top + 1.5, top + 3.0, top + 4.6]) p.bar(s, 0, s.l, y - 0.1, y + 0.1, -0.12, 0.1, STEEL, KIND.PAINT);
    });
    p.lid(ring, top, KIND.PLASTER, ROOF); const inn = p.wider(ring, -4.5); p.curtain(inn, top, top + 4.4, { ...G, tone: DARK, band: 0.4 }); p.lid(inn, top + 4.4, KIND.PLASTER, ROOF);
  }
  const low = [[-14.3, 25.1], [-16.5, -13.1], [1, -14], [2.7, 10.4], [-4.9, 10.8], [-4.5, 16.5], [12.1, 15.7], [12.4, 23.7]]; p.curtain(low, -1.5, 12.4, { ...G, floor: 4 }); p.roofed(low, 12.4, STEEL, { floor: ROOF, high: 0.7, thick: 0.25 });
  p.mast(-3, 40, 97, 113, 0.42, [CLOTH.red, CLOTH.white, CLOTH.red, CLOTH.white, CLOTH.red]); for (const e of [-1, 1]) p.lathe(-3 + e * 1.4, 40, 97, [[0.05, 0], [0.9, 0.5], [0.95, 0.6]], KIND.PAINT, WHITE, 10);
}

// ---------- HOTO (2004) ----------
export const HOTO = { x: -1076, z: 1250, foot: [-1068, 1248], gids: [283424] };
export function hotoMesh(m, KIND) {
  const p = modern(m, KIND), GREEN = [66, 88, 84], STONE = [176, 172, 162], ROOF = [146, 144, 138], G = { floor: 3.55, bay: 1.45, band: 0.4, tone: GREEN, kind: KIND.BLUE };
  const front = [[9.8, -23.8], [10.8, -24.9], [11.9, -25.7], [13.5, -26.4], [15.3, -26.8], [16.9, -26.8], [18.5, -26.4], [20, -25.8], [21.3, -24.9], [22.3, -23.8], [23.3, -22.2], [24, -20], [24.1, -18.9], [24, -17.8], [22.2, -13.2]];
  const parts = [[53.2, [[4, -12.4], ...front, [15, 1.4], [12.5, 0.1], [13.8, -2.6], [2.2, -8.4]]], [68.1, [[-6.9, -0.4], [-1.9, -10.4], [13.8, -2.6], [5.5, 14], [-6.2, 8.3], [-2.9, 1.5]]], [60.7, [[-13, 21.7], [-6.2, 8.3], [5.5, 14], [9.1, 6.9], [11.6, 8.1], [1.3, 28.9]]],
    [47.7, [[-26.4, 5.3], [-20.3, -2.5], [-16.4, -6.5], [-9.8, -11.8], [-2.5, -16.1], [-16.2, 11.4]]], [46, [[-31.1, 12.6], [-26.3, 5.1], [-16.2, 11.4], [-19.9, 18.6]]], [42.4, [[-13, 5], [-4.6, -11.9], [-1.9, -10.4], [-6.9, -0.4], [-2.9, 1.5], [-6.2, 8.3]]], [24.2, [[-15.5, 26.8], [-13, 21.7], [-1.3, 27.6], [-3.9, 32.7]]]];
  for (const [top, ring] of parts) { p.walls(ring, -2, 8.6, KIND.STONE, STONE); p.sides(ring, s => { if (s.l > 0.6) { p.glazed(s, 0.2, s.l - 0.2, 1, 7, { floor: 6, bay: 1.5, band: 0.08, tone: SASH, out: 0.03 }); } }); p.curtain(ring, 8.6, top, G); p.roofed(ring, top, GREEN, { floor: ROOF, thick: 0.25 }); }
  // The glass stairs that climb over the roofs, and the clear screen round the front's terrace.
  const stair = [[-7.9, 5.1], [-5.3, 0.3], [-1.7, 1.9], [-4.3, 7.1]]; p.walls(stair, 40, 72.5, KIND.PANE); p.lid(stair, 72.5, KIND.PANE);
  const rim = [[4, -12.4], ...front]; for (let i = 0; i + 1 < rim.length; i++) { const s = p.side(rim[i + 1], rim[i]); p.glazed(s, 0, s.l, 54, 55.8, { floor: 1.8, bay: 1.45, band: 0.05, tone: [150, 164, 164], kind: KIND.BLUE, out: -0.1 }); }
}

// ---------- The Ministry's cube, Prisavlje 14, "Kockica" (1968) ----------
export const KOCKICA = { x: -634.5, z: 2486, foot: [-668, 2495], gids: [297110] };
export function kockicaMesh(m, KIND) {
  const p = modern(m, KIND, -0.0637), { rect } = p, CREAM = [194, 187, 168], SLOT = [92, 80, 62], FRAME = [38, 46, 66], ROOF = [184, 176, 156];
  const own = ring => ring.map(([x, z]) => { const c = Math.cos(-0.0637), s = Math.sin(-0.0637); return [x * c + z * s, -x * s + z * c]; });
  const south = own([[-87.4, -8.3], [-33.7, -11.3], [-20.5, -12.1], [20.5, -14.4], [22.5, 14.5], [-14, 16.7], [-85.7, 21.5]]), link = own([[-34.5, -25.4], [-21.3, -26.2], [-20.5, -12.1], [-33.7, -11.3]]), north = own([[-70.5, -26.4], [-71.7, -47.2], [-55, -48.1], [-55.2, -52.8], [-3.9, -55.7], [-2.3, -28.7], [-21.3, -26.2], [-34.5, -25.4], [-57.7, -24.1]]);
  // A low house of glass between a foot and a roof of pale concrete.
  for (const [ring, sill, head, top] of [[south, 3.6, 10.4, 12.6], [link, 3.2, 7, 8.8], [north, 1.6, 6.8, 8.8]]) {
    p.walls(p.wider(ring, -0.8), -2, sill, KIND.CONCRETE, CREAM); p.curtain(p.wider(ring, -2), sill, head, { floor: 3.4, bay: 2.1, band: 0.05, tone: FRAME }); p.lid(p.wider(ring, -0.8), sill, KIND.PLASTER, CREAM);
    p.slab(ring, head, top, CREAM); p.roofed(ring, top, CREAM, { floor: ROOF, high: 0.4 });
  }
  const cube = rect(-14.9, -14.9, 14.9, 14.9);
  p.curtain(p.wider(cube, -2.2), 12.6, 15, { floor: 2.4, bay: 2, band: 0.05, tone: FRAME }); p.slab(cube, 15, 16.4, CREAM);
  p.each(cube, (s, to) => {
    s.pane(0, s.l, 45.2, 46.6, 0, KIND.PLASTER, CREAM);
    if (to === 'n' || to === 's') { p.glazed(s, 0.5, s.l - 0.5, 16.4, 45.2, { floor: 2.88, bay: 1.2, band: 0.16, tone: FRAME, kind: KIND.BLUE, out: -0.35 }); for (const [a, b] of [[0, 0.5], [s.l - 0.5, s.l]]) s.pane(a, b, 16.4, 45.2, 0, KIND.PLASTER, CREAM); for (const y of [16.4, 45.2]) m.quad(s.on(0.5, y, 0), s.on(s.l - 0.5, y, 0), s.on(s.l - 0.5, y, -0.35), s.on(0.5, y, -0.35), KIND.PLASTER, null, CREAM); return; }
    p.face(s, 0, s.l, 16.4, 45.2, 0, KIND.PLASTER, CREAM); for (let t = 1.5; t < s.l - 1; t += 1.52) { s.strip(t - 0.62, t - 0.12, 16.4, 45.2, 0.22, KIND.PLASTER, CREAM); s.pane(t + 0.02, t + 0.3, 17.2, 44.6, 0.02, KIND.PAINT, SLOT); }
  });
  p.roofed(cube, 46.2, CREAM, { floor: ROOF, high: 0.4 }); const top = rect(-7.6, -7.6, 7.6, 7.6); p.walls(top, 46.2, 49.3, KIND.PLASTER, CREAM); p.lid(top, 49.3, KIND.PLASTER, ROOF); p.mast(0, 0, 49.3, 60, 0.13, [[90, 90, 92]]);
  // The entrance: a flat roof on four posts, and the stairs under it.
  p.slab(rect(-34, 17.6, -20, 27.6), 6.9, 8.6, CREAM); for (const u of [-31, -23]) for (const w of [20, 25.6]) p.box(u, w, -1.5, 6.9, 0.22, 0.22, KIND.PAINT, FRAME);
  p.box(-27, 21, -1.5, 3.4, 5, 3.4, KIND.CONCRETE, CREAM); for (let k = 0; k < 12; k++) p.box(-27, 24.6 + k * 0.36, -1.5, 3.12 - k * 0.27, 4, 0.19, KIND.PLASTER, CREAM); for (const e of [-1, 1]) p.box(-27 + e * 4.4, 25.6, -1.5, 3.9, 0.3, 3.2, KIND.PLASTER, CREAM);
}

// ---------- Ibler's skyscraper on Trg hrvatskih velikana's edge, Martićeva 9 (1958) ----------
export const IBLER = { x: 615, z: 78, foot: [622, 78], gids: [53759] };
export function iblerMesh(m, KIND) {
  const p = modern(m, KIND), STONE = [202, 192, 168], WOOD = [100, 72, 58], PLANK = [76, 54, 44], BLIND = [128, 86, 82], ROOF = [128, 124, 116], FOOT = 11.3, N = 9, H = (39.5 - FOOT) / N;
  const tower = [[-1.7, -15.6], [14, -16.2], [15.7, 17.1], [0.1, 17.9]], base = [[-15.8, -10.5], [-1.4, -11.4], [0, 14.2], [-14.4, 14.8]];
  for (const ring of [base, p.wider(tower, 0.6)]) {
    p.curtain(p.wider(ring, -1.8), -1.5, 4.8, { floor: 6, bay: 1.7, band: 0.06, tone: SASH }); p.slab(ring, 4.8, 5.4, STONE); p.curtain(p.wider(ring, -1.5), 5.4, 10.3, { floor: 5, bay: 1.7, band: 0.06, tone: SASH }); p.slab(ring, 10.3, FOOT, STONE);
    p.sides(ring, s => { p.glazed(s, 0, s.l, 5.5, 6.5, { floor: 1, bay: 1.6, band: 0.1, tone: [150, 160, 160], out: -0.1 }); for (let t = 1.4; t < s.l; t += 5.4) p.bar(s, t - 0.2, t + 0.2, -1.5, 10.3, -0.9, 0.2, STONE); });
  }
  p.lid(base, FOOT + 0.02, KIND.PLASTER, ROOF);
  let k = 5; const pick = () => (k = (k * 73 + 41) % 101) / 101;
  p.sides(tower, s => {
    if (s.l > 20) {
      // A frame of pale stone, ten by nine; in each field a parapet of planks, a window, its red blind down or half up.
      const n = 10, w = s.l / n; p.face(s, 0, s.l, FOOT, 39.5, -0.6, KIND.PLASTER, [70, 60, 54]);
      for (let i = 0; i <= n; i++) p.bar(s, Math.max(0, i * w - 0.24), Math.min(s.l, i * w + 0.24), FOOT, 39.5, -0.3, 0.3, STONE);
      for (let r = 0; r <= N; r++) p.bar(s, 0, s.l, FOOT + r * H - 0.18, FOOT + r * H + 0.18, -0.31, 0.3, STONE);
      for (let i = 0; i < n; i++) for (let r = 0; r < N; r++) {
        const a = i * w + 0.24, b = (i + 1) * w - 0.24, y = FOOT + r * H + 0.18, h = H - 0.36, how = pick();
        if (i === 5) { s.pane(a, b, y, y + h, -0.1, KIND.PLASTER, PLANK); for (let q = 0; q < 5; q++) { const c = a + 0.3 + (q % 2) * (b - a) * 0.45; s.strip(c, c + 1.0, y + 0.15 + q * 0.5, y + 0.52 + q * 0.5, 0.16, KIND.PLASTER, WOOD); } continue; }
        s.pane(a, b, y, y + 0.95, -0.12, KIND.PLASTER, WOOD); p.win(s, a, b, y + 0.95, y + h, -0.42, WHITE, [3, 1]);
        if (how > 0.25) s.pane(a, how > 0.6 ? b : (a + b) / 2, y + (how > 0.8 ? 1.7 : 0.95), y + h, -0.3, KIND.PLASTER, how > 0.45 ? BLIND : [150, 112, 104]);
      }
    } else {
      // The ends: a balcony on every floor from wall to wall, dark rooms behind it.
      p.face(s, 0, s.l, FOOT, 39.5, -1.6, KIND.PLASTER, [66, 62, 60]); for (const [a, b] of [[0, 0.7], [s.l - 0.35, s.l]]) p.bar(s, a, b, FOOT, 39.5, -0.8, 0.8, STONE);
      for (let r = 0; r < N; r++) { const y = FOOT + r * H; m.quad(s.on(0, y, -1.6), s.on(s.l, y, -1.6), s.on(s.l, y, 0.2), s.on(0, y, 0.2), KIND.PLASTER, null, STONE); s.strip(0, s.l, y - 0.1, y + 0.22, 0.2, KIND.PLASTER, STONE); p.bar(s, 0.7, s.l - 0.35, y + 0.35, y + 1.05, 0.05, 0.04, PLANK); for (const c of p.bays(0.8, s.l - 0.4, 4)) { p.win(s, c - 1.5, c + 1.5, y + 0.3, y + 2.6, -1.55, SASH, [3, 1]); p.bar(s, c + 1.75, c + 1.85, y + 0.2, y + H, -0.7, 0.06, PLANK); } }
    }
  });
  p.roofed(tower, 39.5, STONE, { floor: ROOF, high: 0.9 }); p.box(6.9, 0.8, 39.5, 42, 4, 6.8, KIND.PLASTER, STONE);
}

// ---------- The bus station (1987) ----------
export const STATION = { x: 1240, z: 1045, foot: [1240, 1045], gids: [290702, 290703, 290704, 290705, 290706, 290707, 290708, 290709, 290710, 290713, 290715, 290716, 290717, 290718] };
export function stationMesh(m, KIND) {
  const p = modern(m, KIND), WALL = [214, 222, 218], BLUE = [40, 84, 156], CONCRETE = [150, 142, 134], ROOF = [172, 170, 164], PRISM = [178, 194, 208], YELLOW = [222, 178, 40];
  const plain = [[23.6, [[2.6, 21], [8.4, 20.7], [14.8, 37.1], [3.4, 37.7], [5.7, 29.1]]], [23.4, [[-6.5, -42.5], [5.3, -43.2], [0.6, -26.1], [-0.2, -26.7]]], [19.3, [[-19.3, -41.9], [-6.5, -42.5], [-0.2, -26.7], [-4.7, -26.4], [-2.3, 21.5], [2.6, 21], [5.7, 29.1], [2.8, 39.5], [-15.2, 34.9]]],
    [17.7, [[-1, 53.9], [3.4, 37.7], [14.5, 37.1], [14.1, 38.5], [23.8, 41.2], [20.7, 52.7]]], [12.1, [[-4.7, -26.4], [-0.2, -26.7], [0.1, -26.1], [-4, -12.1]]], [11.4, [[14.1, 38.5], [14.5, 37.1], [24.7, 36.5], [23.3, 41]]]];
  for (const [top, ring] of plain) {
    p.sides(ring, s => {
      if (s.l < 1.4) { p.face(s, 0, s.l, -1.5, top, 0, KIND.PLASTER, WALL); return; }
      p.face(s, 0, s.l, -1.5, top, 0, KIND.PLASTER, WALL); const n = Math.max(1, Math.round(s.l / 6));
      for (let y = 4.6; y + 2.6 < top; y += 3.9) for (const t of p.bays(0.4, s.l - 0.4, n)) { s.pane(t - 1.1, t + 1.1, y - 0.12, y + 1.72, 0.03, KIND.PAINT, BLUE); p.win(s, t - 0.95, t + 0.95, y, y + 1.6, 0.06, BLUE, [2, 1]); }
      if (s.l > 5) p.glazed(s, 0.8, s.l - 0.8, 0.3, 3.4, { floor: 3, bay: 2, band: 0.06, tone: BLUE, out: 0.04 });
    });
    p.roofed(ring, top, WALL, { cap: BLUE, floor: ROOF, high: 0.6 });
  }
  // The hall behind the street: concrete posts and a beam, dark glass, and over the shops a row of pyramids of glass.
  const hall = [[-4, -12.1], [0.1, -26.1], [5.1, -42.4], [36, 35.8], [14.8, 37.1], [8.4, 20.7], [-2.3, 21.5], [-3.1, 5.8]];
  p.sides(hall, s => {
    if (s.l < 60) { p.face(s, 0, s.l, -1.5, 13.3, 0, KIND.PLASTER, WALL); return; }
    p.glazed(s, 0, s.l, -1.5, 11.4, { floor: 4.3, bay: 2, band: 0.08, tone: SASH, out: -2.4 }); s.strip(0, s.l, 11.4, 13.3, 0.2, KIND.CONCRETE, CONCRETE); m.quad(s.on(0, 11.4, -2.4), s.on(s.l, 11.4, -2.4), s.on(s.l, 11.4, 0.2), s.on(0, 11.4, 0.2), KIND.CONCRETE, null, CONCRETE);
    const n = 11, w = s.l / n; for (let i = 0; i <= n; i++) p.bar(s, Math.max(0, i * w - 0.4), Math.min(s.l, i * w + 0.4), -1.5, 11.4, -0.5, 0.45, CONCRETE, KIND.CONCRETE);
    for (let i = 0; i < n; i++) if (i !== 1 && i !== 2) { const a = i * w + 0.5, b = (i + 1) * w - 0.5, c = (a + b) / 2, tip = s.on(c, 6.4, 1.8), q = [s.on(a, 4.4, -0.2), s.on(b, 4.4, -0.2), s.on(b, 11.2, -0.2), s.on(a, 11.2, -0.2)]; q.forEach((v, j) => m.quad(v, q[(j + 1) % 4], tip, tip, j === 3 ? KIND.PANE : KIND.PANEL, [[0, 0], [w, 0], [w / 2, 4], [w / 2, 4]], PRISM)); }
    s.strip(0, s.l, 3.6, 4.3, 0.9, KIND.PLASTER, WALL); p.letters(s, 'AUTOBUSNI KOLODVOR', s.l * 0.45, 4.45, 1.0, 1.0, YELLOW, { weight: 1 });
  });
  p.roofed(hall, 13.3, CONCRETE, { floor: ROOF, cap: BLUE, high: 0.4 });
  for (let i = 0; i < 5; i++) { const w = -20 + i * 11, u = 4.6 + i * 3.4, r = 3.1, q = [[u - r, w - r], [u + r, w - r], [u + r, w + r], [u - r, w + r]]; q.forEach((a, j) => { const b = q[(j + 1) % 4]; m.quad(p.P(...a, 13.4), p.P(...b, 13.4), p.P(u, w, 16.6), p.P(u, w, 16.6), KIND.PANE, [[0, 0], [2 * r, 0], [r, 4], [r, 4]]); }); }
  // The house with the clock in its gable, at the street.
  const house = [[20.7, 52.7], [23.8, 41.2], [23.3, 41], [24.7, 36.5], [28.8, 36], [35.6, 50.8], [31.4, 52]], EAVE = 9.6;
  p.sides(house, s => {
    if (s.faces[0] < 0.6 || s.l < 10) { p.face(s, 0, s.l, -1.5, EAVE, 0, KIND.PLASTER, WALL); return; }
    const c = s.l / 2, peak = 13.8; p.face(s, 0, s.l, -1.5, EAVE, 0, KIND.PLASTER, WALL); m.quad(s.on(0, EAVE), s.on(s.l, EAVE), s.on(c, peak), s.on(c, peak), KIND.PLASTER, [[0, 0], [s.l, 0], [c, 4], [c, 4]], WALL);
    for (const e of [-1, 1]) { const a = c + e * c, v = [s.on(a, EAVE - 0.1, 0.35), s.on(a, EAVE + 0.35, 0.35), s.on(c, peak + 0.45, 0.35), s.on(c, peak, 0.35)]; m.quad(...v, KIND.PAINT, null, BLUE); m.quad(s.on(a, EAVE + 0.35, 0.35), s.on(c, peak + 0.45, 0.35), s.on(c, peak + 0.45, -9), s.on(a, EAVE + 0.35, -9), KIND.SHEET, null, [120, 130, 140]);
      m.quad(s.on(c + e * 1.7, EAVE + 0.5, 0.04), s.on(c + e * 5.6, EAVE + 0.5, 0.04), s.on(c + e * 1.7, EAVE + 2.5, 0.04), s.on(c + e * 1.7, EAVE + 2.5, 0.04), KIND.GLASS, [[0, 0], [4, 0], [0, 2], [0, 2]]); }
    s.disc(c, EAVE + 2.2, 1.15, 0.1, KIND.PAINT, BLUE, 20); s.disc(c, EAVE + 2.2, 1.0, 0.12, KIND.LAMP, [240, 240, 234], 20); s.strip(c - 0.05, c + 0.05, EAVE + 2.2, EAVE + 3.0, 0.16, KIND.PAINT, SASH); s.strip(c - 0.55, c, EAVE + 2.15, EAVE + 2.25, 0.16, KIND.PAINT, SASH);
    for (const e of [-1, 1]) { s.pane(c + e * 4 - 1.7, c + e * 4 + 1.7, 4.8, 8.4, 0.03, KIND.PAINT, BLUE); p.win(s, c + e * 4 - 1.5, c + e * 4 + 1.5, 5, 8.2, 0.06, BLUE, [2, 2]); }
    p.letters(s, 'AK', c, 4.6, 3.6, 0.2, BLUE, { weight: 0.8 }); p.glazed(s, 0.6, s.l - 0.6, 0.2, 3.5, { floor: 3.3, bay: 2, band: 0.06, tone: BLUE, out: 0.05 }); s.strip(0.3, s.l - 0.3, 3.5, 3.8, 1.4, KIND.PLASTER, WALL);
  });
  p.lid(house, EAVE, KIND.PLASTER, ROOF);
}
