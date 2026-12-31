// Arena Centar and Avenue Mall (web/malls.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { cover, CENTAR, AVENUE, SCREENS, centarMesh, avenueMesh } from '../malls.js';
import { mason, KIND, VENUES, makeVenues } from '../venues.js';
import { COMES_W } from '../growth.js';

const size = r => Math.abs(r.reduce((s, [x, z], i) => { const [p, q] = r[(i + 1) % r.length]; return s + x * q - p * z; }, 0)) / 2;
test('a ring is covered whole and once, whichever way it runs', () => {
  for (const r of [[[0, 0], [4, 0], [4, 4], [0, 4]], [[0, 0], [10, 0], [10, 10], [6, 10], [6, 3], [4, 3], [4, 10], [0, 10]], [[0, 0], [5, 0], [10, 0], [10, 5], [0, 5]]]) for (const ring of [r, [...r].reverse()]) {
    const t = cover(ring);
    assert.equal(t.length, ring.length - 2);
    assert.ok(Math.abs(t.reduce((s, i) => s + size(i.map(k => ring[k])), 0) - size(ring)) < 1e-9);
  }
});
const reach = m => [0, 1, 2].map(k => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; });
test('each is as wide as its plan and as high as its shadow says, in few triangles', () => {
  const c = centarMesh(mason(), KIND), a = avenueMesh(mason(), KIND), [cx, cy, cz] = reach(c), [ax, ay, az] = reach(a);
  assert.ok(Math.abs(cx[1] - cx[0] - 337) < 4 && Math.abs(cz[1] - cz[0] - 228) < 6, `${cx} ${cz}`);
  assert.ok(Math.abs(ax[1] - ax[0] - 106) < 3 && Math.abs(az[1] - az[0] - 135) < 4, `${ax} ${az}`);
  assert.ok(cy[1] > 25 && cy[1] < 28 && ay[1] > 39 && ay[1] < 44, `${cy} ${ay}`);
  assert.ok(c.idx.length / 3 < 9000 && a.idx.length / 3 < 6000, `${c.idx.length / 3} ${a.idx.length / 3}`);
});
test('the red screens stand along the four fronts to the park', () => {
  for (const [a, b] of SCREENS) assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 38 && Math.max(a[1], b[1]) < 4725);
});
test('while one stands, the city model’s blocks under it are gone, and there is room for all of them', async () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8'), all = VENUES.flatMap(v => v.at.gids ?? []);
  assert.ok(app.includes('uniform sampler2D uBuilt;') && app.includes(`gone = gone || texelFetch(uBuilt, ivec2(own % ${'${COMES_W}'}, own / ${'${COMES_W}'}), 0).r > 0.5;`), 'the city’s shader asks the table');
  assert.ok(app.includes('uniforms.uBuilt.value?.version'), 'and the shadow map is drawn anew when it changes');
  assert.ok(all.length > 60 && new Set(all).size === all.length && Math.max(...all) < COMES_W * 640);
  const uniforms = { uReal: { value: 1 }, uYear: { value: 2026 }, uBuilt: { value: null } }, asked = [];
  const v = makeVenues({ THREE, uniforms, surfaceAt: (x, z) => { asked.push([x, z]); return 3; }, venues: VENUES.filter(q => q.at === AVENUE) }), camera = { position: new THREE.Vector3(AVENUE.x, 100, AVENUE.z) };
  const gone = () => [...uniforms.uBuilt.value.image.data].flatMap((on, i) => (on ? [i] : []));
  v.step(camera); assert.deepEqual(gone(), [], 'they stay until it is built');
  await new Promise(r => setTimeout(r, 20)); v.step(camera);
  assert.deepEqual(gone(), [...AVENUE.gids].sort((a, b) => a - b)); assert.deepEqual(asked.at(-1), AVENUE.foot);
  uniforms.uYear.value = 1990; v.step(camera); assert.deepEqual(gone(), []);
  uniforms.uYear.value = 2026; uniforms.uReal.value = 0; v.step(camera); assert.deepEqual(gone(), []);
  assert.ok(CENTAR.gids.length === 3);
});
