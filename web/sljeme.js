// The cable car's four stations and the television tower on Sljeme, built like the other great buildings (web/venues.js).
// Outlines are read off the City's photograph, in the map's metres (x east, z south). Heights are estimates: the floors are
// the ones the cabins run at (web/data/ropeway.json), the tower's decks are measured by how far the photograph leans them
// over, against the tower's known 163 m. Pure geometry: mason and KIND come from venues.js, so that nothing goes in a circle.

// Each has its foot, the place its heights count from: the ground there is FOOT metres high on the map.
export const LOWER = { x: 444, z: -5320, foot: [447, -5340], ground: 174.8, floor: 181.4, gids: [182573, 182570] };
export const ANGLE = { x: 432, z: -5503, foot: [434, -5510], ground: 199.6, floor: 207.4, gids: [181852] };
export const BRESTOVAC = { x: -1793, z: -8854, foot: [-1794, -8855], ground: 776.9, floor: 783.7, gids: [175396, 180425] };
export const SUMMIT = { x: -2240, z: -9533, foot: [-2243, -9524], ground: 917.8, floor: 923.6, gids: [180494] };
export const TOWER = { x: -2205.5, z: -9617, foot: [-2205, -9612], ground: 930.4, high: 163, gids: [180500] };

const ORANGE = [226, 92, 24], WHITE = [233, 233, 229], DARK = [62, 65, 69], STEEL = [176, 180, 183], STONE = [178, 175, 168], INK = [30, 32, 35];

