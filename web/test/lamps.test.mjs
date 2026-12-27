// The lamps nobody has mapped: along the carriageways only, clear of the mapped ones, on alternate sides.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allLamps, EVERY, KNOWN } from '../lamps.js';

const pts = new Float32Array([0, 0, 200, 0, 400, 0, 0, 500, 300, 500]);
const ways = [{ cls: 'residential', o: 0, c: 3, w: 6 }, { cls: 'footway', o: 3, c: 2, w: 2 }];

test('the mapped lamps come first and untouched; the rest keep their distance from them', () => {
  const mapped = new Float32Array([100, 2]), all = allLamps(mapped, ways, pts);
  assert.deepEqual([...all.slice(0, 2)], [100, 2]);
  for (let i = 2; i < all.length; i += 2) assert.ok(Math.hypot(all[i] - 100, all[i + 1] - 2) >= KNOWN);
});

test('a street without one gets a lamp every stretch, beside its asphalt, left and right in turn; a footpath gets none', () => {
  const all = allLamps(new Float32Array(0), ways, pts), n = all.length / 2;
  assert.equal(n, Math.floor((400 - EVERY / 2) / EVERY) + 1);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(Math.abs(all[2 * i + 1]) - 3.8) < 1e-5 && (i === 0 || Math.sign(all[2 * i + 1]) !== Math.sign(all[2 * i - 1])));
});

test('two ways over the same stretch share their lamps', () => {
  const twice = allLamps(new Float32Array(0), [ways[0], ways[0]], pts), once = allLamps(new Float32Array(0), [ways[0]], pts);
  assert.ok(twice.length < once.length * 1.6);
});
