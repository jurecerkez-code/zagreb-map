// The street lamps after dark. OpenStreetMap knows 5,821 of Zagreb's, most of them in the middle of the town; along the
// carriageways, the pedestrian streets and the tram tracks where it knows none, a lamp stands every 34 metres, on
// alternate sides, as they do. Those are typical, not surveyed, and only the real look draws them ("O karti" says so). Pure.
const LIT = new Set(['pedestrian', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'trunk', 'tram']);
export const EVERY = 34, KNOWN = 45;

// mapped: x, z of each known lamp; ways, pts: the streets as web/roads-layer.js has them. Returns x, z of every lamp,
// the mapped ones first.
export function allLamps(mapped, ways, pts, every = EVERY) {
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
  const out = Array.from(mapped), own = new Map();
  for (const w of ways) {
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
        out.push(x, z);
      }
      left = s - len;
    }
  }
  return new Float32Array(out);
}