// A flat outline [[x, z] …] drawn up from y0 to y1, its top closed. Points run either way round.
function block(m, points, y0, y1, wall, roof, { tone, cap = tone, parapet = 0, roofKind } = {}) {
  let run = 0;
  const n = points.length, top = typeof y1 === 'function' ? y1 : () => y1;
  for (let i = 0; i < n; i++) {
    const p = points[i], q = points[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    m.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], top(q) + parapet, q[1]], [p[0], top(p) + parapet, p[1]], wall, [[run, y0], [run + l, y0], [run + l, top(q)], [run, top(p)]], tone);
    run += l;
  }
  for (const [a, b, c] of ears(points)) {
    const i = [a, b, c].map(k => m.vertex([points[k][0], top(points[k]), points[k][1]], [0, 1, 0], roofKind ?? roof, points[k], cap));
    m.tri(...i);
  }
}
// The outline cut into triangles, corner by corner: there are few of them.
export function ears(points) {
  const left = points.map((_, i) => i), out = [], area = points.reduce((s, p, i) => { const q = points[(i + 1) % points.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), way = Math.sign(area);
  const side = (a, b, c) => way * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let guard = 0; left.length > 3 && guard < 400; guard++) {
    const k = guard % left.length, [i, j, l] = [left[(k + left.length - 1) % left.length], left[k], left[(k + 1) % left.length]], [a, b, c] = [points[i], points[j], points[l]];
    if (side(a, b, c) <= 1e-9) continue;
    if (left.some(q => q !== i && q !== j && q !== l && side(a, b, points[q]) > 0 && side(b, c, points[q]) > 0 && side(c, a, points[q]) > 0)) continue;
    out.push([i, j, l]);
    left.splice(k, 1);
  }
  if (left.length === 3) out.push([...left]);
  return out;
}

// The machine's roof over the rails the cabins run on: a long rounded hull, grey above, orange at its edges and ends, open
// under it. way: its middle line [[x, z] …]; y: the platform's floor.
const HULL = [[-3.55, 3.55], [-4.05, 3.75], [-4.25, 4.35], [-4.05, 5.15], [-3.55, 5.75], [-2.6, 6.12], [0, 6.3], [2.6, 6.12], [3.55, 5.75], [4.05, 5.15], [4.25, 4.35], [4.05, 3.75], [3.55, 3.55]];
export function hull(m, KIND, way, y) {
  const n = way.length, run = [0];
  for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  // Square to the line at every point, wider where it turns, so that the sides stay parallel.
  const across = way.map((p, i) => {
    const a = way[Math.max(0, i - 1)], b = way[i], c = way[Math.min(n - 1, i + 1)], u = (p0, p1) => { const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1; return [(p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l]; };
    const s = i ? u(a, b) : u(b, c), t = i < n - 1 ? u(b, c) : s, k = 1 / (1 + s[0] * t[0] + s[1] * t[1]);
    return [-(s[1] + t[1]) * k, (s[0] + t[0]) * k];
  });
  const at = (i, [w, h]) => [way[i][0] + across[i][0] * w, y + h, way[i][1] + across[i][1] * w];
  const strip = (from, to, kind, tone) => m.sheet(to - from, n - 1, (i, j) => at(i, HULL[from + j]), kind, (i, j) => [run[i], HULL[from + j][0]], tone);
  strip(0, 4, KIND.PAINT, ORANGE); strip(4, 8, KIND.ROOF, [214, 220, 226]); strip(8, 12, KIND.PAINT, ORANGE);
  m.sheet(1, n - 1, (i, j) => at(i, [j ? 3.55 : -3.55, 3.55]), KIND.INDOOR, () => [0, 0], [96, 100, 105]);
  // The rails under it that carry the cabins along, and lamps between them.
  for (const s of [-1, 1]) m.sheet(1, n - 1, (i, j) => at(i, [s * (2.35 + j * 0.5), 3.42]), KIND.METAL, () => [0, 0], STEEL);
  for (let i = 0; i + 1 < n; i++) for (let k = 0.5; k < (run[i + 1] - run[i]) / 5; k++) {
    const t = k * 5 / (run[i + 1] - run[i]), a = at(i, [0, 3.48]), b = at(i + 1, [0, 3.48]), f = [(b[0] - a[0]) / (run[i + 1] - run[i]), (b[2] - a[2]) / (run[i + 1] - run[i])];
    if (t < 1) m.box(a.map((v, c) => v + (b[c] - v) * t), [0.75, 0.04, 0.12], f, KIND.LAMP);
  }
  // Its two ends: an orange frame round the dark where the rope runs in, leaning out a little at the top.
  for (const [i, s] of [[0, -1], [n - 1, 1]]) {
    const j = i ? n - 2 : 1, l = Math.hypot(way[i][0] - way[j][0], way[i][1] - way[j][1]), f = [(way[i][0] - way[j][0]) / l, (way[i][1] - way[j][1]) / l], mid = [0, 4.85];
    const rim = (p, out, k) => { const q = [mid[0] + (p[0] - mid[0]) * k, mid[1] + (p[1] - mid[1]) * k], v = at(i, q); return [v[0] + f[0] * out, v[1], v[2] + f[1] * out]; };
    for (let k = 0; k < HULL.length; k++) {
      const a = HULL[k], b = HULL[(k + 1) % HULL.length];
      m.quad(rim(a, 0, 1), rim(b, 0, 1), rim(b, 0.55, 1.02), rim(a, 0.55, 1.02), KIND.PAINT, null, ORANGE);
      m.quad(rim(a, 0.55, 1.02), rim(b, 0.55, 1.02), rim(b, 0.45, 0.80), rim(a, 0.45, 0.80), KIND.PAINT, null, ORANGE);
      m.quad(rim(a, 0.45, 0.80), rim(b, 0.45, 0.80), rim(b, -0.8, 0.78), rim(a, -0.8, 0.78), KIND.PAINT, null, INK);
      m.quad(rim(a, -0.8, 0.78), rim(b, -0.8, 0.78), rim(b, -0.8, 0), rim(a, -0.8, 0), KIND.PAINT, null, INK);
    }
  }
}
// The platform under a hull: a floor as wide as people need, a curb where the cabins pass, and the two legs that hold the machine.
function platform(m, KIND, way, y, { wide = 5.6, legs = [0.22, 0.78], down = 9 } = {}) {
  const parts = way.slice(1).map((q, i) => [way[i], q]), lengths = parts.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1])), all = lengths.reduce((a, b) => a + b, 0);
  parts.forEach(([p, q], i) => {
    const l = lengths[i], f = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    m.box([mid[0], y - 0.3, mid[1]], [l / 2 + 0.6, 0.3, wide], f, KIND.INDOOR, [142, 141, 137]);
    for (const s of [-1, 1]) m.box([mid[0] - f[1] * s * 1.55, y + 0.02, mid[1] + f[0] * s * 1.55], [l / 2, 0.02, 0.10], f, KIND.PAINT, [225, 186, 40]);
  });
  for (const t of legs) {
    let s = t * all, i = 0;
    while (i < parts.length - 1 && s > lengths[i]) s -= lengths[i++];
    const [p, q] = parts[i], f = [(q[0] - p[0]) / lengths[i], (q[1] - p[1]) / lengths[i]], at = [p[0] + f[0] * s, p[1] + f[1] * s];
    m.box([at[0], y + 1.8, at[1]], [1.1, 1.8, 0.42], f, KIND.INDOOR, [150, 150, 148]);
    m.box([at[0], y - down / 2, at[1]], [1.3, down / 2, 1.6], f, KIND.CONCRETE);
  }
}
// The ground laid out level round a station, falling away at its edge until the hill takes it in: the City's photograph on it.
export function terrace(m, KIND, outline, y, { fall = 1.1, reach = 14, step = 3 } = {}) {
  const xs = outline.map(p => p[0]), zs = outline.map(p => p[1]), x0 = Math.min(...xs) - reach, z0 = Math.min(...zs) - reach, w = Math.max(...xs) + reach - x0, h = Math.max(...zs) + reach - z0, nx = Math.ceil(w / step), nz = Math.ceil(h / step);
  const away = (x, z) => {
    let best = Infinity, inside = false;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
      if ((a[1] > z) !== (b[1] > z) && x < a[0] + (z - a[1]) * dx / dz) inside = !inside;
    });
    return inside ? 0 : best;
  };
  const at = (i, j) => { const x = x0 + w * i / nx, z = z0 + h * j / nz; return [x, y - fall * away(x, z), z]; };
  m.sheet(nz, nx, at, KIND.GROUND, (i, j) => { const p = at(i, j); return [p[0], p[2]]; }, [120, 118, 108], (i, j) => Math.max(at(i, j)[1], at(i + 1, j + 1)[1]) > y - fall * reach);
}
// The side of a house that people pass on their way to a cabin: tiles in the hall's light, doors and windows in it. Seen
// from the left of the way from p to q. holes: [from, to (shares of the wall), foot, top (metres over the floor), what].
function front(m, KIND, p, q, y, high, holes, tone = [184, 182, 176]) {
  const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), at = (t, h, o) => [p[0] + dx * t - dz / l * o, y + h, p[1] + dz * t + dx / l * o];
  const pane = (a, b, h0, h1, o, kind, c) => m.quad(at(a, h0, o), at(b, h0, o), at(b, h1, o), at(a, h1, o), kind, null, c);
  pane(0, 1, -0.2, high, 0.03, KIND.INDOOR, tone);
  for (const [a, b, h0, h1, what] of holes) {
    pane(a - 0.10 / l, b + 0.10 / l, h0, h1 + 0.10, 0.06, KIND.PAINT, INK);
    pane(a, b, h0 + (h0 > 0 ? 0.10 : 0), h1, 0.09, what === 'window' ? KIND.GLASS : KIND.PAINT, what === 'window' ? undefined : what === 'lift' ? STEEL : ORANGE);
  }
}
const from = (at, points) => points.map(([x, z]) => [x - at.x, z - at.z]);
// A thin wall along a line of points.
function rail(m, KIND, points, y0, y1, tone, kind) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    m.box([(p[0] + q[0]) / 2, (y0 + y1) / 2, (p[1] + q[1]) / 2], [l / 2, (y1 - y0) / 2, 0.09], [(q[0] - p[0]) / l, (q[1] - p[1]) / l], kind ?? KIND.PAINT, tone);
  }
}

