// The life of Ban Jelačić Square: people who cross it, people who stand about in twos and fours, and the ones who wait
// "under the tail", where Zagreb has always met. Simulated, like the rest of the street (web/street.js draws them); the
// place is measured, the people are nobody. Pure.
import { BAN, WELL, RIM, FRONT, SQUARE, onSquare } from './trg.js';
import { KING, PAVILION, MODEL, FOUNTAINS } from './parks.js';
import { MASTS, FLAGS, CLOCK } from './lamps.js';

export const MIDDLE = { x: 10, z: 2, r: 90 };
// What nobody walks through: the ban on his steps, the spring in its pit, the masts' stone feet and the clock.
export const OBSTACLES = [{ x: BAN.x, z: BAN.z, r: 4.7 }, { x: WELL.x, z: WELL.z, r: RIM + 1.4 }, ...[...MASTS, ...FLAGS].map(([x, z]) => ({ x, z, r: 0.95 })), { x: CLOCK.x, z: CLOCK.z, r: 1.0 }];
// And all over town: the king, the pavilion, the bronze model and every monument, by its kind; metres round the middle.
const GIRTH = { equestrian: 3, fountain: 2.6, obelisk: 1.3, statue: 1.1, stele: 0.8, memorial: 0.8, sculpture: 0.8, bust: 0.6 };
export const standing = (monuments = []) => [...OBSTACLES, { x: KING.x, z: KING.z, r: 4.7 }, { x: PAVILION.x, z: PAVILION.z, r: 5.4 }, { x: MODEL.x, z: MODEL.z, r: 2.4 },
  ...FOUNTAINS.flatMap(f => f.rounds),
  ...monuments.map(m => ({ x: m.x, z: m.z, r: GIRTH[m.kind] ?? 0.8 }))];
const TAIL = { x: BAN.x - FRONT[0] * 7.2, z: BAN.z - FRONT[1] * 7.2 };

const BOX = SQUARE.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
export const clear = (x, z, room = 0.5) => onSquare(x, z, -1.2) && OBSTACLES.every(o => Math.hypot(x - o.x, z - o.z) > o.r + room);

// Somewhere on the square, by four throws of rnd at most a few dozen times; null when the dice fail.
export function somewhere(rnd, room = 0.5) {
  for (let i = 0; i < 40; i++) {
    const x = BOX[0] + rnd() * (BOX[2] - BOX[0]), z = BOX[1] + rnd() * (BOX[3] - BOX[1]);
    if (clear(x, z, room)) return { x, z };
  }
  return null;
}

// Which way to walk from (x, z) to the goal: straight there, or along the edge of what stands between. out: a unit vector.
export function aim(x, z, goal, out = {}, things = OBSTACLES) {
  let gx = goal.x - x, gz = goal.z - z;
  const far = Math.hypot(gx, gz) || 1e-6;
  gx /= far; gz /= far;
  let first = null, near = Infinity;                          // the one that comes first on the straight way
  for (const o of things) {
    const ox = o.x - x, oz = o.z - z, along = ox * gx + oz * gz, d = Math.hypot(ox, oz);
    const t = Math.max(0, Math.min(far, along));             // how near the straight way comes to its middle
    if (along > 0 && d - o.r < near && Math.hypot(ox - gx * t, oz - gz * t) < o.r + 0.3) { first = o; near = d - o.r; }
  }
  if (first) {
    const ox = first.x - x, oz = first.z - z, d = Math.hypot(ox, oz), r = first.r + 0.6;
    if (d <= r) {                                            // on its edge: walk round it, and out
      const s = ox * gz - oz * gx > 0 ? 1 : -1, tx = -oz / d * s, tz = ox / d * s, out_ = (r - d) * 0.8;
      gx = tx - ox / d * out_; gz = tz - oz / d * out_;
    } else {                                                 // the tangent on the nearer side
      const a = Math.asin(r / d), s = ox * gz - oz * gx > 0 ? 1 : -1, c = Math.cos(a), q = Math.sin(a) * s;
      gx = (ox * c - oz * q) / d; gz = (oz * c + ox * q) / d;
    }
    const l = Math.hypot(gx, gz);
    gx /= l; gz /= l;
  }
  out.x = gx; out.z = gz;
  return out;
}

// One knot of people: where each stands and which way they look. under: by the tail, each waiting for somebody; else a
// ring that talks. free(x, z) says whether a place is open.
export function knot(rnd, under, free = () => true) {
  const n = under ? 1 + Math.floor(rnd() * 2) : rnd() < 0.45 ? 2 : rnd() < 0.6 ? 3 : 4 + Math.floor(rnd() * 2);
  for (let i = 0; i < 12; i++) {
    const c = under ? { x: TAIL.x + (rnd() - 0.5) * 9, z: TAIL.z + (rnd() - 0.5) * 4 } : somewhere(rnd, 1.6);
    if (!c || !clear(c.x, c.z, 0.3) || !free(c.x, c.z)) continue;
    const turn = rnd() * Math.PI * 2, r = n < 2 ? 0 : 0.42 + 0.13 * n;
    return Array.from({ length: n }, (_, k) => {
      const a = turn + k / n * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      return { x: c.x + r * Math.cos(a), z: c.z + r * Math.sin(a), heading: n < 2 ? turn : a + Math.PI + (rnd() - 0.5) * 0.7 };
    });
  }
  return [];
}

// How many of each, by how busy the hour is and how much the machine can draw.
export const crowdOf = (busy, k = 1) => ({ roam: Math.round(62 * busy * k), talk: Math.round(34 * busy * k), tail: Math.round(9 * busy * Math.max(k, 0.7)) });
