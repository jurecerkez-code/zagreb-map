// Three more of the city's great houses of our time, built like those of web/towers.js: Sky Office's two towers, Zagrebtower and
// the basketball hall that Dražen Petrović played in. Plans and heights are the City's 3D model's, the glass, the panels and
// the colours are read off the photographs of their cards and the City's from the air; the sides no photograph shows are like
// the ones it does.
import { modern } from './towers.js';

const RED = [176, 34, 38], WHITE = [222, 222, 218];

// ---------- Sky Office (2012) ----------
// Two towers like lenses in one curtain of silver glass, a lower house swung between them, and a screen of glass round each roof.
export const SKY = { x: -5100.7, z: 1810, foot: [-5100, 1812], gids: [278710] };
export function skyMesh(m, KIND) {
  const p = modern(m, KIND), SILVER = [186, 192, 196], EDGE = [206, 210, 212], ROOF = [132, 132, 130], G = { floor: 3.73, bay: 1.35, band: 0.14, tone: SILVER };
  const west = [[-37.2, -22.7], [-35.4, -25.9], [-33.4, -27.4], [-31.0, -28.1], [-27.4, -27.7], [-22.4, -24.8], [-18.9, -22.1], [-12.6, -15.7], [-9.9, -12.1], [-5.5, -4.2], [-2.7, 4.4], [-1.9, 8.8], [-1.5, 17.8], [-2.0, 19.9], [-3.9, 22.5], [-5.9, 23.5], [-8.0, 23.9], [-10.2, 23.5], [-15.3, 21.0], [-22.9, 15.7], [-29.1, 9.0], [-33.8, 1.1], [-35.5, -3.2], [-37.5, -12.3], [-37.7, -16.9]];
  const east = [[1.9, -17.2], [2.5, -19.6], [3.9, -21.6], [7.1, -23.5], [9.5, -23.9], [11.9, -23.4], [16.9, -20.5], [20.5, -17.8], [26.8, -11.4], [29.5, -7.8], [31.8, -3.9], [35.4, 4.3], [37.4, 13.1], [37.7, 23.2], [36.2, 26.0], [33.5, 27.8], [31.3, 28.2], [29.2, 27.8], [24.0, 25.3], [20.1, 22.8], [14.3, 17.9], [10.2, 13.3], [5.5, 5.3], [2.6, -3.4], [1.6, -12.6]];
  const link = [[-13.3, -16.0], [-10.7, -13.8], [-8.5, -12.5], [-4.7, -11.5], [-2.1, -11.5], [1.6, -12.6], [4.7, 2], [10.0, 14.3], [7.6, 13.2], [5.1, 12.6], [2.4, 12.5], [-1.5, 13.3], [-3.3, 2]];
  for (const [ring, top, rim] of [[west, 82.1, 85.4], [east, 82.1, 85.4], [link, 56, 59.7]]) {
    p.curtain(ring, -1.5, top, G); p.lid(ring, top, KIND.PLASTER, ROOF);
    p.sides(ring, s => {
      for (let y = 3.73; y <= top + 0.1; y += 3.73) s.pane(0, s.l, y - 0.13, y + 0.13, 0.14, KIND.PAINT, EDGE);
      m.quad(s.on(0, top, 0.1), s.on(s.l, top, 0.1), s.on(s.l, rim, 0.1), s.on(0, rim, 0.1), KIND.PANE); m.quad(s.on(s.l, top, 0.1), s.on(0, top, 0.1), s.on(0, rim, 0.1), s.on(s.l, rim, 0.1), KIND.PANE);
      p.bar(s, -0.05, 0.07, top, rim, 0.05, 0.2, EDGE, KIND.PAINT); p.bar(s, 0, s.l, rim - 0.1, rim, 0.04, 0.2, EDGE, KIND.PAINT);
    });
  }
  // On each roof a long house of machines, and on the western one the mast.
  for (const ring of [west, east]) { const inn = p.wider(ring, -5.6); p.walls(inn, 82.1, 84.6, KIND.PAINT, [150, 152, 152]); p.lid(inn, 84.6, KIND.PLASTER, [146, 144, 140]); }
  p.mast(-20.5, -2.5, 84.6, 99, 0.24, [RED, WHITE, RED, WHITE, RED]);
  // The way in, under a white canopy where the lower house bends back.
  p.slab([[-1.6, 12.2], [8, 12.2], [8.6, 16.2], [-2, 16.2]], 4.0, 4.5, WHITE);
}