// Gračansko Dolje: two white blocks folded like paper, a glazed hall set askew between them, the square with its zigzag of
// darker stone before it. The cabins leave through the north block's sloping face.
export function lowerMesh(m, KIND) {
  const own = p => from(LOWER, p), y = LOWER.floor - LOWER.ground;
  const north = own([[435, -5368.5], [460, -5368.5], [459.6, -5333.6], [435, -5333.2]]), south = own([[428.8, -5315.2], [453.4, -5315.4], [453.6, -5278], [428.4, -5278]]);
  const brow = -5361 - LOWER.z, hip = -5310 - LOWER.z;
  // The north block: its face leans back over the way out of the cabins.
  const face = (a, b, y0, y1, z0, z1) => m.quad([a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y1, z1], KIND.FOLD, [[a, y0], [b, y0], [b, y1 + 4], [a, y1 + 4]], WHITE);
  const [nw, ne, se, sw] = north, high = 20.2, lip = y + 7.2, door = [446.9 - LOWER.x - 5.2, 446.9 - LOWER.x + 5.2];
  m.quad([nw[0], high, brow], [ne[0], high, brow], [se[0], high, se[1]], [sw[0], high, sw[1]], KIND.FOLD, [[nw[0], brow], [ne[0], brow], [se[0], se[1]], [sw[0], sw[1]]], WHITE);
  face(nw[0], ne[0], lip, high, nw[1], brow);
  face(nw[0], door[0], -2, lip, nw[1], nw[1]); face(door[1], ne[0], -2, lip, nw[1], nw[1]); face(door[0], door[1], -2, y - 0.5, nw[1], nw[1]);
  const flank = (p, q, z) => { m.quad([p[0], 5.4, z], [q[0], 5.4, q[1]], [q[0], high, q[1]], [p[0], high, brow], KIND.FOLD, [[z, 5.4], [q[1], 5.4], [q[1], high], [brow, high]], WHITE); m.quad([p[0], 5.4, z], [p[0], lip, z], [p[0], high, brow], [p[0], 5.4, z + 0.01], KIND.FOLD, [[z, 5.4], [z, lip], [brow, high], [z, 5.4]], WHITE); m.quad([p[0], -2, z], [q[0], -2, q[1]], [q[0], 5.4, q[1]], [p[0], 5.4, z], KIND.GLASS, [[z, -2], [q[1], -2], [q[1], 5.4], [z, 5.4]]); };
  flank(nw, sw, nw[1]); flank(ne, se, ne[1]);
  m.quad([sw[0], -2, sw[1]], [se[0], -2, se[1]], [se[0], high, se[1]], [sw[0], high, sw[1]], KIND.FOLD, [[sw[0], -2], [se[0], -2], [se[0], high], [sw[0], high]], WHITE);
  // The south block, its own slope towards the hall.
  const [a, b, c, d] = south, crest = 17.6, low = 10.6;
  m.quad([a[0], low, a[1]], [b[0], low, b[1]], [b[0], crest, hip], [a[0], crest, hip], KIND.FOLD, [[a[0], a[1]], [b[0], b[1]], [b[0], hip + 4], [a[0], hip + 4]], WHITE);
  m.quad([a[0], crest, hip], [b[0], crest, hip], [c[0], crest, c[1]], [d[0], crest, d[1]], KIND.FOLD, [[a[0], hip], [b[0], hip], c, d], WHITE);
  for (const [p, q] of [[a, d], [b, c]]) {
    m.quad([p[0], 5.0, hip], [q[0], 5.0, q[1]], [q[0], crest, q[1]], [p[0], crest, hip], KIND.FOLD, [[hip, 5], [q[1], 5], [q[1], crest], [hip, crest]], WHITE);
    m.quad([p[0], 5.0, p[1]], [p[0], 5.0, hip], [p[0], crest, hip], [p[0], low, p[1]], KIND.FOLD, [[p[1], 5], [hip, 5], [hip, crest], [p[1], low]], WHITE);
    m.quad([p[0], -2, p[1]], [q[0], -2, q[1]], [q[0], 5.0, q[1]], [p[0], 5.0, p[1]], KIND.GLASS, [[p[1], -2], [q[1], -2], [q[1], 5], [p[1], 5]]);
  }
  m.quad([d[0], 3.4, d[1]], [c[0], 3.4, c[1]], [c[0], crest, c[1]], [d[0], crest, d[1]], KIND.FOLD, [[d[0], 3.4], [c[0], 3.4], [c[0], crest], [d[0], crest]], WHITE);
  m.quad([d[0], -2, d[1]], [c[0], -2, c[1]], [c[0], 3.4, c[1]], [d[0], 3.4, d[1]], KIND.PAINT, null, DARK);
  // The hall of glass between them, bent where the blocks shift against each other.
  const bend = own([[429, -5323.6], [453.2, -5324.4]]), hall = [[sw, se, 14.6], [bend[0], bend[1], 11.8], [a, b, 10.6]];
  for (let k = 0; k < 2; k++) {
    const [p, q, h] = hall[k], [r, s, g] = hall[k + 1], st = (v, e) => [v[0], e];
    m.quad([p[0], h, p[1]], [q[0], h, q[1]], [s[0], g, s[1]], [r[0], g, r[1]], KIND.PANE, [st(p, k * 10), st(q, k * 10), st(s, k * 10 + 9.6), st(r, k * 10 + 9.6)]);
    for (const [e, e2] of [[p, r], [q, s]]) m.quad([e[0], -2, e[1]], [e2[0], -2, e2[1]], [e2[0], g, e2[1]], [e[0], h, e[1]], KIND.GLASS, [[e[1], -2], [e2[1], -2], [e2[1], g], [e[1], h]]);
  }
  // Skylights, as the photograph counts them.
  for (const [x, z, on] of [[438, -5359, high], [446.8, -5359, high], [455.6, -5359, high], [437.6, -5351.7, high], [446.5, -5351.8, high], [455.2, -5351.7, high], [440.4, -5343, high], [457, -5341.8, high], [440.8, -5295.2, crest]]) m.box([x - LOWER.x, on + 0.08, z - LOWER.z], [0.55, 0.10, 0.55], [1, 0], KIND.SKYLIGHT);
  // Inside the north block the cabins turn round: the floor they leave from, and the machine over it.
  const way = own([[448.3, -5337], [447.1, -5366.6]]);
  platform(m, KIND, way, y, { wide: 11, legs: [0.3], down: 8 });
  hull(m, KIND, way, y);
  const [l, r, n, s] = [door[0] - 5.4, door[1] + 4.6, nw[1] + 0.3, sw[1] - 0.4], wall = [176, 178, 178];
  m.quad([l, y, s], [r, y, s], [r, y + 7.6, s], [l, y + 7.6, s], KIND.INDOOR, null, wall);
  for (const x of [l, r]) m.quad([x, y, n], [x, y, s], [x, y + 7.6, s], [x, y + 7.6, n], KIND.INDOOR, null, wall);
  m.quad([l, y + 7.4, n], [r, y + 7.4, n], [r, y + 7.4, s], [l, y + 7.4, s], KIND.INDOOR, null, [120, 122, 124]);
  for (let z = n + 4; z < s; z += 6) for (const x of [l + 3, r - 3]) m.box([x, y + 7.3, z], [0.12, 0.04, 1.4], [1, 0], KIND.LAMP);
  // The square: level, a white wall round it, benches of stone along its west side, and a big dark parasol.
  const square = own([[404.6, -5363], [412.5, -5370], [435, -5370], [435, -5333.4], [429, -5323.6], [428.4, -5277], [409.5, -5273.5], [409, -5283], [405.6, -5310]]);
  terrace(m, KIND, square, 1.9, { fall: 3.5, reach: 3, step: 2 });
  rail(m, KIND, own([[409.5, -5273.5], [409, -5283], [405.6, -5310], [405.2, -5335], [404.6, -5363], [412.5, -5370]]), -1.5, 2.5, WHITE);
  for (const p of [[[407.6, -5321.2], [412.4, -5335.4], [407.6, -5335.4]], [[409.2, -5283], [412.8, -5282], [415.2, -5274], [410, -5272.6]]]) block(m, own(p), 0, 3.4, KIND.PAINT, KIND.PHOTO, { tone: WHITE });
  const shade = [420.1 - LOWER.x, -5349.2 - LOWER.z];
  m.sheet(1, 8, (i, j) => { const t = i / 8 * 2 * Math.PI; return j ? [shade[0], 5.7, shade[1]] : [shade[0] + 4.7 * Math.cos(t), 4.7, shade[1] + 5.2 * Math.sin(t)]; }, KIND.PAINT, () => [0, 0], INK);
  m.box([shade[0], 3.8, shade[1]], [0.07, 1.9, 0.07], [1, 0], KIND.METAL);
}

