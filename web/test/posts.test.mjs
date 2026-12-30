// What stands upright along the streets: which lamp stands where, and the main square's masts, flags, clock and troughs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, FLAGS, HEAD, LAMP, MASTS, TROUGHS, lampAt, lampsBy, allLamps, streetAt, whitePole } from '../lamps.js';
import { FRONT, onSquare, BAN, WELL, RIM } from '../trg.js';
import { OBSTACLES } from '../square.js';
import { indexWays, CELL } from '../carpet.js';

const along = [FRONT[1], -FRONT[0]], on = ([x, z]) => [x * along[0] + z * along[1], x * FRONT[0] + z * FRONT[1]];

test('the square\'s masts stand in two rows, a globe and a flag in turn, on its paving and clear of the ban and the spring', () => {
  const all = [...MASTS.map(p => [...on(p), 0]), ...FLAGS.map(p => [...on(p), 1])], rows = [all.filter(p => p[1] < -15), all.filter(p => p[1] > 0)];
  assert.equal(rows[0].length + rows[1].length, all.length - 1, 'the one at the north-west corner stands by itself');
  for (const row of rows) {
    row.sort((p, q) => p[0] - q[0]);
    assert.ok(row.length >= 8 && Math.max(...row.map(p => p[1])) - Math.min(...row.map(p => p[1])) < 1.6, 'one line');
    for (let i = 1; i < row.length; i++) {
      const step = (row[i][0] - row[i - 1][0]) / 12.5, n = Math.round(step);
      assert.ok(n >= 1 && n <= 2 && Math.abs(step - n) < 0.15, `${(step * 12.5).toFixed(1)} m apart`);
      assert.equal(row[i][2] === row[i - 1][2], n === 2, 'a globe and a flag in turn');
    }
  }
  for (const [x, z] of [...MASTS, ...FLAGS]) assert.ok(onSquare(x, z, 7) && Math.hypot(x - BAN.x, z - BAN.z) > 5 && Math.hypot(x - WELL.x, z - WELL.z) > RIM);
  for (const [x, z] of TROUGHS) assert.ok([...MASTS, ...FLAGS].every(m => Math.hypot(m[0] - x, m[1] - z) > 4.73 + 0.84), 'a trough lies between two masts');
});

test('nobody walks through a mast or the clock', () => {
  for (const [x, z] of [...MASTS, ...FLAGS, [CLOCK.x, CLOCK.z]]) assert.ok(OBSTACLES.some(o => o.x === x && o.z === z && o.r > 0.8));
});

test('each part of the town has its own lamp', () => {
  const street = { cls: 'residential', w: 6, d: 4 }, main = { cls: 'primary', w: 14, d: 8 };
  assert.equal(lampAt(-269, -340, street).kind, LAMP.lantern, 'the Upper Town burns gas');
  assert.equal(lampAt(95, -260, street).kind, LAMP.lantern, 'and Kaptol');
  assert.equal(lampAt(0, 30, street).kind, LAMP.globe);
  assert.equal(lampAt(-200, 160, main).kind, LAMP.globe, 'Ilica');
  assert.equal(lampAt(...MASTS[2], street), null, 'the mast is there already');
  const far = lampAt(3000, 900, main), side = lampAt(3000, 900, street);
  assert.ok(far.kind === LAMP.arm && side.kind === LAMP.arm && far.size > side.size);
  assert.equal(lampAt(3000, 900, null).kind, LAMP.path);
  assert.equal(lampAt(3000, 900, { cls: 'footway', w: 2, d: 1 }).kind, LAMP.path);
  assert.equal(HEAD.length, Object.keys(LAMP).length);
  assert.ok(whitePole(0, 0) && !whitePole(600, 0));
});

test('the lamps counted a frame at a time are the lamps counted at once', () => {
  const pts = [], ways = [];
  for (let i = 0; i < 2500; i++) { ways.push({ cls: i % 3 ? 'residential' : 'footway', o: pts.length / 2, c: 2, w: 6 }); pts.push(0, i * 60, 200, i * 60); }
  const flat = new Float32Array(pts), work = lampsBy(new Float32Array(0), ways, flat);
  let steps = 0, r;
  do { r = work.next(); steps++; } while (!r.done);
  assert.ok(steps >= 3, `${steps}`);
  assert.deepEqual([...r.value], [...allLamps(new Float32Array(0), ways, flat)]);
  assert.equal(r.value.tall.length, r.value.length / 2);
});

test('the street next to a lamp: its class, how far, and whether the point is on it', () => {
  const pts = new Float32Array([0, 0, 100, 0]), ways = [{ cls: 'residential', o: 0, c: 2, w: 6 }], cells = indexWays(ways, pts);
  const beside = streetAt(ways, pts, cells, CELL, 50, 4), upon = streetAt(ways, pts, cells, CELL, 50, 1);
  assert.ok(beside.cls === 'residential' && Math.abs(beside.d - 4) < 1e-6 && !beside.on && beside.dz < 0);
  assert.ok(upon.on);
  assert.equal(streetAt(ways, pts, cells, CELL, 50, 150), null);
});
