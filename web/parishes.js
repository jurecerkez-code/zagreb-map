// The old parish churches the quarters of the city are known by, each on its hill or its green: Stenjevec, Granešina, Vrapče,
// Sesvete, Klara and Gračani, and two from before the war, the Holy Family by Držićeva and Saint Nicholas Tavelić in Kustošija.
// Plans, towers and ridges are the City's 3D model's, whose steps are read back into slopes; fronts and colours are measured on
// the photographs of their cards (web/panel.js), roofs on the City's from the air. Sides no photograph shows are like the ones
// it does. web/venues.js draws them in one mesh of their own, once somebody comes near.
import { chapel, round } from './churches.js';

const DARK = [44, 42, 42], WHITE = [222, 218, 208], GOLD = [204, 164, 72], IRON = [58, 60, 62];

// What they have in common, on the axes of one church.
export function parish(m, KIND, turn) {
  const p = chapel(m, KIND, turn), scaled = (ring, [cu, cw], k) => ring.map(([u, w]) => [cu + (u - cu) * k, cw + (w - cw) * k]);
  // A helm with flat sides over a ring: [how much of the ring, height] from its eaves up.
  const helm = (ring, c, steps, tone, kind = KIND.SHEET) => { for (let i = 0; i + 1 < steps.length; i++) p.walls(scaled(ring, c, steps[i][0]), steps[i][1], steps[i + 1][1], kind, tone, scaled(ring, c, Math.max(0.004, steps[i + 1][0]))); };
  // A roof from any ring up to a ridge between a and b: every corner climbs to the nearest place on it.
  function roofed(ring, a, b, y, top, tone, { over = 0.5, kind = KIND.TILES } = {}) {
    const d = [b[0] - a[0], b[1] - a[1]], l2 = d[0] ** 2 + d[1] ** 2 || 1, up = q => { const k = Math.min(1, Math.max(0, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l2)); return [a[0] + d[0] * k, a[1] + d[1] * k]; };
    p.walls(p.wider(ring, over), y - over * 0.4, top, kind, tone, ring.map(up)); p.walls(ring, y - over * 0.5 - 0.3, y - over * 0.3, KIND.PLASTER, tone.map(v => v * 0.8), p.wider(ring, over));
  }
  // An opening with a pointed arch, flat on the wall: a dark field, a frame round it.
  function lancet(s, t, half, y0, y1, out, kind, tone, frame = null) {
    const fan = (h, a, b, o, k, c) => { const at = [[t - h, a], [t + h, a], [t + h, b], [t + h * 0.72, b + h * 0.9], [t, b + h * 1.7], [t - h * 0.72, b + h * 0.9], [t - h, b]], nor = m.normal(s.on(0, 0, 0), s.on(0, 0, 1)), v = at.map(([q, y]) => m.vertex(s.on(q, y, o), nor, k, [(q - t + h) / 0.8, (y - a) / 0.9], c)); for (let i = 1; i + 1 < v.length; i++) m.tri(v[0], v[i], v[i + 1]); };
    if (frame) fan(half + 0.2, y0 - 0.2, y1, out, KIND.PLASTER, frame); fan(half, y0, y1, out + 0.03, kind, tone);
  }
  const clock = (s, t, y, r, out) => { s.disc(t, y, r * 1.14, out, KIND.PAINT, IRON, 18); s.disc(t, y, r, out + 0.03, KIND.PAINT, [232, 230, 222], 18); for (let k = 0; k < 12; k++) { const a = k / 6 * Math.PI; s.disc(t + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * 0.08, out + 0.05, KIND.PAINT, DARK, 6); } s.pane(t - r * 0.05, t + r * 0.05, y, y + r * 0.66, out + 0.05, KIND.PAINT, DARK); s.pane(t - r * 0.45, t, y - r * 0.05, y + r * 0.05, out + 0.05, KIND.PAINT, DARK); };
  // A front that draws in along two curves, from `a` either way of c at y0 to `b` at y1.
  function sweep(s, c, a, b, y0, y1, tone, trim) {
    const edge = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [a - (a - b) * Math.sin(k * Math.PI / 2) ** 0.8, y0 + (y1 - y0) * (1 - Math.cos(k * Math.PI / 2))]; });
    for (let i = 0; i < 8; i++) for (const e of [-1, 1]) {
      const [p0, p1] = [edge[i], edge[i + 1]], q = (h, y, o) => s.on(c + e * h, y, o);
      for (const o of [0, -0.6]) m.quad(q(b - 0.2, p0[1], o), q(p0[0], p0[1], o), q(p1[0], p1[1], o), q(b - 0.2, p1[1], o), KIND.PLASTER, [[b, p0[1]], p0, p1, [b, p1[1]]], tone);
      m.quad(q(p0[0], p0[1], -0.6), q(p0[0], p0[1], 0.2), q(p1[0], p1[1], 0.2), q(p1[0], p1[1], -0.6), KIND.PLASTER, null, trim); m.quad(q(p0[0] - 0.32, p0[1], 0.2), q(p0[0], p0[1], 0.2), q(p1[0], p1[1], 0.2), q(p1[0] - 0.32, p1[1], 0.2), KIND.PLASTER, null, trim);
    }
  }
  // White stones up a tower's corners, long and short.
  const quoins = (s, y0, y1, tone, { long = 0.8, short = 0.5, high = 0.45, out = 0.06 } = {}) => { for (let y = y0, k = 0; y < y1 - 0.1; y += high, k++) { const l = k % 2 ? long : short; s.pane(0, l, y + 0.02, Math.min(y1, y + high) - 0.02, out, KIND.PLASTER, tone); s.pane(s.l - l, s.l, y + 0.02, Math.min(y1, y + high) - 0.02, out, KIND.PLASTER, tone); } };
  return { ...p, helm, roofed, lancet, clock, sweep, quoins };
}

