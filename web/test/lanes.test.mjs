// web/lanes.js: a quick no for what lies far from every lane; and the box that spares nearestStreetDirection() a walk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roughly } from '../lanes.js';
import { onYard, YARDS } from '../sljeme.js';
import { underLift } from '../skilifts.js';
import { nearestStreetDirection } from '../monument-forms.js';

let seed = 5;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const off = ([a, b, c, d], x, z) => { const l2 = (c - a) ** 2 + (d - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l2)); return Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t); };

test('nothing on a lane is ever said to lie off it, and hardly anything far off is said to lie on one', () => {
  const lanes = Array.from({ length: 9 }, () => [random() * 4000, random() * -4000, random() * 4000, random() * -4000, 5 + random() * 20]), maybe = roughly(lanes);
  let wrong = 0;
  for (let k = 0; k < 40000; k++) {
    const x = random() * 6000 - 1000, z = random() * -6000 + 1000, near = Math.min(...lanes.map(l => off(l, x, z) - l[4]));
    if (near < 0) assert.ok(maybe(x, z), `${x}, ${z}`);
    if (near > 95 && maybe(x, z)) wrong++;
  }
  assert.equal(wrong, 0);
  assert.equal(roughly([])(0, 0), false);
});
test('under the cable car and the ski lifts it agrees with the closer look', () => {
  const cable = JSON.parse(readFileSync(new URL('../data/ropeway.json', import.meta.url), 'utf8')), under = underLift(cable.lifts);
  const maybe = roughly([...YARDS, ...cable.lifts.map(l => { const a = l.line[0], b = l.line.at(-1); return [a[0], a[1], b[0], b[1], 13 + 0.02 * Math.hypot(b[0] - a[0], b[1] - a[1])]; })]);
  let hits = 0;
  for (let x = -3600; x < 700; x += 7) for (let z = -10400; z < -5200; z += 7) if (onYard(x, z) || under(x, z)) { hits++; assert.ok(maybe(x, z), `${x}, ${z}`); }
  assert.ok(hits > 200, `${hits}`);
});
test('the nearest street is the same with the boxes as without them', () => {
  const points = new Float32Array(6000), ways = [];
  for (let o = 0; o < 3000; o += 6) { let x = random() * 3000, z = random() * 3000; ways.push({ o, c: 6 }); for (let k = 0; k < 6; k++) { points[(o + k) * 2] = x += random() * 80 - 40; points[(o + k) * 2 + 1] = z += random() * 80 - 40; } }
  for (let n = 0; n < 300; n++) {
    const x = random() * 3400 - 200, z = random() * 3400 - 200; let best = Infinity;
    for (const { o, c } of ways) for (let j = o; j < o + c - 1; j++) best = Math.min(best, off([points[j * 2], points[j * 2 + 1], points[j * 2 + 2], points[j * 2 + 3]], x, z));
    assert.ok(Math.abs(nearestStreetDirection(x, z, ways, points).distance - best) < 1e-6);
  }
});
