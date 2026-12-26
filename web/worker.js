// Turns one binary tile into an extruded mesh. Positions stay in decimetres from the tile origin.
import { ShapeUtils, Vector2 } from './vendor/three.core.js';
import { parse, ATTR_FLOATS } from './tile.js';

// In decimetres a 500 m block's winding sum can pass 2^31 — always use float doubles here.
const shoelace2 = (xz, s, e) => {
  let sum = 0;
  for (let i = s; i < e; i++) {
    const j = i + 1 === e ? s : i + 1;
    sum += xz[2 * i] * xz[2 * j + 1] - xz[2 * j] * xz[2 * i + 1];
  }
  return sum;
};
// Issue #27: ring winding is not normalised. The walls the quad order emits face OUT of the footprint exactly when
// an exterior ring reads negative area, and point into the courtyard when a hole reads positive. If a tile comes
// the other way (or mixed, as some land), write it out again reversed — anything else and FrontSide culls wrong.
function normaliseRing(xz, r, hole, vertStart) {
  const s = vertStart[r], e = vertStart[r + 1], n = e - s;
  if (n < 3) return;
  const area = shoelace2(xz, s, e);
  const wrong = hole ? area < 0 : area > 0;
  if (!wrong || area === 0) return;
  for (let i = 0; i < n >> 1; i++) {
    const a = s + i, b = s + (n - 1 - i);
    for (let k = 0; k < 2; k++) { const t = xz[2 * a + k]; xz[2 * a + k] = xz[2 * b + k]; xz[2 * b + k] = t; }
  }
}

// A wall's length in decimetres, carried by its four vertices as -L, L, L, -L: halfway between them the shader reads
// where along the wall it is, and the length itself as the size of either (app.js VERT vWallS, vWall). A roof has 0.
const wallLength = (ax, az, cx, cz) => Math.min(32767, Math.max(1, Math.round(Math.hypot(cx - ax, cz - az))));

// Exported for web/test/worker.test.mjs; the page only talks to the worker through messages.
export function build(t) {
  if (t.v === 2 && t.roofs?.some(Boolean)) return buildV2(t);
  return buildV1(t);
}

// Part p's footprint in square metres, from its rings in decimetres.
function partArea(t, p) {
  let sum = 0;
  for (let r = t.ringStart[p]; r < t.ringStart[p + 1]; r++) {
    let a = 0;
    for (let i = t.vertStart[r], e = t.vertStart[r + 1], j = e - 1; i < e; j = i++) a += t.xz[2 * j] * t.xz[2 * i + 1] - t.xz[2 * i] * t.xz[2 * j + 1];
    sum += (t.hole[r] ? -1 : 1) * Math.abs(a) / 200;
  }
  return sum;
}
// Building b's: its largest part, for the others are towers and storeys that stand on it.
function footprint(t, b) {
  let most = 0;
  for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) most = Math.max(most, partArea(t, p));
  return most;
}
// The kind of wall the real look gives a building (float 10, web/walls.js KIND): 1 for what is too small to have
// windows, a statue's plinth; 4 for a shed, a garage or a kiosk. The rest is told by lists that arrive later.
export const PLAIN_M2 = 14, SHED_M2 = 46, SHED_TOP = 10;
const kindOf = (t, b) => {
  const m2 = footprint(t, b);
  return m2 < PLAIN_M2 ? 1 : m2 < SHED_M2 && t.height[t.partStart[b]] < SHED_TOP ? 4 : 0;
};

