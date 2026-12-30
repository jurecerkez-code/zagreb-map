// The paved squares and the town's lawns in the street's own picture (web/carpet.js parseSquares, areaPieces).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { ShapeUtils, Vector2 } from '../vendor/three.core.js';
import { parseSquares, areaPieces } from '../carpet.js';

const current = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url)));
const raw = gunzipSync(readFileSync(new URL(`../data/${current.streets_version}/squares.bin.gz`, import.meta.url)));
const areas = parseSquares(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const triangles = rings => { const f = rings.map(q => Array.from({ length: q.length / 2 }, (_, i) => new Vector2(q[2 * i], q[2 * i + 1]))); return ShapeUtils.triangulateShape(f[0], f.slice(1)).flat(); };
const inRing = (q, x, z) => { let hit = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > z) !== (q[j + 1] > z) && x < q[i] + (z - q[i + 1]) / (q[j + 1] - q[i + 1]) * (q[j] - q[i])) hit = !hit; return hit; };
const at = (x, z, lawn) => areas.some(a => a.lawn === lawn && inRing(a.rings[0], x, z) && !a.rings.slice(1).some(h => inRing(h, x, z)));

test('the slope under Strossmayer\'s walk is a wood and not a lawn, and its corners say so', () => {
  const own = areas.filter(a => a.wood && inRing(a.rings[0], -225, -95));
  assert.equal(own.length, 1);
  assert.ok(!at(-225, -95, true) && areas.filter(a => a.wood).length > 400);
  const { corners, edges } = areaPieces(own, -225, -95, 50, () => [0, 1, 2]);
  assert.deepEqual([corners[2], corners[5], corners[8], edges.length], [2, 2, 2, 0]);
});
test('King Tomislav stands on paving, between two lawns; the fountain walk and the lawns are where the picture has them', () => {
  assert.ok(at(111.7, 836, false) && !at(111.7, 836, true));
  assert.ok(at(90, 700, true) && !at(90, 700, false));
  assert.ok(at(62, 300, true) || at(75, 340, true));            // Zrinjevac
  assert.ok(areas.filter(a => a.lawn).length > 6000 && areas.filter(a => !a.lawn && !a.wood).length > 200);
});
test('the window takes only what reaches into it, cut into triangles that cover the area', () => {
  const { corners, edges } = areaPieces(areas, 111, 760, 60, triangles);
  assert.ok(corners.length % 9 === 0 && edges.length % 8 === 0 && corners.length > 900);
  let paved = 0;
  for (let i = 0; i < corners.length; i += 9) if (!corners[i + 2]) paved += Math.abs((corners[i + 3] - corners[i]) * (corners[i + 7] - corners[i + 1]) - (corners[i + 6] - corners[i]) * (corners[i + 4] - corners[i + 1])) / 2;
  const ring = q => { let s = 0; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) s += q[j] * q[i + 1] - q[i] * q[j + 1]; return Math.abs(s / 2); };
  const whole = areas.filter(a => !a.lawn && !a.wood && a.idx).reduce((s, a) => s + ring(a.rings[0]) - a.rings.slice(1).reduce((t, h) => t + ring(h), 0), 0);
  assert.ok(Math.abs(paved - whole) < whole * 0.002, `${paved} of ${whole}`);
  const none = areaPieces(areas, 111, 760, 60, () => assert.fail('cut twice'));
  assert.equal(none.corners.length, corners.length);
  assert.equal(areaPieces(areas, 90000, 0, 60, triangles).corners.length, 0);
});
test('a file cut short is told', () => { assert.throws(() => parseSquares(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - 4)), /bytes/); });
