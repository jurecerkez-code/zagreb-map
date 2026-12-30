// The cathedral and the column before it, as Blender made them and as the map stands them up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { parseMeshes } from '../trg.js';
import { CATHEDRAL, hands, joined, standing } from '../cathedral.js';
import { COLUMN } from '../maria.js';

const file = name => readFileSync(new URL(`../models/${name}.bin.gz`, import.meta.url));
const mesh = (name, unit) => { const b = gunzipSync(file(name)); return joined(parseMeshes(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), unit); };
const reach = (m, axis) => { let lo = Infinity, hi = -Infinity; for (let i = axis; i < m.xyz.length; i += 3) { lo = Math.min(lo, m.xyz[i]); hi = Math.max(hi, m.xyz[i]); } return [lo, hi]; };
const kinds = m => new Set(m.kind);

for (const [name, unit, triangles, bytes, tall] of [
  ['cathedral', undefined, 26000, 260e3, 103.5], ['cathedral-near', undefined, 110000, 1100e3, 103.5],
  ['maria', 0.0005, 9000, 80e3, COLUMN.tall], ['maria-near', 0.0005, 76000, 640e3, COLUMN.tall]]) {
  test(`${name}: whole, as tall as it should be, and within its budget`, () => {
    const m = mesh(name, unit);
    assert.ok(file(name).length < bytes, `${file(name).length} bytes`);
    assert.ok(m.idx.length / 3 < triangles, `${m.idx.length / 3} triangles`);
    assert.equal(m.xyz.length / 3, m.kind.length);
    assert.equal(m.dir.length / 4, m.kind.length);
    let most = 0;
    for (const i of m.idx) most = Math.max(most, i);
    assert.ok(most < m.kind.length, 'every triangle has its corners');
    assert.ok(Math.abs(reach(m, 1)[1] - tall) < 0.6, `top ${reach(m, 1)[1]}`);
  });
}

test('the near and the far mesh are the same thing in the same place', () => {
  for (const [a, b, unit] of [['cathedral', 'cathedral-near', undefined], ['maria', 'maria-near', 0.0005]]) {
    const far = mesh(a, unit), near = mesh(b, unit);
    for (const axis of [0, 1, 2]) reach(far, axis).forEach((v, i) => assert.ok(Math.abs(v - reach(near, axis)[i]) < 0.6, `${a} axis ${axis}: ${v} ${reach(near, axis)[i]}`));
  }
});

test('the shader knows every material the meshes use', () => {
  const src = readFileSync(new URL('../cathedral.js', import.meta.url), 'utf8');
  assert.deepEqual([...kinds(mesh('cathedral-near'))].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...kinds(mesh('maria-near', 0.0005))].sort((a, b) => a - b), [0, 4, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.match(src, /vKind > 13\.5/);
});

test('the column faces the cathedral and stands clear of it', () => {
  const dx = CATHEDRAL.x - COLUMN.x, dz = CATHEDRAL.z - COLUMN.z, d = Math.hypot(dx, dz);
  assert.ok(d > 50 && d < 70);
  assert.ok(-(dx * CATHEDRAL.front[0] + dz * CATHEDRAL.front[1]) / d > 0.99, 'on the axis of its door');
});

test('the clocks tell the time', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  near(hands(0)[0], 0); near(hands(15)[0], Math.PI / 2); near(hands(15)[1], 0);
  near(hands(18.5)[1], Math.PI); near(hands(18.5)[0], 6.5 / 12 * 2 * Math.PI);
});

test('it falls into its year in the film and simply stands otherwise', () => {
  assert.equal(standing({ year: 1902, uYear: 1890, uRise: 2, playing: true }), null);
  assert.deepEqual(standing({ year: 1902, uYear: 2026, uRise: 2, playing: true }), [0, 1]);
  assert.deepEqual(standing({ year: 1902, uYear: 1902, uRise: 2, playing: false }), [0, 1]);
  const [up] = standing({ year: 1902, uYear: 1901.2, uRise: 2, playing: true });
  assert.ok(up > 0, 'still in the air');
});
