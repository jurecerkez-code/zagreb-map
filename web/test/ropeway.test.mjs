// The cable car to Sljeme (web/ropeway.js, web/lifts.js, web/sljeme.js) and its file (pipeline/s34_ropeway.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { courseOf, makeRopeway, GAUGE } from '../ropeway.js';
import { cabinPlace, carPlace, cabinLift, LIFT_ORDER, PACES } from '../lifts.js';
import { LOWER, ANGLE, BRESTOVAC, SUMMIT, TOWER, waiting, onYard, brestovacMesh, summitMesh } from '../sljeme.js';
import { KIND } from '../venues.js';

const data = JSON.parse(readFileSync(new URL('../data/ropeway.json', import.meta.url))), course = courseOf(data);

test('the file: five kilometres up from Gračansko Dolje to Sljeme, eighty-four cabins of ten seats, since 2022', () => {
  assert.equal(data.cabins, 84); assert.equal(data.seats, 10); assert.equal(data.since, 2022); assert.equal(data.speed, 6);
  assert.ok(Math.abs(data.length - 5017) < 25, `${data.length}`);
  assert.deepEqual(data.stations.filter(s => s.name).map(s => s.name), ['Gračansko Dolje', 'Brestovac', 'Sljeme']);
  const [low, high] = [data.stations[0].floor, data.stations.at(-1).floor];
  assert.ok(Math.abs(high - low - 754) < 20, `${high - low} m of height`);
  const at = data.supports.map(q => q[0]);
  assert.ok(at.every((s, i) => !i || s > at[i - 1]), 'in their order along the line');
  assert.ok(data.supports.every(q => q[2] >= 0 && q[2] < 44), 'no tower higher than the highest one, 43.5 m');
});
test('up and down hang the ropes, six metres apart, and a cabin goes round without a jump', () => {
  const a = course.at(1000, {}), b = course.at(course.round - (course.round - 2 * course.length) / 2 - 1000, {});
  assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - GAUGE) < 0.05); assert.equal(a.way, 1); assert.equal(b.way, -1);
  let was = course.at(0, {});
  for (let u = 1; u <= course.round + 1; u++) { const p = course.at(u, {}); assert.ok(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < 1.6, `${u}`); assert.ok(Math.abs(Math.hypot(p.fx, p.fz) - 1) < 1e-3); was = p; }
});
test('the ride up takes a bit over sixteen minutes, at a walk through the stations and at six metres a second between them', () => {
  const s = course.seconds(course.length) - course.seconds(0);
  assert.ok(s > 15 * 60 && s < 18.5 * 60, `${s / 60} min`);
  assert.ok(Math.abs(course.speed(2000) - 6) < 0.01 && course.speed(course.length - 3) < 1);
  const { station, sec } = course.next(course.u(course.seconds(300)));
  assert.equal(station.name, 'Brestovac'); assert.ok(sec > 8 * 60 && sec < 14 * 60);
});
test('seats look at the city downhill and at the peak uphill, whichever way the cabin goes', () => {
  assert.deepEqual(LIFT_ORDER, ['city', 'side', 'peak', 'outside']);
  const ahead = p => Math.cos(p.yaw) > 0;
  assert.equal(ahead(cabinPlace('city', 1)), false); assert.equal(ahead(cabinPlace('city', -1)), true);
  assert.equal(ahead(cabinPlace('peak', 1)), true); assert.equal(ahead(cabinPlace('peak', -1)), false);
  for (const n of LIFT_ORDER) for (const p of [cabinPlace(n, 1), carPlace(n, 0.9)]) assert.ok([p.x, p.y, p.h, p.yaw, p.pitch, p.fov].every(Number.isFinite), n);
});
test('a passenger gets on below, may hurry the ropeway, reads how high it is, and has arrived on the way back down', () => {
  let s = 100, way = 1, hurried = 0;
  const ropeway = { course, clock: 0, boards: top => (top ? 40 : 3), hurry: t => { hurried += t; }, pose: () => ({ sections: [{ x: 0, y: 200, z: 0, fx: 1, fy: 0, fz: 0 }], s, way }) };
  const T = (k, v) => `${k}${v ? JSON.stringify(v) : ''}`, l = cabinLift(ropeway, data, { T });
  assert.equal(l.k, 3); assert.equal(l.goal, 'Sljeme'); assert.equal(l.pace, 1);
  l.step(1); assert.equal(hurried, 0); assert.equal(l.arrived(), false);
  assert.match(l.panel().note, /306/);                            // 200 on the map is 306 over the sea
  assert.equal(l.faster(), PACES[1]); l.step(1); assert.equal(hurried, PACES[1] - 1); assert.equal(l.faster(), 1);
  way = -1; l.step(1); assert.equal(l.arrived(), true);
  assert.equal(cabinLift(ropeway, data, { top: true, T }).goal, 'Gračansko Dolje');
});
test('the stations stand where the line runs through them, their floors where the cabins\' are', () => {
  for (const [at, from, to] of [[LOWER, 0, 22], [ANGLE, 143, 190], [BRESTOVAC, 4159, 4215], [SUMMIT, 4980, 4998]]) {
    const k = data.stations.find(s => s.from === from && s.to === to), p = course.at((from + to) / 2, {});
    assert.ok(k, `${from}`); assert.equal(at.floor, k.floor);
    assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < 45, `${from}`);
    assert.ok(Math.abs(p.y - data.hang - at.floor) < 0.5, `${from}: ${p.y - data.hang} over ${at.floor}`);
    assert.ok(onYard(p.x, p.z), `no tree in the hall at ${from}`);
  }
  assert.equal(onYard(TOWER.x + 60, TOWER.z), false);
});
test('no wall of a station stands in the cabins\' way', () => {
  const quads = [], m = { pos: [], idx: [], quad: (a, b, c, d) => quads.push([a, b, c, d]), box() {}, sheet() {}, vertex: () => 0, tri() {} };
  for (const [at, mesh, from, to] of [[BRESTOVAC, brestovacMesh, 4150, 4225], [SUMMIT, summitMesh, 4970, course.length + 12]]) {
    quads.length = 0; mesh(m, KIND);
    const y = at.floor - at.ground, walls = quads.filter(q => Math.min(...q.map(p => p[1])) < y + 1.6 && Math.max(...q.map(p => p[1])) > y + 0.8);
    assert.ok(walls.length > 8);
    for (let u = from; u < to; u += 1) for (const p of [course.at(u, {}), course.at(2 * course.length + (course.round - 2 * course.length) / 2 - u, {})]) for (const q of walls) {
      const x = p.x - at.x, z = p.z - at.z, [a, b] = [q[0], q[1]], dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
      const d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
      assert.ok(d > 1.3, `${d.toFixed(2)} m at ${p.s.toFixed(0)} m along the line`);
    }
  }
});
test('who waits stands on a floor beside the cabins, never in their way, and looks at them', () => {
  const people = waiting();
  assert.ok(people.length > 15);
  for (const g of people) {
    assert.equal(g.since, 2022); assert.ok(g.up > 0 && ['stand', 'phone', 'pockets'].includes(g.clip));
    let near = 99, to = null;
    for (let u = 0; u < course.round; u += 0.5) { const p = course.at(u, {}), d = Math.hypot(p.x - g.x, p.z - g.z); if (d < near) { near = d; to = p; } }
    assert.ok(near > 1.45 && near < 7, `${near.toFixed(2)} m from the cabins' way at ${g.x.toFixed(0)},${g.z.toFixed(0)}`);
    assert.ok(Math.cos(g.heading) * (to.x - g.x) + Math.sin(g.heading) * (to.z - g.z) > 0, 'its back to the cabins');
  }
});

// Thirty-three heads of a thousand triangles each, drawn from the main square eight kilometres away, were wheels smaller than a
// pixel: from there a tower is its shaft.
test('the heads and the feet of the towers are drawn only where they can be made out', () => {
  const r = makeRopeway({ THREE, uniforms: { uYear: { value: 2026 }, uRelief: { value: 1 } }, data, surfaceAt: () => 100 });
  const part = name => r.group.children.find(o => o.name === `ropeway-${name}`), camera = new THREE.PerspectiveCamera(45, 1, 1, 60000);
  const seen = ([x, y, z]) => { camera.position.set(x, y, z); r.step(0, camera, 720); return ['towers', 'heads', 'feet'].map(n => part(n).visible); };
  assert.deepEqual(seen([0, 700, 700]), [true, false, false], 'over the main square');
  const [x, y, z] = course.on(2500);
  assert.deepEqual(seen([x + 300, y + 100, z]), [true, true, true], 'beside the line');
});
