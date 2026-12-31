// Great buildings the city's 3D model leaves out or flattens, built here in three.js to their real size, each where the
// City's photograph shows it: the Arena Zagreb, the airport's terminal, the BIOcentar, the two great malls (web/malls.js),
// the cable car's stations and the tower on Sljeme (web/sljeme.js). The real look only. Nothing to download: a building is made the
// first time somebody comes within sight of it. Kinds of surface, one shader for them all: see KIND.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';
import { CLIPMAP_GLSL } from './ortho-clipmap.js';
import { COMES_W } from './growth.js';
import { CENTAR, AVENUE, centarMesh, avenueMesh } from './malls.js';
import { PAVILION, MSU, pavilionMesh, msuMesh } from './museums.js';
import { LOTRSCAK, ART, NSK, lotrscakMesh, artMesh, nskMesh } from './sights.js';
import { VILLA, SABOR, villaMesh, saborMesh } from './government.js';
import { HNK, hnkMesh } from './theatre.js';
import { MIMARA, MUO, ETNO, mimaraMesh, muoMesh, etnoMesh } from './galleries.js';
import { HAZU, MODERNA, HNB, ARHIV, hazuMesh, modernaMesh, hnbMesh, arhivMesh } from './academy.js';
import { TRANSFIGURATION, BASILICA, BLAISE, CATHERINE, MOSQUE, MIROGOJ, transfigurationMesh, basilicaMesh, blaiseMesh, catherineMesh, mosqueMesh, mirogojMesh } from './churches.js';
import { TEACHERS, STARCEVIC, POST, teachersMesh, starcevicMesh, postMesh } from './houses.js';
import { WESTIN, LISINSKI, HALL, DUBROVNIK, VJESNIK, ZAGREPCANKA, CIBONA, EUROTOWER, HOTO, KOCKICA, IBLER, STATION, westinMesh, lisinskiMesh, hallMesh, dubrovnikMesh, vjesnikMesh, zagrepcankaMesh, cibonaMesh, eurotowerMesh, hotoMesh, kockicaMesh, iblerMesh, stationMesh } from './towers.js';
import { SKY, skyMesh, ZAGREBTOWER, zagrebtowerMesh, DRAZEN, drazenMesh } from './skyline.js';
import { NEBODER, neboderMesh, FELLER, fellerMesh, GATE, gateMesh, EVANGELICAL, evangelicalMesh, CYRIL, cyrilMesh, VINCENT, vincentMesh, KALLINA, kallinaMesh } from './corners.js';
import { RICHTER, richterMesh, RUDOLF, rudolfMesh, VOJKOVIC, vojkovicMesh, HOME, homeMesh, MUSIC, musicMesh, RADOVAN, radovanMesh, WEST, westMesh } from './quarters.js';
import { STENJEVEC, stenjevecMesh, GRANESINA, granesinaMesh, VRAPCE, vrapceMesh, SESVETE, sesveteMesh, KLARA, klaraMesh, GRACANI, gracaniMesh, FAMILY, familyMesh, TAVELIC, tavelicMesh } from './parishes.js';
import { LOWER, ANGLE, BRESTOVAC, SUMMIT, TOWER, lowerMesh, angleMesh, brestovacMesh, summitMesh, towerMesh } from './sljeme.js';

export const KIND = { CONCRETE: 0, SKIN: 1, GLASS: 2, MEMBRANE: 3, METAL: 4, SKYLIGHT: 5, PAINT: 6, LAMP: 7, ROOF: 8, PANEL: 9, PHOTO: 10, PANE: 11, FOLD: 12, BEACON: 13, INDOOR: 14, GROUND: 15, STONE: 16, WATER: 17, PLASTER: 18, TILES: 19, LIGHTS: 20, CURTAIN: 21, WINDOW: 22, RAIL: 23, SHEET: 24, OFFICE: 25, BLUE: 26, BRONZE: 27 };
const FAR = 12000;                                                     // metres: drawn until, and made within

// Geometry in metres from the building's own middle, y over its ground.
export function mason() {
  const pos = [], nor = [], tint = [], uv = [], idx = [];
  const vertex = (p, n, kind, st = [0, 0], c = [255, 255, 255]) => { pos.push(...p); nor.push(...n, kind); tint.push(c[0], c[1], c[2], c[3] ?? 255); uv.push(...st); return pos.length / 3 - 1; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  const tri = (...i) => idx.push(...i), normal = (from, to) => unit(sub(to, from));
  function quad(a, b, c, d, kind, st, tone) {
    const n = unit(cross(sub(c, a), sub(d, b))), s = st ?? [[0, 0], [0, 0], [0, 0], [0, 0]], i = [a, b, c, d].map((p, k) => vertex(p, n, kind, s[k], tone));
    tri(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  // A net of points, rows of equal length, smooth: at(i, j) gives the point, st(i, j) its place on the surface in metres.
  function sheet(rows, columns, at, kind, st = () => [0, 0], tone, keep = () => true) {
    const P = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) P.push(at(i, j));
    const N = P.map(() => [0, 0, 0]), k = (i, j) => j * (columns + 1) + i;
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const n = cross(sub(P[k(i + 1, j + 1)], P[k(i, j)]), sub(P[k(i, j + 1)], P[k(i + 1, j)]));
      for (const q of [k(i, j), k(i + 1, j), k(i, j + 1), k(i + 1, j + 1)]) N[q] = N[q].map((v, a) => v + n[a]);
    }
    const o = pos.length / 3;
    P.forEach((p, q) => vertex(p, unit(N[q]), kind, st(q % (columns + 1), Math.floor(q / (columns + 1))), tone));
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) if (keep(i, j)) { const a = o + k(i, j), b = o + k(i + 1, j), c = o + k(i, j + 1), d = o + k(i + 1, j + 1); tri(a, b, d, a, d, c); }
  }
  // A box from its middle, half sizes along f (a flat direction), up and across.
  function box([x, y, z], [l, h, w], [fx, fz], kind, tone) {
    const p = (a, b, c) => [x + fx * l * a - fz * w * c, y + h * b, z + fz * l * a + fx * w * c];
    for (const [a, b, c, d] of [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]])
      quad(p(...a), p(...b), p(...c), p(...d), kind, [a, b, c, d].map(q => [q[0] * l + q[2] * w, q[1] * h]), tone);
  }
  // Every height since the point numbered from, put through f: what is drawn level, laid on a street that falls.
  const bend = (from, f) => { for (let i = 3 * from + 1; i < pos.length; i += 3) pos[i] = f(pos[i]); };
  return { quad, sheet, box, vertex, tri, normal, bend, count: () => pos.length / 3, out: () => ({ pos: new Float32Array(pos), nor: new Float32Array(nor), tint: new Uint8Array(tint), uv: new Float32Array(uv), idx: new Uint32Array(idx) }) };
}

