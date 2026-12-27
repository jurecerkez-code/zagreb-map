// The two models Blender wrote (blender/tmk2200.py), read as the page reads them (web/glb.js): what is in them, how
// large they stand and how much they weigh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseGlb } from '../glb.js';
import { SECTIONS, WIDTH, HEIGHT } from '../tram-model.js';

const path = f => new URL(`../models/${f}`, import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(path(f))); return parseGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const full = load('tmk2200.glb.gz'), far = load('tmk2200-far.glb.gz');
const triangles = m => [...m.meshes.values()].reduce((n, x) => n + x.parts.reduce((k, p) => k + p.index.length / 3, 0), 0);
const box = mesh => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of mesh.parts) { const { array, size } = p.attributes.POSITION; for (let i = 0; i < array.length; i += size) for (let k = 0; k < 3; k++) { const v = array[i + k] * mesh.scale; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } }
  return { lo, hi };
};

test('the full tram has every piece the page hangs on the track, and glass to look through', () => {
  for (const name of ['front', 'second', 'middle', 'rear', 'bellows', 'bogie', 'pantograph', 'cab']) assert.ok(full.meshes.has(name), name);
  for (const name of ['front', 'second', 'middle', 'rear']) {
    const kinds = full.meshes.get(name).parts.map(p => p.material);
    assert.ok(kinds.includes('glass') || kinds.includes('wind'), `${name} has windows`);
    assert.ok(kinds.includes('gloss') && kinds.includes('matte'), `${name} has paint outside and cloth inside`);
  }
});

test('each section stands as long, as wide and as high as the car it is', () => {
  for (const s of SECTIONS) {
    const { lo, hi } = box(full.meshes.get(s.mesh));
    assert.ok(Math.abs(hi[0] - lo[0] - s.length) < 0.75, `${s.mesh}: ${(hi[0] - lo[0]).toFixed(2)} m long, not ${s.length}`);
    assert.ok(hi[2] - lo[2] >= WIDTH - 0.02 && hi[2] - lo[2] < WIDTH + 0.75, `${s.mesh}: ${(hi[2] - lo[2]).toFixed(2)} m wide with its mirrors`);
    assert.ok(hi[1] > 3.0 && hi[1] < HEIGHT + 0.5 && lo[1] >= 0, `${s.mesh}: from ${lo[1].toFixed(2)} to ${hi[1].toFixed(2)} m`);
  }
});

test('a triangle never points past its own vertices', () => {
  for (const m of [full, far]) for (const [name, mesh] of m.meshes) for (const p of mesh.parts) {
    const n = p.attributes.POSITION.array.length / p.attributes.POSITION.size;
    assert.ok(p.index.every(i => i < n), `${name}/${p.material}`);
  }
});

test('they stay light: the near one half a megabyte, the far one a few kilobytes and a few hundred triangles', () => {
  assert.ok(statSync(path('tmk2200.glb.gz')).size < 620e3);
  assert.ok(statSync(path('tmk2200-far.glb.gz')).size < 8e3);
  assert.ok(triangles(far) < 900, `${triangles(far)} triangles`);
  assert.ok(triangles(full) < 60e3, `${triangles(full)} triangles`);
});

test('the small things inside go last, so a tram too far off to look into stops short of them', () => {
  let left = 0;
  for (const s of SECTIONS) for (const p of full.meshes.get(s.mesh).parts) {
    left += (p.index.length - p.fittings) / 3;
    if (!p.fittings) continue;
    const { array, size } = p.attributes.POSITION, scale = full.meshes.get(s.mesh).scale, shell = new Set(p.index.slice(0, -p.fittings));
    for (const i of p.index.slice(-p.fittings)) {
      assert.ok(!shell.has(i), 'a fitting shares no corner with the body');
      assert.ok(Math.abs(array[i * size + 2] * scale) < WIDTH / 2 && array[i * size + 1] * scale > 0.33 && array[i * size + 1] * scale < 2.96, `${s.mesh}: inside the car`);
    }
  }
  assert.ok(left < 18e3, `${left} triangles without them`);
});
