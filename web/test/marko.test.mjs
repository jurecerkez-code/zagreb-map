// St Mark's as Blender made it (blender/marko.py), the picture on its roof (web/marko.js), and the marks of copper roofs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { parseMeshes } from '../trg.js';
import { joined } from '../cathedral.js';
import { MARKO, paintRoof } from '../marko.js';
import { readLooks, COPPER } from '../walls.js';

const file = name => readFileSync(new URL(`../models/${name}.bin.gz`, import.meta.url));
const mesh = name => { const b = gunzipSync(file(name)); return joined(parseMeshes(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
const reach = (m, axis, kind = -1) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < m.kind.length; i++) if (kind < 0 || m.kind[i] === kind) { const v = m.xyz[3 * i + axis]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };

for (const [name, triangles, bytes] of [['marko', 8000, 80e3], ['marko-near', 40000, 330e3]]) {
  test(`${name}: whole, as tall as it should be, and within its budget`, () => {
    const m = mesh(name);
    assert.ok(file(name).length < bytes, `${file(name).length} bytes`);
    assert.ok(m.idx.length / 3 < triangles, `${m.idx.length / 3} triangles`);
    assert.ok(Math.abs(reach(m, 1)[1] - MARKO.tall) < 0.3, `top ${reach(m, 1)[1]}`);
  });
}

test('the near and the far mesh are the same church in the same place', () => {
  const far = mesh('marko'), near = mesh('marko-near');
  for (const axis of [0, 1, 2]) reach(far, axis).forEach((v, i) => assert.ok(Math.abs(v - reach(near, axis)[i]) < 0.6, `axis ${axis}: ${v} ${reach(near, axis)[i]}`));
});

test('the shader knows every material the church uses', () => {
  const src = readFileSync(new URL('../cathedral.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(mesh('marko-near').kind)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 11, 14, 15, 16, 17, 18, 19]);
  assert.match(src, /#ifdef MARK\s+\} else if \(vKind > 13\.5 && vKind < 14\.5\)/);
});

test('it stands on St Mark\'s own ground, its painted slope to the square', () => {
  const m = mesh('marko-near'), [fx, fz] = MARKO.front;
  assert.ok(fz > 0.95 && Math.abs(Math.hypot(fx, fz) - 1) < 1e-3, 'the portal faces south');
  const [lo, hi] = reach(m, 2, 15);                        // the slope with the arms: as long as the picture is wide
  assert.ok(Math.abs(hi - lo - 24.7) < 1.5, `${hi - lo}`);
  for (let i = 0; i < m.kind.length; i++) if (m.kind[i] === 15) assert.ok(m.dir[4 * i] > 60, 'it looks at the square');
  const version = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url))).version;
  const shard = JSON.parse(readFileSync(new URL(`../data/${version}/cards/06.json`, import.meta.url)));
  assert.match(shard[MARKO.gid].name, /Marka/);
});

test('the picture is painted within the canvas, both arms in the upper half', () => {
  const calls = [];
  const g = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, a]); }, set: () => true });
  paintRoof(g);
  assert.equal(calls.filter(([k]) => k === 'save').length, calls.filter(([k]) => k === 'restore').length);
  const shields = calls.filter(([k]) => k === 'bezierCurveTo');
  assert.equal(shields.length, 2 * 2 * 2);
  for (const [, a] of shields) assert.ok(a[5] < 976 * 0.75);
});

test('green copper is a mark beside a building\'s other looks', () => {
  const m = readLooks({ seen: [[5, 'dcae5a', 0, 3, 5.5]], copper: [5, 6] });
  assert.equal(m.get(5).kind % COPPER, 3 + 10 + 1100);
  assert.ok(m.get(5).kind >= COPPER && m.get(6).kind === COPPER && m.get(6).paint === 0);
});