// ---------- Arena Zagreb ----------
// Eighty-six curved columns of white concrete, 26.5 m high at the ends and 38.8 m along the sides, hold a shallow roof on
// cables between their tops; a skin of clear panels hangs behind them. Where each stands is read off the photograph:
// metres from the building's middle, clockwise from the north.
export const ARENA = { x: -2651, z: 4627, high: 38.8, low: 26.5 };
export const RIBS = [[757, 300], [789, 301], [820, 303], [851, 307], [882, 312], [913, 318], [944, 326], [976, 337], [1005, 349], [1040, 373], [1060, 408], [1070, 438], [1078, 468], [1085, 498], [1092, 528], [1098, 558], [1104, 592], [1110, 622], [1114, 652], [1118, 684], [1120, 714], [1123, 745], [1125, 778], [1126, 808], [1125, 840], [1124, 872], [1124, 902], [1122, 935], [1119, 965], [1116, 996], [1113, 1027], [1100, 1068], [1070, 1100], [1040, 1117], [1012, 1131], [982, 1143], [952, 1153], [920, 1165], [890, 1174], [860, 1181], [830, 1188], [797, 1192], [767, 1194], [737, 1194], [704, 1194], [673, 1192], [641, 1190], [608, 1185], [577, 1178], [546, 1170], [514, 1160], [483, 1147], [450, 1125], [430, 1092], [421, 1060], [412, 1030], [403, 997], [396, 965], [392, 935], [388, 903], [384, 873], [380, 842], [376, 812], [372, 780], [370, 750], [367, 718], [365, 687], [364, 655], [365, 625], [367, 592], [369, 560], [371, 530], [374, 500], [377, 470], [390, 432], [420, 402], [447, 380], [480, 367], [508, 355], [538, 341], [568, 331], [600, 321], [632, 313], [663, 306], [693, 303], [725, 300]]
  .map(([px, py]) => [-2774 + px * 0.17333 - ARENA.x, 4498 + py * 0.17333 - ARENA.z]);
const LEAN = Math.tan(4.8 * Math.PI / 180);                             // the hall's long axis leans this much from the north
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// How far a place is towards one of the long sides, 0 at the ends' middles: the columns are the higher, the more they hold.
const side = ([x, z]) => smooth(0.12, 0.62, Math.abs(x - z * LEAN) / 70);
export const ribHeight = p => ARENA.low + (ARENA.high - ARENA.low) * side(p);
export function arenaMesh(ribs = RIBS) {
  const m = mason(), n = ribs.length, STEPS = 18;
  const inward = ribs.map((p, i) => { const a = ribs[(i + n - 1) % n], b = ribs[(i + 1) % n], t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t); return [-t[1] / l, t[0] / l]; });
  // A column's outer edge: from its foot out to two fifths of the height, then back in over the roof; and how deep it is.
  const reach = p => 6.5 + 5.0 * side(p), edge = (t, far) => (t < 0.4 ? 3.2 * (1 - t / 0.4) ** 2 : far * ((t - 0.4) / 0.6) ** 1.9), deep = t => (t < 0.4 ? 2.4 + 0.5 * t : 2.6 - 2.1 * ((t - 0.4) / 0.6) ** 1.4);
  const point = (i, inn, y) => [ribs[i][0] + inward[i][0] * inn, y, ribs[i][1] + inward[i][1] * inn];
  ribs.forEach((p, i) => {
    const h = ribHeight(p), far = reach(p), along = [-inward[i][1] * 0.36, inward[i][0] * 0.36], at = (t, back, w) => { const q = point(i, edge(t, far) + (back ? deep(t) : 0), t * h - (t ? 0 : 3)); return [q[0] + along[0] * w, q[1], q[2] + along[1] * w]; };
    for (let k = 0; k < STEPS; k++) {
      const a = k / STEPS, b = (k + 1) / STEPS, st = [[0, a * h], [2, a * h], [2, b * h], [0, b * h]];
      m.quad(at(a, 0, -1), at(b, 0, -1), at(b, 0, 1), at(a, 0, 1), KIND.CONCRETE, st);
      m.quad(at(a, 1, 1), at(b, 1, 1), at(b, 1, -1), at(a, 1, -1), KIND.CONCRETE, st);
      m.quad(at(a, 0, 1), at(b, 0, 1), at(b, 1, 1), at(a, 1, 1), KIND.CONCRETE, st);
      m.quad(at(a, 1, -1), at(b, 1, -1), at(b, 0, -1), at(a, 0, -1), KIND.CONCRETE, st);
    }
  });
  // The skin behind them, from over the entrances to the roof's edge; dark glass below it.
  const run = [0];
  for (let i = 0; i < n; i++) run.push(run[i] + Math.hypot(ribs[(i + 1) % n][0] - ribs[i][0], ribs[(i + 1) % n][1] - ribs[i][1]));
  const roofAt = p => 0.74 * ribHeight(p), skin = (i, t) => { const k = i % n, y = 5.5 + (roofAt(ribs[k]) + 1.2 - 5.5) * t, far = reach(ribs[k]), s = y / ribHeight(ribs[k]); return point(k, edge(s, far) + deep(s) + 0.25, y); };
  m.sheet(12, n, (i, j) => skin(i, j / 12), KIND.SKIN, (i, j) => [run[i], skin(i, j / 12)[1]]);
  m.sheet(1, n, (i, j) => point(i % n, 6.4, j ? 5.6 : -3), KIND.GLASS, (i, j) => [run[i], j ? 5.6 : -3]);
  m.sheet(1, n, (i, j) => (j ? point(i % n, 6.5, 5.6) : skin(i, 0)), KIND.CONCRETE, i => [run[i], 0]);
  // The roof, rings that close on the middle: it hangs between the long sides and rises a little to the ends' middle.
  const RINGS = 14, top = i => skin(i, 1);
  m.sheet(RINGS, n, (i, j) => {
    const e = top(i), k = 1 - j / RINGS, x = e[0] * k, z = e[2] * k, across = Math.min(1, Math.abs(x - z * LEAN) / 58);
    return [x, (e[1] - 1.0) * k * k + (1 - k * k) * 0.74 * (ARENA.low + 0.55 * (ARENA.high - ARENA.low)) - 3.2 * (1 - across * across) * (1 - k ** 6), z];
  }, KIND.MEMBRANE, (i, j) => { const e = top(i), k = 1 - j / RINGS, x = e[0] * k, z = e[2] * k, c = Math.cos(Math.atan(LEAN)), s = Math.sin(Math.atan(LEAN)); return [x * c - z * s, z * c + x * s]; });
  m.sheet(1, n, (i, j) => { const e = top(i); return [e[0], e[1] + (j ? 0 : -1.4), e[2]]; }, KIND.CONCRETE, i => [run[i], 0]);
  // The cables, from every column's tip down to the roof.
  ribs.forEach((p, i) => {
    const h = ribHeight(p), a = point(i, reach(p) + 0.3, h - 0.4), b = point(i, reach(p) + 9 + 7 * side(p), roofAt(p) + 0.1), w = [-inward[i][1] * 0.06, inward[i][0] * 0.06];
    m.quad([a[0] - w[0], a[1], a[2] - w[1]], [a[0] + w[0], a[1], a[2] + w[1]], [b[0] + w[0], b[1], b[2] + w[1]], [b[0] - w[0], b[1], b[2] - w[1]], KIND.METAL);
    m.quad([a[0], a[1] - 0.06, a[2]], [a[0], a[1] + 0.06, a[2]], [b[0], b[1] + 0.06, b[2]], [b[0], b[1] - 0.06, b[2]], KIND.METAL);
  });
  return m.out();
}

