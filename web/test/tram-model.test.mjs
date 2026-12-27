// The TMK 2200's joints on a track (web/tram-model.js): five sections hung from three bogies, 32 m in all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, BOGIES, JOINTS, LENGTH, WIDTH, HEIGHT, poseTram, writeFrame, hitTram } from '../tram-model.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} != ${b}`);
const straight = d => ({ x: d, z: 0 }), flat = () => 0;
const bend = r => d => ({ x: r * Math.sin(d / r), z: r - r * Math.cos(d / r) });

test('five sections, joined at four bellows, make the measured 32 m', () => {
  assert.equal(SECTIONS.length, 5);
  assert.equal(JOINTS.length, 4);
  assert.equal(BOGIES.length, 3);
  near(SECTIONS[0].at + SECTIONS[0].length / 2, LENGTH / 2, 0.011);
  near(SECTIONS[4].at - SECTIONS[4].length / 2, -LENGTH / 2, 0.011);
  assert.deepEqual([LENGTH, WIDTH, HEIGHT], [32, 2.3, 3.4]);      // trams.json's length_m, width_m and height_m
  JOINTS.forEach((j, i) => {                                       // each lies in the gap between two sections
    assert.ok(j < SECTIONS[i].at - SECTIONS[i].length / 2 + 0.3 && j > SECTIONS[i + 1].at + SECTIONS[i + 1].length / 2 - 0.3, `joint ${i}`);
  });
});

test('on a straight every piece stands where it was measured, level and facing forward', () => {
  const { sections, bogies, bellows } = poseTram(straight, flat, 100);
  sections.forEach((s, i) => { near(s.x, 100 + SECTIONS[i].at, 0.02); near(s.z, 0); near(s.y, 0); near(s.fx, 1); });
  bogies.forEach((b, i) => near(b.x, 100 + BOGIES[i]));
  bellows.forEach((b, i) => near(b.x, 100 + JOINTS[i]));
});

test('in a 20 m bend the bogies keep to the rails, the ends swing out and the middle cuts in; no joint opens', () => {
  const r = 20, { sections, bogies, bellows } = poseTram(bend(r), flat, 0), from = f => Math.hypot(f.x, f.z - r);
  for (const b of bogies) near(from(b), r, 1e-6);
  const nose = { x: sections[0].x + sections[0].fx * 3.4, z: sections[0].z + sections[0].fz * 3.4 };
  assert.ok(from(nose) > r + 0.05, 'the cab hangs out over the kerb');
  assert.ok(from(sections[1]) < r - 0.1, 'the second section cuts the corner');
  // the ends of two neighbours meet at their joint
  const end = (f, m) => [f.x + f.fx * m, f.z + f.fz * m];
  bellows.forEach((b, i) => {
    for (const [f, at] of [[sections[i], SECTIONS[i].at], [sections[i + 1], SECTIONS[i + 1].at]]) {
      const [x, z] = end(f, JOINTS[i] - at);
      assert.ok(Math.hypot(x - b.x, z - b.z) < 0.35, `joint ${i} is ${Math.hypot(x - b.x, z - b.z).toFixed(2)} m open`);
    }
  });
});

test('on a hill the tram climbs with the street', () => {
  const { sections } = poseTram(straight, x => x * 0.05, 50);
  assert.ok(sections[0].y > sections[4].y + 1.2);
  for (const s of sections) near(s.fy / s.fx, 0.05, 1e-3);
});

test('a frame as a matrix keeps the piece upright: forward, up and right are square to each other', () => {
  const m = new Float64Array(16), { sections } = poseTram(bend(25), (x, z) => 0.04 * x - 0.02 * z, 5);
  for (const f of sections) {
    writeFrame(m, 0, f);
    const [a, b, c] = [0, 4, 8].map(o => [m[o], m[o + 1], m[o + 2]]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    for (const v of [a, b, c]) near(dot(v, v), 1, 1e-9);
    for (const [p, q] of [[a, b], [b, c], [a, c]]) near(dot(p, q), 0, 1e-9);
    assert.ok(b[1] > 0.99, 'the roof is up');
  }
});

test('a pointer hits the body and nothing beside it', () => {
  const { sections } = poseTram(straight, flat, 0);
  near(hitTram(sections, [0, 1.7, 20], [0, 0, -1]), 20 - WIDTH / 2, 0.01);
  assert.equal(hitTram(sections, [0, 5, 20], [0, 0, -1]), Infinity);
  assert.equal(hitTram(sections, [18, 1.7, 20], [0, 0, -1]), Infinity);
});