// The pipeline cuts a kiosk out of a city block's outline and gives it 8 m (pipeline/zagreb_city.py), but the model may
// hold that kiosk already, at its own height: then the cut is a blank box round it, on Ban Jelacic Square among others.
// The buildings of this tile that are such a cut are not drawn.
const CUT_TOP = 8, CUT_M2 = 400;
export function doubled(t) {
  const box = b => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const r = t.ringStart[t.partStart[b]];
    for (let i = t.vertStart[r]; i < t.vertStart[r + 1]; i++) { x0 = Math.min(x0, t.xz[2 * i]); x1 = Math.max(x1, t.xz[2 * i]); z0 = Math.min(z0, t.xz[2 * i + 1]); z1 = Math.max(z1, t.xz[2 * i + 1]); }
    return [x0, x1, z0, z1, t.vertStart[r], t.vertStart[r + 1]];
  };
  const inside = ([x0, x1, z0, z1, a, e], x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    let q = false;
    for (let i = a, j = e - 1; i < e; j = i++) {
      const xi = t.xz[2 * i], zi = t.xz[2 * i + 1], xj = t.xz[2 * j], zj = t.xz[2 * j + 1];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) q = !q;
    }
    return q;
  };
  const cut = new Set();
  let boxes = null;
  for (let b = 0; b < t.nB; b++) {
    if (Math.abs(t.height[t.partStart[b]] - CUT_TOP) > 0.005 || footprint(t, b) > CUT_M2) continue;
    boxes ??= Array.from({ length: t.nB }, (_, o) => box(o));
    const me = boxes[b], pts = [];
    for (let i = 0; i < 36; i++) {
      const x = me[0] + (i % 6 + 0.5) / 6 * (me[1] - me[0]), z = me[2] + (Math.floor(i / 6) + 0.5) / 6 * (me[3] - me[2]);
      if (inside(me, x, z)) pts.push([x, z]);
    }
    if (pts.length && boxes.some((o, k) => k !== b && !cut.has(k) && pts.filter(([x, z]) => inside(o, x, z)).length > 0.6 * pts.length)) cut.add(b);
  }
  return cut;
}

function writeAttrs(t, pos, bld, idx, top) {
  const attr = new Float32Array(t.nB * ATTR_FLOATS);
  let gMin = Infinity, gMax = -Infinity;
  for (let b = 0; b < t.nB; b++) {
    attr.set([t.year[b], t.period[b] + 16 * t.yflag[b], t.floors[b], t.gid[b],
      t.lay0[b] & 0xffff, t.lay0[b] >>> 16, t.lay1[b] & 0xffff, t.lay1[b] >>> 16, t.ground[b], 0, kindOf(t, b), 0], b * ATTR_FLOATS);
    gMin = Math.min(gMin, t.ground[b]); gMax = Math.max(gMax, t.ground[b]);
  }
  return { pos, bld, idx, attr, origin: t.origin, nB: t.nB, gMin: t.nB ? gMin : 0, gMax: t.nB ? gMax : 0, top };
}