// ---------- The airport's terminal (2017) ----------
// Read off the photograph, in the building's own frame: a runs north-east along the apron, b south-east to the car park.
// The heights are typical ones, judged by the length of its shadow: 21 m at the crown of the hall, 9 m at the pier's ends.
// Its runway, taxiways and aprons, roughly: no tree grows there.
export const AIRFIELD = [[5650, 9000], [8060, 6770], [8350, 6880], [8110, 7650], [8010, 7830], [7600, 8280], [6850, 8650], [6300, 9260], [5950, 9260]];
export const TERMINAL = { x: 7948, z: 7998, a: [0.72, -0.694], b: [0.694, 0.72] };
const FROM = -72, TO = 78, SEAMS = [-6, 23, 50, 78, 94], PIER = [-157, 125], INNER = -42;
export const apronEdge = a => -62 + 4.96e-4 * (a + 13) ** 2;                  // the pier's long bow
const ends = a => 1 - 0.26 * Math.min(1, Math.abs((a - 3) / 75)) ** 2.2;      // the hall's roof comes down towards its ends
export function roofHeight(a, b) {
  const edge = apronEdge(a), sway = 0.7 * Math.sin(a / 17 + b / 31);
  if (a < FROM || a > TO) { const t = (b - edge) / (INNER - edge), far = a < FROM ? (FROM - a) / (FROM - PIER[0]) : (a - TO) / (PIER[1] - TO); return (11.5 - 3 * far) * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))); }
  if (b <= SEAMS[0]) { const t = (b - edge) / (SEAMS[0] - edge); return ends(a) * (8.6 + 11.8 * Math.sin(Math.PI * 0.5 * Math.min(1, t / 0.62)) - 3.8 * smooth(0.62, 1, t)) + sway * t; }
  const k = SEAMS.findIndex(e => b <= e + 1e-6), from = SEAMS[k - 1], t = (b - from) / (SEAMS[k] - from);
  if (k === SEAMS.length - 1) return ends(a) * (16.6 - 3.0 * t) + sway * (1 - t);
  return ends(a) * (16.6 + 4.6 * Math.sin(Math.PI * t) ** 0.85) + sway;
}
const SKYLIGHTS = [[7937, 7984, 11, 5], [7957, 8004, 11, 5], [7976, 8025, 11, 5], ...[[7948, 7954], [7964, 7949], [7948, 7964], [7945, 7976], [7920, 7985], [7932, 7992], [7917, 7997], [7895, 8003], [7910, 8008], [7976, 7981], [7988, 7975], [7959, 7992], [7974, 7994], [7930, 8018], [7943, 8017], [7953, 8017], [7985, 8008], [7996, 8002], [8009, 7996], [7984, 8019], [7925, 8035], [7956, 8028], [7970, 8037], [7958, 8043], [7949, 8046], [7945, 8055]].map(p => [...p, 3.6, 1.9])];
// The bridges to the aircraft: where each leaves the pier.
export const BRIDGES = [[7990, 7866], [7958, 7900], [7925, 7930], [7888, 7965], [7857, 7995], [7825, 8025], [7793, 8052]];
export function terminalMesh() {
  const m = mason(), { a: A, b: B } = TERMINAL, at = (a, y, b) => [A[0] * a + B[0] * b, y, A[1] * a + B[1] * b], own = (x, z) => { const dx = x - TERMINAL.x, dz = z - TERMINAL.z; return [dx * A[0] + dz * A[1], dx * B[0] + dz * B[1]]; };
  const roof = (a0, a1, columns, b0, b1, rows) => { const p = (i, j) => { const a = a0 + (a1 - a0) * i / columns, f = typeof b0 === 'function' ? b0(a) : b0; return [a, f + (b1 - f) * j / rows]; };
    m.sheet(rows, columns, (i, j) => { const [a, b] = p(i, j); return at(a, roofHeight(a, b), b); }, KIND.ROOF, (i, j) => p(i, j), [226, 229, 232]); };
  // Two walls' worth of glass along a line of points, from the ground to the roof.
  const glass = pts => { let run = 0; for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(p[0] - q[0], p[1] - q[1]), hp = roofHeight(...p) - 0.3, hq = roofHeight(...q) - 0.3; m.quad(at(p[0], -2, p[1]), at(q[0], -2, q[1]), at(q[0], hq, q[1]), at(p[0], hp, p[1]), KIND.GLASS, [[run, -2], [run + l, -2], [run + l, hq], [run, hp]]); run += l; } };
  const line = (f, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => f(t0 + (t1 - t0) * i / n));
  roof(FROM, TO, 40, apronEdge, SEAMS[0], 16);
  for (let k = 1; k < SEAMS.length; k++) { roof(FROM, TO, 40, SEAMS[k - 1], SEAMS[k], k === SEAMS.length - 1 ? 3 : 10); }
  roof(PIER[0], FROM, 20, apronEdge, INNER, 8); roof(TO, PIER[1], 14, apronEdge, INNER, 8);
  glass(line(a => [a, apronEdge(a) + 1.2], PIER[0] + 0.5, PIER[1] - 0.5, 60));
  glass(line(a => [a, INNER - 0.8], PIER[0] + 0.5, FROM - 0.01, 16)); glass(line(a => [a, INNER - 0.8], TO + 0.01, PIER[1] - 0.5, 10));
  for (const [e, s] of [[PIER[0], 0.5], [PIER[1], -0.5]]) glass(line(b => [e + s, b], apronEdge(e) + 1.2, INNER - 0.8, 6));
  glass(line(b => [FROM + 0.8, b], INNER - 1, 84, 60)); glass(line(b => [TO - 0.8, b], INNER - 1, 84, 60));
  glass(line(a => [a, 84], FROM + 0.8, TO - 0.8, 30));
  for (let a = FROM + 6; a < TO; a += 15) m.box(at(a, 6.5, 91), [0.35, 6.6, 0.35], A, KIND.CONCRETE);         // the canopy's posts
  for (const [x, z, l, w] of SKYLIGHTS) { const [a, b] = own(x, z), p = (da, db) => at(a + da, roofHeight(a + da, b + db) + 0.22, b + db); const n = l > 5 ? 8 : 3;
    m.sheet(n, 2, (i, j) => { const t = 2 * j / n - 1; return p((i - 1) * w * (1 - Math.abs(t)), t * l); }, KIND.SKYLIGHT, (i, j) => [i, j * 2.75]); }
  // The gutters between the waves.
  for (const b of SEAMS.slice(0, -1)) m.sheet(1, 40, (i, j) => { const a = FROM + (TO - FROM) * i / 40; return at(a, roofHeight(a, b) + 0.12, b + (j - 0.5) * 0.9); }, KIND.PAINT, () => [0, 0], [134, 124, 104]);
  BRIDGES.forEach(([x, z], i) => {
    const [a, b] = own(x, z), mid = b - 12, wall = Math.max(apronEdge(a) + 1.5, b);
    m.box(at(a, 6.0, (wall + b) / 2), [1.6, 1.5, (wall - b) / 2 + 1], A, KIND.GLASS);
    m.box(at(a, 5.4, b), [2.5, 2.2, 2.5], A, KIND.PAINT, [205, 208, 210]);
    m.box(at(a, 5.2, mid), [1.55, 1.45, 12], A, KIND.PAINT, [196, 200, 204]);
    m.box(at(a, 4.9, b - 25.5), [2.1, 1.75, 2.0], A, KIND.PAINT, [120, 126, 132]);
    m.box(at(a, 1.8, b), [0.5, 1.9, 0.5], A, KIND.METAL); m.box(at(a, 1.8, b - 20), [1.4, 1.9, 0.3], A, KIND.METAL);
    if (i % 2 === 1) aircraft(m, at(a - 5.8, 0, b - 27), [-B[0], -B[1]], i === 3 ? [180, 34, 40] : [28, 58, 128]);
  });
  return m.out();
}
// A short-haul airliner of the usual size (37.6 m long, 34 m across), nose at `nose`, its tail towards `back`. Typical: which
// aircraft stand there changes by the hour.
export function aircraft(m, [x, y, z], back, tone) {
  const side_ = [-back[1], back[0]], at = (s, h, o) => [x + back[0] * s + side_[0] * o, y + h, z + back[1] * s + side_[1] * o], white = [236, 238, 240], grey = [176, 181, 187], R = 1.98, L = 37.6;
  const girth = s => (s < 5 ? R * Math.sqrt(1 - ((5 - s) / 5) ** 2) : s > 25 ? R * (1 - 0.86 * ((s - 25) / (L - 25)) ** 1.5) : R), axis = s => 3.5 + (s > 25 ? 1.35 * ((s - 25) / (L - 25)) ** 1.5 : 0) - (s < 5 ? 0.35 * ((5 - s) / 5) ** 2 : 0);
  m.sheet(26, 16, (i, j) => { const s = Math.max(0.01, L * (j / 26) ** 1.12), g = girth(s), w = i / 16 * 2 * Math.PI; return at(s, axis(s) + g * Math.cos(w) * 1.04, g * Math.sin(w)); }, KIND.PAINT, (i, j) => [i, j], white);
  // A wing: root and tip, each { from, to } along the body, with its height and how far out.
  const wing = (r, t, thick, c) => { const p = (e, back_, up) => at(back_ ? e.to : e.from, e.h + up * thick, e.o); for (const up of [1, -1]) m.quad(p(r, 0, up * 0.3), p(t, 0, up * 0.1), p(t, 1, 0), p(r, 1, 0), KIND.PAINT, null, c); };
  for (const e of [-1, 1]) {
    wing({ from: 11.6, to: 18.6, h: 2.75, o: e * 1.4 }, { from: 19.4, to: 21.0, h: 4.1, o: e * 17 }, 0.9, grey);
    wing({ from: 32.0, to: 35.4, h: 4.7, o: e * 0.7 }, { from: 35.0, to: 36.5, h: 5.2, o: e * 6.2 }, 0.5, grey);
    m.quad(at(19.5, 4.1, e * 17), at(21.0, 4.1, e * 17), at(21.6, 5.9, e * 17.3), at(20.8, 5.9, e * 17.3), KIND.PAINT, null, tone);
    m.sheet(4, 12, (i, j) => { const s = 11.2 + j * 1.05, g = [0.98, 1.08, 1.04, 0.85, 0.55][j], w = i / 12 * 2 * Math.PI; return at(s, 1.85 + g * Math.cos(w), e * 5.75 + g * Math.sin(w)); }, KIND.PAINT, () => [0, 0], white);
    m.quad(at(11.3, 0.95, e * 5.75 - 0.9), at(11.3, 0.95, e * 5.75 + 0.9), at(11.3, 2.75, e * 5.75 + 0.9), at(11.3, 2.75, e * 5.75 - 0.9), KIND.PAINT, null, [38, 40, 44]);
    m.box(at(13.2, 2.9, e * 5.6), [2.0, 0.4, 0.15], back, KIND.PAINT, white);
    // The windows' row and the flight deck's panes.
    for (let s = 6.4; s < 30; s += 0.8) m.quad(at(s, axis(s) + 0.42, e * (girth(s) + 0.012)), at(s + 0.32, axis(s) + 0.42, e * (girth(s) + 0.012)), at(s + 0.32, axis(s) + 0.88, e * (girth(s) * 0.93 + 0.012)), at(s, axis(s) + 0.88, e * (girth(s) * 0.93 + 0.012)), KIND.PAINT, null, [44, 50, 58]);
    m.quad(at(1.5, 4.05, e * 0.1), at(2.2, 4.05, e * 1.36), at(2.75, 4.75, e * 1.25), at(2.3, 4.85, e * 0.1), KIND.PAINT, null, [30, 34, 40]);
    m.box(at(17.6, 0.6, e * 3.7), [0.55, 0.6, 0.25], back, KIND.PAINT, [34, 34, 36]); m.box(at(17.4, 1.8, e * 3.6), [0.14, 1.0, 0.14], back, KIND.METAL);
  }
  for (const e of [0.16, -0.16]) m.quad(at(29.6, 5.5, e), at(35.4, 5.4, e), at(37.4, 11.8, e * 0.4), at(34.9, 11.8, e * 0.4), KIND.PAINT, null, tone);
  m.box(at(5.0, 0.4, 0), [0.4, 0.4, 0.25], back, KIND.PAINT, [34, 34, 36]); m.box(at(5.0, 1.3, 0), [0.1, 0.9, 0.1], back, KIND.METAL);
}

