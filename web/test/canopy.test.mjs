// The crowns between the mapped trees (web/canopy.js): where they may stand and where not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { makeCanopy, woodCells, gardenShare, streetCells, parseCrowns, GARDEN } from '../canopy.js';
import { clearWoods, crownScales, scaleOf, TALL } from '../veg.js';
import * as THREE from '../vendor/three.module.js';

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
test('under a closed roof of leaves the trees are strewn, in young woods too; a crown alone stays where the picture has it', () => {
  const planted = (cls, crown) => { const c = makeCanopy({ THREE, mask: field(1), m, classes: [cls], mapped: [], material: null, surfaceAt: () => 0, crown }); c.look(320, 320, 60, true); return Array.from({ length: c.count }, (_, k) => c.tree(k)[0]); };
  const all = cell => ({ x: (cell % 40) * 16, z: Math.floor(cell / 40) * 16, r: 6 }), some = cell => (cell % 2 && Math.floor(cell / 40) % 2 ? all(cell) : null);
  for (const cls of ['forest', 'scrub']) { const x = planted(cls, all); assert.ok(x.length > 100 && x.filter(v => v % 16 === 0).length < x.length * 0.05, cls); }
  for (const [cls, crown] of [['scrub', some], ['park', all]]) { const x = planted(cls, crown); assert.ok(x.length > 20 && x.every(v => v % 16 === 0), cls); }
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
test('the towns past the centre: their crowns are asked only where the first file has none, and Sesvete has gardens', () => {
  const current = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url)));
  const mask = JSON.parse(readFileSync(new URL(`../data/${current.version}/veg.json`, import.meta.url))).green.mask;
  const read = f => { const raw = gunzipSync(readFileSync(new URL(f, import.meta.url))); return parseCrowns(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), mask); };
  const centre = read('../data/canopy.bin.gz'), round = read('../data/outskirts.bin.gz');
  const cell = (x, z) => Math.round((z - mask.z0) / mask.cell) * mask.w + Math.round((x - mask.x0) / mask.cell);
  const many = (x0, z0) => { let n = 0; for (let z = z0 - 400; z < z0 + 400; z += 16) for (let x = x0 - 400; x < x0 + 400; x += 16) n += round(cell(x, z)) ? 1 : 0; return n; };
  assert.ok(many(11000, -1950) > 150, `Sesvete ${many(11000, -1950)}`);
  for (let v = -4800; v < 4900; v += 97) assert.ok(centre(cell(v, 0)) !== undefined && round(cell(v, 0)) === undefined, `the two overlap at ${v}`);
});
test('crowns that come in later fill what the first did not know', () => {
  const c = makeCanopy({ THREE, mask: field(0), m, classes, mapped: [], material: null, surfaceAt: () => 0, crown: cell => (cell % 40 < 20 ? null : undefined) });
  c.look(320, 320, 400, true);
  const before = c.count;
  c.beyond(cell => (cell % 40 >= 20 ? { x: (cell % 40) * 16, z: Math.floor(cell / 40) * 16, r: 4 } : { x: 0, z: 0, r: 4 }));
  c.look(320, 320, 400, true);
  assert.ok(before === 0 && c.count > 100);
  for (let i = 0; i < c.count; i++) assert.ok(c.tree(i)[0] >= 320, 'where the first file says there is no tree none comes');
});
test('a house in the woods stands in its garden: no wood is left in its cell, and the file fits the map', () => {
  const mask = field(2), buf = new Uint32Array([0x31524c43, 3, 5, 1, 700]).buffer;
  clearWoods(mask, ['grass', 'forest', 'garden'], buf);
  assert.deepEqual([5, 6, 706].map(i => mask[i]), [3, 3, 3]);
  assert.equal(mask.reduce((n, v) => n + (v === 3), 0), 3);
  assert.throws(() => clearWoods(mask, classes, buf.slice(0, 16)), /clearings/);
  const current = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url))), dir = new URL(`../data/${current.version}/`, import.meta.url);
  const { mask: m_, classes: names } = JSON.parse(readFileSync(new URL('veg.json', dir))).green, all = new Uint8Array(gunzipSync(readFileSync(new URL('veg_mask.bin.gz', dir)))), was = all.slice();
  const raw = gunzipSync(readFileSync(new URL('../data/clearings.bin.gz', import.meta.url)));
  clearWoods(all, names, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const cell = (x, z) => Math.round((z - m_.z0) / m_.cell) * m_.w + Math.round((x - m_.x0) / m_.cell);
  for (const [x, z] of [[-2425, -9474], [-2440, -9462], [-2400, -9468]]) assert.equal(names[all[cell(x, z)] - 1], 'garden', 'the hotel Tomislavov dom');
  let n = 0;
  for (let i = 0; i < all.length; i++) if (all[i] !== was[i]) { n++; assert.ok(['forest', 'wood'].includes(names[was[i] - 1])); }
  assert.ok(n > 8000 && n < 60000, `${n}`);
});