// Where the line turns: one hull bent in the middle, high on its legs over the valley's side, a stair and a cabin of tools under it.
export function angleMesh(m, KIND) {
  const own = p => from(ANGLE, p), y = ANGLE.floor - ANGLE.ground, way = own([[438.2, -5483.4], [436.1, -5503.8], [434.6, -5507.4], [420.6, -5524]]);
  platform(m, KIND, way, y, { wide: 5.0, legs: [0.16, 0.5, 0.86], down: 22 });
  hull(m, KIND, way, y);
  rail(m, KIND, own([[443.1, -5483.8], [441, -5505], [438.8, -5510.6], [424.6, -5527.6]]), y, y + 1.1, STEEL, KIND.METAL);
  rail(m, KIND, own([[433.2, -5482.8], [431.3, -5502.4], [416.6, -5520.6]]), y, y + 1.1, STEEL, KIND.METAL);
  block(m, own([[424.4, -5499], [427.8, -5500], [430.6, -5493], [427.4, -5491.4]]), -8, y - 2.6, KIND.CONCRETE, KIND.PAINT, { tone: STONE });
}

// Brestovac: the longest hull of the line, a flat-roofed house on each side of it, far enough off for the cabins and for who
// waits, and the fenced yard.
export function brestovacMesh(m, KIND) {
  const own = p => from(BRESTOVAC, p), y = BRESTOVAC.floor - BRESTOVAC.ground, way = own([[-1779.0, -8833.7], [-1805.0, -8873.5]]);
  terrace(m, KIND, own([[-1788, -8822.5], [-1802, -8843], [-1808, -8868], [-1800, -8880], [-1788, -8872], [-1777, -8866.5], [-1771, -8864], [-1763, -8850.5], [-1751, -8850], [-1751, -8838], [-1770, -8835], [-1777, -8828]]), y - 0.62, { fall: 0.62, reach: 34, step: 3 });
  platform(m, KIND, way, y, { wide: 6.4, legs: [0.2, 0.8] });
  hull(m, KIND, way, y);
  for (const p of [[[-1792.3, -8866.0], [-1788.9, -8868.8], [-1780.2, -8855.2], [-1783.3, -8852.0]], [[-1806.6, -8857.4], [-1803.4, -8859.2], [-1792.3, -8841.3], [-1795.0, -8839.3]]])
    block(m, own(p), y - 2, y + 3.6, KIND.PANEL, KIND.PAINT, { tone: [150, 146, 138], cap: STONE, parapet: 0.35 });
  for (const [p, q, holes] of [[[-1792.3, -8866.0], [-1783.3, -8852.0], [[0.08, 0.20, 0, 2.3], [0.28, 0.58, 1.0, 2.6, 'window'], [0.66, 0.92, 1.0, 2.6, 'window']]], [[-1792.3, -8841.3], [-1803.4, -8859.2], [[0.06, 0.34, 1.0, 2.6, 'window'], [0.42, 0.54, 0, 2.3], [0.62, 0.92, 1.0, 2.6, 'window']]]])
    front(m, KIND, ...own([p, q]), y, 3.5, holes);
  block(m, own([[-1759, -8846.4], [-1756.6, -8851.8], [-1751.4, -8850], [-1753.4, -8844.2]]), y - 2, y + 2.4, KIND.PANEL, KIND.PAINT, { tone: [205, 204, 200] });
  // The yard's fence.
  const fence = own([[-1777.6, -8829], [-1788.4, -8822.6], [-1802.8, -8843.4], [-1804.4, -8848]]);
  rail(m, KIND, fence, y - 0.6, y - 0.1, STONE, KIND.CONCRETE); rail(m, KIND, fence, y + 0.45, y + 0.5, STEEL, KIND.METAL);
  rail(m, KIND, own([[-1776.8, -8866.4], [-1771, -8864], [-1762.6, -8850.6], [-1759.2, -8849]]), y - 0.6, y - 0.1, STONE, KIND.CONCRETE);
}

