// Three sights whose fronts the city's model leaves blank or gets wrong, built in three.js in its place (web/venues.js draws
// them): the Lotrščak tower, the Art Pavilion and the National and University Library. Their plans and the heights of their
// roofs are the model's own; the fronts, the pavilion's dome and lantern and what is glass and what is stone at the library
// are measured on the photographs of their cards (web/panel.js) and on the City's from the air. The sides no photograph
// here shows are like the ones it does.
import { cover, kit } from './malls.js';

// Tools for a house on axes of its own: u along its front, w to the back of the viewer who faces north, turned by `turn`.
export function frame(m, KIND, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), P = (u, w, y) => [u * c - w * s, y, u * s + w * c];
  const rect = (u0, w0, u1, w1) => [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];
  const area = ring => ring.reduce((t, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return t + x * q - p * z; }, 0);
  // The ring d metres further out, its corners mitred.
  function wider(ring, d) {
    const n = ring.length, sign = area(ring) > 0 ? 1 : -1, out = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l * sign, -(b[0] - a[0]) / l * sign]; };
    return ring.map((b, i) => { const p = out(ring[(i + n - 1) % n], b), q = out(b, ring[(i + 1) % n]), k = d / Math.max(0.3, 1 + p[0] * q[0] + p[1] * q[1]); return [b[0] + (p[0] + q[0]) * k, b[1] + (p[1] + q[1]) * k]; });
  }
  function walls(ring, y0, y1, kind, tone, top = ring) {
    let run = 0;
    ring.forEach((a, i) => { const j = (i + 1) % ring.length, b = ring[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.02) m.quad(P(...a, y0), P(...b, y0), P(...top[j], y1), P(...top[i], y1), kind, kind === KIND.SHEET ? [[y0, run], [y0, run + l], [y1, run + l], [y1, run]] : [[run, y0], [run + l, y0], [run + l, y1], [run, y1]], tone); run += l; });
  }
  function lid(ring, y, kind, tone) { const at = ring.map(q => m.vertex(P(...q, y), [0, 1, 0], kind, q, tone)); for (const t of cover(ring)) m.tri(...t.map(i => at[i])); }
  // A moulding round it: d out, from y0 to y1.
  function band(ring, d, y0, y1, tone, kind = KIND.PAINT) { const o = wider(ring, d); walls(o, y0, y1, kind, tone); walls(o, y1, y1, kind, tone, ring); walls(ring, y0, y0, kind, tone, o); }
  const box = (u, w, y0, y1, lu, lw, kind, tone) => m.box(P(u, w, (y0 + y1) / 2), [lu, (y1 - y0) / 2, lw], [c, s], kind, tone);
  // A thing turned on a lathe: [radius, height] from its foot up.
  const lathe = (u, w, y, profile, kind, tone, n = 10) => m.sheet(profile.length - 1, n, (i, j) => { const a = i / n * 2 * Math.PI, [r, h] = profile[j]; return P(u + Math.sin(a) * r, w - Math.cos(a) * r, y + h); }, kind, (i, j) => [i / n * 6 * profile[j][0], profile[j][1]], tone);
  // One side of the house from a to b, which has the open air on its right: t metres along it, `out` before it.
  function side(a, b) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], on = (t, y, out = 0) => P(a[0] + d[0] * t + d[1] * out, a[1] + d[1] * t - d[0] * out, y);
    const pane = (t0, t1, y0, y1, out, kind, tone) => m.quad(on(t0, y0, out), on(t1, y0, out), on(t1, y1, out), on(t0, y1, out), kind, [[0.03, y0 - y1], [t1 - t0 + 0.03, y0 - y1], [t1 - t0 + 0.03, 0], [0.03, 0]], tone);
    // A round-headed opening `half` wide either way, its arch springing at y1.
    function arch(t, half, y0, y1, out, kind, tone, n = 8) {
      const at = [[t - half, y0], [t + half, y0], ...Array.from({ length: n + 1 }, (_, i) => [t + half * Math.cos(i / n * Math.PI), y1 + half * Math.sin(i / n * Math.PI)])], nor = P(d[1], -d[0], 0);
      const v = at.map(([q, y]) => m.vertex(on(q, y, out), nor, kind, [q - t + half + 0.03, y], tone));
      for (let i = 1; i + 1 < v.length; i++) m.tri(v[0], v[i], v[i + 1]);
    }
    const disc = (t, y, r, out, kind, tone, n = 14) => { const nor = P(d[1], -d[0], 0), v = Array.from({ length: n }, (_, i) => m.vertex(on(t + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI), out), nor, kind, [0, 0], tone)); for (let i = 1; i + 1 < n; i++) m.tri(v[0], v[i], v[i + 1]); };
    // A strip standing before the wall.
    function strip(t0, t1, y0, y1, out, kind, tone) { pane(t0, t1, y0, y1, out, kind, tone); for (const t of [t0, t1]) m.quad(on(t, y0), on(t, y0, out), on(t, y1, out), on(t, y1), kind, null, tone); m.quad(on(t0, y1), on(t1, y1), on(t1, y1, out), on(t0, y1, out), kind, null, tone); }
    // The same place in the house's own axes, for what is turned on a lathe there.
    const at = (t, out = 0) => [a[0] + d[0] * t + d[1] * out, a[1] + d[1] * t - d[0] * out];
    return { l, a, b, faces: [d[1], -d[0]], on, at, pane, arch, disc, strip };
  }
  // Every side of a ring in turn, the open air on its right whichever way the ring runs.
  const sides = (ring, each) => { const r = area(ring) > 0 ? ring : [...ring].reverse(); r.forEach((a, i) => each(side(a, r[(i + 1) % r.length]), i)); };
  return { P, rect, wider, walls, lid, band, box, lathe, side, sides };
}
const DARK = [34, 38, 44];

