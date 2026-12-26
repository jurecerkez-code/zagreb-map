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

// Building b's footprint in square metres, all its parts together, from its rings in decimetres.
function footprint(t, b) {
  let sum = 0;
  for (let r = t.ringStart[t.partStart[b]]; r < t.ringStart[t.partStart[b + 1]]; r++) {
    let a = 0;
    for (let i = t.vertStart[r], e = t.vertStart[r + 1], j = e - 1; i < e; j = i++) a += t.xz[2 * j] * t.xz[2 * i + 1] - t.xz[2 * i] * t.xz[2 * j + 1];
    sum += (t.hole[r] ? -1 : 1) * Math.abs(a) / 200;
  }
  return sum;
}
// The kind of wall the real look gives a building (float 10, web/walls.js KIND): 1 for what is too small to have
// windows, a statue's plinth; 4 for a shed, a garage or a kiosk. The rest is told by lists that arrive later.
export const PLAIN_M2 = 14, SHED_M2 = 46, SHED_TOP = 10;
const kindOf = (t, b) => {
  const m2 = footprint(t, b);
  return m2 < PLAIN_M2 ? 1 : m2 < SHED_M2 && t.height[t.partStart[b]] < SHED_TOP ? 4 : 0;
};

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
  for (let b = 0; b < t.nB; b++) {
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

// Does the triangle's normal climb? Every roof triangle's must: the map culls back faces (#27).
const climbs = (p, a, b, c) => (p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a])
  - (p[3 * b] - p[3 * a]) * (p[3 * c + 2] - p[3 * a + 2]) >= 0;

// The rim of a building's real roof, [ax, ay, az, cx, cy, cz] an edge, turned so that a wall hung from one (a and c at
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
  const rim = [];
  for (const [key, net] of edges) {
    if (!net) continue;
    const lo = Math.floor(key / 65536), hi = key % 65536, [p, q] = net > 0 ? [lo, hi] : [hi, lo];
    rim.push([rxz[2 * p], ry[p], rxz[2 * p + 1], rxz[2 * q], ry[q], rxz[2 * q + 1]]);
  }
  return rim;
}

// The height a footprint's wall reaches: the lowest rim that runs along it (within 4 dm of its middle), never above the
// building's own height; with no rim over it, that height.
function eaveOver(rim, ax, az, cx, cz, roof) {
  const mx = (ax + cx) / 2, mz = (az + cz) / 2;
  let eave = roof;
  for (const [px, py, pz, qx, qy, qz] of rim) {
    const dx = qx - px, dz = qz - pz, len = dx * dx + dz * dz;
    if (!len) continue;
    const t = ((mx - px) * dx + (mz - pz) * dz) / len;
    if (t < -0.02 || t > 1.02) continue;
    if (Math.abs((mx - px) * dz - (mz - pz) * dx) > 4 * Math.sqrt(len)) continue;
    eave = Math.min(eave, Math.max(py, qy) > roof + 3 ? roof : Math.min(py, qy));
  }
  return Math.max(eave, Math.min(roof, 10));
}

