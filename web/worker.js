// Turns one binary tile into an extruded mesh. Positions stay in decimetres from the tile origin.
import { ShapeUtils, Vector2 } from './vendor/three.core.js';
import { parse, ATTR_FLOATS } from './tile.js';
import { undense } from './dense.js';
import { AWNING, CANOPY, Extra, notchOf, cutWall, mouthsOf, passages, openRoof, readStreets } from './openings.js';
import { graded } from './graded.js';
import { wingOf, planesOf, pieces, topOf, wingFaces } from './gables.js';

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
// From 30500 on it says something else (web/openings.js).
const wallLength = (ax, az, cx, cz) => Math.min(30000, Math.max(1, Math.round(Math.hypot(cx - ax, cz - az))));

// Exported for web/test/worker.test.mjs; the page only talks to the worker through messages.
// `streets`: what of the houses stands open, is cut through or is gone (web/openings.js readStreets).
export function build(t, streets = null) {
  if (t.v === 2 && t.roofs?.some(Boolean)) return buildV2(t, streets);
  return buildV1(t, streets);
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
export function footprint(t, b) {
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

function writeAttrs(t, pos, bld, idx, top, streets) {
  const attr = new Float32Array(t.nB * ATTR_FLOATS);
  let gMin = Infinity, gMax = -Infinity;
  for (let b = 0; b < t.nB; b++) {
    attr.set([t.year[b], t.period[b] + 16 * t.yflag[b], t.floors[b], t.gid[b],
      t.lay0[b] & 0xffff, t.lay0[b] >>> 16, t.lay1[b] & 0xffff, t.lay1[b] >>> 16, t.ground[b], 0, kindOf(t, b), 0], b * ATTR_FLOATS);
    if (t.v === 3) for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) attr[b * ATTR_FLOATS + 9] = Math.max(attr[b * ATTR_FLOATS + 9], Math.round(t.height[p] * 10));   // its highest wall: all its walls are of one kind (app.js vWall)
    const open = streets?.open.get(t.gid[b]);
    if (open) attr.set([open.cloth ? AWNING : CANOPY, open.paint], b * ATTR_FLOATS + 10);
    gMin = Math.min(gMin, t.ground[b]); gMax = Math.max(gMax, t.ground[b]);
  }
  return { pos, bld, idx, attr, origin: t.origin, nB: t.nB, ground: t.ground, gMin: t.nB ? gMin : 0, gMax: t.nB ? gMax : 0, top };
}

function buildV1(t, streets) {
  let nVert = 0, nIdx = 0, top = 0, w0 = 0;
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    // Walls: 4 vertices and 6 indices per edge. Roof: n vertices and one triangle per vertex, plus 2h - 2 for a
    // ring with h holes, so 3n indices plus 6 per ring always suffice.
    nVert += n * 5; nIdx += n * 9 + 6;
  }
  let pos = new Int16Array(nVert * 3), bld = new Uint16Array(nVert), idx = new Uint32Array(nIdx), wall = new Int16Array(nVert);
  let v = 0, k = 0;
  const room = (more, tris) => {                 // what the wings of a roof add nobody has counted beforehand
    const wider = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };
    if (v + more > bld.length) { const n = Math.ceil((v + more) * 1.4); pos = wider(pos, 3 * n); bld = wider(bld, n); wall = wider(wall, n); }
    if (k + 3 * tris > idx.length) idx = wider(idx, Math.ceil((k + 3 * tris) * 1.4));
  };
  const twice = doubled(t);
  // A face with its corners in order, as a fan from the first; `up` turns it to the sky, else it is seen as it is wound.
  const face = (b, pts, up) => {
    room(pts.length, pts.length - 2);
    const o = v;
    for (const [x, y, z] of pts) { point(pos, v, Math.round(x), Math.round(y), Math.round(z)); bld[v++] = b; top = Math.max(top, y); }
    for (let i = 2; i < pts.length; i++) { const flip = up && !climbs(pos, o, o + i - 1, o + i); idx[k++] = o; idx[k++] = o + (flip ? i : i - 1); idx[k++] = o + (flip ? i - 1 : i); }
  };
  // A cover over an outline and its holes, each corner as high as `level` says.
  const cover = (b, contour, holes, level) => {
    const tris = ShapeUtils.triangulateShape(contour, holes), all = contour.concat(...holes), o = v;
    room(all.length, tris.length);
    for (const p of all) { point(pos, v, Math.round(p.x), Math.round(level(p.x, p.y)), Math.round(p.y)); bld[v++] = b; }
    for (const [i, j, l] of tris) {
      // The normals the pick and the sun both read from the winding: the triangulator is free to reverse a ring (it does:
      // ShapeUtils flips CW contours), so every roof triangle's normal must climb (+y) or it is wound the wrong way once
      // the map culls back faces (#27).
      const up = climbs(pos, o + i, o + j, o + l);
      idx[k++] = o + i; idx[k++] = o + (up ? j : l); idx[k++] = o + (up ? l : j);
    }
  };
  for (let b = 0; b < t.nB; b++) {
    const gone = twice.has(b) || streets?.gone.has(t.gid[b]), walls = [], first = t.partStart[b];
    // Every part of building b (its footprint, then any tower) gets bld = b: one building to the shader,
    // the picker and the highlight
    for (let p = first; p < t.partStart[b + 1]; p++) {
      const roof = Math.round(t.height[p] * 10);   // decimetres
      const r0 = t.ringStart[p], r1 = t.ringStart[p + 1], mine = t.wings?.[p] ?? 0, wings = [];
      if (mine) {
        const [x, z] = middle(t, p);
        for (let i = 0; i < mine; i++) wings.push(wingOf(t.rows, w0 + i, x, z, roof));
        w0 += mine;
      }
      if (gone) continue;
      top = Math.max(top, roof);
      const planes = wings[0]?.whole ? planesOf(wings[0]) : null;
      const shapes = []; // one roof per exterior ring: a MultiPolygon part has several
      // Walls
      for (let r = r0; r < r1; r++) {
        normaliseRing(t.xz, r, t.hole[r], t.vertStart);
        const s = t.vertStart[r], e = t.vertStart[r + 1], n = e - s;
        const ring = [];
        for (let i = 0; i < n; i++) {
          const a = s + i, c = s + ((i + 1) % n);
          const ax = t.xz[2 * a], az = t.xz[2 * a + 1], cx = t.xz[2 * c], cz = t.xz[2 * c + 1];
          const under = planes ? topOf(ax, az, cx, cz, planes, LOWEST) : null, eave = under ? Math.round(Math.min(...under.map(q => q[1]))) : roof;
          // A tower on its podium often shares a side with it: it stands on the wall that is there, never in it.
          const have = p > first ? reach(walls, ax, az, cx, cz) : -1, foot = have > 0 && have < eave ? have : 0;
          if (have < eave) {
            room(4, 2);
            point(pos, v, ax, foot, az); point(pos, v + 1, cx, foot, cz); point(pos, v + 2, cx, eave, cz); point(pos, v + 3, ax, eave, az);
            runs(wall, v, wallLength(ax, az, cx, cz));
            bld.fill(b, v, v + 4);
            quad(idx, k, v); k += 6; v += 4;
            walls.push(ax, az, cx, cz, eave);
          }
          // The gable over it, down to where the level wall ends.
          if (under && Math.max(...under.map(q => q[1])) - eave >= SLIVER) face(b, [[ax, eave, az], [cx, eave, cz], ...under.reverse().filter((q, j, all) => q[1] > eave + 0.5 || (j > 0 && j < all.length - 1))], false);
          ring.push(new Vector2(ax, az));
        }
        if (!t.hole[r]) shapes.push({ contour: ring, holes: [] });
        else if (shapes.length) shapes[shapes.length - 1].holes.push(ring);
      }
      // Roofs
      for (const { contour, holes } of shapes) {
        if (!planes) { cover(b, contour, holes, () => roof); continue; }
        for (const { ring, plane } of pieces(contour.map(q => [q.x, q.y]), planes)) {
          cover(b, ring.map(q => new Vector2(q[0], q[1])), [], (x, z) => { const y = Math.max(LOWEST, plane[0] * x + plane[1] * z + plane[2]); top = Math.max(top, y); return y; });
        }
      }
      if (!planes) for (const w of wings) { const { slopes, upright } = wingFaces(w); for (const f of slopes) face(b, f, true); for (const f of upright) face(b, f, false); }
    }
  }
  return { ...writeAttrs(t, pos.subarray(0, v * 3), bld.subarray(0, v), idx.subarray(0, k), Math.ceil(top), null), wall: wall.subarray(0, v) };
}
const LOWEST = 18;                                           // decimetres: no roof comes down further than a head's height