// ---------- Zagrebtower (2006) ----------
// An oval of twenty-two floors, chequered: a pane, a panel, and the next floor the other way round. Beside it a long dark house.
export const ZAGREBTOWER = { x: 2327, z: 1380, foot: [2327, 1380], gids: [290536] };
export function zagrebtowerMesh(m, KIND) {
  const p = modern(m, KIND), PALE = [196, 200, 204], GREY = [112, 118, 124], DARK = [62, 66, 72], ROOF = [138, 134, 126], FLOOR = 3.36;
  const oval = [[-21.9, -6.9], [-21.7, -9.2], [-21.1, -10.5], [-19.4, -12.2], [-16.5, -13.5], [-11.6, -14.0], [-6.9, -13.6], [2.4, -10.8], [6.9, -8.7], [12.8, -5.0], [16.5, -1.8], [19.6, 2.0], [20.8, 4.0], [21.8, 8.0], [21.2, 10.3], [19.2, 12.5], [16.2, 13.9], [13.7, 14.3], [6.5, 13.9], [1.8, 12.7], [-4.9, 10.2], [-11.1, 6.6], [-16.8, 2.0], [-19.9, -1.7], [-21.1, -3.8]];
  const low = [[-29, 16.3], [59.5, 11.2], [60.5, 27.7], [-28.1, 32.8]], hall = [[3.4, 17.8], [43.4, 15.6], [44, 25.4], [3.6, 27.6]], plant = [[-4.0, -6.1], [4.7, -1.9], [1.4, 5.3], [-7.3, 1.1]];
  p.curtain(oval, -1.5, 75.1, { floor: FLOOR, bay: 1.5, band: 0.06, tone: DARK, kind: KIND.BLUE }); p.roofed(oval, 75.1, PALE, { floor: ROOF, high: 0.9, kind: KIND.PAINT });
  let bay = 0;
  p.sides(oval, s => {
    const n = Math.max(1, Math.round(s.l / 1.55)), w = s.l / n;
    for (let i = 0; i < n; i++, bay++) for (let k = 0; k * FLOOR + 5 < 74.6; k++) {
      if ((bay + k) % 2) continue;
      const y = 5 + k * FLOOR, dice = (bay * 7919 + k * 104729) % 10;
      s.pane(i * w, (i + 1) * w, y, y + FLOOR, 0.05, KIND.PAINT, dice < 6 ? PALE : GREY);
    }
  });
  p.walls(plant, 75.1, 78.9, KIND.PAINT, GREY); p.lid(plant, 78.9, KIND.PLASTER, ROOF);
  p.curtain(low, 5, 31.4, { floor: 3.77, bay: 1.5, band: 0.34, tone: DARK }); p.walls(low, -1.5, 5, KIND.PLASTER, [92, 94, 98]); p.roofed(low, 31.4, [168, 168, 164], { floor: [112, 112, 112], high: 0.7, kind: KIND.PAINT });
  p.walls(hall, 31.4, 36.4, KIND.PAINT, [150, 152, 152]); p.lid(hall, 36.4, KIND.PAINT, [164, 164, 160]);
  // The red fin between the two.
  const fin = p.side([-28.6, 17.2], [-13, 16.3]); fin.pane(14, 15.4, 5, 34, 0.2, KIND.PAINT, RED);
}

