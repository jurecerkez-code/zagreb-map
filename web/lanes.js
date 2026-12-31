// A quick no. Hundreds of thousands of cells of wood are asked whether they lie under the cable car's ropes, and all but a few
// lie kilometres from them. roughly() draws the lanes on squared paper once; only what falls on a marked square is worth a
// closer look. lanes: [x, z, x, z, metres to either side]. It may say yes too often, never no too often.
export function roughly(lanes, cell = 64) {
  if (!lanes.length) return () => false;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [a, b, c, d, r] of lanes) { x0 = Math.min(x0, a - r, c - r); z0 = Math.min(z0, b - r, d - r); x1 = Math.max(x1, a + r, c + r); z1 = Math.max(z1, b + r, d + r); }
  const w = Math.floor((x1 - x0) / cell) + 1, h = Math.floor((z1 - z0) / cell) + 1, marked = new Uint8Array(w * h);
  for (const [a, b, c, d, r] of lanes) {
    const dx = c - a, dz = d - b, l2 = dx * dx + dz * dz || 1, far = r + cell * 0.7072;
    const span = (p, q, o, n) => [Math.max(0, Math.floor((Math.min(p, q) - r - o) / cell)), Math.min(n - 1, Math.floor((Math.max(p, q) + r - o) / cell))];
    const [i0, i1] = span(a, c, x0, w), [j0, j1] = span(b, d, z0, h);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * cell - a, z = z0 + (j + 0.5) * cell - b, t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2));
      if (Math.hypot(x - dx * t, z - dz * t) <= far) marked[j * w + i] = 1;
    }
  }
  return (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i >= 0 && j >= 0 && i < w && j < h && marked[j * w + i] === 1; };
}