// The top: the hull stands in the arms of a dark flat-roofed house, a lower one with a wall the colour of rust behind it, and
// the terrace people step out to.
// Its corners are read off the photograph, where roofs lean south-west; 1.3 and 1.5 m put them back on the City's footprint.
export function summitMesh(m, KIND) {
  const own = p => from(SUMMIT, p.map(([x, z]) => [x + 1.3, z - 1.5])), y = SUMMIT.floor - SUMMIT.ground, way = own([[-2234, -9511.6], [-2246.8, -9532.2]]);
  terrace(m, KIND, own([[-2230, -9534], [-2218, -9537.6], [-2204.6, -9527.6], [-2209, -9519], [-2224, -9525.6], [-2231, -9527]]), y + 0.2, { fall: 0.8, reach: 12, step: 2.5 });
  platform(m, KIND, own([[-2234, -9511.6], [-2248, -9534.2]]), y, { wide: 6.4, legs: [0.3], down: 12 });
  hull(m, KIND, way, y);
  const arms = [[-2264.6, -9533.4], [-2245, -9548.6], [-2230, -9533.6], [-2236, -9526.6], [-2242.4, -9537.4], [-2252.6, -9530], [-2244.8, -9516.6], [-2250.6, -9509.4]];
  // On its lower floor glass, over it dark panels and the roof's rim.
  block(m, own(arms), -9, y - 0.2, KIND.CONCRETE, KIND.PAINT, { tone: STONE, cap: DARK });
  block(m, own(arms), y - 0.2, y + 3.4, KIND.GLASS, KIND.PAINT, { cap: DARK });
  block(m, own(arms), y + 3.4, y + 7.0, KIND.PANEL, KIND.PAINT, { tone: [96, 98, 101], cap: [104, 104, 106], parapet: 0.45 });
  // Towards the hull the walls stand under its roof, in its lamps' light, with the way in to the house.
  const court = own([[-2236.2, -9526.5], [-2242.5, -9537.15], [-2252.35, -9530], [-2244.65, -9516.7]]);
  for (const [i, holes] of [[0, [[0.10, 0.32, 0, 2.4, 'window'], [0.40, 0.55, 0, 2.4, 'window'], [0.66, 0.84, 0, 2.4]]], [1, [[0.10, 0.24, 0, 2.3, 'lift'], [0.34, 0.66, 0, 2.5, 'window'], [0.76, 0.90, 0, 2.3]]], [2, [[0.12, 0.30, 1.0, 2.5, 'window'], [0.40, 0.58, 1.0, 2.5, 'window'], [0.70, 0.84, 0, 2.3]]]])
    front(m, KIND, court[i + 1], court[i], y, 3.5, holes);
  block(m, own([[-2260, -9531.6], [-2256, -9534.6], [-2251.4, -9526.2], [-2255, -9524]]), y + 7.0, y + 8.6, KIND.PANEL, KIND.PAINT, { tone: DARK, cap: STEEL });
  block(m, own([[-2244.4, -9550], [-2237.4, -9557.2], [-2217.6, -9537.6], [-2226.4, -9531], [-2230, -9533.6]]), -2, y + 5.4, KIND.PANEL, KIND.PAINT, { tone: [146, 72, 44], cap: [196, 190, 176], parapet: 0.6 });
}