// ---------- BIOcentar at the Borongaj campus ----------
// A ring of three floors, white parapets and bands of glass, with a round court in its middle: its radii and what stands on
// its roof are read off the photograph, its height off the length of its shadow there.
export const RING = { x: 4857, z: 281, out: 33.4, in: 16, high: 12.4 };
export function ringMesh() {
  const m = mason(), N = 72, { high, out: R, in: r } = RING, at = (q, y, i) => { const w = i / N * 2 * Math.PI; return [q * Math.sin(w), y, -q * Math.cos(w)]; };
  // A band of wall from y0 to y1; the court's faces look the other way.
  const band = (q, y0, y1, kind, tone, inner = false) => m.sheet(1, N, (i, j) => at(q, inner === !j ? y0 : y1, i), kind, (i, j) => [i / N * 2 * Math.PI * q, inner === !j ? y0 : y1], tone);
  const flat = (q0, q1, y, tone) => m.sheet(1, N, (i, j) => at(j ? q0 : q1, y, i), KIND.PAINT, () => [0, 0], tone);
  for (const [q, inner] of [[R, false], [r, true]]) {
    const back = inner ? q + 0.35 : q - 0.35;
    band(back, -2, high, KIND.GLASS, undefined, inner);
    for (const [y0, y1] of [[3.0, 4.5], [6.9, 8.4], [10.8, high + 0.6]]) { band(q, y0, y1, KIND.PAINT, [226, 226, 222], inner); flat(Math.min(q, back), Math.max(q, back), y1, [214, 214, 210]); }
  }
  flat(R - 1.1, R, high + 0.6, [224, 223, 217]); band(R - 1.1, high, high + 0.6, KIND.PAINT, [214, 212, 205], true);
  flat(r, r + 1.0, high + 0.6, [224, 223, 217]); band(r + 1.0, high, high + 0.6, KIND.PAINT, [214, 212, 205]);
  flat(r, R, high, [196, 192, 182]);
  band(10.3, -1, 0.9, KIND.PAINT, [214, 212, 205]);                   // the low wall round the court's paving
  // The machines on the roof: metres east and south of the middle, half sizes, the way they lie.
  for (const [x, z, l, w, h, a] of [[-14.4, 24.2, 6, 2.2, 1.3, 0.62], [-11, 21.5, 7, 1.0, 0.9, 0.62], [14.2, 25.2, 4.2, 1.6, 1.5, -0.52], [27.6, 2.6, 5.2, 1.1, 1.4, -1.27], [20.4, 4.0, 4.6, 0.8, 1.0, -1.38], [16.3, -13.8, 1.5, 1.3, 1.0, 0.4], [20.2, -8.8, 1.0, 0.9, 1.1, 0],
    [-8.2, -21.5, 1.4, 0.9, 1.0, 0.2], [-14.4, -18.4, 1.0, 1.2, 1.0, 0.6], [-11.8, -24.5, 1.6, 0.6, 0.8, 0.9], [-22, 6.6, 0.9, 1.0, 0.9, 0], [-26, -2, 0.4, 3.4, 0.6, 0.05], [-1.7, 19, 1.7, 2.8, 1.1, 0]])
    m.box([x, high + h, z], [l, h, w], [Math.cos(a), Math.sin(a)], KIND.PAINT, [186, 190, 192]);
  return m.out();
}

