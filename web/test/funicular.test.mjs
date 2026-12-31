// The funicular (web/funicular.js): its ramp, its run and its two cars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { run, rampOf, makeFunicular, TRIP, EVERY } from '../funicular.js';

const data = JSON.parse(readFileSync(new URL('../data/funicular.json', import.meta.url)));
const hill = (x, z) => 20 + Math.max(0, Math.min(1, (-97 - z) / 59)) * 30.5;      // Tomićeva below, the promenade above
const eye = { position: new THREE.Vector3(-318, 60, -127) };
const made = () => { const f = makeFunicular({ THREE, uniforms: { uYear: { value: 2026 }, uRelief: { value: 1 } }, data, surfaceAt: hill }); f.step(EVERY * 100 + 5, eye); return f; };

test('a car gets going, runs and slows down, and is there after sixty-four seconds', () => {
  assert.equal(TRIP, 64);
  assert.equal(run(-1), 0); assert.equal(run(0), 0); assert.equal(run(TRIP), 1); assert.equal(run(99), 1);
  assert.ok(Math.abs(run(TRIP / 2) - 0.5) < 1e-9);
  let was = 0, pace = [];
  for (let t = 0.5; t <= TRIP; t += 0.5) { const s = run(t); assert.ok(s > was); pace.push(s - was); was = s; }
  assert.ok(pace[0] < pace[40] / 5 && pace.at(-1) < pace[40] / 5, 'soft at both ends');
  assert.ok(Math.max(...pace.map((p, i) => Math.abs(p - (pace[i - 1] ?? 0)))) < pace[40] * 0.12, 'without a jolt');
});
test('the two tracks climb side by side in one straight ramp, about half as steep as they are long', () => {
  const r = rampOf(data.tracks, hill);
  assert.ok(r.length > 50 && r.length < 70, `${r.length}`);
  assert.ok(r.grade > 0.4 && r.grade < 0.65, `${r.grade}`);
  for (let s = 0; s <= r.length; s += 5) { const [a, b] = [r.at(0, s), r.at(1, s)], d = Math.hypot(a.x - b.x, a.z - b.z); assert.ok(d > 2.1 && d < 4.5, `${d}`); assert.equal(a.y, b.y); }
});
test('as one car comes the other goes, and who gets on leaves at once from either end', () => {
  const f = made(), at = k => f.pose(k).sections[0].y;
  const low = at(0) < at(1) ? 0 : 1, sum = at(0) + at(1);
  assert.ok(Math.abs(at(0) - at(1)) > 20);
  const up = f.call(false);
  assert.equal(up.car, low); assert.equal(up.way, 1); assert.equal(f.over(up), false);
  for (const t of [10, 30, 50]) { f.step(EVERY * 100 + 9 + t, eye); assert.ok(Math.abs(at(0) + at(1) - sum) < 0.05, 'one rope'); assert.ok(f.pose(low).speed > 0.5 && f.pose(low).speed < 1.6); }
  f.step(EVERY * 100 + 9 + TRIP + 0.1, eye);
  assert.equal(f.over(up), true);
  assert.ok(at(low) > at(1 - low));
  assert.equal(f.call(true).car, low, 'down again goes the car that stands at the top');
});
test('it is not drawn before 1890, nor from far away', () => {
  const uniforms = { uYear: { value: 1889 }, uRelief: { value: 1 } }, f = makeFunicular({ THREE, uniforms, data, surfaceAt: hill });
  f.step(0, eye); assert.equal(f.group.visible, false);
  uniforms.uYear.value = 1890; f.step(1, eye); assert.equal(f.group.visible, true);
  for (const m of f.group.children) assert.ok(m.geometry.getAttribute('position').array.every(Number.isFinite), m.name);
  f.step(2, { position: new THREE.Vector3(5000, 60, 5000) }); assert.equal(f.group.visible, false);
});