// ---------- The Lotrščak tower (13th century) ----------
export const LOTRSCAK = { x: -304.6, z: -171.6, foot: [-304, -171], up: 0.8, gids: [89517] };
export function lotrscakMesh(m, KIND) {
  const f = frame(m, KIND), PLASTER = [222, 215, 200], EDGE = [206, 194, 170], IRON = [44, 42, 40];
  const plan = [[-311.1, -167.2], [-300, -165.2], [-298.1, -176], [-309.2, -177.9]].map(([x, z]) => [x - LOTRSCAK.x, z - LOTRSCAK.z]), EAVES = 19.6;
  f.walls(plan, -2, EAVES, KIND.PLASTER, PLASTER);
  f.sides(plan, s => {
    const mid = s.l / 2;
    // The frieze of little arches under the eaves.
    for (let t = 0.35; t < s.l - 0.3; t += 0.62) s.strip(t - 0.11, t + 0.11, EAVES - 0.75, EAVES - 0.2, 0.2, KIND.PLASTER, PLASTER);
    s.strip(0, s.l, EAVES - 0.25, EAVES, 0.24, KIND.PLASTER, PLASTER);
    // From the top down: a pair of round-headed windows, a pair of slits, two small square ones in stone, a door.
    for (const e of [-0.55, 0.55]) { s.arch(mid + e, 0.42, 15.7, 17.1, 0.03, KIND.PAINT, DARK); s.arch(mid + e * 0.42, 0.13, 12.4, 13.5, 0.06, KIND.PAINT, DARK); }
    s.pane(mid - 0.75, mid + 0.75, 12.0, 14.0, 0.02, KIND.PLASTER, EDGE);
    for (const y of [8.8, 4.7]) { s.pane(mid - 0.85, mid + 0.85, y - 0.4, y + 1.6, 0.02, KIND.PLASTER, EDGE); s.pane(mid - 0.35, mid + 0.35, y, y + 1.2, 0.05, KIND.PAINT, DARK); }
    s.arch(mid, 0.8, -1, 2.0, 0.02, KIND.PLASTER, EDGE); s.arch(mid, 0.6, -1, 2.0, 0.05, KIND.PAINT, DARK);
    // The iron ties that hold the old walls together, crossed.
    for (const [t, y] of [[mid - 1.5, 18.1], [mid + 1.4, 18.1], [1.6, 14.4], [s.l - 1.6, 14.7], [1.7, 10.7], [s.l - 1.7, 11.0]]) for (const e of [-1, 1]) m.quad(s.on(t - 0.2 * e, y - 0.42, 0.06), s.on(t - 0.2 * e + 0.08, y - 0.42, 0.06), s.on(t + 0.2 * e + 0.08, y + 0.42, 0.06), s.on(t + 0.2 * e, y + 0.42, 0.06), KIND.PAINT, null, IRON);
  });
  // The low tiled roof, and out of it the eight-sided lantern with its gallery, the gun's lookout.
  const eaves = f.wider(plan, 0.5), eight = r => Array.from({ length: 8 }, (_, i) => [Math.sin((i + 0.5) * Math.PI / 4) * r, -Math.cos((i + 0.5) * Math.PI / 4) * r]);
  f.walls(eaves, EAVES + 0.02, EAVES + 0.1, KIND.PAINT, [110, 70, 52]);
  const crown = f.wider(plan, -3.6);
  f.walls(eaves, EAVES + 0.1, 23, KIND.TILES, [178, 84, 58], crown);
  f.lid(crown, 23, KIND.PAINT, IRON);
  f.lid(eaves, EAVES + 0.02, KIND.PLASTER, PLASTER);
  f.walls(eight(1.75), 22.6, 27.9, KIND.PAINT, [70, 66, 58]);
  f.sides(eight(1.75), s => s.pane(0.22, s.l - 0.22, 24.4, 27.2, 0.03, KIND.PAINT, DARK));
  f.band(eight(1.75), 0.85, 23.0, 23.15, IRON);
  f.band(eight(2.5), 0.05, 24.2, 24.27, IRON);
  eight(2.5).forEach((a, i, all) => { const b = all[(i + 1) % 8]; for (let k = 0; k < 5; k++) f.box(a[0] + (b[0] - a[0]) * k / 5, a[1] + (b[1] - a[1]) * k / 5, 23.1, 24.2, 0.025, 0.025, KIND.PAINT, IRON); });
  f.band(eight(1.75), 0.5, 27.8, 28.05, [58, 56, 50]);
  f.walls(eight(2.25), 28.05, 28.75, KIND.PAINT, [112, 138, 122], eight(0.15));
  f.lathe(0, 0, 28.7, [[0.06, 0], [0.05, 0.5], [0.12, 0.62], [0.02, 0.9]], KIND.METAL, undefined, 6);
}

