// The rims of the city's fountains. The map knows a pool only as a polygon of water, and water without an edge looks
// like a hole in the square: each small, built basin gets a low stone kerb around it, its height and width typical, not
// measured. Pure: no three.js (node --test: web/test/pools.test.mjs); web/app.js draws the mesh.
export const KERB = { height: 0.42, width: 0.40, foot: -0.5, area: 700, corners: 8, water: 0.24 };

const area2 = ring => ring.reduce((s, [x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * z; }, 0);

// A pond in a park is drawn with many corners, a basin with few; a lake is neither.
export const isPool = (poly, K = KERB) => poly[0].length >= 3 && poly[0].length <= K.corners && Math.abs(area2(poly[0])) / 2 <= K.area;

// The ring pushed outwards by w, its corners mitred (at most to twice the width).
export function outset(ring, w) {
  const n = ring.length, turn = Math.sign(area2(ring)) || 1;
  const nrm = ring.map(([x, z], i) => { const [a, b] = ring[(i + 1) % n], l = Math.hypot(a - x, b - z) || 1; return [turn * (b - z) / l, -turn * (a - x) / l]; });
  return ring.map(([x, z], i) => {
    const p = nrm[(i + n - 1) % n], q = nrm[i], mx = p[0] + q[0], mz = p[1] + q[1], len = Math.hypot(mx, mz);
    if (len < 1e-3) return [x + q[0] * w, z + q[1] * w];
    const k = Math.min(2, 2 / len) * w / len;
    return [x + mx * k, z + mz * k];
  });
}

// One triangle list for all of them: xz, up (metres over the ground at the corner), level (its water), idx. ground(x, z)
// is the square's height: the water stands K.water over its lowest corner, and raised tells each corner's ("x,z") new
// level; without it the levels stay. skip(x, z): a basin somebody already modelled. like(x, z): a kerb and a water of its own.
export function poolKerbs(polys, levels, { skip = () => false, like = () => null, ground = null, K: usual = KERB } = {}) {
  const xz = [], up = [], level = [], idx = [], raised = new Map();
  let pools = 0;
  polys.forEach((poly, p) => {
    if (!isPool(poly, usual)) return;
    const ring = poly[0], n = ring.length, cx = ring.reduce((s, q) => s + q[0], 0) / n, cz = ring.reduce((s, q) => s + q[1], 0) / n;
    if (skip(cx, cz)) return;
    pools++;
    const K = { ...usual, ...like(cx, cz) };
    const out = outset(ring, K.width), L = ground ? Math.min(...ring.map(([x, z]) => ground(x, z))) + K.water : levels[p] ?? 0;
    if (ground) for (const [x, z] of ring) raised.set(`${x},${z}`, L);
    const rows = [[ring, K.foot], [ring, K.height], [out, K.height], [out, K.foot]];
    // Each face keeps corners of its own: a kerb's edges are sharp.
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, at = up.length;
      for (const [row, k] of [[r, i], [r, j], [r + 1, j], [r + 1, i]]) { xz.push(...rows[row][0][k]); up.push(rows[row][1]); level.push(L); }
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  });
  return { xz: new Float32Array(xz), up: new Float32Array(up), level: new Float32Array(level), idx: new Uint32Array(idx), raised, pools };
}