function buildV1(t) {
  let nVert = 0, nIdx = 0;
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    // Walls: 4 vertices and 6 indices per edge. Roof: n vertices and one triangle per vertex, plus 2h - 2 for a
    // ring with h holes, so 3n indices plus 6 per ring always suffice.
    nVert += n * 5; nIdx += n * 9 + 6;
  }
  const pos = new Int16Array(nVert * 3), bld = new Uint16Array(nVert), idx = new Uint32Array(nIdx), wall = new Int16Array(nVert);
  let v = 0, k = 0;
  const twice = doubled(t);
  for (let b = 0; b < t.nB; b++) {
    if (twice.has(b)) continue;
    // Every part of building b (its footprint, then any laser tower) gets bld = b: one building to the shader,
    // the picker and the highlight
    for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) {
      const roof = Math.round(t.height[p] * 10);   // decimetres
      const r0 = t.ringStart[p], r1 = t.ringStart[p + 1];
      const shapes = []; // one roof per exterior ring: a MultiPolygon part has several
      // Walls
      for (let r = r0; r < r1; r++) {
        normaliseRing(t.xz, r, t.hole[r], t.vertStart);
        const s = t.vertStart[r], e = t.vertStart[r + 1], n = e - s;
        const ring = [];
        for (let i = 0; i < n; i++) {
          const a = s + i, c = s + ((i + 1) % n);
          const ax = t.xz[2 * a], az = t.xz[2 * a + 1], cx = t.xz[2 * c], cz = t.xz[2 * c + 1];
          pos.set([ax, 0, az, cx, 0, cz, cx, roof, cz, ax, roof, az], v * 3);
          const L = wallLength(ax, az, cx, cz);
          wall.set([-L, L, L, -L], v);
          bld.fill(b, v, v + 4);
          idx.set([v, v + 1, v + 2, v, v + 2, v + 3], k);
          v += 4; k += 6;
          ring.push(new Vector2(ax, az));
        }
        if (!t.hole[r]) shapes.push({ contour: ring, holes: [] });
        else if (shapes.length) shapes[shapes.length - 1].holes.push(ring);
      }
      // Roofs
      for (const { contour, holes } of shapes) {
        const roofStart = v;
        for (const pt of contour.concat(...holes)) { pos.set([pt.x, roof, pt.y], v * 3); bld[v] = b; v++; }
        for (const tri of ShapeUtils.triangulateShape(contour, holes)) {
          // The normals the pick and the sun both read from the winding: with the ring normalised the triangulator
          // is free to reverse a ring (it does — ShapeUtils flips CW contours), so lose the guess: every roof
          // triangle's normal must climb (+y) or it is wound the wrong way once the map culls back faces (#27).
          const [a, b2, c] = tri.map(i => roofStart + i);
          let [t0, t1, t2] = [a, b2, c];
          const ux = pos[3 * t1] - pos[3 * t0], uz = pos[3 * t1 + 2] - pos[3 * t0 + 2];
          const vx = pos[3 * t2] - pos[3 * t0], vz = pos[3 * t2 + 2] - pos[3 * t0 + 2];
          if (uz * vx - ux * vz < 0) { const d = t1; t1 = t2; t2 = d; }   // wrong way round: flip, not hide
          idx.set([t0, t1, t2], k); k += 3;
        }
      }
    }
  }
  let top = 0;
  for (let p = 0; p < t.height.length; p++) top = Math.max(top, Math.round(t.height[p] * 10));
  return { ...writeAttrs(t, pos.subarray(0, v * 3), bld.subarray(0, v), idx.subarray(0, k), top), wall: wall.subarray(0, v) };
}

const ENDS = [0.12, 0.88], ALONG = [0.12, 0.5, 0.88];           // where along a wall its neighbours are looked for

// Does the triangle's normal climb? Every roof triangle's must: the map culls back faces (#27).
const climbs = (p, a, b, c) => (p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a])
  - (p[3 * b] - p[3 * a]) * (p[3 * c + 2] - p[3 * a + 2]) >= 0;

// The city's model gives some buildings, St Mark's and the Academy's palace among them, a second roof: one flat plate
// over the whole footprint, hanging above the pitched roof that is really there or cutting through it. Its triangles go
// when sloping ones cover half the footprint as well. `foot`: the footprint in m2. `slip`: where the plate of the main
// square (below) would hang over this building; that one is known, so it goes where it covers only half the house too.
export function withoutLid(roof, foot, slip = -1) {
  const { rxz, ry, rtri } = roof, flat = new Map(), tri = [];
  let sloping = 0;
  for (let i = 0; i < rtri.length; i += 3) {
    const [a, b, c] = [rtri[i], rtri[i + 1], rtri[i + 2]];
    const area = Math.abs((rxz[2 * b] - rxz[2 * a]) * (rxz[2 * c + 1] - rxz[2 * a + 1]) - (rxz[2 * c] - rxz[2 * a]) * (rxz[2 * b + 1] - rxz[2 * a + 1])) / 200;
    if (ry[a] === ry[b] && ry[b] === ry[c]) flat.set(ry[a], (flat.get(ry[a]) ?? 0) + area); else sloping += area;
  }
  const lid = [...flat].find(([y, area]) => area >= (Math.abs(y - slip) < 2 ? 0.5 : 0.8) * foot)?.[0];
  if (lid === undefined || sloping < 0.5 * foot) return roof;
  for (let i = 0; i < rtri.length; i += 3) if (!(ry[rtri[i]] === lid && ry[rtri[i + 1]] === lid && ry[rtri[i + 2]] === lid)) tri.push(rtri[i], rtri[i + 1], rtri[i + 2]);
  return { rxz, ry, rtri: tri };
}