// ---------- The Assumption in Stenjevec (1758) ----------
export const STENJEVEC = { x: -7050, z: 156, foot: [-7046, 158], gids: [256872], see: 3500 };
export function stenjevecMesh(m, KIND) {
  const p = parish(m, KIND, 0.12), FIELD = [180, 124, 80], TILE = [138, 82, 66], HELM = [66, 82, 72], SASH = [70, 66, 62], EAVE = 10.3, MID = 2.8;
  const body = [[-15.3, -4.3], [8.6, -4.8], [12.9, -4.5], [15, -0.7], [15.8, 3.9], [13.4, 8.5], [8.5, 9.2], [-15.2, 10.6]];
  p.each(body, (s, to) => {
    if (to === 'w') return;
    p.storey(s, 0, s.l, -1.5, EAVE, { at: s.l > 12 ? p.bays(1.5, s.l - 0.5, 4) : [], tone: FIELD, trimTone: WHITE, half: 0.75, sill: 4.4, head: 7, round: true, trim: 0.26, sash: SASH, panes: [2, 3] }); s.strip(0, s.l, -1.5, 0.9, 0.1, KIND.PLASTER, WHITE); s.strip(0, s.l, EAVE - 0.7, EAVE, 0.3, KIND.PLASTER, WHITE);
    for (const t of s.l > 12 ? [0.4, s.l * 0.26, s.l * 0.51, s.l * 0.76, s.l - 0.4] : [0.3, s.l - 0.3]) s.strip(t - 0.35, t + 0.35, 0.9, EAVE - 0.7, 0.1, KIND.PLASTER, WHITE);
  });
  p.roofed([[-14.7, -4.4], [8.6, -4.8], [12.9, -4.5], [15, -0.7], [15.8, 3.9], [13.4, 8.5], [8.5, 9.4], [-14.7, 10.4]], [-14.9, MID], [8.2, MID], EAVE, 17.5, TILE);
  // The front: four flat posts, a window over the door, a niche either side, and over the ledge two curves up to a small pediment.
  const s = p.side([-15.5, 10.9], [-15.5, -4.3]), L = s.l, c = L / 2, wall = (t0, t1, y0, y1, o = {}) => p.storey(s, t0, t1, y0, y1, { tone: FIELD, trimTone: WHITE, sash: SASH, ...o });
  wall(0, c - 2.7, -1.5, EAVE, { at: [c - 4.9], half: 0.75, sill: 4.3, head: 6.8, round: true, trim: 0.24, glass: KIND.PLASTER, sash: [172, 92, 74], deep: 0.4 }); wall(c + 2.7, L, -1.5, EAVE, { at: [c + 4.9], half: 0.75, sill: 4.3, head: 6.8, round: true, trim: 0.24, glass: KIND.PLASTER, sash: [172, 92, 74], deep: 0.4 });
  wall(c - 2.7, c + 2.7, -1.5, 4, { at: [c], half: 0.95, sill: 0, head: 2.9, trim: 0.3, glass: KIND.PAINT, sash: [70, 48, 36] }); wall(c - 2.7, c + 2.7, 4, EAVE, { at: [c], half: 1.2, sill: 4.8, head: 7.6, round: true, trim: 0.3, panes: [4, 6] });
  s.strip(0, L, -1.5, 0.8, 0.12, KIND.PLASTER, WHITE); for (const q of [-7.1, -2.75, 2.75, 7.1]) p.pilaster(s, c + q, 0.5, 0.8, EAVE, 0.2, WHITE);
  p.entablature(s, 0, L, EAVE, 1.3, 0.14, WHITE, { step: 30, reach: 0.4 });
  p.sweep(s, c, 7.1, 3.0, 11.6, 16.1, FIELD, WHITE); p.face(s, c - 7, c + 7, 9.6, 11.7, -0.6, KIND.PLASTER, FIELD); wall(c - 3, c + 3, 11.6, 16.2, { at: [c], half: 0.8, sill: 12.5, head: 14.1, round: true, trim: 0.26, glass: KIND.PLASTER, sash: [196, 150, 84] });
  for (const e of [-1, 1]) { p.pilaster(s, c + e * 2.65, 0.36, 11.6, 16.1, 0.16, WHITE); s.disc(c + e * 4.9, 12.7, 0.5, 0.05, KIND.PLASTER, WHITE); s.disc(c + e * 4.9, 12.7, 0.34, 0.07, KIND.PAINT, DARK); s.disc(c + e * 6.7, 12.5, 0.66, 0.24, KIND.PLASTER, WHITE); p.urn(...s.at(c + e * 7, -0.2), 13.0, 0.75, [70, 62, 56]); }
  s.strip(c - 3.3, c + 3.3, 16.1, 16.5, 0.4, KIND.PLASTER, WHITE); p.gable(s, c - 3.3, c + 3.3, 16.5, 1.7, 0.1, FIELD, WHITE, { deep: 0.4, high: 0.32 }); m.quad(s.on(c - 3.3, 11.6, -0.6), s.on(c + 3.3, 11.6, -0.6), s.on(c + 3.3, 16.5, -0.6), s.on(c - 3.3, 16.5, -0.6), KIND.PLASTER, null, FIELD); m.quad(s.on(c - 3.3, 16.5, -0.6), s.on(c + 3.3, 16.5, -0.6), s.on(c, 18.2, -0.6), s.on(c, 18.2, -0.6), KIND.PLASTER, null, FIELD); p.cross(...s.at(c, -0.2), 18.3, 1.9, IRON);
  // The tower: five fields framed in white, the bells' twin windows, a clock on every side.
  const ring = p.rect(-15.3, -10.9, -9, -4.5), at = [-12.15, -7.7], TOP = 28;
  p.each(ring, q => {
    for (let k = 0; k < 5; k++) { const y0 = k ? 1 + k * 4.95 : -1.5, y1 = k === 4 ? TOP : 1 + (k + 1) * 4.95; p.storey(q, 0, q.l, y0, y1, k === 4 ? { at: [q.l / 2 - 0.55, q.l / 2 + 0.55], half: 0.4, sill: y0 + 1.2, head: y0 + 2.8, round: true, tone: FIELD, trim: 0.14, trimTone: [170, 150, 116], sash: DARK, panes: [1, 6] } : { at: [q.l / 2], half: 0.28, sill: y0 + 2.2 + (k ? 0 : 2), head: y0 + 3.1 + (k ? 0 : 2), tone: FIELD, trim: 0.2, trimTone: WHITE, sash: DARK, panes: [1, 1] }); q.strip(0, q.l, y1 - 0.55, y1, 0.08, KIND.PLASTER, WHITE); }
    for (const t of [0.42, q.l - 0.42]) q.strip(t - 0.42, t + 0.42, -1.5, TOP, 0.08, KIND.PLASTER, WHITE);
    p.clock(q, q.l / 2, 25.9, 0.95, 0.16); p.entablature(q, 0, q.l, 27.2, 0.9, 0.1, WHITE, { step: 30, reach: 0.4 });
  });
  p.helm(ring, at, [[1.16, 28], [0.84, 29.2], [0.62, 30.8], [0.05, 39]], HELM); p.lathe(...at, 38.8, [[0.05, 0], [0.32, 0.3], [0.32, 0.55], [0.05, 0.85]], KIND.PAINT, HELM, 8); p.cross(...at, 39.8, 1.9, IRON);
}

