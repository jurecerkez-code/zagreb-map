// The three models Blender wrote (blender/tmk2200.py, blender/tmk_inside.py), read as the page reads them (web/glb.js):
// what is in them, how large they stand and how much they weigh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { parseGlb } from '../glb.js';
import { SECTIONS, WIDTH, HEIGHT, LEAVES, leavesOf } from '../tram-model.js';
import { PLAN, PICTURES } from '../tram-plan.js';
import { SHEET } from '../tram-panels.js';

const path = f => new URL(`../models/${f}`, import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(path(f))); return parseGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const full = load('tmk2200.glb.gz'), far = load('tmk2200-far.glb.gz'), inner = load('tmk2200-in.glb.gz');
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

test('each section stands as long, as wide and as high as the car it is, in the closer model too', () => {
  for (const model of [full, inner]) for (const s of SECTIONS) {
    const { lo, hi } = box(model.meshes.get(s.mesh));
    assert.ok(Math.abs(hi[0] - lo[0] - s.length) < 0.75, `${s.mesh}: ${(hi[0] - lo[0]).toFixed(2)} m long, not ${s.length}`);
    assert.ok(hi[2] - lo[2] >= WIDTH - 0.02 && hi[2] - lo[2] < WIDTH + 0.75, `${s.mesh}: ${(hi[2] - lo[2]).toFixed(2)} m wide with its cameras`);
    assert.ok(hi[1] > 3.0 && hi[1] < HEIGHT + 0.5 && lo[1] >= 0, `${s.mesh}: from ${lo[1].toFixed(2)} to ${hi[1].toFixed(2)} m`);
  }
});

test('a triangle never points past its own vertices', () => {
  for (const m of [full, far, inner]) for (const [name, mesh] of m.meshes) for (const p of mesh.parts) {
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

// The one tram the visitor rides, fetched when a ride begins: once over a phone's network, and drawn once.
test('the closer model has the same pieces and its light, and is a ride\'s download, not a map\'s', () => {
  assert.deepEqual([...inner.meshes.keys()].sort(), [...full.meshes.keys()].sort());
  assert.ok(statSync(path('tmk2200-in.glb.gz')).size < 2.4e6, `${statSync(path('tmk2200-in.glb.gz')).size} bytes`);
  assert.ok(triangles(inner) < 180e3, `${triangles(inner)} triangles`);
  assert.deepEqual(inner.images.map(b => b.type), ['image/avif']);
  for (const name of ['front', 'second', 'middle', 'rear', 'bellows', 'cab']) for (const p of inner.meshes.get(name).parts) if (p.material === 'matte') assert.ok(p.attributes.TEXCOORD_1, `${name}: a place in the picture of the light`);
});

test('there is a seat of cloth wherever the plan says so, in both models', () => {
  for (const model of [full, inner]) for (const [name, { seats }] of Object.entries(PLAN)) {
    const mesh = model.meshes.get(name), p = mesh.parts.find(p => p.material === 'matte'), { array, size } = p.attributes.POSITION, colour = p.attributes.COLOR_0;
    const blue = seats.map(() => 0);
    for (let i = 0; i < array.length / size; i++) {
      const [r, , b] = [0, 1, 2].map(k => colour.array[i * colour.size + k]);
      if (!(b > r * 1.5)) continue;
      const [x, h, z] = [0, 1, 2].map(k => array[i * size + k] * mesh.scale);      // the page's axes: x forward, y up, z to the right
      if (h > 0.78 && h < 0.9) seats.forEach(([sx, sy], k) => { if (Math.hypot(x - sx, -z - sy) < 0.2) blue[k]++; });
    }
    assert.ok(blue.every(n => n > 3), `${name}: ${blue}`);
  }
});

test('the printed things aboard point into their own pictures', () => {
  const kinds = new Set();
  for (const name of ['front', 'second', 'rear', 'cab']) for (const p of inner.meshes.get(name).parts) if (p.material === 'panel') {
    const { array, size } = p.attributes.TEXCOORD_0, colour = p.attributes.COLOR_0;
    for (let i = 0; i < array.length / size; i++) {
      if (colour.array[i * colour.size] < 1) continue;                             // black: the driver's displays, on a canvas of their own
      const u = array[i * size] / 65535 * SHEET[0], v = array[i * size + 1] / 65535 * SHEET[1];      // v from the top
      const on = Object.entries(PICTURES).find(([, [x, y, w, h]]) => u > x - 0.1 && u < x + w + 0.1 && v > y - 0.1 && v < y + h + 0.1);
      assert.ok(on, `${name}: ${u.toFixed(0)}, ${v.toFixed(0)}`);
      kinds.add(on[0]);
    }
  }
  assert.deepEqual([...kinds].sort(), Object.keys(PICTURES).sort());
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

test('the doors have leaves that can part: panes and panels move, the jambs and the step stay', () => {
  for (const [name, leaves] of Object.entries(LEAVES)) {
    const mesh = full.meshes.get(name), on = leavesOf(mesh, name), seen = leaves.map(() => new Set()), at = p => { const { array, size } = p.attributes.POSITION; return i => [0, 1, 2].map(k => array[i * size + k] * mesh.scale); };
    for (const [q, p] of mesh.parts.entries()) {
      const of = at(p);
      for (let t = 0; t < p.index.length; t += 3) {
        const three = [0, 1, 2].map(k => of(p.index[t + k])), ways = [0, 1, 2].map(k => on[q][p.index[t + k]]);
        // A face moves whole, or not at all.
        assert.ok(ways.every(w => w === ways[0]), `${name}/${p.material}: a face is torn at ${JSON.stringify(three.map(q => q.map(v => +v.toFixed(3))))}`);
        if (ways[0]) leaves.forEach(([a, b], k) => { if (three.every(q => q[0] > a - 0.002 && q[0] < b + 0.002)) seen[k].add(p.material); });
      }
    }
    // Nothing of the leaves is left hanging in the opening once they are gone: no face there, between knee and eye, stands still.
    for (const [q, p] of mesh.parts.entries()) {
      const of = at(p);
      for (let t = 0; t < p.index.length; t += 3) {
        const three = [0, 1, 2].map(k => of(p.index[t + k]));
        if (!on[q][p.index[t]] && three.every(v => v[2] > 1.0 && v[1] > 0.45 && v[1] < 2.44)) assert.ok(!leaves.some(([a, b]) => three.every(v => v[0] > a + 0.09 && v[0] < b - 0.09) || (leaves.length === 4 && [-1.72, 1.72].some(c => three.every(v => Math.abs(v[0] - c) < 0.05)))), `${name}/${p.material}: stays at ${JSON.stringify(three[0].map(v => +v.toFixed(3)))}`);
      }
    }
    for (const s of seen) assert.ok(s.has('glass') && s.has('gloss') && s.has('matte'), `${name}: ${[...s]}`);
  }
});