// Issue #32: a v2 building carries its real LoD2 roof triangles. The near mesh keeps the walls and puts those
// triangles on top; the flat roof is kept only for the far LOD, where a pitched roof is below a pixel. The near
// index also fills the gable ends: every roof edge that lies on the boundary (used by one triangle) and climbs
// gets one vertical triangle down to its lower end, so a gable end is closed rather than open to the sky.
function buildV2(t) {
  let v1Verts = 0, v1Idx = 0, extraVerts = 0, extraIdx = 0;
  const rims = [];
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    v1Verts += n * 5; v1Idx += n * 9 + 6;
  }
  for (let b = 0; b < t.nB; b++) {
    const r = t.roofs[b];
    if (!r) continue;
    extraVerts += r.rxz.length / 2;
    extraIdx += r.rtri.length;
    rims[b] = roofRim(r);
    extraVerts += rims[b].length * 4; extraIdx += rims[b].length * 6;
  }
  const pos = new Int16Array((v1Verts + extraVerts) * 3), bld = new Uint16Array(v1Verts + extraVerts);
  const wall = new Int16Array(v1Verts + extraVerts);
  const idx = new Uint32Array(v1Idx + extraIdx), flatIdx = new Uint32Array(v1Idx);
  let v = 0, k = 0, fk = 0;
  for (let b = 0; b < t.nB; b++) {
    const real = t.roofs[b], rim = rims[b];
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
          const eave = rim ? eaveOver(rim, ax, az, cx, cz, roof) : roof;
          pos.set([ax, 0, az, cx, 0, cz, cx, eave, cz, ax, eave, az], v * 3);
          const L = wallLength(ax, az, cx, cz);
          wall.set([-L, L, L, -L], v);
          bld.fill(b, v, v + 4);
          idx.set([v, v + 1, v + 2, v, v + 2, v + 3], k);
          flatIdx.set([v, v + 1, v + 2, v, v + 2, v + 3], fk);
          v += 4; k += 6; fk += 6;
          ring.push(new Vector2(ax, az));
        }
        if (!t.hole[r]) shapes.push({ contour: ring, holes: [] });
        else if (shapes.length) shapes[shapes.length - 1].holes.push(ring);
      }
      for (const { contour, holes } of shapes) {
        const start = v;
        for (const pt of contour.concat(...holes)) { pos.set([pt.x, roof, pt.y], v * 3); bld[v] = b; v++; }
        for (const tri of ShapeUtils.triangulateShape(contour, holes)) {
          const [a, b2, c] = tri.map(i => start + i);
          let [t0, t1, t2] = [a, b2, c];
          const ux = pos[3 * t1] - pos[3 * t0], uz = pos[3 * t1 + 2] - pos[3 * t0 + 2];
          const vx = pos[3 * t2] - pos[3 * t0], vz = pos[3 * t2 + 2] - pos[3 * t0 + 2];
          if (uz * vx - ux * vz < 0) { const d = t1; t1 = t2; t2 = d; }
          flatIdx.set([t0, t1, t2], fk); fk += 3;
          if (!real) { idx.set([t0, t1, t2], k); k += 3; }
        }
      }
    }
    if (!real) continue;
    const start = v;
    for (let i = 0; i < real.rxz.length; i += 2) {
      pos.set([real.rxz[i], real.ry[i / 2], real.rxz[i + 1]], v * 3); bld[v] = b; v++;
    }
    for (let i = 0; i < real.rtri.length; i += 3) {
      let [t0, t1, t2] = [real.rtri[i], real.rtri[i + 1], real.rtri[i + 2]].map(i => start + i);
      if (!climbs(pos, t0, t1, t2)) [t1, t2] = [t2, t1];
      idx.set([t0, t1, t2], k); k += 3;
    }
    const body = Math.round(t.height[t.partStart[b]] * 10);
    for (const [ax, ay, az, cx, cy, cz] of rim) {
      if (Math.max(ay, cy) > body + 3) {
        // A rim above the walls: a tower's storeys over a lower roof, a gable, a raised eave. A wall hangs from it to
        // the height the footprint's walls reach; without it the upper roof floated over the street.
        pos.set([ax, Math.min(ay, body), az, cx, Math.min(cy, body), cz, cx, cy, cz, ax, ay, az], v * 3);
        const L = wallLength(ax, az, cx, cz);
        if (Math.abs(ay - cy) < 0.12 * L) wall.set([-L, L, L, -L], v);   // near level: a storey, with windows
        bld.fill(b, v, v + 4);
        idx.set([v, v + 1, v + 2, v, v + 2, v + 3], k);
        v += 4; k += 6;
      } else if (ay !== cy) {
        // Below them a rim that climbs is a gable's end: one triangle down to its lower end, seen from either side.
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

self.onmessage = ({ data: { buf, id } }) => {
  const m = build(parse(buf));
  const transfer = [m.pos.buffer, m.bld.buffer, m.wall.buffer, m.idx.buffer, m.attr.buffer];
  if (m.flatIdx) transfer.push(m.flatIdx.buffer);
  self.postMessage({ id, ...m }, transfer);
};
