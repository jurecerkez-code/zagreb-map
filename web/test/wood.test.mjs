// The closed roof of the woods (web/wood.js): its pieces and where it lies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leavesFor, woodField, FAR, SLOPE } from '../wood.js';

const everywhere = () => true, pieces = l => Array.from({ length: l.length / 3 }, (_, i) => l.slice(3 * i, 3 * i + 3));

test('pieces cover the ground once, small near the eye and large far off, neighbours at most twice as large', () => {
  const list = pieces(leavesFor({ x: 100, y: 60, z: -40 }, 0, everywhere, everywhere));
  assert.ok(list.length > 50 && list.length < 900, `${list.length}`);
  const over = (x, z) => list.filter(([a, b, s]) => x >= a && x < a + s && z >= b && z < b + s);
  for (let k = 0; k < 400; k++) {
    const r = FAR * 0.9 * Math.sqrt(k / 400), t = k * 2.399, x = 100 + r * Math.cos(t), z = -40 + r * Math.sin(t), here = over(x, z);
    assert.equal(here.length, 1, `${x}, ${z}`);
    const side = here[0][2];
    for (const [dx, dz] of [[side, 0], [0, side]]) { const n = over(here[0][0] + side / 2 + dx, here[0][1] + side / 2 + dz)[0]; if (n) assert.ok(n[2] / side <= 2 && side / n[2] <= 2, `${side} beside ${n[2]}`); }
  }
  assert.equal(over(100, -40)[0][2], 32);
});
test('nothing is drawn where no wood stands, nor what is off the screen', () => {
  assert.equal(leavesFor({ x: 0, y: 10, z: 0 }, 0, () => false, everywhere).length, 0);
  assert.equal(leavesFor({ x: 0, y: 10, z: 0 }, 0, everywhere, () => false).length, 0);
  const west = pieces(leavesFor({ x: 0, y: 10, z: 0 }, 0, (x, z, side) => x < 0, everywhere));
  assert.ok(west.length && west.every(([x]) => x < 0));
});
test('the field: woods full, scrub thin, meadows none, a lane under the ropes left open', () => {
  const m = { w: 64, h: 64, cell: 16, x0: 0, z0: 0 }, classes = ['meadow', 'forest', 'scrub'], mask = new Uint8Array(64 * 64);
  for (let k = 0; k < mask.length; k++) mask[k] = k % 64 < 20 ? 2 : k % 64 < 30 ? 3 : 1;
  const { field, stands } = woodField({ mask, m, classes, bare: x => x === 5 * 16 });
  const row = 30 * 64;                                         // a row in the middle: away from the map's own edge
  assert.equal(field[row + 4], 255, 'a wall of trees beside the lane'); assert.equal(field[row + 5], 0); assert.equal(field[row + 6], 255); assert.equal(field[row + 25], 96); assert.equal(field[row + 40], 0);
  assert.equal(stands(0, 0, 64), true); assert.equal(stands(48 * 16, 0, 64), false); assert.equal(stands(0, 0, 1024), true);
});
test('a grove in the town keeps its single trees: only a wood of some thirty hectares gets the sheet', () => {
  const m = { w: 200, h: 80, cell: 16, x0: 0, z0: 0 }, mask = new Uint8Array(m.w * m.h), at = (x, y) => y * m.w + x;
  for (let y = 4; y < 60; y++) for (let x = 0; x < 60; x++) mask[at(x, y)] = 1;          // a wood of 86 hectares
  for (let y = 10; y < 24; y++) for (let x = 100; x < 120; x++) mask[at(x, y)] = 1;      // a park of 7
  for (let x = 60; x < 100; x++) mask[at(x, 12)] = 1;                                    // and a row of trees between them
  const { field, stands } = woodField({ mask, m, classes: ['forest'] });
  assert.equal(field[at(30, 30)], 255); assert.equal(field[at(59, 30)], SLOPE[1], 'low at its edge'); assert.equal(field[at(58, 30)], SLOPE[2]); assert.equal(field[at(57, 30)], 255);
  assert.ok(SLOPE[1] > 0.3 * 255 && SLOPE[1] < 0.5 * 255 && SLOPE[2] < 0.65 * 255, 'no cliff, and no gap either');
  assert.equal(field[at(110, 15)], 0); assert.equal(field[at(80, 12)], 0);
  assert.equal(stands(1600, 0, 512), false);
  assert.equal(woodField({ mask, m, classes: ['forest'], least: 0 }).field[at(110, 15)], 255);
});
