// The funicular under Lotrscak: one mesh in one draw, its shading worked into the corners' own colours. The two tracks are
// OpenStreetMap's (scripts/build_funicular.py bakes them on the ground's height), and one car stands at each end, as
// they always do: the two hang on one rope. The cars are blue, stepped like the hill, with a band of windows.
const DECK = [0.20, 0.17, 0.14], RAIL = [0.50, 0.50, 0.50], BLUE = [0.055, 0.150, 0.420], PANE = [0.045, 0.060, 0.075], ROOF = [0.62, 0.64, 0.66];
const LIGHT = [0.35, 0.82, 0.45];               // where the painted light comes from

export function funicularMesh({ tracks, cabins }) {
  const pos = [], col = [];
  const quad = (a, b, c, d, k) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    const lit = 0.55 + 0.45 * Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / l);
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) col.push(k[0] * lit, k[1] * lit, k[2] * lit);
  };
  // A box about `at` (its foot's middle), `s` its half-width, height and half-length, its length along (dx, dz).
  const box = (at, [w, h, l], [dx, dz], k) => {
    const p = (a, up, b) => [at[0] - dz * a * w + dx * b * l, at[1] + up * h, at[2] + dx * a * w + dz * b * l];
    quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), k);
    for (const [a, b, c, d] of [[-1, -1, -1, 1], [-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1]]) quad(p(a, 0, b), p(c, 0, d), p(c, 1, d), p(a, 1, b), k);
  };
  for (const t of tracks) for (let i = 0; i < t.length - 1; i++) {
    const [x1, y1, z1] = t[i], [x2, y2, z2] = t[i + 1], len = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    const strip = (a, b, up, k) => quad([x1 + nx * a, y1 + up, z1 + nz * a], [x1 + nx * b, y1 + up, z1 + nz * b], [x2 + nx * b, y2 + up, z2 + nz * b], [x2 + nx * a, y2 + up, z2 + nz * a], k);
    strip(-1.1, 1.1, 0.30, DECK);
    for (const r of [-0.6, 0.6]) strip(r - 0.07, r + 0.07, 0.38, RAIL);
  }
  const way = tracks[0], a = way[0], b = way.at(-1), len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, down = a[1] > b[1] ? 1 : -1;
  const dir = [(b[0] - a[0]) / len * down, (b[2] - a[2]) / len * down], fall = Math.abs(b[1] - a[1]) / len;   // downhill, metres a metre
  for (const [x, y, z] of cabins) for (const step of [-1, 0, 1]) {
    const at = [x + dir[0] * step * 1.7, y + 0.55 - step * 1.7 * fall, z + dir[1] * step * 1.7];
    box(at, [1.05, 1.25, 0.84], dir, BLUE);
    box([at[0], at[1] + 1.25, at[2]], [1.00, 0.85, 0.80], dir, PANE);
    box([at[0], at[1] + 2.10, at[2]], [1.08, 0.18, 0.86], dir, ROOF);
  }
  return { position: new Float32Array(pos), color: new Float32Array(col) };
}
