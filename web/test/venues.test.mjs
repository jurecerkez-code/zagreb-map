import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { ARENA, RIBS, ribHeight, arenaMesh, VENUES, makeVenues, KIND, TERMINAL, BRIDGES, AIRFIELD, apronEdge, roofHeight, aircraft, terminalMesh } from '../venues.js';

test('the Arena: eighty-six columns round a hall of 140 by 152 metres, 26.5 to 38.8 metres high', () => {
  assert.equal(RIBS.length, 86);
  const xs = RIBS.map(p => p[0]), zs = RIBS.map(p => p[1]), span = v => Math.max(...v) - Math.min(...v);
  assert.ok(Math.abs(span(xs) - 132) < 3 && Math.abs(span(zs) - 155) < 3, `${span(xs)} x ${span(zs)}`);
  RIBS.forEach((p, i) => { const q = RIBS[(i + 1) % 86], d = Math.hypot(p[0] - q[0], p[1] - q[1]); assert.ok(d > 4 && d < 8, `${i}: ${d}`); });
  const tall = RIBS.map(ribHeight);
  assert.equal(Math.max(...tall), ARENA.high);
  assert.ok(Math.min(...tall) < ARENA.low + 0.5);
});
const own = (x, z) => { const { a, b } = TERMINAL, dx = x - TERMINAL.x, dz = z - TERMINAL.z; return [dx * a[0] + dz * a[1], dx * b[0] + dz * b[1]]; };
test('the airport: a waved roof over a hall of 150 by some 150 metres, its corners where the photograph has them, bridges on the apron side', () => {
  assert.ok(Math.abs(Math.hypot(...TERMINAL.a) - 1) < 1e-3 && Math.abs(TERMINAL.a[0] * TERMINAL.b[0] + TERMINAL.a[1] * TERMINAL.b[1]) < 1e-3);
  const { idx, pos } = terminalMesh(), reach = [0, 2].map(k => { let lo = 1e9, hi = -1e9; for (let i = k; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]); } return hi - lo; });
  assert.ok(idx.length > 3000 && reach.every(r => r > 200 && r < 330), reach.join(' x '));
  const [e, s] = [own(8069, 8012), own(7960, 8117)];
  assert.ok(Math.abs(e[0] - 78) < 4 && Math.abs(s[0] + 72) < 4 && Math.abs(e[1] - 94) < 4, `${e} ${s}`);
  const mid = [], gutter = [];
  for (let b = -5; b < 78; b += 1) (([-6, 23, 50, 78].some(g => Math.abs(g - b) < 1.5)) ? gutter : mid).push(roofHeight(3, b));
  assert.ok(Math.max(...gutter) < Math.max(...mid) - 2 && Math.max(...mid) < 23);
  for (const [x, z] of BRIDGES) { const [a, b] = own(x, z); assert.ok(b < apronEdge(a) + 8 && b > apronEdge(a) - 18, `${x},${z}: ${b} at ${apronEdge(a)}`); }
});
test('an airliner is as long and as wide as a real one, and stands on its wheels', () => {
  const pts = [], add = (...p) => pts.push(...p), m = { quad: (a, b, c, d) => add(a, b, c, d), box: () => {}, sheet: (n, k, at) => { for (let i = 0; i <= k; i++) for (let j = 0; j <= n; j++) add(at(i, j)); } };
  aircraft(m, [0, 0, 0], [1, 0], [0, 0, 0]);
  const span = k => Math.max(...pts.map(p => p[k])) - Math.min(...pts.map(p => p[k]));
  assert.ok(Math.abs(span(0) - 37.6) < 1.5 && Math.abs(span(2) - 34.6) < 1.5, `${span(0)} x ${span(2)}`);
  assert.ok(Math.max(...pts.map(p => p[1])) > 11 && Math.min(...pts.map(p => p[1])) > 0);
});
test('the airfield holds its runway and not the wood beside it', () => {
  const inside = (x, z) => { let c = false; for (let i = 0, j = AIRFIELD.length - 1; i < AIRFIELD.length; j = i++) { const [a, b] = AIRFIELD[i], [p, q] = AIRFIELD[j]; if ((b > z) !== (q > z) && x < (p - a) * (z - b) / (q - b) + a) c = !c; } return c; };
  for (let t = 0.02; t < 1; t += 0.04) assert.ok(inside(5760 + t * (8145 - 5760), 9064 + t * (6851 - 9064)), `the runway at ${t}`);
  assert.ok(!inside(8500, 8300) && !inside(7000, 7000));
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
