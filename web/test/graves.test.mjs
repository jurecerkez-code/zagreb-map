import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readGraves, graveForm, RANGE, FETCH, UNSEEN } from '../graves.js';

const index = JSON.parse(readFileSync('web/data/graves.json', 'utf8'));
const cemetery = k => { const b = gunzipSync(readFileSync(`web/data/graves/${k}.bin.gz`)); return readGraves(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

test('the cemeteries: every grave of the City’s drawing, in blocks, each its own file', () => {
  assert.ok(index.of.length >= 20 && index.of.reduce((s, c) => s + c[0], 0) > 130000);
  assert.ok(!existsSync(`web/data/graves/${index.of.length}.bin.gz`));
  for (const k of [0, index.of.length - 1]) {
    const g = cemetery(k), [n, x0, z0, x1, z1] = index.of[k];
    assert.equal(g.n, n);
    assert.equal(g.blocks.reduce((s, b) => s + b.count, 0), n);
    assert.ok(g.blocks.length < n / 10, 'a block is one run of the file');
    for (const b of g.blocks) assert.ok(b.x0 >= x0 - 1 && b.x1 <= x1 + 1 && b.z0 >= z0 - 1 && b.z1 <= z1 + 1 && b.x1 - b.x0 <= 50 && b.z1 - b.z0 <= 50);
    assert.ok(g.wide.every(v => v >= 0.4 && v <= 12) && g.long.every(v => v >= 0.4 && v <= 12.1));
    assert.ok(g.light.every(v => v <= 15 || v === UNSEEN));
  }
});

test('Mirogoj lies behind its arcades, its graves some three metres by one', () => {
  const [n, x0, z0, x1, z1] = index.of[0];
  assert.ok(n > 40000 && x0 < 640 && x1 > 640 && z0 < -2516 && z1 > -2516);
  const g = cemetery(0), mid = a => Float32Array.from(a).sort()[a.length >> 1];
  assert.ok(mid(g.wide) > 1 && mid(g.wide) < 1.6 && mid(g.long) > 2.4 && mid(g.long) < 3.2);
  assert.ok(g.light.filter(v => v !== UNSEEN).length > 0.4 * n, 'the photograph saw most of the slabs that no tree hides');
});

test('a broken file is refused, and a cemetery comes before it is seen', () => {
  assert.throws(() => readGraves(new ArrayBuffer(16)));
  const b = new ArrayBuffer(24), v = new DataView(b);
  v.setUint32(0, 0x31565247, true); v.setUint32(4, 2, true);
  assert.throws(() => readGraves(b), /graves/);
  assert.ok(FETCH > 2 * RANGE);
});

test('a grave is four boxes that face outwards', () => {
  const f = graveForm(), at = i => [...f.pos.subarray(4 * i, 4 * i + 3)];
  assert.equal(f.idx.length, 4 * 5 * 6);
  for (let i = 0; i < f.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => at(f.idx[i + k])), u = b.map((q, k) => q - a[k]), w = c.map((q, k) => q - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], own = f.nor.subarray(3 * f.idx[i], 3 * f.idx[i] + 3);
    assert.ok(n[0] * own[0] + n[1] * own[1] + n[2] * own[2] > 0.9, `triangle ${i / 3}`);
  }
  assert.ok(f.pos.every((v, i) => i % 4 === 3 || (i % 4 === 1 ? v >= 0 && v <= 1 : Math.abs(v) <= 0.5)));
});