// The middle of a part's outline, which its wings are told from (pipeline/s39_roofs.py).
function middle(t, p) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = t.vertStart[t.ringStart[p]], e = t.vertStart[t.ringStart[p + 1]]; i < e; i++) {
    const x = t.xz[2 * i], z = t.xz[2 * i + 1];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  return [Math.floor((x0 + x1) / 2), Math.floor((z0 + z1) / 2)];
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
  return { rxz, ry, rtri: tri, lid };
}

// Along many a street the model takes the last metres of a house for a roof a metre or two over the pavement, where its
// photograph saw half wall and half street: a blank box before the shops, and nothing in the wall above it. A strip like
// that is dropped (`low` its triangles, `strip` its rim, for the walls that stood round it); a wide one, a terrace, stays.
const KNEE = 22, TALL = 50, NARROW = 45;                       // decimetres
export function withoutKnee(roof) {
  const { rxz, ry, rtri } = roof, low = [], tri = [];
  let top = 0, lowArea = 0;
  for (const y of ry) if (y > top) top = y;
  if (top < TALL) return roof;
  for (let i = 0; i < rtri.length; i += 3) {
    const [a, b, c] = [rtri[i], rtri[i + 1], rtri[i + 2]];
    if (Math.max(ry[a], ry[b], ry[c]) > KNEE) { tri.push(a, b, c); continue; }
    low.push(a, b, c);
    lowArea += Math.abs((rxz[2 * b] - rxz[2 * a]) * (rxz[2 * c + 1] - rxz[2 * a + 1]) - (rxz[2 * c] - rxz[2 * a]) * (rxz[2 * b + 1] - rxz[2 * a + 1])) / 2;
  }
  if (!low.length || !tri.length) return roof;
  const strip = roofRim(sewn({ rxz, ry, rtri: low }));         // sewn: corners that lie on one another are one
  let round = 0;
  for (let i = 0; i < strip.length; i += RIM) round += Math.hypot(strip[i + 3] - strip[i], strip[i + 5] - strip[i + 2]);
  return 2 * lowArea > NARROW * round ? roof : { rxz, ry, rtri: tri, strip, low };
}

