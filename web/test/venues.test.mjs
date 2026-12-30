import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { ARENA, RIBS, ribHeight, arenaMesh, VENUES, makeVenues, KIND } from '../venues.js';

test('the Arena: eighty-six columns round a hall of 140 by 152 metres, 26.5 to 38.8 metres high', () => {
  assert.equal(RIBS.length, 86);
  const xs = RIBS.map(p => p[0]), zs = RIBS.map(p => p[1]), span = v => Math.max(...v) - Math.min(...v);
  assert.ok(Math.abs(span(xs) - 132) < 3 && Math.abs(span(zs) - 155) < 3, `${span(xs)} x ${span(zs)}`);
  RIBS.forEach((p, i) => { const q = RIBS[(i + 1) % 86], d = Math.hypot(p[0] - q[0], p[1] - q[1]); assert.ok(d > 4 && d < 8, `${i}: ${d}`); });
  const tall = RIBS.map(ribHeight);
  assert.equal(Math.max(...tall), ARENA.high);
  assert.ok(Math.min(...tall) < ARENA.low + 0.5);
});
test('every building is whole: finite, indexed, every normal a unit one, every kind known', () => {
  for (const v of VENUES) {
    const m = v.build(), n = m.pos.length / 3;
    assert.ok(m.pos.every(Number.isFinite) && m.idx.every(i => i < n), v.name);
    assert.equal(m.nor.length / 4, n); assert.equal(m.uv.length / 2, n); assert.equal(m.tint.length / 4, n);
    for (let i = 0; i < m.nor.length; i += 4) assert.ok(Math.abs(Math.hypot(m.nor[i], m.nor[i + 1], m.nor[i + 2]) - 1) < 1e-3 && Object.values(KIND).includes(m.nor[i + 3]), `${v.name} ${i / 4}`);
  }
  const m = arenaMesh(), top = m.pos.reduce((a, y, i) => (i % 3 === 1 ? Math.max(a, y) : a), 0);
  assert.ok(Math.abs(top - ARENA.high) < 0.1);
});
test('built once somebody is within sight, only in the real look and once it stood', async () => {
  const uniforms = { uReal: { value: 1 }, uYear: { value: 2026 } }, v = makeVenues({ THREE, uniforms, surfaceAt: () => 7 }), at = VENUES[0].at, eye = (x, z) => ({ position: new THREE.Vector3(x, 100, z) });
  v.step(eye(at.x + 20000, at.z));
  assert.equal(v.group.children.length, 0);
  v.step(eye(at.x, at.z + 200)); v.step(eye(at.x, at.z + 200));
  await new Promise(r => setTimeout(r, 20));
  assert.equal(v.group.children.filter(m => m.name === 'arena').length, 1);
  assert.equal(v.group.getObjectByName('arena').position.y, 7);
  uniforms.uYear.value = 2000; v.step(eye(at.x, at.z));
  assert.equal(v.group.getObjectByName('arena').visible, false);
  uniforms.uReal.value = 0; v.step(eye(at.x, at.z));
  assert.equal(v.group.visible, false);
});
