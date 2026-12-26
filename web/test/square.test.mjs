// The people on the main square: nobody stands in the ban or in the spring, and everybody finds the way round them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OBSTACLES, aim, clear, crowdOf, knot, somewhere } from '../square.js';
import { BAN, FRONT, onSquare } from '../trg.js';

const dice = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('places are on the square and clear of the ban and the spring', () => {
  const rnd = dice(7);
  for (let i = 0; i < 400; i++) { const p = somewhere(rnd); assert.ok(p && onSquare(p.x, p.z) && clear(p.x, p.z)); }
});

test('a walk across goes round what stands in the way and arrives', () => {
  const rnd = dice(11), d = {};
  for (let i = 0; i < 200; i++) {
    const p = somewhere(rnd), g = somewhere(rnd);
    let steps = 0;
    const straight = Math.hypot(g.x - p.x, g.z - p.z);
    while (Math.hypot(g.x - p.x, g.z - p.z) > 0.5 && steps++ < 3000) {
      aim(p.x, p.z, g, d);
      assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-6);
      p.x += d.x * 0.1; p.z += d.z * 0.1;
      for (const o of OBSTACLES) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) > o.r - 0.15, `walk ${i} enters an obstacle`);
    }
    assert.ok(steps * 0.1 < straight * 1.6 + 6, `walk ${i}: ${(steps * 0.1).toFixed(0)} m for ${straight.toFixed(0)}`);
  }
});

test('those who wait under the tail stand behind the horse; the rest talk to one another', () => {
  const rnd = dice(23);
  for (let i = 0; i < 60; i++) {
    for (const p of knot(rnd, true)) assert.ok((p.x - BAN.x) * FRONT[0] + (p.z - BAN.z) * FRONT[1] < -4, 'in front of him');
    const ring = knot(rnd, false), cx = ring.reduce((n, p) => n + p.x, 0) / ring.length, cz = ring.reduce((n, p) => n + p.z, 0) / ring.length;
    assert.ok(ring.length >= 2);
    for (const p of ring) assert.ok(Math.cos(p.heading) * (cx - p.x) + Math.sin(p.heading) * (cz - p.z) > 0, 'looks away');
  }
});

test('the square empties at night and thins out on a small machine', () => {
  const day = crowdOf(1), night = crowdOf(0.07), phone = crowdOf(1, 0.45);
  assert.ok(day.roam + day.talk + day.tail > 90 && night.roam < 6 && phone.roam < day.roam / 2 && night.tail >= 0);
});