// How often each edge a > b of a roof is left over, in a square of its corners: a Map was half of this worker's time. One
// square serves every roof it is large enough for, and whoever writes in it wipes it again.
const EDGES = new Int8Array(1 << 20);
const edgeSquare = n => (n * n <= EDGES.length ? EDGES : new Int8Array(n * n));

// A roof as one skin. The city's model comes in faces, and the pipeline left out every triangle under 5 dm2: along a curve,
// a round tower's cone or where a slope meets it, half of the thin ones are gone, and the slits between the rest had walls
// hung in them. Points two decimetres apart become one, and a slit between two open edges that part from the same point
// by a hand (GAP), or run side by side, is filled with what was there. What is still open, though the outline has no yard there
// (`house(x, z)`: is this under its roof?), is closed below.
const WELD = 2, GAP = 7, LARGEST = 6000;                       // decimetres; corners, a roof of more stays as it is
export function sewn(roof, house = null) {
  const { rxz, ry, rtri } = roof, n = ry.length;
  if (n > LARGEST) return roof;
  const same = new Int32Array(n), order = new Float64Array(n);
  for (let i = 0; i < n; i++) order[i] = (rxz[2 * i] + 32768) * 65536 + i;
  order.sort();
  for (let k = 0; k < n; k++) {
    const i = order[k] % 65536, x = rxz[2 * i], y = ry[i], z = rxz[2 * i + 1];
    let near = Infinity;
    same[i] = i;
    for (let h = k - 1; h >= 0; h--) {
      const o = order[h] % 65536, dx = x - rxz[2 * o];
      if (dx > WELD) break;
      const dy = Math.abs(y - ry[o]), dz = Math.abs(z - rxz[2 * o + 1]), d = dx + dy + dz;
      if (same[o] === o && dy <= WELD && dz <= WELD && d < near) { near = d; same[i] = o; }
    }
  }
  // The open edges, each with the roof on its right and nothing on its left, which is how the tiles wind every triangle
  // (a thin one may look turned over once its corners are rounded: its winding still holds). Two triangles that meet run
  // along their edge in opposite directions, and it is open no more.
  const tri = [], open = edgeSquare(n), keys = [];
  const run = (a, b) => { const back = b * n + a, k = a * n + b; if (open[back] > 0) open[back]--; else if (++open[k] === 1) keys.push(k); };
  for (let i = 0; i < rtri.length; i += 3) {
    const a = same[rtri[i]], b = same[rtri[i + 1]], c = same[rtri[i + 2]];
    if (a === b || b === c || c === a) continue;
    tri.push(a, b, c);
    run(a, b); run(b, c); run(c, a);
  }
  const far = (p, q) => { const x = rxz[2 * p] - rxz[2 * q], y = ry[p] - ry[q], z = rxz[2 * p + 1] - rxz[2 * q + 1]; return Math.sqrt(x * x + y * y + z * z); };
  // Filling one slit may leave the next: a few rounds, until there is none.
  const first = new Int32Array(n);
  for (let round = 0; round < 4; round++) {
    const edges = keys.length, after = new Int32Array(edges), before = tri.length;
    first.fill(-1);
    for (let e = 0; e < edges; e++) if (open[keys[e]] > 0) { const a = Math.floor(keys[e] / n); after[e] = first[a]; first[a] = e; }
    for (let e = 0; e < edges; e++) {
      if (open[keys[e]] <= 0) continue;
      const v = keys[e] % n, p = (keys[e] - v) / n;
      let best = -1, gap = GAP;
      for (let f = first[v]; f >= 0; f = after[f]) {
        if (open[keys[f]] <= 0) continue;
        const q = keys[f] % n;
        if (q === p) continue;
        const d = far(p, q);
        if (d < gap && Math.min(far(v, p), far(v, q)) > 2 * d) { gap = d; best = q; }
      }
      if (best < 0) continue;
      tri.push(p, v, best);
      open[keys[e]]--; open[v * n + best]--; run(p, best);
    }
    if (tri.length === before) break;
  }
  // A slit open at both ends: a > b on its one side, c > d back along the other.
  const long = [];
  for (const k of keys) if (open[k] > 0) { const b = k % n; if (far((k - b) / n, b) >= 10) long.push(k); }
  if (long.length > 16) {
    // By how far east they end: only a few are near.
    const m = long.length, sorted = new Float64Array(m), from = new Int32Array(m), to = new Int32Array(m), east = new Int32Array(m);
    for (let e = 0; e < m; e++) sorted[e] = (rxz[2 * (long[e] % n)] + 32768) * 65536 + e;
    sorted.sort();
    for (let e = 0; e < m; e++) { const k = long[sorted[e] % 65536]; to[e] = k % n; from[e] = (k - to[e]) / n; east[e] = rxz[2 * to[e]]; }
    for (let e = 0; e < m; e++) {
      const a = from[e], b = to[e], x = rxz[2 * a];
      if (open[a * n + b] <= 0) continue;
      let gap = Math.min(2 * GAP, far(a, b) / 3), best = -1, lo = 0, hi = m;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (east[mid] < x - gap) lo = mid + 1; else hi = mid; }
      for (let f = lo; f < m && east[f] <= x + gap; f++) {
        if (f === e || a === to[f] || b === from[f] || open[from[f] * n + to[f]] <= 0) continue;
        const wide = Math.max(far(a, to[f]), far(b, from[f]));
        if (wide < gap) { gap = wide; best = f; }
      }
      if (best < 0) continue;
      const c = from[best], d = to[best];
      tri.push(a, b, c, a, c, d);
      open[a * n + b]--; open[c * n + d]--; run(a, d); run(c, b);
    }
  }
  const out = [];                                              // from, to, from, to
  for (const k of keys) for (; open[k] > 0; open[k]--) out.push(Math.floor(k / n), k % n);
  return house && out.length ? capped(rxz, ry, tri, out, house) : { rxz, ry, rtri: new Uint16Array(tri) };
}
// The holes left in a roof with these open edges: walked round, the hole on the left, and closed ear by ear, the shortest
// bridge first. A crack where a point of one slope lies along the edge of the next is such a hole too, but with no width.
const MOUTH = 40, WIDE = 10000;                                // decimetres, and dm2: a larger one is not a flaw but a gap
const EAVE = 320;                                              // and the longest eave a whole missing slope may have
function capped(rxz, ry, tri, open, house) {
  const n = ry.length, tips = [], whole = { rxz, rtri: new Uint16Array(tri) };
  const cross = (a, b, c) => (rxz[2 * b] - rxz[2 * a]) * (rxz[2 * c + 1] - rxz[2 * a + 1]) - (rxz[2 * b + 1] - rxz[2 * a + 1]) * (rxz[2 * c] - rxz[2 * a]);
  const flat = (a, b) => { const x = rxz[2 * a] - rxz[2 * b], z = rxz[2 * a + 1] - rxz[2 * b + 1]; return Math.sqrt(x * x + z * z); };
  const first = new Int32Array(n).fill(-1), after = new Int32Array(open.length / 2);
  for (let e = 0; e < after.length; e++) { after[e] = first[open[2 * e]]; first[open[2 * e]] = e; }
  // The loops: at each point on to the open edge next round from the one come by.
  const loops = [], angle = (a, b) => Math.atan2(rxz[2 * b + 1] - rxz[2 * a + 1], rxz[2 * b] - rxz[2 * a]);
  const at = new Int32Array(n).fill(-1);
  for (let e = 0; e < after.length; e++) while (first[open[2 * e]] >= 0) {
    const start = open[2 * e], path = [start];
    at[start] = 0;
    let u = start, v = open[2 * first[start] + 1];
    first[start] = after[first[start]];
    for (;;) {
      if (at[v] >= 0) {                                        // back where the walk has been: a loop of its own
        const loop = path.splice(at[v] + 1);
        for (const p of loop) at[p] = -1;
        loop.push(v);
        if (loop.length > 2) loops.push(loop);
      } else { at[v] = path.length; path.push(v); }
      let best = first[v], prev = -1;
      if (best < 0) break;
      if (after[best] >= 0) {
        const back = angle(v, u);
        let least = Infinity;
        for (let f = first[v], h = -1; f >= 0; h = f, f = after[f]) {
          const turn = (back - angle(v, open[2 * f + 1]) + 4 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
          if (turn < least) { least = turn; best = f; prev = h; }
        }
      }
      if (prev < 0) first[v] = after[best]; else after[prev] = after[best];
      u = v; v = open[2 * best + 1];
    }
    for (const p of path) at[p] = -1;
  }
  const area = l => { let a = 0; for (let i = 1; i < l.length - 1; i++) a += cross(l[0], l[i], l[i + 1]); return a / 2; };
  const holes = [];
  for (const l of loops) {
    const a = area(l), n = l.length;
    if (a > -20) { if (a < WIDE) holes.push(l); continue; }
    // A slope left out whole, a hip's end or a side of a tower: the way climbs from one corner of an eave to a ridge and
    // comes down at the other, and between the two runs the outline. (Where it stays level, that is a yard.)
    for (let i = 0; i < n; i++) {
      const p = l[i];
      for (let k = 2, high = ry[l[(i + 1) % n]]; k < Math.min(n - 1, 40); k++) {
        const q = l[(i + k) % n], low = Math.min(ry[p], ry[q]);
        if (high > low + 12 && Math.abs(ry[p] - ry[q]) < 12) {
          const d = flat(p, q);
          if (d >= 15 && d < EAVE) {
            const nx = (rxz[2 * p + 1] - rxz[2 * q + 1]) / d * -3, nz = (rxz[2 * p] - rxz[2 * q]) / d * 3;   // three decimetres in
            const along = f => { const x = rxz[2 * p] + (rxz[2 * q] - rxz[2 * p]) * f, z = rxz[2 * p + 1] + (rxz[2 * q + 1] - rxz[2 * p + 1]) * f; return house(x + nx, z + nz) && !house(x - 2 * nx, z - 2 * nz) && !roofed(whole, x + nx, z + nz); };
            if (along(0.5) && along(0.15) && along(0.85)) {
              const cut = Array.from({ length: k + 1 }, (_, j) => l[(i + j) % n]), b = area(cut);
              if (b > 20 && b < WIDE) { holes.push(cut); i += k - 1; break; }
            }
          }
        }
        high = Math.max(high, ry[q]);
      }
    }
    // The way round the roof itself. Where it runs into a slit and comes out again beside where it went in, that is a hole.
    if (n <= 24) continue;
    const xs = new Int32Array(2 * n), zs = new Int32Array(2 * n), way = new Float64Array(2 * n);   // twice round
    for (let i = 0; i < 2 * n; i++) { xs[i] = rxz[2 * l[i % n]]; zs[i] = rxz[2 * l[i % n] + 1]; if (i) way[i] = way[i - 1] + Math.sqrt((xs[i] - xs[i - 1]) ** 2 + (zs[i] - zs[i - 1]) ** 2); }
    for (let i = 0; i < n; i++) {
      let best = 0, gap = MOUTH;
      for (let k = 3, most = Math.min(n - 3, 400); k < most; k++) {
        const dx = xs[i + k] - xs[i], dz = zs[i + k] - zs[i];
        if (dx >= gap || dx <= -gap || dz >= gap || dz <= -gap) continue;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < gap && way[i + k] - way[i] > 4 * d && Math.abs(ry[l[i]] - ry[l[(i + k) % n]]) < 25 && house(xs[i] + dx / 2, zs[i] + dz / 2)) { gap = d; best = k; }
      }
      if (!best) continue;
      const cut = Array.from({ length: best + 1 }, (_, k) => l[(i + k) % n]), a = area(cut);
      if (a > 0 && a < WIDE) { holes.push(cut); i += best; }
    }
  }
  const over = ids => {
    let x = 0, z = 0;
    for (const p of ids) { x += rxz[2 * p] / ids.length; z += rxz[2 * p + 1] / ids.length; }
    return house(x, z) && !roofed(whole, x, z);
  };
  // How fast the roof climbs to the edge of a hole, half its triangles more and half less.
  const climb = l => {
    const on = new Set(l), all = [];
    for (let i = 0; i < whole.rtri.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = tri[i + k], b = tri[i + (k + 1) % 3], c = tri[i + (k + 2) % 3];
      if (!on.has(a) || !on.has(b) || on.has(c)) continue;
      const off = Math.abs(cross(a, b, c)) / flat(a, b);
      if (off > 5) all.push(((ry[a] + ry[b]) / 2 - ry[c]) / off);
    }
    return all.sort((a, b) => a - b)[all.length >> 1] ?? 0;
  };
  for (const l of holes) {
    if (l.length > 400) continue;
    const clip = most => {
      for (let done = false; !done && l.length > 2; ) {
        let best = -1, least = most;
        done = true;
        for (let i = 0; i < l.length; i++) {
          const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length], side = cross(a, b, c);
          if (side < 0) continue;
          const w = flat(a, c), d = Math.sqrt(w * w + (ry[a] - ry[c]) ** 2);
          if (d >= least) continue;
          // A crack; or thin whichever way it is looked at; or a piece of roof, not a wall, not over a lower roof. None over a yard.
          const thin = Math.hypot(side, w * (ry[b] - ry[a]) - flat(a, b) * (ry[c] - ry[a])) < GAP * d;
          if (!(thin && side < 2 * w) && !house((rxz[2 * a] + rxz[2 * b] + rxz[2 * c]) / 3, (rxz[2 * a + 1] + rxz[2 * b + 1] + rxz[2 * c + 1]) / 3)) continue;
          if (!thin && (side < 0.6 * (Math.max(ry[a], ry[b], ry[c]) - Math.min(ry[a], ry[b], ry[c])) * d || !over([a, b, c]))) continue;
          if (side && l.some(p => p !== a && p !== b && p !== c && cross(a, b, p) > 0 && cross(b, c, p) > 0 && cross(c, a, p) > 0)) continue;
          best = i; least = d;
        }
        if (best >= 0) { tri.push(l[(best + l.length - 1) % l.length], l[best], l[(best + 1) % l.length]); l.splice(best, 1); done = false; }
      }
    };
    // A round one that every side climbs to is where a cone's tip was: up it goes, as steeply as the cone. What else hangs
    // on to it, a slit down the cone, goes first.
    const slope = l.length > 6 && area(l) > 100 ? climb(l) : 0;
    if (slope > 0.4) for (const most of [15, 20, 27, 36, 48]) {
      clip(most);
      const a = area(l);
      let round = 0, low = Infinity, high = 0, x = 0, z = 0;
      for (let i = 0; i < l.length; i++) { const p = l[i]; round += flat(p, l[(i + 1) % l.length]); low = Math.min(low, ry[p]); high = Math.max(high, ry[p]); x += rxz[2 * p] / l.length; z += rxz[2 * p + 1] / l.length; }
      if (l.length < 7 || 4 * Math.PI * a < 0.8 * round * round || high - low > 10 || !over(l)) continue;
      for (let i = 0; i < l.length; i++) tri.push(l[i], l[(i + 1) % l.length], n + tips.length / 3);
      tips.push(Math.round(x), Math.round((low + high) / 2 + Math.min(slope, 3) * Math.sqrt(a / Math.PI)), Math.round(z));
      l.length = 0;
      break;
    }
    clip(Infinity);
  }
  if (tips.length) {
    rxz = Int16Array.from([...rxz, ...tips.filter((_, i) => i % 3 !== 1)]);
    ry = Uint16Array.from([...ry, ...tips.filter((_, i) => i % 3 === 1)]);
  }
  return { rxz, ry, rtri: new Uint16Array(tri) };
}
// Is a point of the tile (decimetres) under building b's own roof: inside its outline, and in none of its yards?
export function houseAt(t, b) {
  const p = t.partStart[b];
  return (x, z) => {
    let q = false;
    for (let r = t.ringStart[p]; r < t.ringStart[p + 1]; r++) {
      for (let i = t.vertStart[r], e = t.vertStart[r + 1], j = e - 1; i < e; j = i++) {
        const xi = t.xz[2 * i], zi = t.xz[2 * i + 1], xj = t.xz[2 * j], zj = t.xz[2 * j + 1];
        if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) q = !q;
      }
    }
    return q;
  };
}

