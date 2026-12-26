// The passenger's eyes (web/passenger.js): in the car, by the window, and steady.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, ORDER, seatOf, axes, fovFor, makeHead, eyeOf } from '../passenger.js';
import { poseTram, SECTIONS, WIDTH } from '../tram-model.js';

const pose = poseTram(d => ({ x: d, z: 0 }), () => 0, 0), rest = { fwd: 0, left: 0, up: 0, yaw: 0, pitch: 0, roll: 0 };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('every place is on the list, and the sitting ones have a seat of their own that no other passenger takes', () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(PLACES).sort());
  assert.ok(seatOf('right') >= 0 && seatOf('left') >= 0 && seatOf('right') !== seatOf('left'));
  assert.equal(seatOf('front'), -1);
});

test('inside, the eye is inside: between the walls, over the floor, under the roof', () => {
  for (const name of ORDER.filter(n => !PLACES[n].out)) {
    const p = PLACES[name], { eye } = eyeOf(pose, name, p, rest), s = SECTIONS[p.s];
    assert.ok(Math.abs(eye[0] - s.at) < s.length / 2, name);
    assert.ok(Math.abs(eye[2]) < WIDTH / 2 - 0.2, name);
    assert.ok(eye[1] > 1.3 && eye[1] < 2.3, name);
  }
});

test('the right window looks right, the left one left, and the front ahead', () => {
  // Along +x with y up the car's right hand is +z.
  assert.ok(eyeOf(pose, 'right', PLACES.right, rest).dir[2] > 0.6);
  assert.ok(eyeOf(pose, 'left', PLACES.left, rest).dir[2] < -0.6);
  assert.ok(eyeOf(pose, 'front', PLACES.front, rest).dir[0] > 0.99);
});

test('the axes are square and the sight line is a unit, whatever the head does', () => {
  const { f, l, u } = axes({ fx: 0.6, fy: 0.05, fz: 0.79 });
  assert.ok(Math.abs(dot(f, l)) < 1e-9 && Math.abs(dot(l, u)) < 1e-9);
  const { dir, up } = eyeOf(pose, 'right', { yaw: 2, pitch: 1.6 }, { ...rest, roll: 0.01 });
  assert.ok(Math.abs(Math.hypot(...dir) - 1) < 1e-9 && Math.hypot(...up) > 0.99);
});

test('a phone held upright sees the street nearly as wide as a screen does, and never through a fisheye', () => {
  assert.equal(fovFor(62, 1.78), 62);
  assert.ok(fovFor(62, 0.46) > 80 && fovFor(62, 0.46) <= 88);
});

test('the head sways by centimetres at most, and not at all when motion is to be reduced', () => {
  const head = makeHead(), still = makeHead();
  let most = 0;
  for (let i = 0; i < 1200; i++) {
    const t = i / 60, v = t < 8 ? t * 1.1 : Math.max(0, 8.8 - (t - 8) * 1.2), step = { dt: 1 / 60, now: t * 1000, speed: v, forward: [1, 0, Math.sin(t / 5) * 0.1], along: t * 6 };
    const h = head.step(step);
    most = Math.max(most, Math.hypot(h.fwd, h.left, h.up));
    assert.ok(Object.values(h).every(Number.isFinite));
    assert.deepEqual(still.step({ ...step, still: true }), rest);
  }
  assert.ok(most > 0.002 && most < 0.08, `${most} m`);
});
