// The rooms behind the shop windows, the baked ground and the open sky over a street: tables that must agree with the
// Blender and Python sides, and the square's own outline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { SHOPS, WALLS_GLSL } from '../walls.js';
import { GRANITE_R, SLAB, STREET_GLSL } from '../carpet.js';
import { SHADOWMAP_GLSL, REAL_GLSL } from '../real.js';
import { onSquare, inPit, banStands, parseTrg, BAN, WELL, SEAM } from '../trg.js';
import { gunzipSync } from './unpack.mjs';

const root = new URL('../../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');

test('the rooms behind the windows are blender/shops.py\'s in its order, and each of them is somewhere', () => {
  const py = read('blender/shops.py').match(/^ROOMS = \[(.*)\]$/m)[1];
  assert.deepEqual([...py.matchAll(/\("(\w+)", \w+\)/g)].map(m => m[1]), SHOPS);
  const [, w, h, d, eye] = read('blender/shops.py').match(/^W, H, D, EYE = ([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)/m).map(Number);
  assert.ok(WALLS_GLSL.includes(`SHOP_BOX = vec3(${w.toFixed(1)}, ${h.toFixed(1)}, ${d.toFixed(1)})`));
  assert.ok(WALLS_GLSL.includes(`SHOP_EYE = ${eye.toFixed(1)}`));
  const drawn = WALLS_GLSL.match(/ROOMS\[20\] = int\[20\]\(([\d, ]+)\)/)[1].split(', ').map(Number);
  assert.equal(drawn.length, 20);
  assert.deepEqual([...new Set(drawn)].sort((a, b) => a - b), SHOPS.map((_, i) => i));
});

test('the new pictures stay light: they are fetched by every visitor who looks at a street', () => {
  const kb = ['shops.webp', 'shops-alpha.webp', 'street-colour.webp', 'street-relief.webp'].reduce((n, f) => n + statSync(new URL(`web/models/${f}`, root)).size / 1024, 0);
  assert.ok(kb < 1100, `${kb.toFixed(0)} KB`);
});

test('the open sky is written by the shadow lookup and read by the light, whichever comes first in a shader', () => {
  for (const s of [SHADOWMAP_GLSL, REAL_GLSL]) assert.equal(s.match(/#ifndef SKY_OPEN[\s\S]*?float skyOpen = 1\.0;[\s\S]*?#endif/g).length, 1);
  assert.match(SHADOWMAP_GLSL, /skyOpen = skyOver\(p, n\);/);
  assert.match(REAL_GLSL, /mix\(houseLight\(\), uSkyE, skyOpen\)/);
});

test('the ground: granite in the middle of the town, asphalt beyond', () => {
  assert.ok(GRANITE_R > 100 && GRANITE_R < 1500 && SLAB.every(v => v > 0.2 && v < 2));
  assert.ok(STREET_GLSL.includes('vec3 realStreet(vec3 c, vec3 p, vec3 n, float vis, vec3 eye)'));
});

test('the square: the ban and the spring stand on it, the houses do not', () => {
  assert.ok(onSquare(BAN.x, BAN.z) && onSquare(WELL.x, WELL.z));
  assert.ok(!onSquare(SEAM.x, SEAM.z - 5) && !onSquare(0, 60) && !onSquare(-200, 0));
  assert.ok(onSquare(0, 18, 6) && !onSquare(0, 18));
  assert.ok(onSquare(20, 4, -8) && !onSquare(-65, -18, -8));
  assert.ok(inPit(WELL.x, WELL.z) && inPit(WELL.x + 6.9, WELL.z) && !inPit(WELL.x + 8.2, WELL.z) && inPit(WELL.x + 8.2, WELL.z, 2));
});

test('the ban was away from 1947 to 1989', () => {
  assert.deepEqual([1865, 1866, 1946, 1947, 1989, 1990, 2026].map(banStands), [false, true, true, false, false, true, true]);
});

test('the square\'s file holds the ban, the spring and the houses\' relief', () => {
  const buf = gunzipSync(readFileSync(new URL('web/models/trg.bin.gz', root)));
  const t = parseTrg(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  for (const k of ['ban', 'well', 'houses']) {
    const { pos, dir, idx } = t[k];
    assert.equal(pos.length, dir.length);
    assert.ok(Math.max(...idx) < pos.length / 4 && idx.length % 3 === 0, k);
  }
  const kinds = new Set(t.houses.pos.filter((_, i) => i % 4 === 3));
  assert.ok([...kinds].every(k => k >= 4 && k <= 11));
  // The slabs of the gables face outwards: a corner turned inwards sees no sky at all (the baked share in dir.w).
  const blind = t.houses.dir.filter((v, i) => i % 4 === 3 && v < 6).length / (t.houses.dir.length / 4);
  assert.ok(blind < 0.12, `${(blind * 100).toFixed(1)} % of the corners are blind`);
});
