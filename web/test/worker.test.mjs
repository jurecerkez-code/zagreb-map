// The worker's mesh builder (web/worker.js build), run in node on decoded tiles.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, ATTR_FLOATS } from '../tile.js';

let build, sewn;
before(async () => {
  globalThis.self ??= {}; // worker.js sets self.onmessage when it loads
  ({ build, sewn } = await import('../worker.js'));
});

const fixture = () => {
  const b = readFileSync(new URL('./fixtures/tile_v1.bin', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

// Area of the mesh seen from above, in dm². Walls are vertical and add nothing, so this is the roof area.
function plan(m) {
  let a = 0;
  for (let k = 0; k < m.idx.length; k += 3) {
    const [p, q, r] = [m.idx[k], m.idx[k + 1], m.idx[k + 2]].map(i => [m.pos[3 * i], m.pos[3 * i + 2]]);
    a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
  }
  return a;
}

test('a v2 tile builds its real roof and keeps a flat roof for the far LOD', () => {
  const b = readFileSync(new URL('./fixtures/tile_v2.bin', import.meta.url));
  const m = build(parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  assert.equal(m.nB, 3);
  assert.equal(m.top, 210);                       // gid 42 is still the tallest flat roof; the gable reaches 185
  assert.ok(m.flatIdx && m.flatIdx.length > 0);
  // Near and far both cover the same plan: the gable roof replaces the flat top, it does not add area.
  assert.equal(plan(m), plan({ ...m, idx: m.flatIdx }));
  const roof = [...m.idx].filter(i => m.pos[3 * i + 1] > 125);
  assert.ok(roof.some(i => m.pos[3 * i + 1] === 185));
});

test('the fixture tile builds walls and roofs', () => {
  const m = build(parse(fixture()));
  // 15 edges: 4 wall vertices and 6 indices each. Roofs: 4 + 8 + 3 vertices, 2 + 8 + 1 triangles.
  assert.equal(m.bld.length, 15 * 4 + 15);
  assert.equal(m.idx.length, 15 * 6 + 11 * 3);
  assert.equal(plan(m), 10000 + 40000 - 6400 + 1800);
  assert.deepEqual([...m.attr.subarray(0, 4)], [1924, 6 + 16 * 1, 3, 7]);
  // Three texels per building (app.js VERT reads the ground from the third), the third [ground dm, 0, 0, 0]
  assert.equal(ATTR_FLOATS, 3 * 4);
  assert.equal(m.attr.length, 3 * ATTR_FLOATS);
  const at = (b, k) => m.attr[b * ATTR_FLOATS + k];
  assert.deepEqual([at(1, 1), at(2, 1)], [1 + 16 * 2, 0 + 16 * 7]);
  assert.deepEqual([at(0, 8), at(1, 8), at(2, 8)], [77, 123, -11]);
  assert.deepEqual([at(0, 9), at(0, 10), at(0, 11)], [0, 0, 0]);
  // the tile's lowest and highest ground and its tallest roof, in decimetres, for the culling box
  assert.deepEqual([m.gMin, m.gMax, m.top], [-11, 123, 210]);
});

test('an empty tile builds nothing and a flat culling range', () => {
  const none = T => new T(0);
  const t = {
    nB: 0, origin: [0, 0], gid: none(Uint32Array), year: none(Int16Array), yflag: none(Uint8Array),
    period: none(Uint8Array), floors: none(Uint8Array), ground: none(Int16Array), lay0: none(Uint32Array),
    lay1: none(Uint32Array), partStart: Uint32Array.of(0), height: none(Float32Array), ringStart: Uint32Array.of(0),
    vertStart: Uint32Array.of(0), hole: none(Uint8Array), xz: none(Int16Array),
  };
  const m = build(t);
  assert.deepEqual([m.pos.length, m.bld.length, m.idx.length, m.attr.length], [0, 0, 0, 0]);
  // not Infinity and -Infinity: app.js boxes the tile with them (web/bounds.js)
  assert.deepEqual([m.gMin, m.gMax, m.top], [0, 0, 0]);
});

test('a MultiPolygon part gets one roof per exterior ring', () => {
  // One building, one part, three rings: square A, square B, and a yard in B (hole = 1 follows its exterior).
  const rings = [
    [[0, 0], [100, 0], [100, 100], [0, 100]],
    [[200, 0], [400, 0], [400, 200], [200, 200]],
    [[260, 60], [340, 60], [340, 140], [260, 140]],
  ];
  const one = (T, v) => T.of(v);
  const t = {
    nB: 1, origin: [0, 0], gid: one(Uint32Array, 5), year: one(Int16Array, 1900), yflag: one(Uint8Array, 0),
    period: one(Uint8Array, 5), floors: one(Uint8Array, 2), ground: one(Int16Array, 0),
    lay0: one(Uint32Array, 0), lay1: one(Uint32Array, 0), partStart: Uint32Array.of(0, 1),
    height: one(Float32Array, 10), ringStart: Uint32Array.of(0, 3), vertStart: Uint32Array.of(0, 4, 8, 12),
    hole: Uint8Array.of(0, 0, 1), xz: Int16Array.from(rings.flat(2)),
  };
  const m = build(t);
  assert.equal(plan(m), 100 * 100 + 200 * 200 - 80 * 80);
  assert.equal(m.idx.length, 12 * 6 + (2 + 8) * 3);
});

test('a laser tower is a second part of its building, not another building', () => {
  // pipeline/s03_tiles.py tower_parts: a church (part 0, 15 m) and its spire (part 1, 90 m, 3 x 3 m inside it),
  // then a neighbour. The spire's vertices carry the church's index, so it takes the church's year, colour, card
  // and highlight (the shader and the picker read bld); the tile still holds two buildings.
  const rings = [
    [[0, 0], [200, 0], [200, 400], [0, 400]],          // the church, decimetres
    [[90, 330], [120, 330], [120, 360], [90, 360]],    // its spire
    [[300, 0], [400, 0], [400, 100], [300, 100]],      // the neighbour
  ];
  const t = {
    nB: 2, origin: [0, 0], gid: Uint32Array.of(40, 41), year: Int16Array.of(1300, 1900), yflag: Uint8Array.of(0, 0),
    period: Uint8Array.of(0, 5), floors: Uint8Array.of(4, 3), ground: Int16Array.of(50, 20),
    lay0: Uint32Array.of(0, 0), lay1: Uint32Array.of(0, 0), partStart: Uint32Array.of(0, 2, 3),
    height: Float32Array.of(15, 90, 10), ringStart: Uint32Array.of(0, 1, 2, 3), vertStart: Uint32Array.of(0, 4, 8, 12),
    hole: Uint8Array.of(0, 0, 0), xz: Int16Array.from(rings.flat(2)),
  };
  const m = build(t);
  assert.equal(m.nB, 2);
  assert.equal(m.attr.length, 2 * ATTR_FLOATS);
  const of = b => [...m.bld.keys()].filter(i => m.bld[i] === b);
  const ys = idx => idx.map(i => m.pos[3 * i + 1]);
  // 4 walls x 4 vertices + 4 roof vertices per part: the church's two parts, then the neighbour's one
  assert.equal(of(0).length, 2 * 20);
  assert.equal(of(1).length, 20);
  assert.equal(Math.max(...ys(of(0))), 900);
  assert.equal(Math.max(...ys(of(1))), 100);
  // the spire stands on the church's ground: its walls start at 0, like every wall (the shader adds the ground)
  const spire = of(0).filter(i => m.pos[3 * i] >= 90 && m.pos[3 * i] <= 120 && m.pos[3 * i + 2] >= 330);
  assert.equal(Math.min(...ys(spire)), 0);
  // the roofs seen from above: the church, the spire's top over it, the neighbour
  assert.equal(plan(m), 200 * 400 + 30 * 30 + 100 * 100);
  // the culling box reaches the spire's tip
  assert.equal(m.top, 900);
});

// One building with a real roof, 20 x 10 m, its parts all on that outline: a ridge along the middle from x = 0 to 200,
// eaves at 60 dm, ridge at 90.
const pitched = (extra, heights = [9]) => {
  const outline = [[0, 0], [200, 0], [200, 100], [0, 100]], n = heights.length;
  const rxz = [0, 0, 200, 0, 200, 100, 0, 100, 0, 50, 200, 50], ry = [60, 60, 60, 60, 90, 90];
  const rtri = [0, 1, 5, 0, 5, 4, 4, 5, 2, 4, 2, 3];
  return {
    v: 2, nB: 1, origin: [0, 0], gid: Uint32Array.of(9), year: Int16Array.of(1880), yflag: Uint8Array.of(0),
    period: Uint8Array.of(4), floors: Uint8Array.of(2), ground: Int16Array.of(0), lay0: Uint32Array.of(0), lay1: Uint32Array.of(0),
    partStart: Uint32Array.of(0, n), height: Float32Array.from(heights),
    ringStart: Uint32Array.from({ length: n + 1 }, (_, i) => i), vertStart: Uint32Array.from({ length: n + 1 }, (_, i) => 4 * i),
    hole: new Uint8Array(n), xz: Int16Array.from(heights.flatMap(() => outline.flat())),
    roofs: [{ rxz: [...rxz, ...extra.rxz], ry: [...ry, ...extra.ry], rtri: [...rtri, ...extra.rtri] }],
  };
};
const LID = { rxz: [0, 0, 200, 0, 200, 100, 0, 100], ry: [120, 120, 120, 120], rtri: [6, 7, 8, 6, 8, 9] };
const NONE = { rxz: [], ry: [], rtri: [] };
const drawnTop = m => Math.max(...[...m.idx].map(i => m.pos[3 * i + 1]));

test('a flat plate hanging over a pitched roof is not drawn, nor a wall up to it', () => {
  // The city model's fault over the Academy's palace and some 400 others: the whole footprint once more, flat, at full height
  const with_ = build(pitched(LID, [12])), without = build(pitched(NONE, [12]));
  assert.equal(drawnTop(with_), 90);
  assert.equal(with_.idx.length, without.idx.length);
  assert.equal(plan(with_), 200 * 100);
});

test('a flat roof with a small sloping one on it keeps its flat part', () => {
  const t = pitched(NONE);
  t.roofs = [{ rxz: [0, 0, 200, 0, 200, 100, 0, 100, 10, 10, 30, 10, 20, 30], ry: [90, 90, 90, 90, 60, 60, 80], rtri: [0, 1, 2, 0, 2, 3, 4, 5, 6] }];
  assert.equal(drawnTop(build(t)), 90);
});

test('parts that repeat one outline stand one wall there, not one each', () => {
  const one = build(pitched(NONE, [9])), five = build(pitched(NONE, [9, 9, 9, 9, 9]));
  assert.equal(five.idx.length, one.idx.length);
});

test('a kiosk the pipeline cut out at 8 m where the model has it already is not drawn twice', () => {
  const t = pitched(NONE), square = (a, b, s) => [[a, b], [a + s, b], [a + s, b + s], [a, b + s]].flat();
  const two = (own, cut) => ({
    ...t, v: 1, roofs: undefined, nB: 2, gid: Uint32Array.of(1, 2), year: Int16Array.of(0, 0), yflag: Uint8Array.of(0, 0), period: Uint8Array.of(0, 0),
    floors: Uint8Array.of(1, 1), ground: Int16Array.of(0, 0), lay0: Uint32Array.of(0, 0), lay1: Uint32Array.of(0, 0), partStart: Uint32Array.of(0, 1, 2),
    height: Float32Array.of(own, cut), ringStart: Uint32Array.of(0, 1, 2), vertStart: Uint32Array.of(0, 4, 8), hole: Uint8Array.of(0, 0),
    xz: Int16Array.from([...square(0, 0, 70), ...square(2, 2, 72)]),
  });
  assert.equal(drawnTop(build(two(3, 8))), 30);
  assert.equal(drawnTop(build(two(3, 8.4))), 84);
  const apart = two(3, 8); apart.xz = Int16Array.from([...square(0, 0, 70), ...square(200, 0, 72)]);
  assert.equal(drawnTop(build(apart)), 80);
});

// The open edges of a roof: those with a triangle on one side only.
const openEdges = ({ rtri }) => {
  const n = new Map();
  for (let i = 0; i < rtri.length; i += 3) for (let k = 0; k < 3; k++) {
    const e = [rtri[i + k], rtri[i + (k + 1) % 3]].sort((a, b) => a - b).join();
    n.set(e, (n.get(e) ?? 0) + 1);
  }
  return [...n].filter(([, c]) => c === 1).length;
};
const roofOf = tris => {                                       // wound as the tiles are, every triangle with its own corners
  const out = { rxz: [], ry: [], rtri: [] };
  for (const t of tris) {
    const [a, b, c] = t, turned = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0;
    for (const p of turned ? [a, c, b] : t) { out.rtri.push(out.ry.length); out.rxz.push(p[0], p[2]); out.ry.push(p[1]); }
  }
  return { rxz: Int16Array.from(out.rxz), ry: Uint16Array.from(out.ry), rtri: Uint16Array.from(out.rtri) };
};
// A round tower's cone, 12 sides, its foot at 100 dm and 50 dm out, cut off at 20 dm from the middle where it is 160 high.
const cone = (skip = () => false) => {
  const at = (k, r, y) => { const a = 2 * Math.PI * k / 12; return [Math.round(200 + r * Math.cos(a)), y, Math.round(200 + r * Math.sin(a))]; };
  return Array.from({ length: 12 }, (_, k) => [
    [at(k, 50, 100), at(k + 1, 50, 100), at(k + 1, 20, 160)], [at(k, 50, 100), at(k + 1, 20, 160), at(k, 20, 160)],
  ]).flat().filter((_, i) => !skip(i));
};

test('a cone that lost its tip gets it back, as steep as the rest', () => {
  const cut = roofOf(cone()), whole = sewn(cut, () => true);
  assert.equal(whole.ry.length, cut.ry.length + 1);
  const tip = whole.ry.length - 1;
  assert.ok(Math.abs(whole.ry[tip] - 200) <= 4, `the tip at ${whole.ry[tip]}`);
  assert.ok(Math.hypot(whole.rxz[2 * tip] - 200, whole.rxz[2 * tip + 1] - 200) < 2);
  assert.equal(openEdges(whole), 12);                          // the eave, and nothing else
});

// A hipped roof of 20 by 10 m, its eave at 60 dm and its ridge at 90, without the slope at one end.
const hipped = [[[0, 60, 0], [200, 60, 0], [150, 90, 50]], [[0, 60, 0], [150, 90, 50], [50, 90, 50]], [[0, 60, 100], [200, 60, 100], [150, 90, 50]], [[0, 60, 100], [150, 90, 50], [50, 90, 50]], [[0, 60, 0], [50, 90, 50], [0, 60, 100]]];
test('a hipped roof that lost the slope at its end gets it back', () => {
  const house = (x, z) => x >= 0 && x <= 200 && z >= 0 && z <= 100, whole = sewn(roofOf(hipped), house);
  assert.equal(whole.rtri.length / 3, 6);
  assert.equal(openEdges(whole), 4);                           // the eave, all the way round
});

test('an end that opens on the rest of the house is left as it is', () => {
  const longer = (x, z) => x >= 0 && x <= 400 && z >= 0 && z <= 100;
  assert.equal(sewn(roofOf(hipped), longer).rtri.length / 3, 5);
});

test('a yard in the outline stays a yard', () => {
  const cut = roofOf(cone()), yard = (x, z) => Math.hypot(x - 200, z - 200) > 19;
  assert.equal(sewn(cut, yard).ry.length, cut.ry.length);
  assert.equal(openEdges(sewn(cut, yard)), 24);
});

test('the thin triangle a slope lost is put back', () => {
  // two slopes side by side whose points along the shared edge do not match, a sliver between them missing
  const roof = roofOf([[[0, 100, 0], [100, 100, 0], [100, 130, 60]], [[0, 100, 0], [98, 131, 64], [0, 150, 100]], [[98, 131, 64], [100, 150, 100], [0, 150, 100]]]);
  const whole = sewn(roof, () => true);
  assert.equal(whole.rtri.length / 3, 4);
  assert.equal(openEdges(whole), 6);                           // the way round: no edge is open within
});

test('one slope a hand above the next is tiled down to it, with no wall between', () => {
  // the ridge's two sides, the southern one lying 5 dm lower along the ridge
  const t = pitched(NONE, [5]);
  t.roofs = [roofOf([[[0, 60, 0], [200, 60, 0], [200, 90, 50]], [[0, 60, 0], [200, 90, 50], [0, 90, 50]], [[0, 85, 50], [200, 85, 50], [200, 60, 100]], [[0, 85, 50], [200, 60, 100], [0, 60, 100]]])];
  const m = build(t), walls = [];
  for (let k = 0; k < m.idx.length; k += 3) {
    const p = [0, 1, 2].map(o => [0, 1, 2].map(c => m.pos[3 * m.idx[k + o] + c]));
    if (p.every(q => Math.abs(q[2] - 50) < 5) && Math.max(...p.map(q => q[1])) === 90) walls.push(Math.min(...p.map(q => q[1])));
  }
  assert.ok(walls.length && walls.every(y => y > 80), `down to ${walls}`);
});

// How often a level ray along x or z (`way` 0 or 2), at height y and `s` across, passes a triangle at a depth between a and b.
const passes = (m, way, s, y, a, b) => {
  let n = 0;
  for (let k = 0; k < m.idx.length; k += 3) {
    const p = [0, 1, 2].map(o => { const v = 3 * m.idx[k + o]; return [m.pos[v + 2 - way], m.pos[v + 1], m.pos[v + way]]; });
    const w = p.map((q, i) => { const [u, v] = [p[(i + 1) % 3], p[(i + 2) % 3]]; return (u[0] - s) * (v[1] - y) - (v[0] - s) * (u[1] - y); }), all = w[0] + w[1] + w[2];
    if (!all || w.some(v => v * all < 0)) continue;
    const at = w.reduce((t, v, i) => t + v * p[i][2], 0) / all;
    if (at >= a && at <= b) n++;
  }
  return n;
};

test('a strip of roof at a knee\'s height before a house is gone, and the wall behind it stands on the ground', () => {
  // The corner of the main square and Praška: 16 m high, its last 3 m to the street taken for a roof at 1.5 m, and the
  // house's own height given as 2.6 m.
  const t = pitched(NONE, [2.6]);
  t.roofs = [roofOf([[[0, 160, 0], [200, 160, 0], [200, 160, 70]], [[0, 160, 0], [200, 160, 70], [0, 160, 70]], [[0, 15, 70], [200, 15, 70], [200, 15, 100]], [[0, 15, 70], [200, 15, 100], [0, 15, 100]]])];
  const m = build(t);
  for (const x of [23, 101, 187]) for (let y = 1; y < 160; y += 6) {
    assert.ok(passes(m, 2, x, y, 66, 74), `a hole at ${x}, ${y}`);
    assert.equal(passes(m, 2, x, y, 76, 104), 0, `something before the shops at ${x}, ${y}`);
  }
  // A terrace 7 m deep is no slip of the photograph.
  const deep = pitched(NONE, [2.6]);
  deep.roofs = [roofOf([[[0, 160, 0], [200, 160, 0], [200, 160, 30]], [[0, 160, 0], [200, 160, 30], [0, 160, 30]], [[0, 15, 30], [200, 15, 30], [200, 15, 100]], [[0, 15, 30], [200, 15, 100], [0, 15, 100]]])];
  const n = build(deep);
  for (let y = 1; y < 160; y += 6) assert.ok(passes(n, 2, 101, y, 26, 104), `a hole at ${y}`);
  assert.ok(passes(n, 2, 101, 7, 96, 104));
});

test('a gable is closed over a wall that a second part of the house has built', () => {
  for (const heights of [[9], [2, 6], [2, 9], [6, 6]]) {
    const m = build(pitched(NONE, heights));
    for (const [a, b] of [[-4, 4], [196, 204]]) for (const y of [3, 40, 58, 64, 75, 84]) assert.ok(passes(m, 0, 50, y, a, b), `${heights}: open at x ${a + 4}, height ${y}`);
  }
});
