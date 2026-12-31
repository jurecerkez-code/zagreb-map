// The closed roof of the woods (web/wood.js): its pieces and where it lies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leavesFor, woodField, FAR } from '../wood.js';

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
  assert.equal(field[4], 255); assert.equal(field[5], 0); assert.equal(field[25], 96); assert.equal(field[40], 0);
  assert.equal(stands(0, 0, 64), true); assert.equal(stands(48 * 16, 0, 64), false); assert.equal(stands(0, 0, 1024), true);
});
