import test from 'node:test';
import assert from 'node:assert/strict';
import { poolKerbs, outset, isPool, KERB } from '../pools.js';

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
test('a ring is pushed outwards whichever way it is drawn', () => {
  for (const ring of [square, [...square].reverse()]) {
    const out = outset(ring, 0.5);
    ring.forEach(([x, z], i) => { assert.ok(Math.abs(out[i][0] - (x ? 10.5 : -0.5)) < 1e-9); assert.ok(Math.abs(out[i][1] - (z ? 10.5 : -0.5)) < 1e-9); });
  }
});
test('basins get a kerb; ponds, lakes and modelled wells do not', () => {
  const pond = Array.from({ length: 17 }, (_, i) => [5 * Math.cos(i), 5 * Math.sin(i)]), lake = square.map(([x, z]) => [x * 9, z * 9]);
  assert.ok(isPool([square])); assert.ok(!isPool([pond])); assert.ok(!isPool([lake]));
  const m = poolKerbs([[square], [pond], [lake], [square.map(([x, z]) => [x + 100, z])]], [120, 0, 0, 121], { skip: x => x > 90 });
  assert.equal(m.pools, 1);
  assert.equal(m.idx.length, 3 * 4 * 6); assert.equal(m.xz.length, 2 * m.up.length); assert.equal(m.level.length, m.up.length);
  assert.ok(Math.max(...m.idx) < m.up.length);
  assert.deepEqual([Math.min(...m.up), Math.max(...m.up)].map(v => +v.toFixed(2)), [KERB.foot, KERB.height]);
  assert.ok(m.level.every(l => l === 120));
});
test('the water stands under the rim, over the lowest corner of its square', () => {
  const m = poolKerbs([[square]], [50], { ground: x => 100 + x / 100 });
  assert.equal(m.raised.size, 4);
  assert.ok(m.level.every(l => Math.abs(l - 100 - KERB.water) < 1e-4) && KERB.water < KERB.height);
  assert.equal(m.raised.get('10,0'), 100 + KERB.water);
});