// ---------- The Nativity of Mary in Granešina (1886) ----------
// A small brick-gothic church on its hill, plastered yellow, under a slate spire.
export const GRANESINA = { x: 6023, z: -3888, foot: [6023, -3888], gids: [58109], see: 3500 };
export function granesinaMesh(m, KIND) {
  const p = parish(m, KIND, -0.165), FIELD = [200, 174, 110], TRIM = [168, 132, 84], TILE = [148, 90, 70], SLATE = [92, 92, 94], SASH = [66, 62, 58], EAVE = 10.2;
  const walls = (ring, y1, at, o) => p.each(ring, s => { p.storey(s, 0, s.l, -1.5, y1, { tone: FIELD }); s.strip(0, s.l, -1.5, 0.8, 0.12, KIND.PLASTER, TRIM); s.strip(0, s.l, y1 - 0.4, y1, 0.18, KIND.PLASTER, TRIM); at(s, o); });
  const nave = [[-10, -4.4], [13, -4.4], [15.5, -1.8], [15.4, 1.8], [13, 4.4], [-10, 4.4]];
  walls(nave, EAVE, s => { if (s.l > 12) for (const t of p.bays(1, s.l - 3.5, 6)) { s.disc(t, 8.2, 0.75, 0.05, KIND.PLASTER, TRIM); s.disc(t, 8.2, 0.52, 0.08, KIND.WINDOW, SASH); } else if (s.l < 6) p.lancet(s, s.l / 2, 0.55, 3, 6.6, 0.04, KIND.WINDOW, SASH, TRIM); for (const t of s.l > 12 ? [0.2, s.l - 0.2] : [0.15, s.l - 0.15]) s.strip(t - 0.3, t + 0.3, -1, EAVE - 0.8, 0.55, KIND.PLASTER, FIELD); });
  p.roofed(nave, [-10.4, 0], [12.4, 0], EAVE, 15.8, TILE, { over: 0.35 }); p.cross(12.6, 0, 15.8, 1.2, IRON);
  // The aisles under lean roofs, a chapel with a gable in the middle of either, the stairs beside the tower.
  for (const e of [-1, 1]) {
    const q = (u, w, y) => p.P(u, e * w, y), aisle = p.rect(-9.9, e < 0 ? -7.4 : 4.4, 10.1, e < 0 ? -4.4 : 7.4);
    walls(aisle, 4.9, s => { if (s.l > 12) for (const t of p.bays(0, s.l, 7)) { if (Math.abs(t - s.l / 2) > 7 || Math.abs(s.at(t)[0] - 3.8) > 3.8) p.lancet(s, t, 0.5, 1.8, 3.3, 0.04, KIND.WINDOW, SASH, TRIM); s.strip(t + 1.25, t + 1.65, -1, 4.2, 0.5, KIND.PLASTER, FIELD); } });
    m.quad(q(-10.1, 7.8, 4.75), q(10.3, 7.8, 4.75), q(10.3, 4.4, 7.4), q(-10.1, 4.4, 7.4), KIND.TILES, [[0, 0], [20.4, 0], [20.4, 4.3], [0, 4.3]], TILE); for (const u of [-9.9, 10.1]) m.quad(q(u, 7.4, 4.8), q(u, 4.4, 4.8), q(u, 4.4, 7.3), q(u, 7.3, 4.9), KIND.PLASTER, null, FIELD);
    const box = p.rect(0.6, e < 0 ? -10.1 : 4.4, 7.1, e < 0 ? -4.4 : 10.1); walls(box, 5.6, () => {}); const g = e < 0 ? p.side([0.6, -10.1], [7.1, -10.1]) : p.side([7.1, 10.1], [0.6, 10.1]);
    p.slopes([[0.2, e * 10.1], [0.2, e * 4], [7.5, e * 4], [7.5, e * 10.1]], 5.6, 3.3, KIND.TILES, TILE, { gable: [true, true], wall: FIELD }); p.gable(g, -0.3, g.l + 0.3, 5.6, 3.3, 0.06, FIELD, TRIM, { deep: 0.25, high: 0.3 }); p.lancet(g, g.l / 2, 0.8, 1.8, 4.6, 0.08, KIND.WINDOW, SASH, TRIM);
    const stair = p.rect(-14, e < 0 ? -6 : 2.8, -9.9, e < 0 ? -2.8 : 6); walls(stair, 7.2, s => { if (s.l > 3) p.lancet(s, s.l / 2, 0.35, 2.6, 4.4, 0.04, KIND.WINDOW, SASH, TRIM); }); p.roofed(stair, [-10.2, e * 2.8], [-10.2, e * 2.9], 7.2, 10, SLATE, { over: 0.25, kind: KIND.SHEET });
  }
  // The tower with its buttresses, three louvred openings and a clock on every side, then the spire.
  const ring = p.rect(-15.5, -2.75, -10, 2.75), c = [-12.75, 0];
  p.each(ring, (s, to) => {
    p.storey(s, 0, s.l, -1.5, 26.5, { tone: FIELD }); for (const y of [8.6, 17.2]) s.strip(0, s.l, y, y + 0.35, 0.16, KIND.PLASTER, TRIM); s.strip(0, s.l, -1.5, 0.9, 0.2, KIND.PLASTER, TRIM);
    for (const t of [0.3, s.l - 0.3]) { s.strip(t - 0.34, t + 0.34, -1.5, 8.6, 0.6, KIND.PLASTER, FIELD); s.strip(t - 0.3, t + 0.3, 8.6, 17.2, 0.36, KIND.PLASTER, FIELD); s.strip(t - 0.24, t + 0.24, 17.2, 25.6, 0.18, KIND.PLASTER, FIELD); }
    if (to === 'w') { p.lancet(s, s.l / 2, 1.05, 0, 3.0, 0.1, KIND.PAINT, [84, 54, 38], TRIM); s.disc(s.l / 2, 6.8, 0.9, 0.05, KIND.PLASTER, TRIM); s.disc(s.l / 2, 6.8, 0.62, 0.08, KIND.WINDOW, SASH); } else p.lancet(s, s.l / 2, 0.45, 2.5, 6, 0.05, KIND.WINDOW, SASH, TRIM);
    p.lancet(s, s.l / 2, 0.6, 10.5, 14.4, 0.05, KIND.WINDOW, SASH, TRIM); for (const t of [-1.35, 0, 1.35]) p.lancet(s, s.l / 2 + t, 0.42, t ? 19 : 22.2, 24, 0.05, KIND.PAINT, DARK, TRIM); p.clock(s, s.l / 2, 20.3, 0.62, 0.1); p.entablature(s, 0, s.l, 25.6, 0.9, 0.08, TRIM, { step: 0.7, reach: 0.3 });
  });
  p.helm(ring, c, [[1.12, 26.5], [0.72, 28]], SLATE); p.lathe(...c, 26.9, [[2.75, 0], [2.0, 1.5], [1.72, 3.4], [0.06, 12.2]], KIND.SHEET, SLATE, 8); p.cross(...c, 39.1, 1.6, IRON);
}