const RIM = 6;              // numbers to an edge of a rim, laid flat: every wall of the city looks through its building's
// The rim of a building's real roof, ax, ay, az, cx, cy, cz an edge, turned so that a wall hung from one (a and c at
// its foot, then c and a on top) faces out. With every triangle turned to face up, two roof planes that meet run along
// their shared edge in opposite directions and cancel; an edge left over has roof on one side only. A closed shell (a
// roof modelled with its underside) folds at its rim, where both run the same way: that is an edge left over too.
function roofRim({ rxz, ry, rtri }) {
  const size = ry.length, square = size <= LARGEST ? edgeSquare(size) : null, sums = square ?? new Map(), keys = [];
  for (let i = 0; i < rtri.length; i += 3) {
    let a = rtri[i], b = rtri[i + 1], c = rtri[i + 2];
    const area = (rxz[2 * b + 1] - rxz[2 * a + 1]) * (rxz[2 * c] - rxz[2 * a]) - (rxz[2 * b] - rxz[2 * a]) * (rxz[2 * c + 1] - rxz[2 * a + 1]);
    if (!area) continue;                                       // an upright triangle has no side in plan
    if (area < 0) { const d = b; b = c; c = d; }
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : c, q = k === 0 ? b : k === 1 ? c : a, key = p < q ? p * size + q : q * size + p, one = p < q ? 1 : -1;
      if (square) { if (!square[key]) keys.push(key); square[key] += one; }
      else { if (!sums.has(key)) keys.push(key); sums.set(key, (sums.get(key) ?? 0) + one); }
    }
  }
  let n = 0;
  const rim = new Float64Array(keys.length * RIM);
  for (const key of keys) {
    const net = square ? square[key] : sums.get(key);
    if (!net) continue;
    if (square) square[key] = 0; else sums.set(key, 0);
    const lo = Math.floor(key / size), hi = key % size, p = net > 0 ? lo : hi, q = net > 0 ? hi : lo;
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

// Where each triangle of a roof lies in plan: least and most x, least and most z.
function boxes({ rxz, rtri }) {
  const out = new Int16Array(rtri.length / 3 * 4);
  for (let i = 0, o = 0; i < rtri.length; i += 3, o += 4) {
    const a = 2 * rtri[i], b = 2 * rtri[i + 1], c = 2 * rtri[i + 2];
    out[o] = Math.min(rxz[a], rxz[b], rxz[c]); out[o + 1] = Math.max(rxz[a], rxz[b], rxz[c]);
    out[o + 2] = Math.min(rxz[a + 1], rxz[b + 1], rxz[c + 1]); out[o + 3] = Math.max(rxz[a + 1], rxz[b + 1], rxz[c + 1]);
  }
  return out;
}
// The roof's height over (x, z), the highest between `least` and `most`; -1 where there is none.
function roofAt({ rxz, ry, rtri }, box, x, z, least, most) {
  let high = -1;
  for (let o = 0; o < box.length; o += 4) {
    if (x < box[o] || x > box[o + 1] || z < box[o + 2] || z > box[o + 3]) continue;
    const i = o / 4 * 3, a = rtri[i], b = rtri[i + 1], c = rtri[i + 2];
    const ax = rxz[2 * a] - x, bx = rxz[2 * b] - x, cx = rxz[2 * c] - x, az = rxz[2 * a + 1] - z, bz = rxz[2 * b + 1] - z, cz = rxz[2 * c + 1] - z;
    const p = bx * cz - bz * cx, q = cx * az - cz * ax, r = ax * bz - az * bx, all = p + q + r;
    if (!all || p * all < 0 || q * all < 0 || r * all < 0) continue;
    const y = (p * ry[a] + q * ry[b] + r * ry[c]) / all;
    if (y > high && y >= least && y <= most) high = y;
  }
  return high;
}

// How far down a wall goes that hangs from edge i of a rim, (nx, nz) out of the house: to the wall below it (`have`), or to the
// roof that lies before it but no higher than `body`, where the walls round the house end. To the ground where the house is
// open there, and where less than a storey would be left under it: what lies there hides the rest.
const STOREY = 26;
function footOf(roof, box, house, have, rim, i, nx, nz, body) {
  const ax = rim[i], az = rim[i + 2], cx = rim[i + 3], cz = rim[i + 5], most = Math.min(rim[i + 1], rim[i + 4]);
  let foot = body, open = 0, off = 0;
  for (const f of ALONG) {
    const x = ax + (cx - ax) * f + 3 * nx, z = az + (cz - az) * f + 3 * nz;
    if (!house(x, z)) { off++; continue; }
    const y = roofAt(roof, box, x, z, 0, most);
    if (y < 0) open++; else if (y < foot) foot = Math.round(y) - 1;
  }
  if (open === ALONG.length) return 0;
  if (have >= 0) return Math.min(have, foot);
  return foot < STOREY || roof.strip && open + off === ALONG.length ? 0 : foot;       // beside a strip that is gone no wall was drawn
}

const SLIVER = 3;           // decimetres
const LAP = 12;             // decimetres: a lower step than this between two slopes is roofed over, not walled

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

function buildV2(t, streets) {
  let v1Verts = 0, v1Idx = 0, extraVerts = 0, extraIdx = 0;
  const rims = [], roofs = [];
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    v1Verts += n * 5; v1Idx += n * 9 + 6;
  }
  for (let b = 0; b < t.nB; b++) {
    if (!t.roofs[b]) continue;
    const bare = withoutLid(t.roofs[b], footprint(t, b), SLIP_DM - t.ground[b]), own = withoutKnee(bare), house = houseAt(t, b);
    const r = roofs[b] = sewn(own, own.low ? (x, z) => house(x, z) && !roofed({ rxz: own.rxz, rtri: own.low }, x, z) : house);
    r.lid = bare.lid; r.strip = own.strip;
    extraVerts += r.rxz.length / 2;
    extraIdx += r.rtri.length;
    rims[b] = roofRim(r);
    extraVerts += rims[b].length / RIM * 4; extraIdx += rims[b].length / RIM * 6;
  }
  const pos = new Int16Array((v1Verts + extraVerts) * 3), bld = new Uint16Array(v1Verts + extraVerts);
  const wall = new Int16Array(v1Verts + extraVerts);
  const idx = new Uint32Array(v1Idx + extraIdx), flatIdx = new Uint32Array(v1Idx);
  let v = 0, k = 0, fk = 0;
  const twice = doubled(t), extra = new Extra();
  for (let b = 0; b < t.nB; b++) {
    const gid = t.gid[b];
    if (twice.has(b) || streets?.gone.has(gid)) continue;
    const real = roofs[b], rim = rims[b], open = streets?.open.get(gid), outlines = [], skin = [];
    const arches = streets?.arches.has(gid) ? mouthsOf(streets.arches.get(gid), t.origin) : null, mouths = arches?.flatMap(a => (a.last ? [a.first, a.last] : [a.first]));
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
          // through its own roof as a box. One that repeats the outline adds nothing to the wall already there, and the
          // part whose plate was taken away has no walls of its own.
          const under = p > t.partStart[b] && found === null
            && (have >= 0 || roof === real?.lid || roofed(real, (ax + cx) / 2, (az + cz) / 2));
          const before = found === null && real?.strip && rimOver(real.strip, (ax + cx) / 2, (az + cz) / 2) < Infinity;       // stood round a strip that is gone
          if (!under && !before && !open && have < eave && !(stands.get(key) >= eave)) {
            stands.set(key, eave);
            if (rim) walls.push(ax, az, cx, cz, eave);
            const notch = mouths && !foot ? notchOf(ax, az, cx, cz, eave, mouths) : null;
            if (notch) {
              cutWall(extra, b, ax, az, cx, cz, eave, notch);
              const at = q => [ax + notch.ux * q, az + notch.uz * q], frame = [at(notch.s0), at(notch.s1)];
              for (const m of notch.of) if (!m.frame) { m.frame = frame; m.head = notch; }
            } else { quad(idx, k, v); k += 6; }
          }
          if (!open) { quad(flatIdx, fk, v); fk += 6; }
          v += 4;
          ring.push(new Vector2(ax, az));
        }
        if (!t.hole[r]) shapes.push({ contour: ring, holes: [] });
        else if (shapes.length) shapes[shapes.length - 1].holes.push(ring);
        if (open && p === t.partStart[b]) outlines.push(ring.map(q => [q.x, q.y]));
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
          if (!real) {
            idx[k++] = t0; idx[k++] = t1; idx[k++] = t2;
            if (open) for (const i of [t0, t1, t2]) skin.push([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
          }
        }
      }
    }
    if (arches) passages(extra, b, arches);
    const low = Math.round(t.height[t.partStart[b]] * 10);
    if (!real) { if (open) openRoof(extra, b, skin, outlines, () => low, open.cloth); continue; }
    const start = v;
    for (let i = 0; i < real.rxz.length; i += 2) {
      point(pos, v, real.rxz[i], real.ry[i / 2], real.rxz[i + 1]); bld[v] = b; v++;
    }
    for (let i = 0; i < real.rtri.length; i += 3) {
      const t0 = start + real.rtri[i], t1 = start + real.rtri[i + 1], t2 = start + real.rtri[i + 2], up = climbs(pos, t0, t1, t2);
      idx[k++] = t0; idx[k++] = up ? t1 : t2; idx[k++] = up ? t2 : t1;
      if (open) for (const j of [t0, up ? t1 : t2, up ? t2 : t1]) skin.push([pos[3 * j], pos[3 * j + 1], pos[3 * j + 2]]);
    }
    if (open) { openRoof(extra, b, skin, outlines, (ax, az, cx, cz) => eaveOver(rim, ax, az, cx, cz, low) ?? low, open.cloth); continue; }
    const body = Math.round(t.height[t.partStart[b]] * 10), house = houseAt(t, b), box = boxes(real);
    for (let i = 0; i < rim.length; i += RIM) {
      const ax = rim[i], ay = rim[i + 1], az = rim[i + 2], cx = rim[i + 3], cy = rim[i + 4], cz = rim[i + 5];
      const have = Math.max(ay, cy) > body + 3 ? reach(walls, ax, az, cx, cz) : -1;
      if (have >= Math.max(ay, cy) - 3) continue;                                // a part's own wall reaches all of it
      if (Math.max(ay, cy) > body + 3 && have < Math.min(ay, cy) - 3) {
        const L = wallLength(ax, az, cx, cz), nx = (az - cz) / L, nz = (cx - ax) / L;
        const beside = (f, y) => {
          const x = ax + (cx - ax) * f + 2 * nx, z = az + (cz - az) * f + 2 * nz;
          return house(x, z) ? roofAt(real, box, x, z, y - LAP, y + 2) : -1;
        };
        const ha = beside(0.1, ay), hc = ha < 0 ? -1 : beside(0.9, cy);
        if (hc >= 0) {
          // One slope of the same roof passes a hand above the next: the step between them is tiled like both.
          point(pos, v, Math.round(ax + 3 * nx), Math.max(0, Math.round(Math.min(ay, ha) - 1)), Math.round(az + 3 * nz));
          point(pos, v + 1, Math.round(cx + 3 * nx), Math.max(0, Math.round(Math.min(cy, hc) - 1)), Math.round(cz + 3 * nz));
          point(pos, v + 2, cx, cy, cz); point(pos, v + 3, ax, ay, az);
          bld.fill(b, v, v + 4);
          quad(idx, k, v);
          v += 4; k += 6;
          continue;
        }
        // A rim above the walls: a tower's storeys over a lower roof, a gable, a raised eave. A wall hangs from it to
        // the height the footprint's walls reach; without it the upper roof floated over the street.
        // Where what lies before it is lower than those walls, it goes down to that, or to the ground.
        const foot = footOf(real, box, house, have, rim, i, nx, nz, body);
        point(pos, v, ax, Math.min(ay, foot), az); point(pos, v + 1, cx, Math.min(cy, foot), cz); point(pos, v + 2, cx, cy, cz); point(pos, v + 3, ax, ay, az);
        if (Math.abs(ay - cy) < 0.12 * L) runs(wall, v, L);   // near level: a storey, with windows
        bld.fill(b, v, v + 4);
        quad(idx, k, v);
        v += 4; k += 6;
      } else if (Math.abs(ay - cy) >= SLIVER) {
        // Below them, or over a part's own wall, a rim that climbs is a gable's end: one triangle down to its lower end, seen from either side.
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
  const add = (Type, own, more) => { const a = new Type(own.length + more.length); a.set(own); a.set(more, own.length); return a; };
  const mine = [pos.subarray(0, v * 3), bld.subarray(0, v), idx.subarray(0, k), wall.subarray(0, v)];
  const [p, own, i, w] = !extra.n ? mine : [add(Int16Array, mine[0], extra.pos), add(Uint16Array, mine[1], extra.bld), add(Uint32Array, mine[2], extra.idx.map(j => j + v)), add(Int16Array, mine[3], extra.wall)];
  const out = writeAttrs(t, p, own, i, top, streets);
  out.flatIdx = flatIdx.subarray(0, fk);
  out.wall = w;
  if (extra.tables.length) out.tables = Float32Array.from(extra.tables, (v, i) => (i % 3 === 2 ? v : v / 10 + t.origin[i % 3]));   // x, z, turn: metres in the world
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

let known = null;
self.onmessage = ({ data: { buf, id, streets } }) => {
  if (streets) { known = readStreets(streets); return; }       // comes once, before the first tile
  const m = build(openSquares(parse(undense(buf))), known);
  // Only what is used leaves here, in numbers no wider than they need to be: four hundred tiles stay in the phone's memory.
  const narrow = m.bld.length < 65535 ? Uint16Array : Uint32Array, tight = a => (a.byteLength < a.buffer.byteLength ? a.slice() : a);
  m.pos = tight(m.pos); m.bld = tight(m.bld); m.wall = tight(m.wall);
  m.idx = narrow.from(m.idx);
  if (m.flatIdx) m.flatIdx = narrow.from(m.flatIdx);
  m.grade = graded(m.pos, m.bld, m.idx, m.ground);
  if (m.flatIdx) m.flatGrade = graded(m.pos, m.bld, m.flatIdx, m.ground);
  const transfer = [m.pos.buffer, m.bld.buffer, m.wall.buffer, m.idx.buffer, m.attr.buffer];
  if (m.flatIdx) transfer.push(m.flatIdx.buffer);
  self.postMessage({ id, ...m }, transfer);
};