const RIM = 6;              // numbers to an edge of a rim, laid flat: every wall of the city looks through its building's
// The rim of a building's real roof, ax, ay, az, cx, cy, cz an edge, turned so that a wall hung from one (a and c at
// its foot, then c and a on top) faces out. With every triangle turned to face up, two roof planes that meet run along
// their shared edge in opposite directions and cancel; an edge left over has roof on one side only. A closed shell (a
// roof modelled with its underside) folds at its rim, where both run the same way: that is an edge left over too.
function roofRim({ rxz, ry, rtri }) {
  const edges = new Map();
  for (let i = 0; i < rtri.length; i += 3) {
    let [a, b, c] = [rtri[i], rtri[i + 1], rtri[i + 2]];
    const area = (rxz[2 * b + 1] - rxz[2 * a + 1]) * (rxz[2 * c] - rxz[2 * a]) - (rxz[2 * b] - rxz[2 * a]) * (rxz[2 * c + 1] - rxz[2 * a + 1]);
    if (!area) continue;                                       // an upright triangle has no side in plan
    if (area < 0) [b, c] = [c, b];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const key = p < q ? p * 65536 + q : q * 65536 + p;
      edges.set(key, (edges.get(key) ?? 0) + (p < q ? 1 : -1));
    }
  }
  let n = 0;
  const rim = new Float64Array(edges.size * RIM);
  for (const [key, net] of edges) {
    if (!net) continue;
    const lo = Math.floor(key / 65536), hi = key % 65536, p = net > 0 ? lo : hi, q = net > 0 ? hi : lo;
    rim[n] = rxz[2 * p]; rim[n + 1] = ry[p]; rim[n + 2] = rxz[2 * p + 1];
    rim[n + 3] = rxz[2 * q]; rim[n + 4] = ry[q]; rim[n + 5] = rxz[2 * q + 1];
    n += RIM;
  }
  return rim.subarray(0, n);
}

// Does the point (x, z) lie along the edge (within 4 dm of it)?
function along(x, z, px, pz, qx, qz, ends = false) {
  const dx = qx - px, dz = qz - pz, len = dx * dx + dz * dz, off = (x - px) * dz - (z - pz) * dx;
  if (!len || off * off > 16 * len) return false;
  const t = ((x - px) * dx + (z - pz) * dz) / len;
  return ends ? t >= -0.02 && t <= 1.02 : t > -0.02 && t < 1.02;
}
// The lowest rim over a point of a wall, Infinity with none: a gable's rim counts by its lower end.
function rimOver(rim, x, z) {
  let low = Infinity;
  for (let i = 0; i < rim.length; i += RIM) {
    if (along(x, z, rim[i], rim[i + 2], rim[i + 3], rim[i + 5])) low = Math.min(low, rim[i + 1], rim[i + 4]);
  }
  return low;
}
// The height a footprint's wall reaches: the lowest rim that runs along it (within 4 dm of its middle), never above the
// building's own height; with no rim over it, null. But where the roof lies over the whole of the wall and all of it
// well above that height, the height is the slip and not the roof (some 1,800 buildings): the wall goes up to the roof in
// one piece, with one ground floor. Hung from the rim in two, it had two.
function eaveOver(rim, ax, az, cx, cz, roof) {
  const mx = (ax + cx) / 2, mz = (az + cz) / 2;
  let eave = null, over = Infinity;
  for (let i = 0; i < rim.length; i += RIM) {
    if (!along(mx, mz, rim[i], rim[i + 2], rim[i + 3], rim[i + 5], true)) continue;
    const py = rim[i + 1], qy = rim[i + 4];
    over = Math.min(over, py, qy);
    eave = Math.min(eave ?? roof, Math.max(py, qy) > roof + 3 ? roof : Math.min(py, qy));
  }
  if (over < Infinity && over > roof + 12) {
    for (const f of ENDS) {
      const y = rimOver(rim, ax + (cx - ax) * f, az + (cz - az) * f);
      over = Math.min(over, y === Infinity ? 0 : y);           // no roof over this end of it: not the whole wall
    }
    if (over > roof + 12) return over;
  }
  return eave === null ? null : Math.max(eave, Math.min(roof, 10));
}

