// King Tomislav, the pavilion and the bronze model (web/parks.js): the files, the boxes they stand in for, the low wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { parseMeshes } from '../trg.js';
import { boxesUnder, quads, block, wall, KING, PAVILION, MODEL, FOUNTAINS, BENCH, HIGH, THICK } from '../parks.js';

const current = JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url)));
const open = f => { const raw = gunzipSync(readFileSync(new URL(f, import.meta.url))); return parseMeshes(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); };
const reach = (m, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.pos.length; i += 4) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; };

test('the king is some thirteen metres with his shaft, the pavilion eight, both within their ground', () => {
  const [king, pavilion] = open('../models/parks.bin.gz');
  assert.ok(reach(king, 1)[1] > 12500 && reach(king, 1)[1] < 14000);
  assert.ok(reach(king, 0)[1] < 4500 && reach(king, 2)[1] < 3000);
  assert.ok(reach(pavilion, 1)[1] > 7500 && reach(pavilion, 1)[1] < 8600);
  assert.ok(king.idx.length / 3 < 21000 && pavilion.idx.length / 3 < 9000);
});
test('the fountains fill their mapped outlines, and nobody walks into them', () => {
  const [, , twins, mushroom] = open('../models/parks.bin.gz'), far = m => { let r = 0; for (let i = 0; i < m.pos.length; i += 4) r = Math.max(r, Math.hypot(m.pos[i], m.pos[i + 2]) / 1000); return r; };
  assert.ok(Math.abs(far(twins) - 9.15) < 0.1, `${far(twins)}`); assert.ok(Math.abs(far(mushroom) - 4.13) < 0.1, `${far(mushroom)}`);
  for (const [f, m] of [[FOUNTAINS[0], twins], [FOUNTAINS[2], mushroom]]) for (let i = 0; i < m.pos.length; i += 4) {
    const x = f.x + m.pos[i] / 1000, z = f.z + m.pos[i + 2] / 1000;
    assert.ok(f.rounds.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.65), `${x},${z}`);
  }
});
test('the bronze city lies on its base, a hand high at most, tenths of a millimetre', () => {
  for (const m of open(`../data/${current.streets_version}/model.bin.gz`)) {
    const [x0, x1] = reach(m, 0), [y0, y1] = reach(m, 1), [z0, z1] = reach(m, 2);
    assert.ok(x0 >= -17600 && x1 <= 17600 && z0 >= -17000 && z1 <= 17000 && y0 >= 0 && y1 < 3200, `${[x0, x1, y0, y1, z0, z1]}`);
  }
  assert.ok(MODEL.half[0] > 1.76 && MODEL.half[1] > 1.7);
});
test('the boxes under them are found by their place, not a house beside', () => {
  const at = [[KING.x + 0.1, KING.z, 55], [PAVILION.x, PAVILION.z + 1, 79], [KING.x, KING.z + 4, 60], [KING.x, KING.z, 300]], v = new DataView(new ArrayBuffer(20 * at.length));
  at.forEach(([x, z, dm], i) => { v.setUint16(20 * i, dm, true); v.setFloat32(20 * i + 12, x, true); v.setFloat32(20 * i + 16, z, true); });
  assert.deepEqual(boxesUnder(v, at.length, 20), [0, 1]);
});
test('a block has a top and four sides that look outward', () => {
  const q = block([2, 1], 0, 0.5);
  assert.equal(q.length, 5);
  for (const { at, n } of q.slice(1)) { const c = at.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[2] / 4], [0, 0]); assert.ok(c[0] * n[0] + c[1] * n[2] > 0.9); }
  const m = quads(q, 7);
  assert.equal(m.idx.length, 30); assert.equal(m.pos[3], 7); assert.equal(Math.max(...m.pos.filter((_, i) => i % 4 === 1)), 500);
});
test('the wall follows the ground, its top level from corner to corner', () => {
  const q = wall(BENCH, HIGH, THICK, (x, z) => (x - 111) * 0.01, [MODEL.x, MODEL.z]);
  assert.equal(q.length, 3 * (BENCH.length - 1) + 2);
  for (const { n } of q) assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-6);
  const near = Math.min(...BENCH.map(([x, z]) => Math.max(Math.abs(x - MODEL.x) - MODEL.half[0], Math.abs(z - MODEL.z) - MODEL.half[1])));
  assert.ok(near > 2, 'one walks between the model and the wall');
});