// ---------- Saint Barbara in Vrapče (1703) ----------
export const VRAPCE = { x: -5527, z: -1535, foot: [-5527, -1535], gids: [194982], see: 3500 };
export function vrapceMesh(m, KIND) {
  const p = parish(m, KIND, -0.179), FIELD = [226, 226, 222], TRIM = [206, 204, 198], TILE = [112, 72, 62], HELM = [68, 88, 80], RED = [150, 84, 72], SASH = [70, 68, 66], MID = 1.65;
  const nave = p.rect(-13, -5.85, 6.5, 9.15), choir = [[6.5, -5.4], [13.6, -5.5], [15.7, -3.3], [17.6, -0.6], [17.5, 3.4], [15.6, 6.2], [13.6, 6.9], [6.5, 7.3]];
  p.each(nave, (s, to) => { p.storey(s, 0, s.l, -1.5, 7.6, { tone: FIELD, trimTone: TRIM, at: s.l > 17 ? p.bays(1, s.l - 1, 4) : [], half: 0.7, sill: 3.4, head: 5.4, round: true, trim: 0.14, sash: SASH, deep: 0.4 }); s.strip(0, s.l, 7.2, 7.6, 0.24, KIND.PLASTER, TRIM); if (to === 'e' || to === 'w') m.quad(s.on(0, 7.6), s.on(s.l, 7.6), s.on(s.l / 2, 15), s.on(s.l / 2, 15), KIND.PLASTER, null, FIELD); });
  p.slopes([[-13.2, -6.4], [6.8, -6.4], [6.8, 9.7], [-13.2, 9.7]], 7.4, 7.9, KIND.TILES, TILE, { gable: [true, true], wall: FIELD });
  p.each(choir, s => { if (s.l > 14) return; p.storey(s, 0, s.l, -1.5, 6.2, { tone: FIELD }); s.strip(0, s.l, 5.8, 6.2, 0.2, KIND.PLASTER, TRIM); if (s.l > 2.6) { s.disc(s.l / 2, 4, 0.72, 0.04, KIND.PLASTER, TRIM); s.disc(s.l / 2, 4, 0.52, 0.07, KIND.WINDOW, SASH); } s.strip(-0.2, 0.35, -1, 4.6, 0.6, KIND.PLASTER, TRIM); });
  p.roofed(choir, [6.6, MID - 0.6], [12.6, MID - 0.6], 6.2, 12.7, TILE); p.cross(12.6, MID - 0.6, 12.7, 1, IRON);
  const vestry = p.rect(1, -9.1, 13.7, -5.6); p.each(vestry, (s, to) => { if (to !== 's') p.storey(s, 0, s.l, -1.5, 3.4, { tone: FIELD, at: s.l > 6 ? p.bays(0, s.l, 4) : [], half: 0.4, sill: 1.4, head: 2.5, sash: SASH }); }); m.quad(p.P(0.7, -9.5, 3.3), p.P(14, -9.5, 3.3), p.P(14, -5.6, 5.8), p.P(0.7, -5.6, 5.8), KIND.TILES, [[0, 0], [13.3, 0], [13.3, 4.6], [0, 4.6]], TILE); for (const u of [1, 13.7]) m.quad(p.P(u, -9.1, 3.3), p.P(u, -5.6, 3.3), p.P(u, -5.6, 5.7), p.P(u, -9.1, 3.4), KIND.PLASTER, null, FIELD);
  // The tower: white, a chain of red stars up its corners, twin windows over a clock, and the copper helm.
  const ring = p.rect(-17.6, -2.1, -10.75, 4.95), c = [-14.2, 1.42];
  p.each(ring, (s, to) => {
    p.storey(s, 0, s.l, -1.5, 25.2, { tone: FIELD, at: [s.l / 2 - 0.6, s.l / 2 + 0.6], half: 0.42, sill: 19.6, head: 21.6, round: true, sash: DARK, panes: [1, 6], trim: 0.1, trimTone: TRIM }); if (to === 'w') { s.strip(s.l / 2 - 1.3, s.l / 2 + 1.3, -1, 3.9, 0.14, KIND.PLASTER, TRIM); s.arch(s.l / 2, 0.9, 0, 2.4, 0.18, KIND.PAINT, [84, 60, 44]); }
    for (const y of [9.4, 14.6]) { s.pane(s.l / 2 - 0.3, s.l / 2 + 0.3, y - 0.1, y + 1.3, 0.04, KIND.PLASTER, TRIM); s.pane(s.l / 2 - 0.2, s.l / 2 + 0.2, y, y + 1.2, 0.07, KIND.PAINT, DARK); }
    for (const t of [0.4, s.l - 0.4]) { s.pane(t - 0.32, t + 0.32, -1, 24.6, 0.03, KIND.PLASTER, TRIM); for (let y = 0; y < 24.2; y += 0.78) m.quad(s.on(t, y, 0.05), s.on(t + 0.27, y + 0.36, 0.05), s.on(t, y + 0.72, 0.05), s.on(t - 0.27, y + 0.36, 0.05), KIND.PLASTER, null, RED); }
    p.clock(s, s.l / 2, 18, 0.85, 0.05); p.entablature(s, 0, s.l, 24.5, 0.8, 0.06, FIELD, { step: 30, reach: 0.35 });
  });
  p.helm(ring, c, [[1.16, 25.2], [0.9, 25.8], [0.62, 27.1]], HELM); p.lathe(...c, 26.5, [[2.75, 0], [2.5, 0.6], [2.95, 1.3], [3.05, 1.9], [2.6, 2.7], [1.75, 3.3], [1.4, 3.8], [1.3, 6.4], [1.75, 6.6], [1.7, 6.9], [1.0, 7.5], [0.75, 8.2], [0.9, 8.6], [0.4, 9.4], [0.14, 11.4], [0.05, 12.4]], KIND.SHEET, HELM, 8); for (let i = 0; i < 8; i++) { const o = round(...c, 1.36, 8), s = p.side(o[i], o[(i + 1) % 8]); s.arch(s.l / 2, 0.24, 30.9, 32.1, 0.05, KIND.PAINT, DARK, 4); } p.cross(...c, 38.9, 1.7, IRON);
}

