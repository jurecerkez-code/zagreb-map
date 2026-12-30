import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.core.js';
import { makeHand, wheelFactor, share, NOTCH } from '../hand.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
function map({ d = 1000 } = {}) {
  let t = 0;
  const camera = { position: new THREE.Vector3(0, d * 0.6, d * 0.8) };
  const controls = { target: new THREE.Vector3(), minDistance: 60, maxDistance: 30000, dampingFactor: 0.05, _panOffset: new THREE.Vector3() };
  let place = { x: 300, z: -200 };
  const hand = makeHand({ controls, camera, under: () => place, now: () => t });
  const update = () => { controls.target.addScaledVector(controls._panOffset, controls.dampingFactor); camera.position.addScaledVector(controls._panOffset, controls.dampingFactor); controls._panOffset.multiplyScalar(1 - controls.dampingFactor); };
  const beat = (n = 1, dt = 1000 / 60) => { for (let i = 0; i < n; i++) { t += dt; hand.step(dt); update(); } };
  return { hand, camera, controls, beat, at: p => { place = p; }, drag: (x, z) => { controls._panOffset.x += x; controls._panOffset.z += z; update(); }, d: () => camera.position.distanceTo(controls.target) };
}

test('a drag is followed one to one, and a mouse that lets go leaves the city standing', () => {
  const m = map();
  m.hand.down({ pointerType: 'mouse' });
  for (let i = 1; i <= 20; i++) { m.drag(10, 0); assert.ok(Math.abs(m.controls.target.x - 10 * i) < 1e-9, 'no frame behind the hand'); m.beat(); }
  m.hand.up({ type: 'pointerup' });
  m.beat(120);
  assert.equal(m.controls.target.x, 200);
});

test('a finger throws the city a little, and it stands within half a second', () => {
  const m = map();
  m.hand.down({ pointerType: 'touch' });
  for (let i = 0; i < 12; i++) { m.drag(10, 0); m.beat(); }
  m.hand.up({ type: 'pointerup' });
  const from = m.controls.target.x;
  m.beat(30);
  const at = m.controls.target.x;
  assert.ok(at - from > 20 && at - from < 90, `${at - from} m`);
  m.beat(60);
  assert.ok(m.controls.target.x - at < 1, 'and no more');
  const rest = map();
  rest.hand.down({ pointerType: 'touch' });
  for (let i = 0; i < 6; i++) { rest.drag(10, 0); rest.beat(); }
  rest.beat(12);
  rest.hand.up({ type: 'pointerup' });
  rest.beat(30);
  assert.equal(rest.controls.target.x, 60, 'a finger that rested first throws nothing');
});

test('a notch of the wheel is there within a fifth of a second, and the place under the pointer stays under it', () => {
  const m = map(), side = () => { const c = m.camera.position, t = m.controls.target; return [(300 - t.x) / m.d(), (-200 - t.z) / m.d(), (c.x - t.x) / m.d(), (c.z - t.z) / m.d()]; };
  const was = side();
  m.controls._handleMouseWheel({ deltaY: -100, clientX: 1, clientY: 1 });
  m.beat(12);
  assert.ok(Math.abs(m.d() - 1000 / NOTCH) < 12, `${m.d()}`);
  m.beat(20);
  assert.ok(Math.abs(m.d() - 1000 / NOTCH) < 1e-6);
  side().forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 1e-9));
  const held = m.d();
  m.beat(60);
  assert.equal(m.d(), held, 'and stands');
});

test('from the whole city to a street in a dozen notches, never past the limits', () => {
  const m = map({ d: 1000 });
  m.at({ x: 0, z: 0 });
  for (let i = 0; i < 14; i++) { m.controls._handleMouseWheel({ deltaY: -100 }); m.beat(3); }
  m.beat(30);
  assert.ok(Math.abs(m.d() - 60) < 0.01);
  for (let i = 0; i < 40; i++) m.controls._handleMouseWheel({ deltaY: 100 });
  m.beat(60);
  assert.ok(Math.abs(m.d() - 30000) < 5);
  m.at({ x: 9e6, z: 0 });
  m.controls._handleMouseWheel({ deltaY: -100 });
  m.beat(40);
  assert.ok(m.controls.target.x < 9e4, 'the horizon is not a place to fly to');
});

test('a trackpad and a wheel ask for the same thing in other steps', () => {
  assert.ok(Math.abs(wheelFactor(4) ** 25 - wheelFactor(100)) < 1e-9);
  assert.equal(wheelFactor(1e9), wheelFactor(600));
  assert.ok(Math.abs((1 - share(8, 45)) ** 2 - (1 - share(16, 45))) < 1e-9, 'as fast on every screen');
});

test('the app hands the map to the hand', () => {
  assert.match(app, /const hand = makeHand\(/);
  assert.match(app, /hand\.step\(dt \* 1000\);\s*controls\.update\(\)/);
  assert.doesNotMatch(app, /controls\.dampingFactor =/);
});