export const VENUES = [{ name: 'arena', at: ARENA, since: 2008, build: () => arenaMesh() }, { name: 'terminal', at: TERMINAL, since: 2017, build: terminalMesh }, { name: 'biocentar', at: RING, since: 2015, build: ringMesh },
  { name: 'centar', at: CENTAR, since: 2010, build: () => centarMesh(mason(), KIND) }, { name: 'avenue', at: AVENUE, since: 2007, build: () => avenueMesh(mason(), KIND) },
  ...[['villa', VILLA, 1964, villaMesh], ['sabor', SABOR, 1911, saborMesh, 'town'], ['lotrscak', LOTRSCAK, 0, lotrscakMesh, 'town'], ['art', ART, 1898, artMesh, 'town'], ['nsk', NSK, 1995, nskMesh, 'town'], ['pavilion', PAVILION, 1938, pavilionMesh, 'town'], ['msu', MSU, 2009, msuMesh, 'town'], ['zicara-lower', LOWER, 2022, lowerMesh], ['zicara-angle', ANGLE, 2022, angleMesh], ['zicara-brestovac', BRESTOVAC, 2022, brestovacMesh], ['zicara-summit', SUMMIT, 2022, summitMesh], ['tv-tower', TOWER, 1976, towerMesh],
    ['hnk', HNK, 1895, hnkMesh, 'town'], ['mimara', MIMARA, 1895, mimaraMesh, 'town'], ['muo', MUO, 1888, muoMesh, 'town'],
    ['etno', ETNO, 1903, etnoMesh, 'town'], ['hazu', HAZU, 1880, hazuMesh, 'town'], ['moderna', MODERNA, 1882, modernaMesh, 'town'],
    ['hnb', HNB, 1927, hnbMesh, 'town'], ['arhiv', ARHIV, 1913, arhivMesh, 'town'],
    ['westin', WESTIN, 1975, westinMesh, 'town'], ['lisinski', LISINSKI, 1973, lisinskiMesh, 'town'], ['hall', HALL, 1958, hallMesh, 'town'],
    ['dubrovnik', DUBROVNIK, 1929, dubrovnikMesh, 'town'], ['vjesnik', VJESNIK, 1972, vjesnikMesh, 'town'], ['zagrepcanka', ZAGREPCANKA, 1976, zagrepcankaMesh, 'town'],
    ['cibona', CIBONA, 1987, cibonaMesh, 'town'], ['eurotower', EUROTOWER, 2006, eurotowerMesh, 'town'], ['hoto', HOTO, 2004, hotoMesh, 'town'],
    ['kockica', KOCKICA, 1968, kockicaMesh, 'town'], ['ibler', IBLER, 1958, iblerMesh, 'town'], ['station', STATION, 1987, stationMesh, 'town'],
    ['preobrazenje', TRANSFIGURATION, 1866, transfigurationMesh, 'town'], ['basilica', BASILICA, 1902, basilicaMesh, 'town'], ['blaz', BLAISE, 1914, blaiseMesh, 'town'], ['katarina', CATHERINE, 1632, catherineMesh, 'town'],
    ['sky', SKY, 2012, skyMesh, 'town'], ['zagrebtower', ZAGREBTOWER, 2006, zagrebtowerMesh, 'town'], ['drazen', DRAZEN, 1987, drazenMesh, 'town'],
    ['neboder', NEBODER, 1958, neboderMesh, 'town'], ['feller', FELLER, 1928, fellerMesh, 'town'], ['vrata', GATE, 1731, gateMesh, 'town'], ['evangelical', EVANGELICAL, 1884, evangelicalMesh, 'town'],
    ['cyril', CYRIL, 1886, cyrilMesh, 'town'], ['vincent', VINCENT, 1845, vincentMesh, 'town'], ['kallina', KALLINA, 1903, kallinaMesh, 'town'],
    ['richter', RICHTER, 1968, richterMesh, 'town'], ['rudolf', RUDOLF, 1889, rudolfMesh, 'town'], ['vojkovic', VOJKOVIC, 1764, vojkovicMesh, 'town'], ['home', HOME, 1780, homeMesh, 'town'],
    ['music', MUSIC, 1876, musicMesh, 'town'], ['radovan', RADOVAN, 1934, radovanMesh, 'town'], ['west', WEST, 1862, westMesh, 'town'],
    ['mosque', MOSQUE, 1987, mosqueMesh, 'town'], ['mirogoj', MIROGOJ, 1927, mirogojMesh, 'town'],
    ['teachers', TEACHERS, 1889, teachersMesh, 'town'], ['starcevic', STARCEVIC, 1895, starcevicMesh, 'town'], ['post', POST, 1904, postMesh, 'town'],
    // The parish churches out in the quarters, one mesh of their own.
    ['stenjevec', STENJEVEC, 1758, stenjevecMesh, 'parish'], ['granesina', GRANESINA, 1886, granesinaMesh, 'parish'], ['vrapce', VRAPCE, 1703, vrapceMesh, 'parish'], ['sesvete', SESVETE, 1773, sesveteMesh, 'parish'],
    ['klara', KLARA, 1768, klaraMesh, 'parish'], ['gracani', GRACANI, 1610, gracaniMesh, 'parish'], ['family', FAMILY, 1937, familyMesh, 'parish'], ['tavelic', TAVELIC, 1943, tavelicMesh, 'parish']]
    .map(([name, at, since, mesh, set]) => ({ name, at, since, set, build: () => { const m = mason(); mesh(m, KIND); return m.out(); } }))];
// Houses with a `set` stand in one mesh with the rest of it: one draw for a whole quarter of museums. It is made within
// SET_FAR of the first of them, a house at a time, so that no frame waits for all. A low one far out is drawn only from
// nearer: its place says from where (`see`).
const SET_FAR = 6500;