// ---------- All Saints in Sesvete (1773) ----------
export const SESVETE = { x: 10344, z: -1565, foot: [10344, -1565], gids: [213182], see: 3500 };
export function sesveteMesh(m, KIND) {
  const p = parish(m, KIND, -1.347), FIELD = [226, 220, 210], RED = [120, 54, 52], TILE = [128, 84, 76], HELM = [58, 62, 66], SASH = [92, 40, 40], EAVE = 10.4, MID = -0.8;
  const trimmed = (s, y1, posts) => { p.storey(s, 0, s.l, -1.5, y1, { tone: FIELD, trimTone: RED, at: s.l > 4.5 ? [s.l / 2] : [], half: 0.72, sill: 3.6, head: 6.4, round: true, trim: 0.24, sash: SASH, panes: [2, 4] }); s.strip(0, s.l, -1.5, 0.9, 0.16, KIND.PLASTER, RED); s.strip(0, s.l, y1 - 0.9, y1 - 0.5, 0.12, KIND.PLASTER, RED); s.strip(0, s.l, y1 - 0.25, y1, 0.3, KIND.PLASTER, RED); for (const t of posts) s.strip(t - 0.28, t + 0.28, 0.9, y1 - 0.9, 0.12, KIND.PLASTER, RED); };
  const nave = [[-8, -7.4], [-4.5, -9], [1.4, -9], [5.4, -7.3], [5.4, 5.4], [1.9, 7.1], [-4.1, 7.2], [-8, 5.8]], choir = [[5.4, -6.2], [11.9, -6.1], [13.5, -4.4], [13.9, 0.9], [12.9, 4.1], [5.4, 4.4]];
  p.each(nave, s => { if (s.l < 12) trimmed(s, EAVE, [0.1, s.l - 0.1]); }); p.roofed(nave, [-8, MID], [5.2, MID], EAVE, 19.6, TILE);
  p.each(choir, s => { if (s.l < 9) trimmed(s, 9.2, [0.1, s.l - 0.1]); }); p.roofed(choir, [5.4, MID], [10.9, MID], 9.2, 16, TILE); for (const [u, y] of [[5.2, 19.6], [10.9, 16]]) p.cross(u, MID, y, 1.3, IRON);
  const vestry = p.rect(5, 4.2, 12.5, 9.1); p.each(vestry, s => p.storey(s, 0, s.l, -1.5, 5.6, { tone: FIELD, trimTone: RED, at: p.bays(0, s.l, 2), half: 0.42, sill: 1.8, head: 3.2, trim: 0.14, sash: SASH })); p.roofed(vestry, [7, 6], [10.6, 6], 5.6, 8.8, TILE);
  // The front between the towers: three storeys of white fields in red frames, a curved gable, two towers under onion helms.
  const field = (s, t0, t1, y0, y1) => { s.strip(t0, t1, y0, y1, 0.02, KIND.PLASTER, FIELD); }, ledge = (s, y, out) => { s.strip(-0.05, s.l + 0.05, y, y + 0.32, out, KIND.PLASTER, RED); s.strip(-0.1, s.l + 0.1, y + 0.32, y + 0.55, out + 0.3, KIND.PLASTER, RED); };
  for (const [w0, w1] of [[-8.6, -2.85], [1.45, 7.2]]) {
    const ring = p.rect(-13.8, w0, -7.8, w1), c = [-10.8, (w0 + w1) / 2];
    p.each(ring, (s, to) => {
      const h = s.l / 2, o = { tone: FIELD, trimTone: RED, trim: 0.24, sash: SASH, at: [h] };
      p.storey(s, 0, s.l, -1.5, 11, { ...o, half: 0.62, sill: 3.4, head: 6.4, round: true, glass: to === 'w' ? KIND.PLASTER : KIND.WINDOW, sash: to === 'w' ? [198, 188, 172] : SASH }); p.storey(s, 0, s.l, 11, 16.6, { ...o, half: 0.5, sill: 13.1, head: 14.2, panes: [2, 1] }); p.storey(s, 0, s.l, 16.6, 23.6, { ...o, half: 0.68, sill: 17.9, head: 20.1, round: true, sash: DARK, panes: [1, 6] });
      s.strip(0, s.l, -1.5, 1, 0.18, KIND.PLASTER, RED); for (const t of [0.5, s.l - 0.5]) { s.strip(t - 0.42, t + 0.42, 1, 23, 0.1, KIND.PLASTER, RED); field(s, t - 0.2, t + 0.2, 1.6, 10.2); } for (const [y, r] of [[10.6, 0.16], [16.2, 0.14]]) ledge(s, y, r);
      p.clock(s, h, 21.9, 0.62, 0.12); p.entablature(s, 0, s.l, 22.9, 0.8, 0.12, RED, { step: 30, reach: 0.42 });
    });
    p.helm(ring, c, [[1.16, 23.6], [0.8, 24.6], [0.6, 25.3]], HELM); p.lathe(...c, 24.9, [[2.0, 0], [1.75, 0.6], [2.5, 1.3], [2.75, 2.1], [2.5, 2.9], [1.6, 3.7], [1.25, 4.1], [1.3, 4.5], [1.75, 4.8], [1.55, 5.2], [1.1, 5.7], [1.0, 6.8], [1.3, 7.1], [1.15, 7.6], [0.65, 8.1], [0.6, 8.6], [1.05, 9.2], [1.08, 9.7], [0.75, 10.3], [0.25, 10.9], [0.06, 11.9]], KIND.SHEET, HELM, 10); p.cross(...c, 36.8, 2.1);
  }
  const s = p.side([-13.7, 1.45], [-13.7, -2.85]), h = s.l / 2; p.storey(s, 0, s.l, -1.5, 5.2, { tone: FIELD, trimTone: RED, at: [h], half: 1, sill: 0, head: 3, trim: 0.32, round: true, glass: KIND.PAINT, sash: [82, 52, 40] }); p.storey(s, 0, s.l, 5.2, 11, { tone: FIELD, trimTone: RED, at: [h], half: 0.8, sill: 6.2, head: 8.4, trim: 0.28, sash: SASH, panes: [3, 4], hood: 'round' }); ledge(s, 10.6, 0.16); p.face(s, 0, s.l, 11, 16.6, 0, KIND.PLASTER, FIELD);
  s.disc(h, 14, 0.95, 0.05, KIND.PLASTER, RED); s.disc(h, 14, 0.7, 0.08, KIND.WINDOW, SASH); for (const e of [-1, 1]) s.strip(h + e * 1.75 - 0.2, h + e * 1.75 + 0.2, 11, 16.4, 0.1, KIND.PLASTER, RED); s.arch(h, 1.95, 16.4, 16.6, 0.16, KIND.PLASTER, RED, 12); s.arch(h, 1.55, 16.2, 16.5, 0.2, KIND.PLASTER, FIELD, 12); s.arch(h, 1.95, 16.4, 16.6, -0.5, KIND.PLASTER, RED, 12);
}