// ---------- The Art Pavilion (1898) ----------
export const ART = { x: 107.35, z: 669.05, foot: [80, 690], up: -0.37, gids: [52974, 53044] };
export function artMesh(m, KIND) {
  const f = frame(m, KIND, -0.029), YELLOW = [222, 186, 106], PALE = [232, 206, 142], ZINC = [150, 160, 170], WHITE = [206, 205, 198], BELT = 5.4;
  const urn = (u, w, y, k = 1, tone = [112, 122, 132]) => f.lathe(u, w, y, [[0.3, 0], [0.16, 0.25], [0.44, 0.7], [0.32, 1.0], [0.06, 1.35]].map(q => q.map(v => v * k)), KIND.PAINT, tone, 8);
  // A wing or the like: rusticated below, plaster over a belt, a cornice at `top` and a low wall round the roof.
  function storeys(ring, top, wall = 0.75, foot = -1.5) {
    f.walls(ring, foot, BELT, KIND.STONE, YELLOW);
    f.band(ring, 0.22, BELT - 0.15, BELT + 0.25, PALE);
    f.walls(ring, BELT, top + wall, KIND.PLASTER, YELLOW);
    f.band(ring, 0.16, top - 1.35, top - 1.2, PALE);
    f.band(ring, 0.34, top - 0.55, top - 0.25, PALE);
    f.band(ring, 0.62, top - 0.25, top, PALE);
    if (wall) f.band(ring, 0.1, top + wall - 0.14, top + wall, PALE);
  }
  const wings = f.rect(-26.4, -6.2, 26.4, 6.2), block = f.rect(-8.6, -7.6, 8.6, 7.5);
  storeys(wings, 13.5);
  // Its bays: pilasters with an urn over each, a door below, a panel and a medallion above.
  for (const [a, b] of [[[26.4, 6.2], [8.6, 6.2]], [[-8.6, 6.2], [-26.4, 6.2]], [[-26.4, -6.2], [-8.6, -6.2]], [[8.6, -6.2], [26.4, -6.2]], [[26.4, -6.2], [26.4, 6.2]], [[-26.4, 6.2], [-26.4, -6.2]]]) {
    const s = f.side(a, b), end = s.l < 14, n = end ? 3 : 4, step = (s.l - 1.4) / n;
    for (let k = 0; k <= n; k++) {
      const t = 0.7 + k * step;
      s.strip(t - 0.5, t + 0.5, BELT + 0.25, 12.15, 0.2, KIND.PLASTER, PALE);
      const d = t / s.l;
      urn((a[0] + (b[0] - a[0]) * d) * 0.985, (a[1] + (b[1] - a[1]) * d) * 0.94, 14.25);
      if (k === n) continue;
      const mid = t + step / 2;
      s.arch(mid, 0.95, -1, 2.9, 0.03, KIND.PAINT, PALE); s.arch(mid, 0.72, -1, 2.9, 0.06, KIND.PAINT, DARK);
      s.strip(mid - 1.05, mid + 1.05, 6.6, 8.6, 0.06, KIND.PLASTER, PALE); s.pane(mid - 0.85, mid + 0.85, 6.8, 8.4, 0.07, KIND.PLASTER, YELLOW);
      s.disc(mid, 10.4, 0.62, 0.08, KIND.PAINT, PALE); s.disc(mid, 10.4, 0.42, 0.1, KIND.PAINT, YELLOW);
    }
  }
  // Glass roofs over the halls in the wings.
  for (const e of [-1, 1]) {
    const q = [[e * 8.6, 5.1], [e * 25.2, 5.1], [e * 25.2, -5.1], [e * 8.6, -5.1]], r = [[e * 8.6, 0], [e * 22.6, 0]], y = 14.1, top = 16.3;
    f.lid(f.rect(e * 8.6, -6.2, e * 26.4, 6.2), y - 0.05, KIND.PAINT, ZINC);
    for (const [a, b, c, d] of [[q[0], q[1], r[1], r[0]], [q[2], q[3], r[0], r[1]]]) m.quad(f.P(...a, y), f.P(...b, y), f.P(...c, top), f.P(...d, top), KIND.LIGHTS, [[0, 0], [16.6, 0], [14, 5.5], [0, 5.5]]);
    m.quad(f.P(...q[1], y), f.P(...q[2], y), f.P(...r[1], top), f.P(...r[1], top), KIND.LIGHTS, [[0, 0], [10.2, 0], [5.1, 3.4], [5.1, 3.4]]);
  }
  // The middle: a square block, on it the eight-sided drum, at its corners four turrets.
  storeys(block, 18.4, 0.6);
  f.lid(block, 18.95, KIND.PAINT, ZINC);
  const drum = (a, b) => [[-a, b], [-b, a], [-b, -a], [-a, -b], [a, -b], [b, -a], [b, a], [a, b]];
  f.walls(drum(4.3, 7.75), 18.9, 20.5, KIND.PLASTER, YELLOW);
  f.band(drum(4.3, 7.75), 0.08, 20.4, 20.5, PALE);
  f.lid(drum(4.3, 7.75), 20.5, KIND.PLASTER, PALE);
  f.walls(drum(4.1, 7.3), 20.5, 23.2, KIND.PLASTER, YELLOW);
  f.sides(drum(4.1, 7.3), s => { for (const t of [0.4, s.l - 0.4]) s.strip(t - 0.35, t + 0.35, 20.7, 23.1, 0.1, KIND.PLASTER, PALE); });
  f.band(drum(4.1, 7.3), 0.42, 23.1, 23.55, ZINC);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    f.box(a * 7.5, b * 6.5, 18.9, 21.6, 0.95, 0.95, KIND.PLASTER, YELLOW); f.band(f.rect(a * 7.5 - 0.95, b * 6.5 - 0.95, a * 7.5 + 0.95, b * 6.5 + 0.95), 0.14, 21.4, 21.65, PALE);
    f.box(a * 7.5, b * 6.5, 21.6, 23.2, 0.66, 0.66, KIND.PLASTER, PALE);
    f.lathe(a * 7.5, b * 6.5, 23.2, [[0.72, 0], [0.66, 0.35], [0.4, 0.75], [0.03, 0.9]], KIND.PAINT, [92, 104, 116], 8);
  }
  // The dome of glass: its eight faces curve in until the four between the long ones run out.
  const R = 8, high = 23.55, bend = j => { const a = j / R * Math.PI / 2; return [4.1 + 3.45 * Math.cos(a), high + 4.65 * Math.sin(a), 3.45 * a + 0.6 * j / R]; };
  for (let k = 0; k < 4; k++) {
    const turn = ([u, w]) => (k === 0 ? [u, w] : k === 1 ? [-w, u] : k === 2 ? [-u, -w] : [w, -u]);
    m.sheet(R, 1, (i, j) => { const [b, y] = bend(j); return f.P(...turn([i ? 4.1 : -4.1, b]), y); }, KIND.LIGHTS, (i, j) => [i * 8.2, bend(j)[2]]);
    m.sheet(R, 1, (i, j) => { const [b, y] = bend(j); return f.P(...turn(i ? [b, 4.1] : [4.1, b]), y); }, KIND.LIGHTS, (i, j) => [(i ? 1 : -1) * (bend(j)[0] - 4.1) * 0.707, bend(j)[2]]);
    for (const [u0, w0] of [[4.1, 1], [-4.1, 1]]) m.sheet(R, 1, (i, j) => { const [b, y] = bend(j); return f.P(...turn([u0 + (i ? 0.16 : -0.16), b * w0 + 0.05]), y + 0.05); }, KIND.PAINT, () => [0, 0], ZINC);
    f.lathe(...turn([4.1, 4.1]), 28.3, [[0.35, 0], [0.2, 0.4], [0.42, 0.8], [0.05, 1.25]], KIND.PAINT, ZINC, 6);
    for (let q = -1; q < 2; q += 1) f.lathe(...turn([q * 2.05, 7.45]), 23.5, [[0.28, 0], [0.34, 0.45], [0.08, 0.95]], KIND.PAINT, ZINC, 6);
  }
  const top = f.rect(-4.1, -4.1, 4.1, 4.1), neck = f.rect(-1.15, -1.15, 1.15, 1.15);
  f.band(top, 0.22, 28.1, 28.4, ZINC);
  f.walls(top, 28.4, 29.7, KIND.LIGHTS, undefined, neck);
  f.walls(neck, 29.6, 30.4, KIND.PAINT, ZINC); f.band(neck, 0.18, 30.3, 30.5, ZINC); f.lid(neck, 30.5, KIND.PAINT, ZINC);
  for (let k = 0; k < 8; k++) f.box(Math.sin(k * Math.PI / 4 + 0.39) * 0.85, Math.cos(k * Math.PI / 4 + 0.39) * 0.85, 30.5, 32.1, 0.1, 0.1, KIND.PAINT, [112, 122, 132]);
  f.lathe(0, 0, 32.05, [[1.2, 0], [1.2, 0.2], [1.02, 0.55], [0.55, 0.95], [0.2, 1.25], [0.13, 1.6]], KIND.PAINT, ZINC, 12);
  f.lathe(0, 0, 33.6, [[0.05, 0], [0.24, 0.24], [0.05, 0.48], [0.02, 1.1]], KIND.PAINT, [214, 168, 60], 8);
  // Towards the station: the great window under a gable, with a balcony over three blind arches.
  storeys(f.rect(-8, 7.5, 8, 14), 13.4, 0.3);
  const bay = f.rect(-6, 14, 6, 15.3);
  storeys(bay, 13.4, 0);
  const gable = (w, y, rise, half, tone, kind) => { const i = [[-half, y], [half, y], [0, y + rise]].map(([u, h]) => m.vertex(f.P(u, w, h), [0, 0, 1], kind, [u, h], tone)); m.tri(...i); };
  const pitch = (w0, w1, half, y, rise) => { for (const e of [-1, 1]) m.quad(f.P(e * half, w0, y), f.P(e * half, w1, y), f.P(0, w1, y + rise), f.P(0, w0, y + rise), KIND.ROOF, [[0, 0], [w1 - w0, 0], [w1 - w0, half], [0, half]], [150, 160, 170]); };
  const rake = (w, half, y, rise, d) => { for (const e of [-1, 1]) { const q = (u, h, o) => f.P(e * u, w + o, h); m.quad(q(half, y, d), q(0, y + rise, d), q(0, y + rise + 0.55, d), q(half + 0.7, y + 0.1, d), KIND.PAINT, null, PALE); m.quad(q(half, y, 0), q(0, y + rise, 0), q(0, y + rise, d), q(half, y, d), KIND.PAINT, null, PALE); m.quad(q(half + 0.7, y + 0.1, -0.4), q(0, y + rise + 0.55, -0.4), q(0, y + rise + 0.55, d), q(half + 0.7, y + 0.1, d), KIND.PAINT, null, PALE); } };
  gable(15.3, 13.4, 3.1, 6, YELLOW, KIND.PLASTER); rake(15.3, 6, 13.4, 3.1, 0.6);
  pitch(7.5, 15.3, 7.9, 13.6, 3.1);
  const face = f.side([6, 15.3], [-6, 15.3]);
  for (const [a, b, y0, y1] of [[2.6, 4.05, 6.0, 9.3], [4.9, 7.1, 6.0, 9.3], [7.95, 9.4, 6.0, 9.3], [2.6, 4.05, 10.3, 12.2], [4.9, 7.1, 10.3, 12.2], [7.95, 9.4, 10.3, 12.2]]) { face.pane(a - 0.14, b + 0.14, y0 - 0.1, y1 + 0.14, 0.05, KIND.PAINT, PALE); face.pane(a, b, y0, y1, 0.08, KIND.GLASS); }
  for (const t of [4.47, 7.52]) face.strip(t - 0.24, t + 0.24, 5.7, 12.4, 0.3, KIND.PLASTER, PALE);
  face.arch(6, 1.25, 9.35, 9.4, 0.32, KIND.PAINT, PALE); face.arch(6, 0.8, 9.45, 9.5, 0.36, KIND.PAINT, [120, 84, 40]);
  for (const t of [0.95, 11.05]) { face.strip(t - 0.75, t + 0.75, 5.7, 12.1, 0.18, KIND.PLASTER, YELLOW); face.disc(t, 10.9, 0.68, 0.24, KIND.PAINT, PALE); face.disc(t, 10.9, 0.44, 0.27, KIND.PAINT, YELLOW); }
  for (const [t, h] of [[3.35, 0.62], [6, 1.0], [8.65, 0.62]]) { face.arch(t, h + 0.22, -1, 2.6, 0.04, KIND.PAINT, PALE); face.arch(t, h, -1, 2.6, 0.07, KIND.PLASTER, YELLOW); }
  // The city's arms in the gable, between two figures.
  face.disc(6, 14.75, 0.75, 0.12, KIND.PAINT, PALE); for (const e of [-1.5, 1.5]) face.disc(6 + e, 14.2, 0.42, 0.1, KIND.PAINT, PALE);
  f.box(0, 16.0, 5.05, 5.4, 5.2, 0.75, KIND.STONE, WHITE); f.box(0, 16.65, 6.3, 6.46, 5.2, 0.12, KIND.PAINT, WHITE);
  for (let u = -5; u <= 5.01; u += 0.42) f.box(u, 16.65, 5.4, 6.3, 0.07, 0.07, KIND.PAINT, WHITE);
  for (const [u, w] of [[-4.6, 15], [4.6, 15], [-7.4, 13.4], [7.4, 13.4]]) urn(u, w, 13.8, 1.15);
  // Towards the town: the way in, a flight of steps up to it, lower rooms either side.
  storeys(f.rect(-8.9, -13.8, 8.9, -7.6), 9.5, 0.2);
  f.lid(f.rect(-8.9, -13.8, 8.9, -7.6), 9.65, KIND.PAINT, ZINC);
  storeys(f.rect(-4.5, -14.7, 4.5, -7.6), 13.1, 0);
  gable(-14.7, 13.1, 2.9, 4.5, YELLOW, KIND.PLASTER); rake(-14.7, 4.5, 13.1, 2.9, -0.5); pitch(-14.7, -7.6, 4.5, 13.1, 2.9);
  const north = f.side([-4.5, -14.7], [4.5, -14.7]);
  for (const [t, h] of [[1.9, 0.6], [4.5, 0.85], [7.1, 0.6]]) { north.arch(t, h + 0.2, 5.6, 9.3, 0.05, KIND.PAINT, PALE); north.arch(t, h, 5.6, 9.3, 0.08, KIND.PAINT, DARK); }
  for (let k = 0; k < 9; k++) f.box(0, -16.7 + k * 0.23, 1, 2.75 + (k + 1) * 0.3, 4.3, 2 - k * 0.23, KIND.STONE, WHITE);
  for (const e of [-1, 1]) f.box(e * 4.6, -16.7, 1, 5.9, 0.32, 2.1, KIND.STONE, WHITE);
}

