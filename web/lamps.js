// The street lamps after dark. OpenStreetMap knows 5,821 of Zagreb's, most of them in the middle of the town; along the
// carriageways, the pedestrian streets and the tram tracks where it knows none, a lamp stands every 34 metres, on
// alternate sides, as they do. Those are typical, not surveyed, and only the real look draws them ("O karti" says so).
// What each of them is, by day too (web/posts.js): gas lanterns in the Upper Town and on Kaptol, white posts with a globe
// round the main square, the square's own masts, and steel elsewhere. Pure.
const LIT = new Set(['pedestrian', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'trunk', 'tram']);
const CARRIAGE = new Set(['trunk', 'motorway', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service']), WIDE = new Set(['trunk', 'motorway', 'primary', 'secondary', 'tertiary']);
export const EVERY = 34, KNOWN = 45;

// mapped: x, z of each known lamp; ways, pts: the streets as web/roads-layer.js has them. Returns x, z of every lamp,
// the mapped ones first.
export function allLamps(mapped, ways, pts, every = EVERY) {
  const work = lampsBy(mapped, ways, pts, every);
  for (;;) { const r = work.next(); if (r.done) return r.value; }
}
// The same a thousand streets at a time, for whoever has a frame to draw meanwhile.
export function* lampsBy(mapped, ways, pts, every = EVERY) {
  const near = new Map(), key = (x, z) => Math.floor(x / KNOWN) * 65536 + Math.floor(z / KNOWN);
  const add = (map, x, z) => { const k = key(x, z), l = map.get(k); if (l) l.push(x, z); else map.set(k, [x, z]); };
  const within = (map, x, z, r) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = map.get(key(x + a * KNOWN, z + b * KNOWN));
      if (l) for (let i = 0; i < l.length; i += 2) if ((l[i] - x) ** 2 + (l[i + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  };
  for (let i = 0; i < mapped.length; i += 2) add(near, mapped[i], mapped[i + 1]);
  const out = Array.from(mapped), tall = new Array(mapped.length / 2).fill(0), own = new Map();
  let seen = 0;
  for (const w of ways) {
    if (!(++seen % 1000)) yield;
    if (!LIT.has(w.cls)) continue;
    let left = every * 0.5, side = 1;
    for (let k = w.o; k < w.o + w.c - 1; k++) {
      const ax = pts[2 * k], az = pts[2 * k + 1], dx = pts[2 * k + 2] - ax, dz = pts[2 * k + 3] - az, len = Math.hypot(dx, dz);
      let s = left;
      for (; s < len; s += every) {
        const off = side * (w.w / 2 + 0.8), x = ax + dx / len * s - dz / len * off, z = az + dz / len * s + dx / len * off;
        side = -side;
        if (within(near, x, z, KNOWN) || within(own, x, z, every * 0.55)) continue;
        add(own, x, z);
        out.push(x, z); tall.push(WIDE.has(w.cls) ? 1 : 0);
      }
      left = s - len;
    }
  }
  return Object.assign(new Float32Array(out), { tall: new Uint8Array(tall) });       // tall: along a main street
}

// ---------- what stands there ----------
export const LAMP = { arm: 0, path: 1, lantern: 2, globe: 3, mast: 4, flag: 5 };
export const HEAD = [8.7, 4.4, 3.5, 4.35, 11.9, 2.7];       // metres: how high each kind's light hangs
// The main square's two rows of white masts, every 12.5 m along its paving: their feet from OpenStreetMap and the city's
// photograph of 2022, their height (12.3 m) from their shadows in it. Every other one carries globes, those between a flag.
export const MASTS = [[-34.3, 5.4], [-9.8, 11.0], [14.6, 16.3], [39.0, 21.9], [63.2, 27.5], [-42.0, -21.1], [-26.5, -26.3], [-1.5, -20.6], [21.9, -15.2], [46.4, -9.7], [70.3, -4.0]];
export const FLAGS = [[-22.1, 8.3], [2.2, 13.5], [26.5, 19.2], [50.9, 24.7], [-15.2, -24.2], [33.7, -13.0], [57.9, -7.2]];
// Flags elsewhere: on a staff that leans out of a front, or on a pole. x, z of the staff's tip, metres over the ground, the way
// the hoist runs from there (radians on the map, then how steeply it falls), which one (web/posts.js FLAG), hoist and fly in
// metres, how stiffly it stands out. Parliament's two hang where its photograph has them; the government's are typical; of
// the five poles before the President's Office two carried one in the City's photograph, whose shadows show how high they are.
export const HUNG = [
  [-252.7, -334.1, 8.3, 0.127, -0.95, 'flown', 1.25, 2.5, 0.0], [-252.6, -328.4, 8.3, -0.35, -0.95, 'union', 1.25, 2.5, 0.0],
  [-303.1, -344.9, 7.6, 3.28, -0.95, 'flown', 1.1, 2.2, 0.0], [-302.5, -348.9, 7.6, 3.28, -0.95, 'union', 1.1, 2.2, 0.0],
  [-1515.9, -2711.7, 6.4, 2.6, -Math.PI / 2, 'flown', 1.0, 2.0, 0.85], [-1515.4, -2708.9, 6.4, 2.6, -Math.PI / 2, 'union', 1.0, 2.0, 0.85]];
// The clock people meet under, at the square's west end: two legs a metre apart and a round head six metres up, as its
// shadow in the same photograph has it.
export const CLOCK = { x: -52.2, z: -16.05, high: 6.0 };
// Between the masts of the north side low troughs of granite with box and flowers, ten metres long, where OpenStreetMap has beds.
export const TROUGHS = [[-8.6, -22.5], [-20.95, -25.25], [39.9, -11.4], [27.8, -14.2], [52.1, -8.7]];
// Whether the trams' poles are the centre's white ones here (web/wires.js).
export const whitePole = (x, z) => Math.hypot(x - 20, z - 10) < 230;
const GAS = [[[-480, -450], [-470, -130], [-150, -130], [-118, -330], [-150, -640], [-330, -690]], [[20, -420], [20, -122], [240, -122], [250, -420], [60, -640]]];
const WHITE = [[[-120, -45], [115, 0], [115, 85], [0, 75], [-20, 195], [-335, 235], [-335, 105], [-78, 62], [-120, 40]]];
const IRON = [[[10, 215], [235, 215], [235, 905], [10, 905]]];
const inside = (ring, x, z) => {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) is = !is; }
  return is;
};
const among = (rings, x, z) => rings.some(r => inside(r, x, z));
// What a lamp at (x, z) is. way: { cls, w, d } the street next to it and how far its middle is, or null.
// Returns { kind, number: 1 for one painted dark, size: against the model's own height }, or null where a mast of the square has its place.
export function lampAt(x, z, way = null) {
  if ([...MASTS, ...FLAGS].some(([a, b]) => Math.hypot(a - x, b - z) < 3)) return null;
  if (among(GAS, x, z)) return { kind: LAMP.lantern, number: 1, size: 1 };
  if (among(WHITE, x, z)) return { kind: LAMP.globe, number: 0, size: 1 };
  if (among(IRON, x, z)) return { kind: LAMP.globe, number: 1, size: 0.92 };
  if (!way || !CARRIAGE.has(way.cls) || way.d > way.w / 2 + 6) return { kind: LAMP.path, number: 0, size: 1 };
  return { kind: LAMP.arm, number: 0, size: WIDE.has(way.cls) ? 1 : 0.78 };
}
// The street next to (x, z), of those that have lamps: { cls, w, d, dx, dz: the way to its middle, on: whether the point is
// on a carriageway or between a tram's rails }, or null. cells: web/carpet.js indexWays, `cell` metres each.
export function streetAt(ways, pts, cells, cell, x, z) {
  let best = null, on = false;
  const list = cells.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) ?? [];
  for (const i of list) {
    const w = ways[i], rail = w.cls === 'tram', road = CARRIAGE.has(w.cls);
    if (!rail && !road && !LIT.has(w.cls)) continue;
    const reach = rail ? 1.7 : w.w / 2 + 6;
    for (let k = w.o; k < w.o + w.c - 1; k++) {
      const ax = pts[2 * k], az = pts[2 * k + 1], dx = pts[2 * k + 2] - ax, dz = pts[2 * k + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = ax + dx * t - x, ez = az + dz * t - z, d = Math.hypot(ex, ez);
      if (d > reach) continue;
      if (rail) { on = true; continue; }
      if (road && d < w.w / 2 - 0.1) on = true;
      if (!best || d - w.w / 2 < best.d - best.w / 2) best = { cls: w.cls, w: w.w, d, dx: ex / (d || 1), dz: ez / (d || 1) };
    }
  }
  return best ? { ...best, on } : on ? { cls: 'tram', w: 3, d: 0, dx: 1, dz: 0, on } : null;
}
