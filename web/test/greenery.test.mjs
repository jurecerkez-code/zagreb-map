// The City's register of its greenery (pipeline/s38_green.py): its trees with their shapes, and what stands in its parks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFurniture, withParks, KIND, LINE } from '../furniture.js';
import { parseCityTrees, shapeScale, withCity, scaleOf } from '../veg.js';
import { growTree, growOther, kindOf, KINDS, BROAD, TALL } from '../trees.js';

const read = f => { const b = zlib.gunzipSync(fs.readFileSync(new URL(f, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const current = JSON.parse(fs.readFileSync(new URL('../data/current.json', import.meta.url)));
const near = parseCityTrees(read('../data/city_trees.bin.gz')), far = parseCityTrees(read('../data/city_trees_far.bin.gz')), parks = parseFurniture(read('../data/parks.bin.gz'));
const streets = parseFurniture(read(`../data/${current.streets_version}/furniture.bin.gz`));

test('the City’s trees: the whole register, each on the map, of a shape the map can grow', () => {
  assert.ok(near.n > 15_000 && near.n + far.n > 130_000 && near.n + far.n < 140_000);
  for (const trees of [near, far]) {
    assert.ok(trees.at.every(v => Math.abs(v) < 20_000));
    assert.ok(trees.kind.every(k => (k & 7) <= 3 && k < 16));
    assert.ok(trees.crown.every(r => r === 0 || (r > 3 && r < 200)), 'a decimetre’s crown, or 0 where the City took no picture');
    for (const k of [1, 2, 3]) assert.ok(trees.kind.reduce((n, v) => n + ((v & 7) === k), 0) > 300, `shape ${k}`);
  }
  const opening = (x, z) => x > -2500 && x < 2100 && z > -3700 && z < 1700, count = t => t.kind.reduce((n, _, i) => n + opening(t.at[2 * i], t.at[2 * i + 1]), 0);
  assert.deepEqual([count(near), count(far)], [near.n, 0], 'the opening view’s first, the rest once the map stands open');
  assert.ok(near.same.length > 5000 && near.same.every((v, i) => !i || v > near.same[i - 1]), 'the older trees they all stand for, in order');
  assert.equal(far.same.length, 0);
  assert.throws(() => parseCityTrees(new ArrayBuffer(16)), /not the City/);
  assert.throws(() => parseCityTrees(new Uint8Array([0x54, 0x52, 0x45, 0x31, 9, 0, 0, 0, 0, 0, 0, 0]).buffer), /bytes/);
});

test('they come after the others, on the ground as it is drawn, as big as their crowns', () => {
  const old = { trees: new Float32Array([1, 2, 3]), scales: new Float32Array([0.7]) }, city = { n: 2, at: new Float32Array([10, 20, 30, 40]), crown: new Uint8Array([30, 20]), kind: new Uint8Array([8, 1]) };
  const all = withCity(old, city, (x, z) => x + z);
  assert.deepEqual([...all.trees], [1, 2, 3, 10, 30, 20, 30, 70, 40]);
  assert.equal(all.own, 1);
  assert.deepEqual([...all.forms], [0, 8, 1]);
  assert.equal(all.scales[1], Math.fround(scaleOf(1, 30)), 'a broad one as every other');
  assert.equal(all.scales[2], Math.fround(shapeScale(1, 20)));
  assert.ok(shapeScale(1, 40) > shapeScale(1, 20) && shapeScale(0, 40) === null);
  assert.equal(withCity(old, null), old, 'without the file the map is as it was');
});

test('seven shapes: a phase names one, and each keeps within a tree’s height', () => {
  assert.deepEqual([0, 0.3, 0.6, 0.99, 1.5, 2.5, 3.99].map(kindOf), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(KINDS, BROAD + 3);
  const wide = [0, 1, 2].map(i => {
    const { segs, leaves } = growOther(i);
    assert.ok([...segs, ...leaves].flat().every(Number.isFinite));
    assert.ok(Math.max(...leaves.map(l => l[1])) <= TALL + 0.1 && segs.length + leaves.length < 3000);
    return Math.max(...leaves.map(l => Math.hypot(l[0], l[2])));
  });
  assert.ok(wide[2] < wide[0] && wide[0] < wide[1], 'a poplar is slim, a pine wide');
  const at = (g, y) => Math.max(...g.leaves.filter(l => Math.abs(l[1] - y) < 0.5).map(l => Math.hypot(l[0], l[2])));
  const spruce = growOther(0);
  assert.ok(at(spruce, 1.5) > 2 * at(spruce, 6.5) && at(spruce, 8.3) < 0.4, 'a spruce ends in a point');
  assert.ok(growTree(3).leaves.length > 500);
});

test('the parks’ file: benches, playgrounds, beds and floors, each line with its colour and height', () => {
  const count = k => parks.kind.reduce((n, v) => n + (v === k), 0);
  assert.ok(count(KIND.bench) > 13_000 && count(KIND.swing) > 1000 && count(KIND.slide) > 250 && count(KIND.hoop) > 700);
  assert.ok(parks.kind.every(k => k === KIND.bench || k === KIND.seat || (k >= KIND.table && k <= KIND.hurdle)));
  assert.equal(parks.about.length, 4 * parks.lines.length);
  const lines = k => parks.lines.filter((_, i) => parks.lineKind[i] === k);
  assert.ok(lines(LINE.hedge).length > 2000 && lines(LINE.shrubs).length > 12_000 && lines(LINE.flowers).length > 700 && lines(LINE.floor).length > 6000);
  parks.lines.forEach((l, i) => {
    assert.ok(l.length >= ([LINE.shrubs, LINE.flowers, LINE.floor].includes(parks.lineKind[i]) ? 6 : 4), `line ${i}`);
    if (parks.lineKind[i] === LINE.shrubs || parks.lineKind[i] === LINE.flowers) assert.ok(parks.about[4 * i + 3] >= 2 && parks.about[4 * i + 3] <= 40, 'dm of growth');
  });
});

test('a flower bed keeps the shape it has: the two rows on Tomislav’s square are oblong, not triangles', () => {
  const beds = parks.lines.filter((l, i) => parks.lineKind[i] === LINE.flowers && Math.hypot(l[0] - 107, l[1] - 755) < 90);
  assert.ok(beds.length > 20, `${beds.length}`);
  assert.ok(beds.filter(l => l.length >= 8).length > 0.8 * beds.length);
});

test('a bench of the older map gives way to the City’s, the rest stays', () => {
  const all = withParks(streets, parks), seats = d => [...d.kind].filter(k => k === KIND.bench || k === KIND.seat).length;
  assert.equal(withParks(streets, null), streets);
  assert.ok(seats(all) < seats(streets) + seats(parks) - 300 && seats(all) > seats(parks));
  for (const k of [KIND.shelter, KIND.tramSign, KIND.bin, KIND.kiosk]) assert.equal([...all.kind].filter(v => v === k).length, [...streets.kind].filter(v => v === k).length);
  assert.equal(all.at.length, 2 * all.n);
  assert.equal(all.lines.length, streets.lines.length + parks.lines.length);
  assert.equal(all.about.length, 4 * all.lines.length);
  assert.deepEqual([...all.about.subarray(-4)], [...parks.about.subarray(-4)]);
});