// ---------- The Dražen Petrović hall (1987) ----------
// A drum in bronze: travertine and a glass porch below, two rows of dark mirrors, a skirt of sheet, and a flat dome.
export const DRAZEN = { x: -1080.5, z: 1164.4, foot: [-1080, 1165], gids: [283437, 283435] };
export function drazenMesh(m, KIND) {
  const p = modern(m, KIND), BRONZE = [74, 66, 58], FRAME = [36, 40, 40], TRAVERTINE = [186, 164, 136], BROWN = [72, 50, 36], GREY = [60, 63, 66], N = 72;
  const wall = [[-13.8, -27.9], [-9.9, -30.7], [-7.7, -31.8], [-3.3, -33.5], [1.3, -34.7], [3.8, -35.0], [10.1, -34.5], [13.7, -33.4], [19.7, -30.0], [22.0, -28.1], [25.7, -23.3], [28.0, -18.9], [28.8, -16.4], [30.0, -9.1], [30.1, -5.0], [29.1, 3.5], [26.7, 10.8], [24.3, 15.5], [21.7, 19.5], [16.0, 25.8], [8.5, 31.3], [2.4, 34.0], [-4.3, 35.0], [-10.7, 34.5], [-16.5, 32.4], [-21.7, 28.8], [-23.3, 27.2], [-26.2, 22.4], [-28.3, 16.7], [-29.6, 10.5], [-30.1, 5.2], [-29.4, -1.6], [-26.5, -10.5], [-22.0, -18.4], [-17.6, -24.4]];
  // The drum's edge, evenly round it, at `q` of its size.
  const edge = Array.from({ length: N }, (_, i) => {
    const a = i / N * 2 * Math.PI - Math.PI, d = [Math.cos(a), Math.sin(a)];
    for (let k = 0; k < wall.length; k++) {
      const [ax, az] = wall[k], [bx, bz] = wall[(k + 1) % wall.length], den = d[0] * (bz - az) - d[1] * (bx - ax);
      const t = (ax * (bz - az) - az * (bx - ax)) / den, u = (ax * d[1] - az * d[0]) / den;
      if (t > 0 && u >= 0 && u < 1) return [d[0] * t, d[1] * t];
    }
    return [d[0] * 32, d[1] * 32];
  }), at = (i, q, y, more = 0) => { const [x, z] = edge[i % N], l = Math.hypot(x, z); return p.P(x * (q + more / l), z * (q + more / l), y); };
  const porch = i => i >= 16 && i < 28;                       // to the north, on the square
  p.sides(edge, (s, i) => {
    if (porch(i)) {
      p.glazed(s, 0, s.l, -1.5, 4.6, { floor: 6.1, bay: 1.5, band: 0.05, tone: FRAME, out: -2.6 }); if (i % 2) p.bar(s, 0, 0.7, -1.5, 4.6, -0.9, 0.7, TRAVERTINE, KIND.STONE);
      const roof = [at(i, 1, 4.9), at(i + 1, 1, 4.9), at(i + 1, 1, 4.1, 2.8), at(i, 1, 4.1, 2.8)]; m.quad(roof[3], roof[2], roof[1], roof[0], KIND.GLASS, null, [84, 92, 96]); m.quad(...roof, KIND.PAINT, null, FRAME);
    } else s.pane(0, s.l, -1.5, 4.6, 0, KIND.STONE, TRAVERTINE);
    p.glazed(s, 0, s.l, 4.6, 10.2, { floor: 2.8, bay: 1.35, band: 0.1, tone: FRAME, kind: KIND.BLUE });
    for (const y of [4.6, 7.4, 10.2]) s.pane(0, s.l, y - 0.12, y + 0.12, 0.1, KIND.PAINT, FRAME);
    for (const t of [0, s.l / 2]) p.bar(s, t - 0.07, t + 0.07, 4.6, 10.2, 0, 0.2, FRAME, KIND.PAINT);
  });
  // The skirt and its round shoulder, then the dome: brown sheet, grey in its middle and in three of its fields.
  const skirt = [[10.2, 0.25], [13.6, 0.25], [14.4, 0], [14.8, -0.8]];
  for (let k = 0; k + 1 < skirt.length; k++) m.sheet(1, N, (i, j) => at(i, 1, skirt[k + j][0], skirt[k + j][1]), KIND.PAINT, () => [0, 0], BRONZE);
  const dome = q => 14.8 + 5.2 * (1 - q * q), rings = [1, 0.84, 0.62, 0.4, 0.16];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) {
    const grey = k >= 2 || (i >= 21 && i < 26) || (i >= 41 && i < 47) || (i >= 57 && i < 64), [q0, q1] = [rings[k], rings[k + 1]], out = k ? 0 : -0.8;
    m.quad(at(i, q0, dome(q0), out), at(i, q1, dome(q1)), at(i + 1, q1, dome(q1)), at(i + 1, q0, dome(q0), out), KIND.PAINT, null, grey ? GREY : BROWN);
  }
  // A strip of roof lights along the east, and the two small houses of the way down on the square.
  for (let i = 31; i < 41; i++) { m.quad(at(i, 1, 10.2, 0.2), at(i + 1, 1, 10.2, 0.2), at(i + 1, 1, 9.8, 2.9), at(i, 1, 9.8, 2.9), KIND.PAINT, null, [182, 188, 182]); m.quad(at(i, 1, 9.8, 2.9), at(i + 1, 1, 9.8, 2.9), at(i + 1, 1, -1.5, 2.9), at(i, 1, -1.5, 2.9), KIND.CONCRETE, null, [150, 144, 134]); }
  for (const ring of [[[44.4, -29.6], [47, -30.6], [49.4, -29.4], [50.3, -26.8], [49, -24.5], [46.5, -23.7], [44.2, -24.7], [43.4, -27.3]], [[45.4, -34.6], [48.6, -41.2], [52, -39.6], [50.7, -37], [51, -36.3], [56.2, -33.7], [56.7, -32.7], [55.4, -30]]]) {
    p.walls(ring, -1.5, 8.4, KIND.CONCRETE, [176, 164, 146]); p.lid(ring, 8.4, KIND.PLASTER, [178, 170, 154]);
  }
  p.lathe(0, 0, 19.4, [[5.4, 0], [5.4, 0.9], [2.8, 1.6], [0, 2.1]], KIND.GLASS, [150, 160, 164], 16);
}