// ---------- Saint Clare in Klara (1768) ----------
export const KLARA = { x: -438, z: 6286, foot: [-436, 6286], gids: [125526], see: 3500 };
export function klaraMesh(m, KIND) {
  const p = parish(m, KIND, 0.384), FIELD = [222, 210, 176], TRIM = [226, 222, 210], TILE = [140, 84, 66], HELM = [44, 48, 52], SASH = [70, 66, 62], EAVE = 8.6, MID = -0.85;
  const nave = [[-11, -6.8], [7.3, -6.9], [14.4, -5.3], [15.7, -1.6], [14.4, 2.8], [7, 5], [-11, 5.1]];
  p.each(nave, s => { p.storey(s, 0, s.l, -1.5, EAVE, { tone: FIELD, trimTone: TRIM, at: s.l > 15 ? p.bays(1, s.l - 1, 4) : s.l > 6 && s.l < 9 ? [s.l / 2] : [], half: 0.65, sill: 4.1, head: 6, round: true, trim: 0.2, sash: SASH, panes: [2, 3] }); s.strip(0, s.l, -1.5, 0.7, 0.08, KIND.PLASTER, [170, 162, 142]); s.strip(0, s.l, EAVE - 0.6, EAVE, 0.24, KIND.PLASTER, TRIM); for (const t of [0.35, s.l - 0.35]) s.strip(t - 0.35, t + 0.35, 0.7, EAVE - 0.6, 0.06, KIND.PLASTER, TRIM); });
  p.slopes([[-11, -7.4], [7.3, -7.4], [7.3, 5.6], [-11, 5.6]], EAVE, 5.1, KIND.TILES, TILE, { gable: [true, true], wall: FIELD }); p.roofed([[7.2, -6.9], [14.4, -5.3], [15.7, -1.6], [14.4, 2.8], [7.2, 5]], [7.2, MID], [9.4, MID], EAVE, 13.7, TILE);
  const vestry = p.rect(8.6, 3, 13.2, 6.8); p.each(vestry, s => p.storey(s, 0, s.l, -1.5, 5.2, { tone: FIELD, at: [s.l / 2], half: 0.45, sill: 1.8, head: 3.2, sash: SASH })); p.roofed(vestry, [10.9, 4.2], [10.9, 3.4], 5.2, 7.8, TILE);
  // The tower stands before the front with the door through it: white corner stones, a clock under a curved ledge, a slim spire.
  const ring = p.rect(-15.85, -3, -10.8, 2.15), c = [-13.32, -0.42];
  p.each(ring, (s, to) => {
    const h = s.l / 2; p.storey(s, 0, s.l, -1.5, 7.4, to === 'w' ? { tone: FIELD, trimTone: TRIM, at: [h], half: 0.95, sill: -0.2, head: 2.2, round: true, trim: 0.34, deep: 1.1, glass: KIND.PAINT, sash: [48, 40, 36] } : { tone: FIELD }); p.storey(s, 0, s.l, 7.4, 21.6, { tone: FIELD });
    s.disc(h, 5.4, 0.78, 0.05, KIND.PLASTER, TRIM); s.disc(h, 5.4, 0.56, 0.08, KIND.WINDOW, SASH); for (const [y0, y1, w] of [[9.8, 11.4, 0.5], [15.6, 17.6, 0.66]]) { s.arch(h, w + 0.24, y0 - 0.15, y1, 0.05, KIND.PLASTER, TRIM); s.arch(h, w, y0, y1, 0.08, KIND.PAINT, DARK); }
    p.quoins(s, 0.6, 21, TRIM); s.strip(0, s.l, -1.5, 0.9, 0.12, KIND.STONE, [150, 144, 132]); for (const y of [7.4, 14]) s.strip(0, s.l, y, y + 0.3, 0.14, KIND.PLASTER, TRIM);
    s.strip(-0.15, s.l + 0.15, 21.1, 21.6, 0.3, KIND.PLASTER, TRIM); s.arch(h, 1.35, 21.2, 21.3, 0.34, KIND.PLASTER, TRIM, 12); p.clock(s, h, 21, 0.9, 0.38);
  });
  p.helm(ring, c, [[1.18, 21.7], [0.78, 22.9]], HELM); p.lathe(...c, 22.2, [[2.45, 0], [2.0, 1], [0.08, 11.2]], KIND.SHEET, HELM, 8); p.lathe(...c, 33.3, [[0.05, 0], [0.34, 0.35], [0.05, 0.7]], KIND.PAINT, GOLD, 8); p.cross(...c, 34, 1.5);
}

// ---------- Saint Michael in Gračani (1610) ----------
export const GRACANI = { x: -515, z: -4578, foot: [-515, -4578], gids: [174062], see: 3500 };
export function gracaniMesh(m, KIND) {
  const p = parish(m, KIND, -0.062), FIELD = [220, 208, 182], WHITE_ = [226, 222, 212], TILE = [138, 76, 60], HELM = [84, 72, 72], SASH = [66, 62, 60], EAVE = 5.7, MID = 0.1;
  const nave = p.rect(-9.3, -4.2, 6.2, 4.4);
  p.each(nave, (s, to) => { const end = to === 'w' || to === 'e'; p.storey(s, 0, s.l, -1.5, EAVE, { tone: WHITE_, at: end ? [] : p.bays(1, s.l - 1, 3), half: 0.5, sill: 2.6, head: 4, round: true, trim: 0.12, trimTone: FIELD, sash: SASH }); if (end) m.quad(s.on(0, EAVE), s.on(s.l, EAVE), s.on(s.l / 2, 13), s.on(s.l / 2, 13), KIND.PLASTER, null, WHITE_); if (to === 'w') { const h = s.l / 2; s.arch(h, 0.8, 0, 2.2, 0.05, KIND.PAINT, [84, 60, 44]); s.arch(h, 0.6, 7.2, 8.7, 0.04, KIND.PLASTER, FIELD); s.arch(h, 0.42, 7.4, 8.6, 0.07, KIND.WINDOW, SASH); s.pane(h - 0.35, h + 0.35, 4.1, 5.5, 0.05, KIND.PAINT, DARK); } });
  p.slopes([[-9.5, -4.7], [6.4, -4.7], [6.4, 4.9], [-9.5, 4.9]], EAVE - 0.3, 7.5, KIND.TILES, TILE, { gable: [true, true], wall: WHITE_ }); p.cross(-9.3, MID, 13.2, 1.7, IRON);
  const apse = round(6.2, MID, 3.6, 7, -Math.PI / 2, Math.PI / 2); for (let i = 0; i < 6; i++) { const s = p.side(apse[i], apse[i + 1]); p.storey(s, 0, s.l, -1.5, EAVE - 0.6, { tone: WHITE_ }); } p.dome(round(6.2, MID, 4, 9, -Math.PI / 2, Math.PI / 2), [6.2, MID], EAVE - 0.7, 3.6, KIND.TILES, TILE, { rows: 3, end: 0.05 });
  const vestry = p.rect(3.8, 4.3, 9.1, 8.6); p.each(vestry, s => p.storey(s, 0, s.l, -1.5, 3.8, { tone: WHITE_, at: [s.l / 2], half: 0.4, sill: 1.5, head: 2.6, sash: SASH })); p.roofed(vestry, [6.4, 4.4], [6.4, 6.4], 3.8, 6.9, TILE);
  // The tower on the north side, four gables on it and an eight-sided spire.
  const ring = p.rect(-9.1, -8.4, -4.45, -3.7), c = [-6.78, -6.05];
  p.each(ring, s => {
    const h = s.l / 2; p.storey(s, 0, s.l, -1.5, 20.3, { tone: FIELD }); for (const [y, k] of [[3.4, 0.36], [8.6, 0.36], [16.2, 0.5]]) { s.arch(h, k + 0.17, y - 0.1, y + 1.5, 0.05, KIND.PLASTER, WHITE_); s.arch(h, k, y, y + 1.45, 0.08, KIND.PAINT, DARK); }
    s.strip(-0.05, s.l + 0.05, 19.5, 20.1, 0.12, KIND.PLASTER, WHITE_); p.gable(s, -0.05, s.l + 0.05, 20.1, 3.4, 0.05, WHITE_, WHITE_, { deep: 0.12, high: 0.2 }); s.disc(h, 21.3, 0.3, 0.09, KIND.PAINT, DARK, 8);
    // Between the gable and the spire.
    const top = p.P(c[0], c[1], 31.5), a = s.on(0, 20.1), b = s.on(h, 23.6, 0.2), d = s.on(s.l, 20.1); m.quad(a, b, top, top, KIND.SHEET, null, HELM); m.quad(b, d, top, top, KIND.SHEET, null, HELM);
  });
  p.cross(...c, 31.4, 1.6, IRON);
}