const VERT = /* glsl */`
  in vec4 aNor, aTint;
  in vec2 aUv;
  out vec3 vN, vW, vT;
  out vec2 vUv, vPhoto;
  flat out float vKind, vFoot, vSeed;
  void main() {
    vN = aNor.xyz; vKind = aNor.w; vSeed = aTint.a; vUv = aUv; vPhoto = aUv + modelMatrix[3].xz; vFoot = modelMatrix[3].y; vT = pow(aTint.rgb, vec3(2.2));
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight, uNow;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  ${CLIPMAP_GLSL}
  in vec3 vN, vW, vT;
  in vec2 vUv, vPhoto;
  flat in float vKind, vFoot, vSeed;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  // A line w wide every so many metres: its share of the pixel.
  float every(float v, float step_, float w) { float px = max(fwidth(v), 1e-4), d = abs(fract(v / step_ + 0.5) - 0.5) * step_; return clamp((w + px) * 0.5 / px - d / px, 0.0, 1.0) * min(1.0, w / px); }
  // How much of the pixel lies in the first w of every unit: exact, so that a tower's rows never shimmer.
  float share(float v, float w) { float px = max(fwidth(v), 1e-4), a = v - 0.5 * px, b = a + px; return clamp((floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / px, 0.0, 1.0); }
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN), c = vT, glow = vec3(0.0);
    if (dot(n, eye) > 0.0) n = -n;
    float d = length(eye), gloss = 0.0, near = 1.0 - smoothstep(80.0, 500.0, d);
    vec2 p = vUv, gx = dFdx(vW.xz), gy = dFdy(vW.xz);
    if (vKind < 0.5) {
      float stain = n2(vec2(p.x * 0.8 + vW.x * 0.3, p.y * 0.12)) * 0.6 + n2(vec2(p.x * 2.3 + vW.z, p.y * 0.7)) * 0.4;
      c *= vec3(0.66, 0.655, 0.635) * (0.86 + 0.18 * stain);
      glow = vec3(0.30, 0.42, 0.62) * uNight * 0.30;
    } else if (vKind < 1.5) {
      // Clear ribbed panels in a frame: pale by day, lit from behind by night.
      float bars = max(every(p.y, 2.4, 0.10), every(p.x, 2.7, 0.08)), rib = 0.5 + 0.5 * sin(p.x * 21.0);
      c = mix(vec3(0.36, 0.40, 0.41), vec3(0.48, 0.52, 0.53), mix(0.5, rib, near) * 0.5 + 0.5 * n2(floor(p / vec2(2.7, 2.4))));
      c = mix(c, vec3(0.20, 0.21, 0.22), bars * 0.7);
      gloss = 0.16;
      glow = mix(vec3(0.10, 0.34, 0.95), vec3(0.25, 0.75, 1.0), n2(vec2(p.x / 46.0, 1.0))) * uNight * 1.15 * (1.0 - 0.6 * bars) * (0.55 + 0.45 * smoothstep(28.0, 4.0, p.y));
    } else if (vKind < 2.5) {
      float bars = max(every(p.y, 1.9, 0.07), every(p.x, 1.55, 0.07)), room = h2(floor(vec2(p.x / 6.2, p.y / 5.7)));
      c = mix(vec3(0.030, 0.036, 0.040), vec3(0.075, 0.080, 0.078), room);
      c = mix(c, vec3(0.42, 0.43, 0.44), bars);
      gloss = 0.42 * (1.0 - bars);
      glow = vec3(1.0, 0.80, 0.52) * uNight * (0.25 + 0.55 * room) * (1.0 - bars);
    } else if (vKind < 3.5) {
      // A white roof in strips across the hall, the joints of the four fields, and hatches in rows.
      c = vec3(0.50, 0.495, 0.48) * (0.88 + 0.16 * n2(p * vec2(0.03, 0.5)) + 0.05 * n2(p * 1.9));
      c *= 1.0 - 0.26 * every(p.y, 3.66, 0.18) - 0.10 * every(p.x, 7.4, 0.05);
      vec2 q = abs(p);
      float px = max(fwidth(p.x), fwidth(p.y)), joint = max(1.0 - smoothstep(0.35, 0.35 + px, abs(q.x - 22.7)) , 1.0 - smoothstep(0.35, 0.35 + px, abs(q.y - 46.5)));
      if (q.y > 46.9) joint = 1.0 - smoothstep(0.35, 0.35 + px, abs(q.y - 46.5));
      c = mix(c, vec3(0.13, 0.125, 0.12), joint * 0.85);
      vec2 g = vec2(mod(p.x + 48.0, 19.0) - 9.5, mod(p.y + 49.5, 11.0) - 5.5);
      float hatch = step(abs(g.x), 1.3) * step(abs(g.y), 1.0) * step(q.x, 42.0) * step(q.y, 44.0);
      c = mix(c, vec3(0.40, 0.41, 0.41), hatch * 0.7);
    } else if (vKind < 4.5) { c *= vec3(0.50, 0.51, 0.52); gloss = 0.22; }
    else if (vKind < 5.5) { c = mix(vec3(0.05, 0.06, 0.07), vec3(0.30), max(every(p.x + p.y, 1.4, 0.10), every(p.x - p.y, 1.4, 0.10))); gloss = 0.5; glow = vec3(1.0, 0.86, 0.62) * uNight * 0.5; }
    else if (vKind < 6.5) { gloss = 0.07; }
    else if (vKind < 7.5) glow = vec3(1.0, 0.95, 0.85) * uNight * 5.0;
    else if (vKind > 24.5) {
      // A curtain wall counted in bays and floors: vSeed of every floor is its band, the rest glass between thin posts, a
      // blind down here and there where people work, a room lit by night; from afar the panes run into one tone.
      vec2 cell = floor(p);
      float far = smoothstep(0.35, 1.3, max(fwidth(p.x), fwidth(p.y))), who = mix(h2(cell), 0.5, far), solid = 1.0 - (1.0 - share(p.y, vSeed)) * (1.0 - share(p.x + 0.035, 0.07));
      vec3 pane = vKind > 26.5 ? vec3(0.185, 0.078, 0.030) : vKind > 25.5 ? vec3(0.024, 0.052, 0.105) : vec3(0.046, 0.058, 0.066);
      pane = mix(pane * (0.65 + 0.7 * who), pane * 1.6 + 0.10, 0.6 * step(0.08, vSeed) * mix(step(0.82, h2(cell + 19.0)), 0.18, far));
      c = mix(pane, c, solid);
      gloss = (vKind > 26.5 ? 0.10 : 0.26) * (1.0 - solid);
      glow = vec3(1.0, 0.82, 0.55) * uNight * mix(step(0.58, h2(cell + 31.0)) * (0.35 + 0.6 * who), 0.27, far) * (1.0 - solid);
    } else if (vKind > 23.5) {
      // Sheet metal the weather has dulled, copper gone green or zinc: standing seams up the slope, streaks down it.
      c *= 0.80 + 0.20 * n2(vec2(p.x * 0.25, p.y * 1.7)) + 0.10 * n2(vW.xz * 0.7);
      c *= 1.0 - 0.30 * every(p.y, 0.62, 0.05) * near;
      gloss = 0.03;
    } else if (vKind > 22.5) {
      // Turned balusters between two rails, and the air between them.
      float across = abs(fract(p.x / 0.27) - 0.5) * 0.27, body = 0.046 + 0.034 * sin(clamp((0.62 - p.y) / 0.62, 0.0, 1.0) * 3.14) + 0.02 * smoothstep(0.86, 1.0, p.y), px = fwidth(p.x);
      if (px < 0.10 && across > body) discard;                                  // from afar they are one grey band
      c *= px < 0.10 ? 0.72 + 0.30 * smoothstep(body, 0.0, across) : 0.62;
    } else if (vKind > 21.5) {
      // A window in the depth of its wall: the sash's bars, a dark room, more or less of a curtain drawn over it.
      float bars = max(every(p.x, 1.0, 0.13), every(p.y, 1.0, 0.09)), fold = 0.5 + 0.5 * sin(p.x * 26.0 + vSeed * 40.0), drawn = fract(vSeed * 7.3);
      float cloth = smoothstep(0.02, 0.0, 0.42 * drawn - abs(fract(p.x * 0.5) - 0.5)) * step(0.25, drawn);
      vec3 pane = mix(vec3(0.050, 0.062, 0.070) * (0.7 + 0.6 * vSeed), vec3(0.27, 0.28, 0.27) * (0.85 + 0.15 * fold * near), cloth * 0.8);
      c = mix(pane, c, bars);
      gloss = 0.11 * (1.0 - bars);
      glow = vec3(1.0, 0.80, 0.52) * uNight * step(0.45, fract(vSeed * 13.7)) * (0.35 + 0.5 * vSeed) * (1.0 - bars) * (0.7 + 0.3 * cloth);
    } else if (vKind > 20.5) {
      // A tall pane with a pale curtain drawn behind it.
      float fold = 0.5 + 0.5 * sin(p.x * 34.0 + 2.0 * n2(vec2(p.x * 3.0, 1.0)));
      c = mix(vec3(0.20, 0.235, 0.23), vec3(0.33, 0.375, 0.37), mix(0.5, fold, near)) * (0.9 + 0.2 * h2(floor(p / vec2(1.95, 9.0))));
      gloss = 0.30;
      glow = vec3(1.0, 0.84, 0.60) * uNight * 0.62 * (0.75 + 0.25 * fold);
    } else if (vKind > 19.5) {
      // Glass on slender iron: small panes, some of the bars stouter than the rest.
      float bars = max(max(every(p.x, 0.72, 0.045), every(p.y, 0.95, 0.045)), max(every(p.x, 4.32, 0.13), every(p.y, 1.9, 0.09))), pane = h2(floor(p / vec2(0.72, 0.95)));
      c = mix(vec3(0.050, 0.068, 0.080) * (0.75 + 0.5 * pane), vec3(0.30, 0.34, 0.37), bars);
      gloss = 0.24 * (1.0 - bars);
      glow = vec3(1.0, 0.82, 0.55) * uNight * 0.60 * (1.0 - bars);
    } else if (vKind > 18.5) {
      // Flat tiles in courses, each fired a little differently.
      float row = floor(p.y / 0.24), along = p.x / 0.2 + 0.5 * mod(row, 2.0);
      c *= (0.62 + 0.34 * h2(vec2(floor(along), row)) * near + 0.17 * (1.0 - near) + 0.16 * n2(vW.xz * 0.9)) * (1.0 - 0.38 * every(p.y, 0.24, 0.03) * near);
    } else if (vKind > 17.5) {
      // Plaster: smooth, weathered under the ledges, lit from below by night.
      c *= 0.80 + 0.13 * n2(vec2(p.x * 1.1 + vW.x * 0.2, p.y * 0.35 + vW.z * 0.2)) + 0.07 * n2(vW.xz * 4.0 + vW.y * 5.0);
      c *= 1.0 - 0.10 * smoothstep(0.6, 0.95, n2(vec2(p.x * 1.9, p.y * 0.16)));
      glow = c * vec3(1.0, 0.86, 0.66) * uNight * 0.16;
    } else if (vKind > 16.5) {
      // Shallow water over pale stone, stirred by the jet in its middle.
      float t = uNow * 0.9;
      n = normalize(vec3((n2(vW.xz * 2.1 + t) - 0.5) * 0.16 + (n2(vW.xz * 6.3 - t) - 0.5) * 0.10, 1.0, (n2(vW.zx * 2.1 - t) - 0.5) * 0.16 + (n2(vW.zx * 6.3 + t) - 0.5) * 0.10));
      c = vec3(0.16, 0.30, 0.29) * (0.8 + 0.4 * n2(vW.xz * 1.3 + n.xz * 6.0));
      gloss = 0.05;
    } else if (vKind > 15.5) {
      // Ashlar: courses of pale limestone, each block a tone of its own, rain down it.
      float row = floor(p.y / 0.62), along = p.x / 1.55 + 0.5 * mod(row, 2.0);
      float seam = max(every(p.y, 0.62, 0.012), every(p.x + 0.775 * mod(row, 2.0), 1.55, 0.012)) * near;
      c *= (0.80 + 0.14 * h2(vec2(floor(along), row)) + 0.08 * n2(vW.xz * 5.0 + vW.y * 7.0)) * (1.0 - 0.32 * seam);
      c *= 1.0 - 0.14 * smoothstep(0.55, 0.95, n2(vec2(p.x * 1.4, p.y * 0.12)));
      glow = c * vec3(1.0, 0.86, 0.66) * uNight * 0.10;
    } else if (vKind > 14.5) {
      // Made ground: the photograph where it lies level, close by with the grain of gravel; a lawn where it falls away.
      vec4 ph = uClipOn > 0.5 ? orthoAt(vW.xz, gx, gy) : vec4(0.0);
      float grain = n2(vW.xz * 9.0) * 0.5 + n2(vW.xz * 31.0) * 0.5, lawn = smoothstep(0.985, 0.93, n.y + 0.03 * (n2(vW.xz * 0.9) - 0.5));
      c = mix(c, ph.rgb * 0.70, ph.a) * (1.0 + (grain - 0.5) * 0.55 * near);
      c = mix(c, vec3(0.050, 0.066, 0.022) * (0.75 + 0.35 * n2(vW.xz * 0.35) + 0.45 * grain * near), lawn);
    } else if (vKind > 13.5) {
      // Under a roof with its lamps on, by day too: a floor's or a wall's joints, and their even light.
      vec2 q = abs(n.y) > 0.7 ? vW.xz : vec2(vW.x + vW.z, vW.y);
      float seam = max(every(q.x, 1.2, 0.012), every(q.y, 1.2, 0.012)) * near;
      c *= (0.90 + 0.12 * n2(q * 1.7) + 0.05 * n2(q * 9.0)) * (1.0 - 0.35 * seam);
      c *= 0.66;
      glow = c * vec3(1.05, 0.98, 0.86);
      gloss = abs(n.y) > 0.7 ? 0.03 : 0.0;
    } else if (vKind > 12.5) { c = vec3(0.55, 0.03, 0.02); glow = vec3(3.2, 0.10, 0.05) * (0.25 + uNight) * (0.55 + 0.45 * sin(uNow * 2.6)); }
    else if (vKind > 11.5) {
      // White panels folded into triangles, each turned a little another way: the light tells them apart.
      vec2 g = vec2(p.x + p.y * 0.55, p.y) / vec2(3.3, 2.9), f = fract(g), cell = floor(g);
      float flip = step(0.5, h2(cell + 3.0));                                     // which way the cell is cut across
      f.x = mix(f.x, 1.0 - f.x, flip);
      float half_ = step(1.0, f.x + f.y), id = h2(cell + half_ * 17.0), cut = step(0.62, id);
      vec3 u = normalize(abs(n.y) > 0.7 ? vec3(1.0, 0.0, 0.0) : cross(vec3(0.0, 1.0, 0.0), n)), v = cross(n, u);
      n = normalize(n + (u * (h2(cell + half_ * 31.0) - 0.5) + v * (h2(cell + half_ * 47.0) - 0.5)) * (0.10 + 0.55 * cut) * mix(0.4, 1.0, near));
      float px = max(fwidth(p.x), fwidth(p.y)) / 3.0, seam = min(min(f.y, 1.0 - f.y), min(min(f.x, 1.0 - f.x), abs(f.x + f.y - 1.0) * 0.7));
      c *= vec3(0.86, 0.86, 0.845) * (1.0 - 0.10 * cut) * (1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.012 + px, seam)) * near);
      glow = vec3(1.0, 0.92, 0.78) * uNight * 0.10;
    } else if (vKind > 10.5) {
      // Glass over a hall: panes in white bars, the hall's own light under them.
      float bars = max(every(p.x, 2.3, 0.16), every(p.y, 1.2, 0.07)), pane = h2(floor(p / vec2(2.3, 1.2)));
      c = mix(vec3(0.085, 0.125, 0.135) * (0.8 + 0.4 * pane), vec3(0.52, 0.53, 0.53), bars);
      gloss = 0.30 * (1.0 - bars);
      glow = vec3(1.0, 0.86, 0.62) * uNight * 0.75 * (1.0 - bars);
    } else if (vKind > 9.5) {
      // A flat roof: the City's photograph of it, at the place on it that the corner names.
      vec4 ph = uClipOn > 0.5 ? orthoAt(vPhoto, gx, gy) : vec4(0.0);
      c = mix(c * (0.9 + 0.2 * n2(p * 0.7)), ph.rgb * 0.70, ph.a);
    } else if (vKind > 8.5) {
      // Metal panels on a front, their joints, and a little of the sky in them.
      float seam = max(every(p.x, 3.0, 0.035), every(p.y, 1.2, 0.03));
      c *= 0.86 + 0.10 * h2(floor(p / vec2(3.0, 1.2))) + 0.06 * n2(p * vec2(0.4, 0.1));
      c = mix(c, c * 0.45, seam * near);
      gloss = 0.10;
    } else {
      // Aluminium in standing seams, brushed by the weather.
      c *= vec3(0.47, 0.475, 0.48) * (0.86 + 0.20 * n2(vec2(p.x * 0.05, p.y * 1.3)));
      c *= 1.0 - 0.30 * every(p.y, 0.62, 0.05) * near - 0.12 * every(p.x, 12.0, 0.08);
      gloss = 0.34;
    }
    c *= 1.0 - 0.25 * uWet;
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.4, 0.8, n.y) * 0.9);
    vec3 lit = c * realLight(n, mapShadow(vW, n).x, 1.0), m = reflect(normalize(eye), n);
    float fres = gloss + (1.0 - gloss) * pow(1.0 - clamp(-dot(normalize(eye), n), 0.0, 1.0), 5.0) * step(0.01, gloss);
    // What a front mirrors to an eye above it is the street, not the sky: the City's photograph of it, where the glance
    // comes down; each pane of a glass front hangs a hair askew, and breaks the picture.
    vec3 street = vec3(0.11, 0.11, 0.10);
    if (gloss > 0.12 && m.y < 0.02) {
      vec2 pane = vKind > 24.5 ? floor(p) : floor(p / vec2(1.55, 1.9));
      m = normalize(m + (vec3(h2(pane), h2(pane + 7.0), h2(pane + 13.0)) - 0.5) * (0.010 + 0.025 * near));
      vec2 hit = vW.xz + m.xz * min(max(vW.y - vFoot, 0.5) / max(-m.y, 0.04), 400.0);
      float wide = max(length(gx), length(gy)) + 0.004 * distance(hit, vW.xz);
      vec4 ph = uClipOn > 0.5 ? orthoAt(hit, vec2(wide, 0.0), vec2(0.0, wide)) : vec4(0.0);
      street = mix(street, ph.rgb * 0.62, ph.a);
    }
    vec3 seen = mix(skyLin(vec3(m.x, abs(m.y), m.z)), street * realLight(vec3(0.0, 1.0, 0.0), 0.8, 1.0), smoothstep(0.02, -0.10, m.y));
    lit = mix(lit, seen, fres);
    o = vec4(aerial(lit + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The city model's own blocks that go while one of these stands: a texel for every building's number, 255 where it is gone
// (web/app.js uBuilt).
function goneTable(THREE, uniforms) {
  const all = new Uint8Array(COMES_W * 640), table = new THREE.DataTexture(all, COMES_W, 640, THREE.RedFormat, THREE.UnsignedByteType);   // #24: data texture, not display colour: which blocks are gone
  let was = [];
  uniforms.uBuilt.value = table;
  return now => {
    if (now.length === was.length && now.every((g, i) => g === was[i])) return;
    for (const g of was) all[g] = 0;
    for (const g of now) all[g] = 255;
    was = now;
    table.needsUpdate = true;
  };
}

// Many houses as one: each keeps its own ground, and is there or not on its own.
export function together(houses) {
  const at = [];
  let nV = 0, nI = 0;
  for (const h of houses) { at.push({ v: nV, i: nI, n: h.mesh.pos.length / 3 }); nV += h.mesh.pos.length / 3; nI += h.mesh.idx.length; }
  const out = { pos: new Float32Array(3 * nV), nor: new Float32Array(4 * nV), tint: new Uint8Array(4 * nV), uv: new Float32Array(2 * nV), idx: new Uint32Array(nI), count: 0 };
  houses.forEach(({ at: { x, z }, mesh: m }, k) => {
    const { v, n } = at[k];
    out.nor.set(m.nor, 4 * v); out.tint.set(m.tint, 4 * v); out.uv.set(m.uv, 2 * v);
    for (let i = 0; i < n; i++) {
      out.pos[3 * (v + i)] = m.pos[3 * i] + x; out.pos[3 * (v + i) + 2] = m.pos[3 * i + 2] + z;
      if (m.nor[4 * i + 3] === KIND.PHOTO) { out.uv[2 * (v + i)] += x; out.uv[2 * (v + i) + 1] += z; }   // its place on the photograph
    }
  });
  // House k on the ground at y.
  const raise = (k, y) => { const { v, n } = at[k], p = houses[k].mesh.pos; for (let i = 0; i < n; i++) out.pos[3 * (v + i) + 1] = p[3 * i + 1] + y; };
  // Only these are drawn.
  const show = which => { let o = 0; for (const k of which) { const { v } = at[k]; for (const i of houses[k].mesh.idx) out.idx[o++] = i + v; } out.count = o; };
  return { out, raise, show, range: k => at[k] };
}

export function makeVenues({ THREE, uniforms, surfaceAt, ready = async () => {}, invalidate = () => {}, venues = VENUES }) {
  const group = new THREE.Group(), made = new Map(), sets = new Map(), hide = uniforms.uBuilt ? goneTable(THREE, uniforms) : () => {};
  group.name = 'venues';
  let material = null;
  // foot: where its heights are counted from, for one whose own ground the City's contours take for its roof.
  const stands = v => surfaceAt(...(v.at.foot ?? [v.at.x, v.at.z])) + (v.at.up ?? 0);
  function meshOf(m, name) {
    material ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('aNor', new THREE.BufferAttribute(m.nor, 4));
    g.setAttribute('aTint', new THREE.BufferAttribute(m.tint, 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.layers.enable(STILL_LAYER);
    return mesh;
  }
  async function make(v) {
    made.set(v, null);
    const mesh = meshOf(v.build(), v.name);
    mesh.position.set(v.at.x, stands(v), v.at.z);
    await ready(mesh);
    made.set(v, mesh);
    group.add(mesh);
    invalidate();
  }
  async function makeSet(name) {
    const set = { of: venues.filter(v => v.set === name), mesh: null, all: null, feet: [], shown: '' };
    sets.set(name, set);
    const houses = [];
    for (const v of set.of) { houses.push({ at: v.at, mesh: v.build() }); await new Promise(r => setTimeout(r)); }
    set.all = together(houses);
    set.of.forEach((v, k) => set.all.raise(k, set.feet[k] = stands(v)));
    const mesh = meshOf(set.all.out, name);
    await ready(mesh);
    set.mesh = mesh;
    group.add(mesh);
    invalidate();
  }
  // Which of a set stand now, and on what ground.
  function stepSet(name, near, gone) {
    const set = sets.get(name);
    if (!set) { if (near.some(Boolean)) makeSet(name).catch(e => console.warn(`${name} was not built`, e)); return; }
    if (!set.mesh) return;
    const g = set.mesh.geometry, stand = set.of.map((_, k) => k).filter(k => near[k]), key = stand.join();
    if (key !== set.shown) { set.shown = key; set.all.show(stand); g.index.needsUpdate = true; g.setDrawRange(0, set.all.out.count); }
    set.mesh.visible = stand.length > 0;
    for (const k of stand) {
      const y = stands(set.of[k]);
      if (Math.abs(y - set.feet[k]) > 0.01) { const { v, n } = set.all.range(k); set.all.raise(k, set.feet[k] = y); g.attributes.position.addUpdateRange(3 * v, 3 * n); g.attributes.position.needsUpdate = true; }
      gone.push(...(set.of[k].at.gids ?? []));
    }
  }
  return {
    group,
    // Once a drawn frame.
    step(camera) {
      const on = uniforms.uReal.value === 1, eye = camera.position;
      group.visible = on;
      const gone = [], far = v => Math.hypot(eye.x - v.at.x, eye.z - v.at.z);
      for (const v of venues) {
        if (v.set) continue;
        const near = on && far(v) < FAR && uniforms.uYear.value >= v.since;
        if (near && !made.has(v)) make(v).catch(e => console.warn(`${v.name} was not built`, e));
        const mesh = made.get(v);
        if (!mesh) continue;
        mesh.visible = near;
        mesh.position.y = stands(v);
        if (near) gone.push(...(v.at.gids ?? []));
      }
      for (const name of new Set(venues.map(v => v.set).filter(Boolean))) stepSet(name, venues.filter(v => v.set === name).map(v => on && far(v) < (v.at.see ?? SET_FAR) && uniforms.uYear.value >= v.since), gone);
      hide(gone);
    },
  };
}
