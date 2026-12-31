// The lifts of Sljeme's pistes (web/skilifts.js): the rope clears the hill, and nothing grows under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { roped, underLift, makeSkiLifts, KINDS } from '../skilifts.js';

const { lifts } = JSON.parse(readFileSync(new URL('../data/ropeway.json', import.meta.url)));
const hill = (x, z) => 700 + 0.32 * (z + 10300) + 4 * Math.sin(x / 40);

test('the three lifts are there: the chairlift on its line of eight hundred metres, and the two drag lifts', () => {
  assert.deepEqual(lifts.map(l => l.kind), ['chair_lift', 't-bar', 't-bar']);
  const w = roped(lifts[0], hill);
  assert.ok(Math.hypot(w.length, 230) > 780 && Math.hypot(w.length, 230) < 830);         // 814 m are published
});
test('the rope clears the ground from end to end and comes down to its wheels', () => {
  for (const l of lifts) {
    const w = roped(l, hill), kind = KINDS[l.kind];
    for (let s = 40; s < w.length - 40; s += 3) { const [x, y, z] = w.at(s); assert.ok(y - hill(x, z) > kind.clear - 1 && y - hill(x, z) < 26, `${l.name} ${s}: ${y - hill(x, z)}`); }
    for (const s of [0, w.length]) { const [x, y, z] = w.at(s); assert.ok(Math.abs(y - hill(x, z) - 0.55 * kind.high) < 0.01); }
    assert.ok(w.posts.length >= 5);
  }
});
test('they run while it snows and stand still else; the chairlift stands from its year on', () => {
  const uniforms = { uRelief: { value: 1 }, uYear: { value: 2026 }, uReal: { value: 1 }, uNight: { value: 0 } };
  const s = makeSkiLifts({ THREE: { ...THREE }, uniforms, lifts, surfaceAt: hill }), camera = { position: new THREE.Vector3(-2400, 1000, -9900), fov: 40 };
  const seat = () => [...s.group.children.find(m => m.name === 'skilifts-chair_lift').instanceMatrix.array.slice(12, 15)];
  s.step(0, camera, 700, false);
  const at = seat(), chairs = s.group.children.find(m => m.name === 'skilifts-chair_lift').count;
  assert.ok(chairs > 80 && chairs < 110);
  s.step(5, camera, 700, false);
  assert.deepEqual(seat(), at);
  s.step(6, camera, 700, true); s.step(6.5, camera, 700, true);
  const [x, , z] = seat();
  assert.ok(Math.abs(Math.hypot(x - at[0], z - at[2]) - 1.15) < 0.05);
  uniforms.uYear.value = 2010; s.step(7, camera, 700, false);
  assert.equal(s.ways.length, 2);
  camera.position.set(0, 100, 0); s.step(8, camera, 700, true);
  assert.equal(s.group.visible, false);
});
test('no tree stands under the ropes', () => {
  const under = underLift(lifts), [a, b] = [lifts[0].line[0], lifts[0].line.at(-1)];
  assert.ok(under((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) && under(...a) && under(...b));
  assert.ok(!under((a[0] + b[0]) / 2 + 20, (a[1] + b[1]) / 2 + 20 - 40) && !under(0, 0));
});