// ---------- The Holy Family by Držićeva (1937) ----------
// Four columns under a white gable, a yellow wall behind them, a dark turret on the ridge.
export const FAMILY = { x: 1504, z: 1413, foot: [1504, 1413], gids: [291170], see: 1500 };
export function familyMesh(m, KIND) {
  const p = parish(m, KIND, -0.075), FIELD = [226, 210, 140], WHITE_ = [226, 222, 208], STONE = [206, 194, 166], TILE = [134, 80, 64], WOOD = [70, 58, 52], SASH = [70, 66, 60], EAVE = 8.4;
  const body = p.rect(-16.6, -5.9, 10.6, 6.1);
  p.each(body, (s, to) => { if (to === 'e') return; p.storey(s, 0, s.l, -1.5, EAVE, { tone: FIELD, at: s.l > 20 ? p.bays(1, s.l - 4, 6) : [], half: 0.55, sill: 3.6, head: 6.2, round: true, trim: 0.14, trimTone: WHITE_, sash: SASH, panes: [2, 4] }); s.strip(0, s.l, -1.5, 0.6, 0.08, KIND.PLASTER, [120, 116, 108]); s.strip(0, s.l, EAVE - 0.5, EAVE, 0.26, KIND.PLASTER, WHITE_); if (to === 'w') { const h = s.l / 2; s.pane(h - 0.95, h + 0.95, 0.3, 3.2, 0.05, KIND.PAINT, [74, 50, 40]); for (const e of [-1, 1]) s.pane(h + e * 3.6 - 0.9, h + e * 3.6 + 0.9, 1.4, 2.9, 0.06, KIND.PAINT, [236, 234, 226]); } });
  p.slopes([[-20.4, -6.4], [11, -6.4], [11, 6.6], [-20.4, 6.6]], EAVE, 5.9, KIND.TILES, TILE, { gable: [true, true], wall: WHITE_ });
  const s = p.side([-20.2, 6.3], [-20.2, -6.1]), h = s.l / 2; p.box(-18.4, 0.1, -1, 0.3, 2.3, 6.3, KIND.STONE, STONE);
  for (const t of [0.6, h - 1.9, h + 1.9, s.l - 0.6]) p.column(s, t, -0.55, 0.3, 6.9, 0.38, STONE, { order: 'plain', n: 12 });
  for (const [a, b] of [[[-20.2, 6.3], [-20.2, -6.1]], [[-16.6, 6.3], [-20.2, 6.3]], [[-20.2, -6.1], [-16.6, -6.1]]]) { const q = p.side(a, b); q.strip(0, q.l, 6.9, 8.4, 0.02, KIND.PLASTER, WHITE_); q.strip(-0.1, q.l + 0.1, 8.1, 8.45, 0.25, KIND.PLASTER, WHITE_); } m.quad(p.P(-20.2, -6.1, 6.9), p.P(-16.6, -6.1, 6.9), p.P(-16.6, 6.3, 6.9), p.P(-20.2, 6.3, 6.9), KIND.PLASTER, null, FIELD);
  p.gable(s, -0.2, s.l + 0.2, 8.4, 5.9, 0.03, WHITE_, WHITE_, { deep: 0.2, high: 0.3 }); s.strip(h - 0.11, h + 0.11, 9.3, 12.3, 0.16, KIND.PAINT, [104, 66, 54]); s.strip(h - 0.7, h + 0.7, 11.2, 11.42, 0.16, KIND.PAINT, [104, 66, 54]);
  const tur = round(-15.5, 0.15, 1.35, 8, Math.PI / 8, Math.PI / 8 + 2 * Math.PI); p.walls(tur, 13, 14.8, KIND.PLASTER, WOOD); for (const [u, w] of tur) p.box(u, w, 14.8, 17, 0.12, 0.12, KIND.PAINT, WOOD); p.walls(p.wider(tur, -0.5), 14.8, 17, KIND.PAINT, DARK); p.lathe(-15.5, 0.15, 17, [[1.75, 0], [1.1, 0.7], [0.62, 1.9], [0.05, 4]], KIND.SHEET, [92, 74, 62], 8); p.cross(-15.5, 0.15, 21, 1.3, IRON);
  const apse = [[10.6, -4.3], [16.9, -4.3], [18.3, -1.5], [18.2, 2.1], [17, 4.2], [10.6, 4.2]], side = p.rect(7.5, -10.2, 16.8, -4.4);
  p.each(apse, q => p.storey(q, 0, q.l, -1.5, 7.4, { tone: FIELD })); p.roofed(apse, [10.6, 0], [14, 0], 7.4, 11.6, TILE); p.each(side, q => p.storey(q, 0, q.l, -1.5, 5.8, { tone: FIELD, at: p.bays(0, q.l, 3), half: 0.5, sill: 2, head: 3.8, sash: SASH, trim: 0.1, trimTone: WHITE_ })); p.roofed(side, [10.4, -7.3], [13.9, -7.3], 5.8, 9.1, TILE);
  const low = p.rect(9.5, 4.2, 19.3, 7.8); p.each(low, q => p.storey(q, 0, q.l, -1.5, 3.9, { tone: FIELD, at: p.bays(0, q.l, Math.max(1, Math.round(q.l / 3))), half: 0.45, sill: 1.4, head: 2.8, sash: SASH })); p.roofed(low, [11, 5], [18, 5], 3.9, 6, TILE);
}

