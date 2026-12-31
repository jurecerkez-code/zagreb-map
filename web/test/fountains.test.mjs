import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOUNTAINS, shapeOf, plainOf, clover } from '../fountains.js';
import { FOUNTAINS as ZRINJEVAC } from '../parks.js';
import { gunzipSync } from './unpack.mjs';

const inside = ([x, z], ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd; } return odd; };

test('each fountain is a mesh the square\'s shader can draw: whole triangles, its jets rising out of its own water', () => {
  assert.equal(new Set(FOUNTAINS.map(f => f.id)).size, FOUNTAINS.length);
  for (const f of FOUNTAINS) {
    const m = shapeOf(f), n = m.pos.length / 4;
    assert.equal(m.dir.length, m.pos.length); assert.equal(m.idx.length % 3, 0);
    assert.ok(n < 65536 && Math.max(...m.idx) < n, `${f.id}: ${n}`);
    for (const [x, z] of f.jets) assert.ok(inside([x, z], f.ring), `${f.id}: a jet beside the water`);
    let top = -Infinity, low = Infinity;
    for (let i = 0; i < n; i++) { top = Math.max(top, m.pos[4 * i + 1]); low = Math.min(low, m.pos[4 * i + 1]); assert.ok(Math.abs(m.pos[4 * i]) < 32000 && Math.abs(m.pos[4 * i + 2]) < 32000); }
    assert.ok(top / 1000 > 1 && top / 1000 < 8 && low / 1000 >= -0.61, `${f.id}: ${low} to ${top}`);
    assert.ok(f.kerb[1] > f.kerb[2], `${f.id}: the water stands under the edge`);
  }
});
test('the basins of the library lie level with the paving, on the holes the map has for them', () => {
  const root = new URL('../data/', import.meta.url), { version } = JSON.parse(readFileSync(new URL('current.json', root)));
  const raw = gunzipSync(readFileSync(new URL(`${version}/water.bin.gz`, root))), b = Buffer.from(raw), [np, nr] = [b.readUInt32LE(0), b.readUInt32LE(4)];
  const ringAt = i => b.readUInt32LE(12 + 4 * i), vertAt = i => b.readUInt32LE(12 + 4 * (np + 1) + 4 * i), o = 12 + 4 * (np + 1) + 4 * (nr + 1);
  const rings = Array.from({ length: np }, (_, p) => { const r = ringAt(p), out = []; for (let v = vertAt(r); v < vertAt(r + 1); v++) out.push([b.readFloatLE(o + 8 * v), b.readFloatLE(o + 8 * v + 4)]); return out; });
  const mid = (r, k) => (Math.min(...r.map(p => p[k])) + Math.max(...r.map(p => p[k]))) / 2;
  let found = 0;
  for (const f of FOUNTAINS.filter(q => q.long !== undefined)) {
    assert.ok(f.kerb[1] < 0.05 && f.kerb[2] < 0);
    const hole = rings.find(r => r.length < 9 && Math.hypot(mid(r, 0) - f.x, mid(r, 1) - f.z) < 0.2);
    assert.ok(hole, f.id); found++;
    const plain = plainOf(f.x, f.z);
    assert.ok(plain.height < 0.05 && plain.water < f.kerb[2], 'and the map\'s own water lies under it');
  }
  assert.equal(found, 8);
});
test('no fountain stands where the parks have theirs, and the clover is one', () => {
  for (const f of ZRINJEVAC) assert.equal(plainOf(f.x, f.z), undefined);
  assert.equal(plainOf(0, 0), undefined);
  const c = clover(4.2, 2.25);
  assert.ok(Math.abs(Math.max(...c.map(p => p[0])) - 6.45) < 0.01 && Math.abs(Math.min(...c.map(p => p[1])) + 6.45) < 0.01);
  assert.ok(inside([5.9, 0], c) && inside([4, 4], c) && !inside([5, 3], c));
});