// Issue #32: a v2 building carries its real LoD2 roof triangles. The near mesh keeps the walls and puts those
// triangles on top; the flat roof is kept only for the far LOD, where a pitched roof is below a pixel. The near
// index also fills the gable ends: every roof edge that lies on the boundary (used by one triangle) and climbs
// gets one vertical triangle down to its lower end, so a gable end is closed rather than open to the sky.
// Does the roof cover the point (x, z)?
function roofed({ rxz, rtri }, x, z) {
  const side = (a, b) => (rxz[2 * b] - rxz[2 * a]) * (z - rxz[2 * a + 1]) - (rxz[2 * b + 1] - rxz[2 * a + 1]) * (x - rxz[2 * a]);
  for (let i = 0; i < rtri.length; i += 3) {
    const p = side(rtri[i], rtri[i + 1]), q = side(rtri[i + 1], rtri[i + 2]), r = side(rtri[i + 2], rtri[i]);
    if ((p > 0 && q > 0 && r > 0) || (p < 0 && q < 0 && r < 0)) return true;
  }
  return false;
}

const SLIVER = 3;           // decimetres

// How high the walls already drawn stand along the whole edge from a to c (within 4 dm of it): -1 where any of three
// points on it has none.
function reach(walls, ax, az, cx, cz) {
  let least = Infinity;
  for (const f of ALONG) {
    const mx = ax + (cx - ax) * f, mz = az + (cz - az) * f;
    let most = -1;
    for (let i = 0; i < walls.length; i += 5) {
      if (walls[i + 4] > most && along(mx, mz, walls[i], walls[i + 1], walls[i + 2], walls[i + 3])) most = walls[i + 4];
    }
    if (most < 0) return -1;
    least = Math.min(least, most);
  }
  return least;
}

// A list to every point set() is given was a third of this worker's time: these write the numbers straight in.
function point(pos, v, x, y, z) { pos[3 * v] = x; pos[3 * v + 1] = y; pos[3 * v + 2] = z; }
function quad(idx, k, v) { idx[k] = v; idx[k + 1] = v + 1; idx[k + 2] = v + 2; idx[k + 3] = v; idx[k + 4] = v + 2; idx[k + 5] = v + 3; }
function runs(wall, v, L) { wall[v] = -L; wall[v + 1] = L; wall[v + 2] = L; wall[v + 3] = -L; }

