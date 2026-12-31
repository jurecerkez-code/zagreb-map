// Meštrović's pavilion and the Museum of Contemporary Art (web/museums.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAVILION, RINGS, MSU, BARS, pavilionMesh, msuMesh } from '../museums.js';
import { mason, KIND, VENUES } from '../venues.js';

const made = mesh => { const m = mason(); mesh(m, KIND); return m.out(); };
const reach = m => [0, 1, 2].map(k => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; });
test('the pavilion is a ring of thirty-six pillars under a heavy drum, as high as the City measured it', () => {
  const m = made(pavilionMesh), y = reach(m)[1];
  assert.ok(y[1] > RINGS.dome[2] - 0.05 && y[1] < RINGS.dome[2] + 0.05, `${y}`);
  assert.equal(RINGS.pillars, 36);
  // Between the pillars one looks through: at half their height most of the ring is open.
  const at = new Set();
  for (let i = 0; i < m.pos.length; i += 3) { const r = Math.hypot(m.pos[i], m.pos[i + 2]); if (r > 17.5 && r < 19.5 && Math.abs(m.pos[i + 1] - RINGS.floor) < 0.01) at.add(Math.round((Math.atan2(m.pos[i], -m.pos[i + 2]) * 18 / Math.PI + 36) % 36 - 0.5)); }
  assert.equal(at.size, 36);
  assert.ok(m.idx.length / 3 < 9000, `${m.idx.length / 3}`);
});
test('the museum stands within the City’s plan but for its overhang, in three bars, with holes where its shafts are', () => {
  const m = made(msuMesh), [x, y] = reach(m);
  assert.ok(x[0] + MSU.x > 289 && x[1] + MSU.x < 387, `${x}`);
  assert.ok(y[1] > 19 && y[1] < 20.5, `${y}`);
  assert.equal(BARS.length, 3);
  // No roof triangle's middle lies in a shaft.
  const kind = i => m.nor[4 * i + 3], roofs = [];
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (t.every(v => kind(v) === KIND.PHOTO)) roofs.push([0, 2].map(k => t.reduce((s, v) => s + m.pos[3 * v + k], 0) / 3)); }
  assert.ok(roofs.length > 20);
  for (const s of BARS.flatMap(b => b.shafts)) assert.ok(!roofs.some(([a, b]) => a + MSU.x > s[0] && a + MSU.x < s[2] && b + MSU.z > s[1] && b + MSU.z < s[3]));
  assert.ok(m.idx.length / 3 < 6000, `${m.idx.length / 3}`);
});
test('both stand from their own year on, in place of the model’s blocks', () => {
  assert.deepEqual(VENUES.filter(v => ['pavilion', 'msu'].includes(v.name)).map(v => [v.at, v.since]), [[PAVILION, 1938], [MSU, 2009]]);
});
test('every kind of surface has a branch of its own in the shader', () => {
  const src = readFileSync(new URL('../venues.js', import.meta.url), 'utf8');
  for (const k of [15.5, 16.5]) assert.ok(src.includes(`vKind > ${k}`));
  assert.ok(src.includes('orthoAt(vPhoto, gx, gy)'), 'a roof wears the place on the photograph its corners name');
});