// ---------- Saint Nicholas Tavelić in Kustošija (1943) ----------
// A broad bare wall over three arches, a small arcade along its top and the square tower at its end.
export const TAVELIC = { x: -3921, z: -3, foot: [-3914, 3], gids: [30645], see: 3500 };
export function tavelicMesh(m, KIND) {
  const p = parish(m, KIND, -1.13), FIELD = [146, 130, 112], YELLOW = [194, 166, 96], STONE = [206, 198, 180], INNER = [222, 208, 166], TILE = [130, 72, 60], COPPER = [98, 146, 124], SASH = [70, 62, 56];
  const hall = p.rect(-19.9, -13.2, -4.4, 15.2);
  p.each(hall, (s, to) => { if (to !== 's') { p.storey(s, 0, s.l, -1.5, 9.6, { tone: YELLOW, at: s.l > 20 ? p.bays(2, s.l - 2, 5) : [], half: 0.7, sill: 5, head: 7.4, round: true, trim: 0.14, trimTone: STONE, sash: SASH, panes: [2, 4] }); s.strip(0, s.l, 9.1, 9.6, 0.25, KIND.PLASTER, STONE); } });
  p.roofed(hall, [-12.2, -6], [-12.2, 15.2], 9.6, 15.6, TILE); const wing = p.rect(-4.4, -6.8, 12.8, 5.4); p.each(wing, s => { for (const y of [-1.5, 3.4]) p.storey(s, 0, s.l, y, y + 4.9 - (y > 0 ? 0.6 : 0), { tone: YELLOW, at: p.bays(0, s.l, Math.max(2, Math.round(s.l / 2.9))), half: 0.5, sill: y + (y > 0 ? 1.2 : 2.6), head: y + (y > 0 ? 2.9 : 4.1), sash: SASH, panes: [2, 2] }); }); p.roofed(wing, [-4.4, -0.7], [9, -0.7], 7.7, 12, TILE);
  const apse = round(-11.6, -13.2, 4.2, 9, Math.PI, 2 * Math.PI); for (let i = 0; i < 8; i++) { const q = p.side(apse[i], apse[i + 1]); q.pane(0, q.l, -1.5, 8.2, 0, KIND.PLASTER, YELLOW); } p.dome(round(-11.6, -13.2, 4.6, 11, Math.PI, 2 * Math.PI), [-11.6, -13.2], 8.1, 2, KIND.TILES, TILE, { rows: 2, end: 0.05 });
  // The front, and behind its arches the porch with the carved door.
  const s = p.side([-20, 18.6], [-1.2, 18.6]).faces[1] > 0 ? p.side([-20, 18.6], [-1.2, 18.6]) : p.side([-1.2, 18.6], [-20, 18.6]), L = s.l, flip = s.at(0)[0] > -10, T = u => (flip ? -1.2 - u : u + 20), WALL = 11.2;
  const mid = T(-11.9), a0 = mid - 6.5, a1 = mid + 6.5; p.arches(s, a0, a1, 3, -1.5, 6.6, { half: 1.92, spring: 3.4, thick: 0.6, tone: FIELD, trim: STONE });
  for (const t of p.bays(a0, a1, 3)) for (let i = 0; i < 10; i++) { const q = (k, r) => s.on(t - r * Math.cos(k / 10 * Math.PI), 3.4 + r * Math.sin(k / 10 * Math.PI), 0.06); m.quad(q(i, 1.92), q(i + 1, 1.92), q(i + 1, 2.2), q(i, 2.2), KIND.PLASTER, null, STONE); } for (const t of [a0, a0 + 13 / 3, a0 + 26 / 3, a1]) s.strip(Math.max(a0, t - 0.27), Math.min(a1, t + 0.27), -1, 3.4, 0.07, KIND.STONE, STONE);
  p.face(s, 0, a0, -1.5, 6.6, 0, KIND.PLASTER, FIELD); p.face(s, a1, L, -1.5, 6.6, 0, KIND.PLASTER, FIELD); p.face(s, 0, L, 6.6, WALL, 0, KIND.PLASTER, FIELD); s.strip(0, a0, -1.5, 0.9, 0.08, KIND.STONE, STONE); s.strip(a1, L, -1.5, 0.9, 0.08, KIND.STONE, STONE); for (const t of [a0 - 1.6, a1 + 1.6]) { s.strip(t - 0.7, t + 0.7, 1.3, 2.7, 0.1, KIND.PAINT, DARK); s.pane(t - 0.58, t + 0.58, 1.42, 2.58, 0.12, KIND.PAINT, [220, 218, 210]); }
  p.face(s, a0 - 0.2, a1 + 0.2, -1.5, 6.4, -3.3, KIND.PLASTER, INNER); p.face(s, a0 - 0.2, a1 + 0.2, -1.5, 1.7, -3.27, KIND.STONE, STONE); s.pane(mid - 1.45, mid + 1.45, 0.1, 3.9, -3.2, KIND.PLASTER, [170, 156, 128]); s.pane(mid - 1.05, mid + 1.05, 0.1, 3.4, -3.15, KIND.PAINT, [92, 56, 38]); m.quad(s.on(a0, 0.1, 0), s.on(a1, 0.1, 0), s.on(a1, 0.1, -3.3), s.on(a0, 0.1, -3.3), KIND.STONE, null, [120, 112, 100]); m.quad(s.on(a0, 5.9, -0.5), s.on(a1, 5.9, -0.5), s.on(a1, 5.9, -3.3), s.on(a0, 5.9, -3.3), KIND.PLASTER, null, INNER); for (const t of [a0, a1]) m.quad(s.on(t, -1, 0), s.on(t, -1, -3.3), s.on(t, 6, -3.3), s.on(t, 6, 0), KIND.PLASTER, null, INNER);
  for (const [y, o] of [[WALL, 0.24], [12.9, 0.3]]) { s.strip(-0.1, L + 0.1, y, y + 0.36, o, KIND.PLASTER, STONE); m.quad(s.on(0, y + 0.36, 0.1), s.on(L, y + 0.36, 0.1), s.on(L, y + 0.36, -0.5), s.on(0, y + 0.36, -0.5), KIND.PLASTER, null, STONE); m.quad(s.on(0, y, -0.5), s.on(L, y, -0.5), s.on(L, y + 0.36, -0.5), s.on(0, y + 0.36, -0.5), KIND.PLASTER, null, STONE); } p.arches(s, 0.2, L - 0.2, 26, WALL + 0.36, 12.9, { half: 0.24, spring: 12.45, thick: 0.35, tone: STONE, k: 4 });
  const roof = p.rect(-19.4, 15.2, -6.3, 18.1); p.lid(roof, WALL - 0.1, KIND.PLASTER, [132, 126, 116]); for (const u of [-20, -6.3]) m.quad(p.P(u, 15, -1.5), p.P(u, 18.6, -1.5), p.P(u, 18.6, WALL), p.P(u, 15, WALL), KIND.PLASTER, null, u < -10 ? YELLOW : YELLOW);
  const ring = p.rect(-6.3, 14.3, -1.2, 18.55), c = [-3.75, 16.4];
  p.each(ring, (q, to) => { const tone = to === 's' ? FIELD : YELLOW; p.storey(q, 0, q.l, to === 's' ? WALL : -1.5, 19.6, { tone }); p.storey(q, 0, q.l, 19.6, 24.2, { tone, at: [q.l / 2 - 1.15, q.l / 2, q.l / 2 + 1.15], half: 0.42, sill: 20.6, head: 22.2, round: true, sash: DARK, panes: [1, 8], trim: 0.1, trimTone: STONE }); q.strip(-0.1, q.l + 0.1, 19.4, 19.75, 0.2, KIND.PLASTER, [116, 92, 72]); q.strip(-0.15, q.l + 0.15, 24, 24.4, 0.36, KIND.PLASTER, [128, 108, 90]); });
  p.helm(ring, c, [[1.16, 24.4], [0.02, 26.3]], COPPER); p.cross(...c, 26.2, 1.4, IRON);
}