function buildV2(t) {
  let v1Verts = 0, v1Idx = 0, extraVerts = 0, extraIdx = 0;
  const rims = [], roofs = [];
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    v1Verts += n * 5; v1Idx += n * 9 + 6;
  }
  for (let b = 0; b < t.nB; b++) {
    if (!t.roofs[b]) continue;
    const r = roofs[b] = withoutLid(t.roofs[b], footprint(t, b), SLIP_DM - t.ground[b]);
    extraVerts += r.rxz.length / 2;
    extraIdx += r.rtri.length;
    rims[b] = roofRim(r);
    extraVerts += rims[b].length / RIM * 4; extraIdx += rims[b].length / RIM * 6;
  }
  const pos = new Int16Array((v1Verts + extraVerts) * 3), bld = new Uint16Array(v1Verts + extraVerts);
  const wall = new Int16Array(v1Verts + extraVerts);
  const idx = new Uint32Array(v1Idx + extraIdx), flatIdx = new Uint32Array(v1Idx);
  let v = 0, k = 0, fk = 0;
  const twice = doubled(t);
  for (let b = 0; b < t.nB; b++) {
    if (twice.has(b)) continue;
    const real = roofs[b], rim = rims[b];
    const walls = [], stands = new Map();          // walls of this building drawn already: parts often repeat the whole outline
    for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) {
      const roof = Math.round(t.height[p] * 10);
      const r0 = t.ringStart[p], r1 = t.ringStart[p + 1];
      const shapes = [];
      for (let r = r0; r < r1; r++) {
        normaliseRing(t.xz, r, t.hole[r], t.vertStart);
        const s = t.vertStart[r], e = t.vertStart[r + 1], n = e - s;
        const ring = [];
        for (let i = 0; i < n; i++) {
          const a = s + i, c = s + ((i + 1) % n);
          const ax = t.xz[2 * a], az = t.xz[2 * a + 1], cx = t.xz[2 * c], cz = t.xz[2 * c + 1];
          // The wall ends at its own eave: the building's one height is its roof's mean, and a wall drawn up to it
          // stood a metre proud of a pitched roof's edge.
          const found = rim ? eaveOver(rim, ax, az, cx, cz, roof) : roof, eave = found ?? roof;
          // Two parts often share a side a hand apart: the later one stands on what the earlier has built, never in it.
          const have = p > t.partStart[b] && rim ? reach(walls, ax, az, cx, cz) : -1, foot = have > 0 && have < eave ? have : 0;
          point(pos, v, ax, foot, az); point(pos, v + 1, cx, foot, cz); point(pos, v + 2, cx, eave, cz); point(pos, v + 3, ax, eave, az);
          runs(wall, v, wallLength(ax, az, cx, cz));
          bld.fill(b, v, v + 4);
          const key = `${ax},${az},${cx},${cz}`;
          // A part inside the outline whose wall no rim runs along stands under the roof: St Mark's nave would come
          // through its own roof as a box. And one that repeats the outline adds nothing to the wall already there.
          const under = p > t.partStart[b] && found === null
            && (have >= 0 || roofed(real, (ax + cx) / 2, (az + cz) / 2));
          if (!under && have < eave && !(stands.get(key) >= eave)) {
            stands.set(key, eave);
            if (rim) walls.push(ax, az, cx, cz, eave);
            quad(idx, k, v);
            k += 6;
          }
          quad(flatIdx, fk, v);
          v += 4; fk += 6;
          ring.push(new Vector2(ax, az));
        }
        if (!t.hole[r]) shapes.push({ contour: ring, holes: [] });
        else if (shapes.length) shapes[shapes.length - 1].holes.push(ring);
      }
      for (const { contour, holes } of shapes) {
        const start = v;
        for (const pt of contour.concat(...holes)) { point(pos, v, pt.x, roof, pt.y); bld[v] = b; v++; }
        for (const tri of ShapeUtils.triangulateShape(contour, holes)) {
          const t0 = start + tri[0];
          let t1 = start + tri[1], t2 = start + tri[2];
          const ux = pos[3 * t1] - pos[3 * t0], uz = pos[3 * t1 + 2] - pos[3 * t0 + 2];
          const vx = pos[3 * t2] - pos[3 * t0], vz = pos[3 * t2 + 2] - pos[3 * t0 + 2];
          if (uz * vx - ux * vz < 0) { const d = t1; t1 = t2; t2 = d; }
          flatIdx[fk++] = t0; flatIdx[fk++] = t1; flatIdx[fk++] = t2;
          if (!real) { idx[k++] = t0; idx[k++] = t1; idx[k++] = t2; }
        }
      }
    }
    if (!real) continue;
    const start = v;
    for (let i = 0; i < real.rxz.length; i += 2) {
      point(pos, v, real.rxz[i], real.ry[i / 2], real.rxz[i + 1]); bld[v] = b; v++;
    }
    for (let i = 0; i < real.rtri.length; i += 3) {
      const t0 = start + real.rtri[i], t1 = start + real.rtri[i + 1], t2 = start + real.rtri[i + 2], up = climbs(pos, t0, t1, t2);
      idx[k++] = t0; idx[k++] = up ? t1 : t2; idx[k++] = up ? t2 : t1;
    }
    const body = Math.round(t.height[t.partStart[b]] * 10);
    for (let i = 0; i < rim.length; i += RIM) {
      const ax = rim[i], ay = rim[i + 1], az = rim[i + 2], cx = rim[i + 3], cy = rim[i + 4], cz = rim[i + 5];
      if (Math.max(ay, cy) > body + 3) {
        if (reach(walls, ax, az, cx, cz) >= Math.min(ay, cy) - 3) continue;      // a part's own wall reaches it
        // A rim above the walls: a tower's storeys over a lower roof, a gable, a raised eave. A wall hangs from it to
        // the height the footprint's walls reach; without it the upper roof floated over the street.
        point(pos, v, ax, Math.min(ay, body), az); point(pos, v + 1, cx, Math.min(cy, body), cz); point(pos, v + 2, cx, cy, cz); point(pos, v + 3, ax, ay, az);
        const L = wallLength(ax, az, cx, cz);
        if (Math.abs(ay - cy) < 0.12 * L) runs(wall, v, L);   // near level: a storey, with windows
        bld.fill(b, v, v + 4);
        quad(idx, k, v);
        v += 4; k += 6;
      } else if (Math.abs(ay - cy) >= SLIVER) {
        // Below them a rim that climbs is a gable's end: one triangle down to its lower end, seen from either side.
        // Under a hand's height it is no gable but the slope of a gutter, and the wall's own top hides it.
        const up = ay > cy;
        pos.set([ax, ay, az, cx, cy, cz, up ? ax : cx, Math.min(ay, cy), up ? az : cz], v * 3);
        bld.fill(b, v, v + 3);
        idx.set([v, v + 1, v + 2, v + 1, v, v + 2], k);
        v += 3; k += 6;
      }
    }
  }
  let top = 0;
  for (let p = 0; p < t.height.length; p++) top = Math.max(top, Math.round(t.height[p] * 10));
  for (let b = 0; b < t.nB; b++) if (t.roofs[b]) for (const y of t.roofs[b].ry) top = Math.max(top, y);
  const out = writeAttrs(t, pos.subarray(0, v * 3), bld.subarray(0, v), idx.subarray(0, k), top);
  out.flatIdx = flatIdx.subarray(0, fk);
  out.wall = wall.subarray(0, v);
  return out;
}