// The television tower: a round house of five floors, a concrete shaft with decks for the dishes, the big disc 76 m up, and
// the mast in red and white. rings: [height, radius, how deep] as the photograph shows them.
export const DECKS = [[31, 6.4, 0.5], [40, 5.6, 0.5], [48, 5.6, 0.5], [56, 5.2, 0.5], [64, 5.2, 0.5]];
export function towerMesh(m, KIND) {
  const N = 28, ring = (r, y, i) => { const t = i / N * 2 * Math.PI; return [r * Math.cos(t), y, r * Math.sin(t)]; };
  // Rows [radius, height]; the turned surface between them.
  const turned = (rows, kind, tone, n = N) => m.sheet(rows.length - 1, n, (i, j) => { const t = i / n * 2 * Math.PI, [r, y] = rows[j]; return [r * Math.cos(t), y, r * Math.sin(t)]; }, kind, (i, j) => [i / n * 2 * Math.PI * Math.max(2, rows[0][0]), rows[j][1]], tone);
  turned([[10.2, -3], [10.2, 0.6]], KIND.CONCRETE);
  for (let k = 0; k < 5; k++) { const y = 0.6 + k * 4.0; turned([[10.0, y], [10.0, y + 2.5]], KIND.GLASS); turned([[10.05, y + 2.5], [10.5, y + 2.5], [10.5, y + 4.0], [10.05, y + 4.0]], KIND.CONCRETE); }
  turned([[10.5, 20.6], [11.4, 21.6], [11.4, 24.0], [11.1, 24.0], [11.1, 22.4], [3, 22.6]], KIND.PAINT, WHITE);
  turned([[4.0, 0], [3.5, 30], [3.0, 60], [2.75, 84]], KIND.CONCRETE, undefined, 20);
  for (const [y, r, deep] of DECKS) {
    turned([[3, y - 1.4], [r, y - deep], [r, y], [2.9, y]], KIND.CONCRETE);
    turned([[r - 0.05, y + 1.05], [r - 0.05, y + 1.12], [r - 0.12, y + 1.12]], KIND.METAL, STEEL);
    for (let k = 0; k < 12; k++) { const p = ring(r - 0.08, y + 0.55, k * N / 12); m.box(p, [0.03, 0.55, 0.03], [1, 0], KIND.METAL); }
  }
  // Dishes on the decks, white drums that look out over the country. Which stand where changes; these are typical.
  for (const [y, t, r] of [[31, 0.4, 1.5], [31, 2.2, 1.2], [31, 4.4, 1.5], [40, 1.2, 1.5], [40, 3.6, 1.0], [48, 0.1, 1.2], [48, 5.2, 1.5], [56, 2.8, 1.2], [64, 4.0, 0.9], [64, 1.0, 1.2]]) {
    const deck = DECKS.find(d => d[0] === y)[1], c = [Math.cos(t), Math.sin(t)], o = [(deck - 0.6) * c[0], y + 0.4 + r, (deck - 0.6) * c[1]];
    m.sheet(2, 16, (i, j) => { const a = i / 16 * 2 * Math.PI, q = j === 2 ? 0 : r, d = j ? 0.75 : 0; return [o[0] + c[0] * d - c[1] * q * Math.cos(a), o[1] + q * Math.sin(a), o[2] + c[1] * d + c[0] * q * Math.cos(a)]; }, KIND.PAINT, () => [0, 0], [226, 228, 228]);
  }
  // The disc.
  turned([[2.9, 70.6], [5.2, 72.2], [8.5, 73.4], [8.6, 73.4]], KIND.CONCRETE);
  turned([[8.6, 73.4], [8.6, 74.3]], KIND.CONCRETE); turned([[8.3, 74.3], [8.3, 76.4]], KIND.GLASS); turned([[8.3, 76.4], [8.7, 76.4], [8.7, 77.8], [8.5, 77.8], [8.5, 77.0], [2.7, 77.1]], KIND.CONCRETE);
  turned([[2.75, 84], [0.9, 84.4]], KIND.CONCRETE, undefined, 20);
  // The mast, by turns red and white, thinner the higher; a white drum round it two thirds up.
  const mast = [[84, 1.05], [92, 1.05], [100, 1.0], [108, 0.95], [116, 0.9], [124, 0.85], [132, 0.8], [140, 0.62], [148, 0.55], [156, 0.35], [163, 0.18]];
  for (let k = 0; k + 1 < mast.length; k++) turned([[mast[k][1], mast[k][0]], [mast[k + 1][1], mast[k + 1][0]]], KIND.PAINT, k % 2 ? [232, 231, 228] : [184, 38, 30], 10);
  for (let y = 86; y < 131; y += 3.2) for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + 0.4; m.box([1.5 * Math.cos(t), y, 1.5 * Math.sin(t)], [0.12, 1.3, 0.5], [Math.cos(t), Math.sin(t)], KIND.PAINT, y % 16 < 8 ? [196, 60, 48] : [224, 224, 222]); }
  turned([[0.7, 138], [1.5, 138.2], [1.5, 142.6], [0.7, 142.8]], KIND.PAINT, WHITE, 14);
  for (const y of [84.6, 124, 163.2]) m.box([0, y, 0], [0.22, 0.22, 0.22], [1, 0], KIND.BEACON);
}

