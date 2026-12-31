import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import * as THREE from '../vendor/three.module.js';
import { readHouses, houseForm, makeAround, reachOf } from '../around.js';

const file = readFileSync(new URL('../models/around.bin.gz', import.meta.url)), raw = gunzipSync(file);
const houses = readHouses(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const near = (x, z, r) => { let n = 0; for (const s of houses.squares) for (let k = s.from; k < s.from + s.count; k++) { const [a, b] = houses.at(s, k); if (Math.hypot(a - x, b - z) < r) n++; } return n; };

test('the houses past the border: thousands of them, Velika Gorica among them, and what the city\'s model leaves out', () => {
  assert.ok(houses.n > 30000, `${houses.n}`);
  assert.equal(houses.squares.reduce((n, s) => n + s.count, 0), houses.n);
  assert.ok(near(7000, 10200, 900) > 300, 'Velika Gorica');
  assert.equal(near(791, 6355, 60), 0, 'the shopping centre at Buzin stands in the city itself, as high as it is (pipeline/s39_roofs.py twins)');
  assert.ok(near(8308, 1048, 60) > 0, 'the hotel at Sesvete\'s end');
  assert.equal(near(0, 0, 500), 0, 'the old centre is whole in the model');
  assert.equal(near(4857, 281, 30), 0, 'web/venues.js builds that one');
  assert.equal(near(7948, 7998, 150), 0);
  for (let k = 0; k < houses.n; k++) assert.ok(houses.long[k] >= houses.wide[k] - 1 && houses.wide[k] > 5 && houses.high[k] >= 8 && houses.gable[k] <= 2, `${k}`);
});
test('a file cut short is refused', () => {
  assert.throws(() => readHouses(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - 1)));
  assert.throws(() => readHouses(new ArrayBuffer(8)));
});
test('the house is closed: walls out, slopes up', () => {
  const { pos, idx } = houseForm(), y = [0, 1, 1.5], at = i => [pos[4 * i], y[pos[4 * i + 1]], pos[4 * i + 2]];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])], u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = a.map((p, k) => (p + b[k] + c[k]) / 3 - [0, 0.6, 0][k]);
    assert.ok(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0, `face ${pos[4 * idx[i] + 3]}`);
  }
});
test('the nearest squares are written, on the ground, and only in the real look of today', async () => {
  const was = globalThis.fetch;
  globalThis.fetch = async () => new Response(file);
  try {
    const uniforms = { uReal: { value: 1 }, uRelief: { value: 1 }, uYear: { value: 2026 } }, a = await makeAround({ THREE, uniforms, surfaceAt: () => 12 }), eye = (x, y, z) => ({ position: new THREE.Vector3(x, y, z) });
    a.step(eye(7000, 500, 10200));
    const n = a.mesh.geometry.instanceCount;
    assert.ok(a.mesh.visible && n > 3000 && n < houses.n);
    assert.equal(a.mesh.geometry.attributes.aAt.array[1], 12);
    a.step(eye(7000, 9000, 10200));
    assert.ok(a.mesh.geometry.instanceCount > n && reachOf(9000) > reachOf(500));
    uniforms.uYear.value = 1900; a.step(eye(7000, 500, 10200));
    assert.equal(a.mesh.visible, false);
    uniforms.uYear.value = 2026; uniforms.uReal.value = 0; a.step(eye(7000, 500, 10200));
    assert.equal(a.mesh.visible, false);
  } finally { globalThis.fetch = was; }
});