// Fifteen buildings round the square carry a part 35.8 m high that belongs to the one tower among them (the Neboder): a
// slip in the city's model. Under the others real roofs lie and the plate goes (withoutLid), but the Dolac market is an open
// terrace, and the plate is its paving: it goes down to the height the model gives the terrace, its first part.
const SLIP_DM = 603;                                             // the same plate, decimetres above the sea
export const SLIP_M = 35.8, OPEN_SQUARES = new Set([89781]);
export function openSquares(t) {
  for (let b = 0; b < t.nB; b++) {
    if (!OPEN_SQUARES.has(t.gid[b])) continue;
    const first = t.partStart[b], level = t.height[first], dm = Math.round(level * 10);
    for (let p = first + 1; p < t.partStart[b + 1]; p++) if (Math.abs(t.height[p] - SLIP_M) < 0.05) t.height[p] = level;
    const r = t.roofs?.[b];
    if (r) for (let i = 0; i < r.ry.length; i++) if (r.ry[i] >= SLIP_M * 10 - 1) r.ry[i] = dm;
  }
  return t;
}

self.onmessage = ({ data: { buf, id } }) => {
  const m = build(openSquares(parse(buf)));
  const transfer = [m.pos.buffer, m.bld.buffer, m.wall.buffer, m.idx.buffer, m.attr.buffer];
  if (m.flatIdx) transfer.push(m.flatIdx.buffer);
  self.postMessage({ id, ...m }, transfer);
};
