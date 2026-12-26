// The crowns between the mapped trees (web/canopy.js): where they may stand and where not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { woodCells, gardenShare, streetCells, GARDEN } from '../canopy.js';

const classes = ['grass', 'forest', 'park'];
const m = { w: 40, h: 40, cell: 16, x0: 0, z0: 0 };
const field = v => new Uint8Array(1600).fill(v);
const cellsOf = (o = {}) => { const all = woodCells({ mask: field(2), m, classes, x: 320, z: 320, reach: 200, cap: 9999, ...o }); return all.filter((_, i) => i % 2 === 0); };

test('a wood fills up, a lawn stays open, and no cell is given twice', () => {
  const wood = cellsOf();
  assert.ok(wood.length > 400);
  assert.equal(new Set(wood).size, wood.length);
  assert.equal(cellsOf({ mask: field(1) }).length, 0);
  const park = cellsOf({ mask: field(3) });
  assert.ok(park.length > 60 && park.length < wood.length / 2);
});
test('the nearest come first, so a full house leaves out the farthest', () => {
  const few = cellsOf({ cap: 60 }), far = c => Math.max(Math.abs(c % 40 - 20), Math.abs(Math.floor(c / 40) - 20));
  assert.ok(few.length <= 120);
  for (let i = 1; i < few.length; i++) assert.ok(far(few[i]) >= far(few[i - 1]));
});
test('no crown at the edge of an area, nor where a mapped tree stands', () => {
  const mask = field(2);
  for (let j = 0; j < 40; j++) mask[j * 40 + 20] = 0;           // a street through the wood
  for (const c of cellsOf({ mask })) assert.ok(![19, 20, 21].includes(c % 40));
  const taken = cellsOf()[5];
  assert.ok(!cellsOf({ taken: c => c === taken }).includes(taken));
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
