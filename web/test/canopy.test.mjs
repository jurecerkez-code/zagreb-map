// The crowns between the mapped trees (web/canopy.js): where they may stand and where not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { woodCells, gardenShare, streetCells, parseCrowns, GARDEN } from '../canopy.js';
import { crownScales, scaleOf, TALL } from '../veg.js';

const classes = ['grass', 'forest', 'park'];
const m = { w: 40, h: 40, cell: 16, x0: 0, z0: 0 };
const field = v => new Uint8Array(1600).fill(v);
const cellsOf = (o = {}) => { const all = woodCells({ mask: field(2), m, classes, x: 320, z: 320, reach: 200, cap: 9999, ...o }); return all.filter((_, i) => i % 2 === 0); };
const own = cells => cells.filter(c => c < 1600);              // a cell's own tree, without the ones that are strewn between

test('a wood fills up, a lawn stays open, and no cell is given twice', () => {
  const wood = cellsOf();
  assert.ok(wood.length > 400);
  assert.equal(new Set(wood).size, wood.length);
  assert.equal(cellsOf({ mask: field(1) }).length, 0);
  const park = cellsOf({ mask: field(3) });
  assert.ok(park.length > 60 && park.length < wood.length / 2);
});
test('the nearest come first, so a full house leaves out the farthest', () => {
  const few = own(cellsOf({ cap: 60 })), far = c => Math.max(Math.abs(c % 40 - 20), Math.abs(Math.floor(c / 40) - 20));
  assert.ok(few.length <= 120);
  for (let i = 1; i < few.length; i++) assert.ok(far(few[i]) >= far(few[i - 1]));
});
test('no crown at the edge of an area, nor where a mapped tree stands', () => {
  const mask = field(2);
  for (let j = 0; j < 40; j++) mask[j * 40 + 20] = 0;           // a street through the wood
  for (const c of cellsOf({ mask })) assert.ok(![19, 20, 21].includes(c % 1600 % 40));
  const taken = own(cellsOf())[5];
  assert.ok(!cellsOf({ taken: c => c === taken }).includes(taken));
});
test('a wood the picture was not read for has a tree every eight metres, a park has not', () => {
  const all = cellsOf(), more = all.filter(c => c >= 1600), first = own(all);
  assert.ok(more.length > first.length * 2 && more.length <= first.length * 3);
  assert.deepEqual([...new Set(more.map(c => Math.floor(c / 1600)))].sort(), [4, 5, 6]);
  assert.ok(more.every(c => first.includes(c % 1600)), 'only beside a tree that stands');
  assert.equal(cellsOf({ mask: field(3) }).filter(c => c >= 1600).length, 0);
});
test('gardens take trees by their share, off the map\'s green', () => {
  const all = woodCells({ mask: field(0), m, classes, x: 320, z: 320, reach: 200, cap: 9999, garden: c => (c % 2 ? 1 : 0) });
  assert.ok(all.length > 100);
  for (let i = 0; i < all.length; i += 2) { assert.equal(all[i] % 2, 1); assert.equal(all[i + 1], GARDEN); }
});
test('a garden is what the photograph shows dark and green', () => {
  assert.equal(gardenShare(112, 103, 100), 0);                  // the main square
  assert.equal(gardenShare(130, 131, 129), 0);                  // a yard of concrete
  assert.ok(gardenShare(64, 70, 66) > 0.95);                    // the woods over the Upper Town
  assert.ok(gardenShare(90, 90, 87) > 0.4);                     // houses in their gardens
});
test('a street marks every cell it runs through', () => {
  const on = streetCells([{ o: 0, c: 2 }], new Float32Array([16, 160, 480, 160]), m);
  for (let i = 1; i <= 30; i++) assert.equal(on[10 * 40 + i], 1);
  assert.equal(on.reduce((a, b) => a + b, 0), 30);
});
test('where the picture knows, it alone says where a tree stands', () => {
  const crown = c => (c % 40 < 20 ? (c % 2 ? { x: 0, z: 0, r: 5 } : null) : undefined);
  const got = cellsOf({ crown }), read = got.filter(c => c % 40 < 20);
  assert.ok(read.length > 100 && read.every(c => c % 2 === 1));
  assert.ok(got.some(c => c % 40 >= 20 && c % 2 === 0));        // past the picture the woods fill as before
  assert.ok(cellsOf({ crown, mask: field(0) }).length > 100);   // and in a yard, green on no map
  const thin = cellsOf({ crown, share: 0.3 }).filter(c => c % 40 < 20);
  assert.ok(thin.length < read.length * 0.55 && thin.length > read.length * 0.15);
});
test('a wood near by has a tree between every four and bushes under them, never on a way; a park has neither', () => {
  const crown = c => ({ x: c % 40 * 16, z: Math.floor(c / 40) * 16, r: 6 }), lane = new Uint8Array(1600);
  for (let j = 0; j < 40; j++) lane[j * 40 + 20] = 1;
  const got = cellsOf({ crown, lane, share: 2 }), layer = k => got.filter(c => Math.floor(c / 1600) === k);
  assert.equal(new Set(got).size, got.length);
  assert.ok(layer(1).length > 300 && layer(2).length > 300 && layer(2).length === layer(3).length);
  assert.ok(layer(2).every(c => c % 40 !== 20));
  assert.ok(cellsOf({ crown, lane, share: 2, mask: field(3) }).every(c => c < 1600));
  assert.ok(cellsOf({ crown, share: 2 }).every(c => c < 3200));     // no bush before the ways are known
});
test('a crown of the file stands within its own cell', () => {
  const buf = new ArrayBuffer(20 + 8), v = new DataView(buf), b = new Uint8Array(buf);
  v.setUint32(0, 0x31504e43, true); [3, 5, 2, 2].forEach((n, i) => v.setInt32(4 + 4 * i, n, true));
  b.set([42, 0, 255, 90], 20); b.set([0x5f, 0, 0, 0x00], 24);
  const at = parseCrowns(buf, m);
  assert.deepEqual(at(5 * 40 + 3), { x: (2.5 + 15.5 / 16) * 16, z: (4.5 + 5.5 / 16) * 16, r: 4.2 });
  assert.equal(at(5 * 40 + 4), null);
  assert.equal(at(6 * 40 + 3), undefined);
  assert.equal(at(0), undefined);
  assert.throws(() => parseCrowns(buf.slice(0, 26), m), /26 bytes/);
});
test('a grown plane is twice a street tree, and a file for other trees is left alone', () => {
  assert.ok(scaleOf(3, 80) * TALL > 19 && scaleOf(3, 20) * TALL < 9.5);
  assert.equal(crownScales(new Uint8Array(3), 4), null);
  assert.equal(crownScales(new Uint8Array([0, 60]), 2)[0], Math.fround(scaleOf(0, 0)));
});
test('the published crowns: Zrinjevac\'s lawns have some, the paving before the station none', () => {
  const current = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url))), dir = new URL(`../data/${current.streets_version}/`, import.meta.url);
  const mask = JSON.parse(readFileSync(new URL(`../data/${current.version}/veg.json`, import.meta.url))).green.mask;
  const raw = gunzipSync(readFileSync(new URL('canopy.bin.gz', dir))), at = parseCrowns(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), mask);
  const all = [];
  for (let z = -4900; z < 4900; z += 16) for (let x = -4900; x < 4900; x += 16) { const c = at(Math.round((z - mask.z0) / mask.cell) * mask.w + Math.round((x - mask.x0) / mask.cell)); if (c) all.push(c); }
  assert.ok(all.length > 150000);
  const near = (x, z, r) => all.filter(c => Math.hypot(c.x - x, c.z - z) < r).length;
  assert.equal(near(111.7, 828, 9), 0);                         // King Tomislav has the sky over him
  assert.ok(near(-1500, -1500, 100) > 40);                      // Tuškanac
});
