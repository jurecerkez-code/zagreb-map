import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import * as THREE from '../vendor/three.module.js';
import { readRows, courtsOn, furnishings, groundsAt, gridOf, layersOf, partMesh, PARTS, makeSport, PLAIN, FOOTBALL, BASKETBALL, HANDBALL, TENNIS, VOLLEYBALL, TRACK } from '../sport.js';

const file = readFileSync(new URL('../models/sport.json.gz', import.meta.url)), rows = readRows(JSON.parse(gunzipSync(file)));
const near = (x, z, r, kind) => rows.filter(p => p.kind === kind && Math.hypot(p.x - x, p.z - z) < r);

test('the grounds the city plays on are there, as large as they are', () => {
  const [pitch] = near(3173, -601, 8, FOOTBALL);
  assert.ok(pitch, 'the pitch of Maksimir');
  assert.ok(Math.abs(pitch.l - 105) < 1.5 && Math.abs(pitch.w - 68) < 1.5, `${pitch.l} x ${pitch.w}`);
  assert.ok(near(3330, -420, 260, FOOTBALL).length >= 4, 'and Dinamo\'s training grounds beside it');
  assert.ok(rows.length > 1000);
  for (const p of rows) {
    assert.ok(p.kind >= PLAIN && p.kind <= TRACK && p.l >= p.w - 0.11 && p.w > 4 && p.l < 260, JSON.stringify(p));
    if (p.kind === TRACK) assert.ok(p.lanes > 0 && p.lanes < 16);
  }
});
test('tennis courts lie side by side, each some 36 by 17 metres', () => {
  assert.deepEqual(courtsOn(36, 17), { n: 1, turned: false });
  assert.deepEqual(courtsOn(36, 34), { n: 2, turned: false });
  assert.deepEqual(courtsOn(70, 36), { n: 4, turned: true });
  const nets = furnishings({ kind: TENNIS, x: 0, z: 0, c: 1, s: 0, l: 70, w: 36 });
  assert.deepEqual(nets.map(n => n[1]), [-26.25, -8.75, 8.75, 26.25]);
});
test('goals and baskets face each other over their field', () => {
  const at = { x: 100, z: 50, c: Math.cos(0.4), s: Math.sin(0.4), l: 105, w: 68, lanes: 0 };
  const [a, b] = furnishings({ ...at, kind: FOOTBALL });
  assert.ok(Math.abs(Math.hypot(a[1] - b[1], a[2] - b[2]) - 104.3) < 1e-9);
  for (const [, x, z, fx, fz, wide] of [a, b]) { assert.ok((100 - x) * fx + (50 - z) * fz > 50, 'into the field'); assert.equal(wide, 7.32); }
  assert.equal(furnishings({ ...at, kind: HANDBALL, l: 42, w: 22 })[0][5], 3);
  assert.equal(furnishings({ ...at, kind: BASKETBALL, l: 15, w: 14 }).length, 1, 'half a court, one basket');
  assert.equal(furnishings({ ...at, kind: VOLLEYBALL, l: 18, w: 9 })[0][0], 'net');
  assert.equal(furnishings({ ...at, kind: TRACK }).length, 0);
});
test('no tree on a pitch, and trees beside it', () => {
  const on = groundsAt(rows);
  assert.ok(on(3173, -601) && on(3150, -640));
  assert.ok(!on(3060, -600), 'west of the stand');
  const lone = groundsAt([{ x: 0, z: 0, c: 0, s: 1, l: 100, w: 20 }]);
  assert.ok(lone(0, 49) && !lone(49, 0), 'turned with the ground');
});
test('one mesh of all grounds, faces up, no point more than 14 metres from the next', () => {
  const g = gridOf(rows.slice(0, 40));
  for (let i = 0; i < g.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => 3 * g.idx[i + k]), up = (g.pos[b + 2] - g.pos[a + 2]) * (g.pos[c] - g.pos[a]) - (g.pos[b] - g.pos[a]) * (g.pos[c + 2] - g.pos[a + 2]);
    assert.ok(up > 0);
    assert.ok(Math.hypot(g.pos[b] - g.pos[a], g.pos[b + 2] - g.pos[a + 2]) <= 20);
  }
  for (const part of Object.values(PARTS)) { const m = partMesh(part); assert.ok(m.idx.every(i => i < m.pos.length / 3) && m.aux.length / 4 === m.pos.length / 3); }
});
test('they lie on the ground, and only what is near stands', async () => {
  const was = globalThis.fetch;
  globalThis.fetch = async () => new Response(file);
  try {
    const uniforms = { uReal: { value: 1 }, uRelief: { value: 1 } };
    let height = 5;
    const s = await makeSport({ THREE, uniforms, surfaceAt: () => height }), camera = { position: new THREE.Vector3(3173, 60, -500) };
    s.step(camera);
    const y = () => s.group.children[0].geometry.attributes.position.getY(100), goals = s.group.getObjectByName('goal');
    assert.equal(y(), 5);
    assert.ok(goals.visible && goals.geometry.instanceCount > 3 && goals.geometry.instanceCount < 100);
    height = 9; s.step(camera);
    assert.equal(y(), 9, 'the ground rose');
    camera.position.set(3173, 5000, -500); s.step(camera);
    assert.equal(goals.visible, false);
    uniforms.uReal.value = 0; s.step(camera);
    assert.equal(s.group.visible, false);
  } finally { globalThis.fetch = was; }
});

test('a court marked out on a larger ground lies over it, and no bare ground lies under a pitch', () => {
  const at = (x, l, w, kind = 1) => ({ kind, x, z: 0, c: 1, s: 0, l, w, rgb: [0, 0, 0], lanes: 0 });
  assert.deepEqual([...layersOf([at(5, 28, 15, 2), at(0, 100, 60), at(6, 9, 9, 5), at(200, 100, 60)])], [1, 0, 2, 0]);
  const layers = layersOf(rows);
  assert.ok(layers.some(n => n > 0));
  for (const p of rows.filter(p => p.kind === 0)) assert.ok(!rows.some(q => q.kind && q.l * q.w < p.l * p.w && Math.hypot(q.x - p.x, q.z - p.z) < p.w / 4), `${p.x},${p.z}`);
});
