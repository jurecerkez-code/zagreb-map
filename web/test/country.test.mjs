// web/country.js: the net past the city's border, as the file has it and as it is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NET, readCountry, meshOf, runOf } from '../country.js';

const raw = gunzipSync(readFileSync(new URL(`../${NET}`, import.meta.url)));
const net = readCountry(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), mesh = meshOf(net);
const heightAt = (x, z) => {                                    // of the net's own lines, between which it is a plane in two halves
  let i = 0, j = 0; while (net.x[i + 1] <= x) i++; while (net.z[j + 1] <= z) j++;
  const u = (x - net.x[i]) / (net.x[i + 1] - net.x[i]), v = (z - net.z[j]) / (net.z[j + 1] - net.z[j]), h = (a, b) => net.h[(j + b) * net.nx + i + a];
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
};

test('it reaches past the haze on every side, and nothing of it is drawn in the middle of the city', () => {
  for (const [a, b] of [[net.x[0], net.x.at(-1)], [net.z[0], net.z.at(-1)]]) assert.ok(a < -45000 && b > 45000, `${a} to ${b}`);
  let nearest = Infinity;
  for (let k = 0; k < mesh.position.length; k += 3) nearest = Math.min(nearest, Math.hypot(mesh.position[k], mesh.position[k + 2]));
  assert.ok(nearest > 5000, `${nearest} m from the square`);
  const triangles = mesh.index.length / 6;
  assert.ok(triangles > 60000 && triangles < 130000, `${triangles}`);
});
test('the mountains behind stand where they do: Ivanščica, Samobor’s hills, and the plain of Turopolje', () => {
  const most = (x0, x1, z0, z1) => { let m = -Infinity; for (let x = x0; x < x1; x += 300) for (let z = z0; z < z1; z += 300) m = Math.max(m, heightAt(x, z)); return m; };
  assert.ok(most(8000, 24000, -46000, -38000) > 800, 'Ivanščica, 1060 m over the sea');
  assert.ok(most(-34000, -22000, 2000, 14000) > 550, 'the hills over Samobor');
  assert.ok(Math.abs(heightAt(12000, 14000)) < 25, 'the plain by the Sava');
});
test('no crack: where a parted square meets a whole one its side is the straight line between the corners', () => {
  const sides = new Map();                                      // each edge of the net and how often it is used
  for (let t = 0; t < mesh.index.length / 2; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = mesh.index[t + a], q = mesh.index[t + b], k = p < q ? `${p},${q}` : `${q},${p}`; sides.set(k, (sides.get(k) ?? 0) + 1); }
  assert.ok([...sides.values()].every(n => n <= 2), 'one skin');
  let checked = 0;
  const P = (i, a) => mesh.position[3 * i + a];
  // a vertex in the middle of a whole square's side lies on that side
  const cells = net.nx - 1;
  for (let c = 0, f = 0; c < net.kind.length; c++) {
    if (net.kind[c] !== 2) continue;
    const part = net.part.subarray(16 * f, 16 * ++f);
    if (net.kind[c - 1] === 1) { for (const b of [4, 8]) assert.equal(part[b], 0); checked++; }
    if (net.kind[c + 1] === 1) { for (const b of [7, 11]) assert.equal(part[b], 0); checked++; }
    if (net.kind[c - cells] === 1) { for (const b of [1, 2]) assert.equal(part[b], 0); checked++; }
    if (net.kind[c + cells] === 1) { for (const b of [13, 14]) assert.equal(part[b], 0); checked++; }
  }
  assert.ok(checked > 200, `${checked}`);
  assert.ok(P(0, 1) > -30);
});
test('of the round only the slices on the screen are drawn, also across its seam', () => {
  const wedges = [3, 5, 7, 9].reduce((o, count) => [...o, { start: o.length ? o.at(-1).start + o.at(-1).count : 0, count }], []);
  assert.deepEqual(runOf(wedges, [1, 1, 1, 1]), [0, 24]);
  assert.deepEqual(runOf(wedges, [0, 0, 0, 0]), [0, 0]);
  assert.deepEqual(runOf(wedges, [0, 1, 1, 0]), [3, 12]);
  assert.deepEqual(runOf(wedges, [1, 0, 0, 1]), [15, 12], 'the last slice and the first: the index is there twice');
  assert.deepEqual(runOf(wedges, [1, 0, 1, 0]), [0, 15], 'or 2, 3 and 0, whichever leaves out the longer run');
});