// ---------- The National and University Library (1995) ----------
export const NSK = { x: 21, z: 1810, foot: [-50, 1880], gids: [298673] };
// Its blocks from the highest down: the plan, the height of the roof, of what the walls are and where they begin.
const TOWER = [[-12.3, 1804], [25.5, 1803.5], [25.9, 1828], [30.7, 1828], [31, 1841.5], [-11.3, 1842.4]];
const CUBE = [[20.4, 1777.5], [50.1, 1777], [50.5, 1804], [21, 1804.5]];
const SOUTH = [[25.5, 1804.3], [55.9, 1803.2], [56.7, 1840.9], [26.1, 1841.6]];
const NORTH = [[-13.7, 1774.5], [20.4, 1773.7], [21, 1804.2], [-12.3, 1804.4]];
const LOW = [[-22.3, 1800.6], [-13, 1793], [-11.3, 1842.5], [44.4, 1841.1], [44.8, 1859], [14.5, 1860], [14.3, 1852], [-21.1, 1853]];
const WEST = [[-51, 1801.2], [-22.3, 1800.6], [-21.1, 1853], [14.3, 1852], [14.5, 1860], [13.5, 1864], [10.5, 1867.2], [7, 1868.6], [-0.7, 1869], [-0.7, 1878], [-45.2, 1879], [-46.4, 1811], [-51, 1811], [-54, 1809], [-55.2, 1806], [-54, 1803]];
const GARDEN = [[-0.7, 1868.8], [14.5, 1859.8], [32.5, 1859.5], [32.9, 1876.5], [-0.7, 1878]];
const PLINTH = [[32.5, 1859.4], [44.8, 1858.9], [44.4, 1841.1], [56.7, 1840.8], [57.8, 1875.7], [58.5, 1891.5], [62.8, 1891.5], [64, 1918], [46, 1900.9], [45.3, 1876.1], [32.9, 1876.5]];
const DECK = [[6.3, 1739.4], [54.5, 1737.8], [70.9, 1737.3], [70.9, 1747.2], [72, 1796.3], [73.4, 1844.2], [74.1, 1900], [74.9, 1929.5], [73.1, 1929.5], [64, 1918], [62.8, 1891.5], [58.5, 1891.5], [57.8, 1875.7], [56.7, 1840.8], [55.9, 1803.2], [50.5, 1803.4], [50.1, 1777], [20.4, 1777.4], [20.4, 1773.7], [7.3, 1774]];
const SHOPS = [[72, 1796.3], [82.2, 1796], [83.7, 1844.2], [84, 1852.9], [85.5, 1899.6], [74.1, 1900], [73.4, 1844.2]];
export const LIBRARY = [[TOWER, 43.1], [CUBE, 37], [SOUTH, 33.2], [NORTH, 33.2], [LOW, 25.2], [WEST, 20.6], [GARDEN, 16.1], [PLINTH, 7.6], [DECK, 6.2], [SHOPS, 6.4]];
export function nskMesh(m, KIND) {
  const { p, walls, roof, ledge } = kit(m, KIND, NSK), STONE = [233, 219, 204], CAP = [214, 206, 196], STEEL = [74, 80, 84], WHITE = [222, 220, 214];
  const line = (ring, i, y0, y1, kind, tone) => { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.quad(p(a, y0), p(b, y0), p(b, y1), p(a, y1), kind, [[0, y0], [l, y0], [l, y1], [0, y1]], tone); };
  // A pane before the wall from a to b: from the share t0 of it to t1.
  const pane = (a, b, t0, t1, y0, y1, out, kind, tone) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l * out, -(b[0] - a[0]) / l * out], q = t => [a[0] + (b[0] - a[0]) * t + n[0], a[1] + (b[1] - a[1]) * t + n[1]]; m.quad(p(q(t0), y0), p(q(t1), y0), p(q(t1), y1), p(q(t0), y1), kind, [[0, y0], [l * (t1 - t0), y0], [l * (t1 - t0), y1], [0, y1]], tone); };
  // A roof with a court let into it, its paving as deep as the shadow in it says.
  function court(ring, x, z, l, w, y = 33.2, deep = 4.6) {
    const hole = [[x - l, z - w], [x + l, z - w], [x + l, z + w], [x - l, z + w]];
    ring.forEach((a, i) => { const j = (i + 1) % 4, q = [a, ring[j], hole[j], hole[i]]; m.quad(...q.map(v => p(v, y)), KIND.PHOTO, q.map(v => [v[0] - NSK.x, v[1] - NSK.z]), CAP); });
    walls(hole, y - deep, y, KIND.GLASS); roof(hole, y - deep); ledge(hole, y, 0.55, -0.3, CAP);
  }
  // The tower of the books, plain stone with one low band of glass.
  walls(TOWER, 20, 43.1, KIND.STONE, STONE); roof(TOWER, 43.1); ledge(TOWER, 43.1, 0.7, 0.5, CAP);
  pane([31, 1841.5], [-11.3, 1842.4], 0.42, 1, 27.2, 28.6, 0.08, KIND.GLASS);
  m.box(p([6.3, 1817.6], 44.6), [9.4, 1.5, 3.7], [1, -0.02], KIND.PANEL, [150, 150, 146]); m.box(p([6, 1809.8], 44.2), [5.4, 1.1, 1.6], [1, -0.02], KIND.PANEL, [170, 172, 172]);
  // The cube of glass, its steel edge standing over the roof.
  walls(CUBE, 5, 37, KIND.GLASS); roof(CUBE, 36.6); ledge(CUBE, 36.4, 0.9, 0.7, STEEL);
  // Before it to the south and beside it to the west: stone, with a tall window to the street and glass to the park.
  walls(SOUTH, 5, 33.2, KIND.STONE, STONE); court(SOUTH, 33.4, 1820.8, 5.4, 11.6); ledge(SOUTH, 33.2, 0.7, 0.5, CAP);
  pane([55.9, 1803.2], [56.7, 1840.9], 0.29, 0.62, 9, 24, 0.1, KIND.GLASS);
  NORTH.forEach((_, i) => line(NORTH, i, -1.5, 33.2, i === 0 ? KIND.GLASS : KIND.STONE, STONE)); court(NORTH, 8.4, 1794.6, 7.4, 6.4); ledge(NORTH, 33.2, 0.7, 0.5, CAP);
  // The reading rooms' lower house, all glass, a white edge round its roof.
  walls(LOW, 5, 25.2, KIND.GLASS); roof(LOW, 25.2); ledge(LOW, 25.2, 0.8, 0.7, WHITE);
  // The west house: stone over the street, bands of glass between shelves towards the south.
  walls(WEST, -1.5, 20.6, KIND.STONE, STONE); roof(WEST, 20.6); ledge(WEST, 20.6, 0.8, 0.6, CAP);
  for (const y of [8.6, 12.6, 16.6]) pane([-45.2, 1879], [-46.4, 1811], 0.06, 0.94, y, y + 1.5, 0.08, KIND.GLASS);
  const shed = [[-39, 1852], [-21.2, 1852.2], [-20.7, 1871], [-38.5, 1871.5]];
  walls(shed, 20, 25.8, KIND.PANEL, [176, 176, 172]); roof(shed, 25.8); ledge(shed, 25.8, 0.4, 0.3, CAP);
  walls(GARDEN, -1.5, 16.1, KIND.GLASS); roof(GARDEN, 16.1); ledge(GARDEN, 16.1, 0.7, 0.5, CAP);
  pane([-45.2, 1879], [-0.7, 1878], 0.01, 0.99, 1, 19.4, -0.08, KIND.GLASS);
  for (let y = 4.4; y < 20; y += 3.1) m.box(p([-22.9, 1879.1], y), [22.3, 0.09, 0.75], [1, -0.0225], KIND.PAINT, WHITE);
  for (let y = 4.4; y < 15; y += 3.1) m.box(p([16.1, 1877.9], y), [16.8, 0.09, 0.75], [1, -0.045], KIND.PAINT, WHITE);
  // The terraces it all stands on, and the shops under them along the avenue.
  walls(PLINTH, -1.5, 7.6, KIND.STONE, STONE); roof(PLINTH, 7.6); ledge(PLINTH, 7.6, 0.9, 0.3, CAP);
  walls(DECK, -1.5, 6.2, KIND.STONE, STONE); roof(DECK, 6.2);
  walls(SHOPS, -1.5, 6.4, KIND.STONE, STONE); roof(SHOPS, 6.4);
  for (const [a, b] of [[[82.2, 1796], [83.7, 1844.2]], [[84, 1852.9], [85.5, 1899.6]]]) pane(a, b, 0.03, 0.97, 0.2, 4.2, 0.08, KIND.GLASS);
  ledge([[54.5, 1737.8], [6.3, 1739.4], [6.32, 1739.5], [54.5, 1737.9]], 6.2, 0.95, 0.25, CAP);
}