// Where the stations stand and people walk round them: no tree grows there. [x, z, x, z, metres to either side].
export const YARDS = [[448.3, -5335, 447.1, -5368, 17], [420, -5280, 420, -5365, 16], [438.2, -5483.4, 435, -5506, 13], [435, -5506, 420.6, -5524, 13], [-1777.9, -8832, -1806, -8876, 17], [-1757, -8844, -1780, -8852, 11], [-2231, -9508, -2248, -9538, 15], [-2207, -9529, -2236, -9546, 10]];
export const onYard = (x, z) => YARDS.some(([a, b, c, d, r]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t) < r; });

// Who waits for a cabin on the stations' floors, or has just left one: { x, z, up: metres over the ground at `foot`, foot,
// since: the year, heading, clip }. along: a share of the way through the hall; side: metres to its right. How many there are is typical.
const WAITS = [
  [LOWER, [[448.3, -5337], [447.1, -5366.6]], [[0.10, 6.2, 'stand'], [0.13, 6.9, 'phone'], [0.22, 7.4, 'stand'], [0.25, 6.6, 'pockets'], [0.44, 6.4, 'stand'], [0.47, 7.2, 'stand'], [0.62, 8.6, 'phone'], [0.16, -6.6, 'stand'], [0.37, -7.4, 'pockets'], [0.40, -6.7, 'stand'], [0.71, -8.0, 'phone']]],
  [BRESTOVAC, [[-1779.0, -8833.7], [-1805.0, -8873.5]], [[0.30, 5.3, 'stand'], [0.34, 5.2, 'pockets'], [0.62, -5.2, 'phone'], [0.66, -5.3, 'stand']]],
  [SUMMIT, [[-2232.7, -9513.1], [-2246.7, -9535.7]], [[0.28, 5.4, 'stand'], [0.32, 5.0, 'phone'], [0.44, 5.5, 'stand'], [0.36, -5.2, 'pockets'], [0.52, -5.0, 'stand'], [0.55, -5.5, 'stand']]],
];
export const waiting = () => WAITS.flatMap(([at, [a, b], people]) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  return people.map(([t, o, clip], i) => ({ x: a[0] + dx * t - dz / l * o, z: a[1] + dz * t + dx / l * o, foot: at.foot, up: at.floor - at.ground, since: 2022, clip, heading: Math.atan2(-dx * Math.sign(o), dz * Math.sign(o)) + (i % 3 - 1) * 0.5 }));
});
