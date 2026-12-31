// The town's great houses, drawn as one mesh: web/theatre.js, galleries.js, academy.js, towers.js, skyline.js, churches.js, corners.js, quarters.js, houses.js, and the set of web/venues.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { VENUES, KIND, mason, makeVenues, together } from '../venues.js';
import { frame } from '../sights.js';
import { palace } from '../palace.js';
import { ARCADES, PAVILIONS } from '../churches.js';

const TOWN = VENUES.filter(v => v.set === 'town'), of = name => TOWN.find(v => v.name === name);
const reach = (m, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; };

test('each is as high as the City measured it, stands round its own place, and is cheap', () => {
  // The highest roof of each over its ground in the City's model, metres; masts, domes' lanterns, flags and statues go over it.
  const high = { hnk: 26, mimara: 22, muo: 21, etno: 13, hazu: 21, moderna: 19, hnb: 22, arhiv: 24, westin: 62, lisinski: 29.7, hall: 28.7, dubrovnik: 37, vjesnik: 61.9, zagrepcanka: 91, cibona: 86, eurotower: 97.3, hoto: 68, kockica: 49.5, ibler: 42.8, station: 23.6, preobrazenje: 32, basilica: 40, blaz: 46.6, katarina: 25.9, mosque: 50, mirogoj: 30.8, teachers: 22.9, starcevic: 23.3, post: 29, sky: 85.4, zagrebtower: 78.9, drazen: 20.4, neboder: 67.2, feller: 32, vrata: 20.6, evangelical: 34.4, cyril: 33.6, vincent: 40.1, kallina: 22.8, richter: 68.2, rudolf: 29.9, vojkovic: 14.8, home: 23.5, music: 21, radovan: 35.2, west: 13.7 };
  let all = 0;
  for (const [name, top] of Object.entries(high)) {
    const v = of(name), m = v.build(), [, y] = reach(m, 1), [x0, x1] = reach(m, 0), [z0, z1] = reach(m, 2);
    assert.ok(y > top - 1.5 && y < top + 17, `${name}: ${y} over ${top}`);
    assert.ok(x0 < 5 && x1 > -5 && z0 < 5 && z1 > -5 && x1 - x0 < 150 && z1 - z0 < (name === 'mirogoj' ? 500 : 170), `${name}: ${x0}…${x1}, ${z0}…${z1}`);
    assert.ok(m.idx.length / 3 < 38000, `${name}: ${m.idx.length / 3}`);
    assert.ok(v.at.gids.length > 0 && v.since > 1600, name);
  }
  for (const v of TOWN) all += v.build().idx.length / 3;
  assert.ok(all < 420000, `${all} triangles`);
});
test('the parish churches of the quarters are a mesh of their own: each on its place, as high as the City measured it', () => {
  // The highest step of each tower in the City's model, metres; helm and cross go over it.
  const high = { stenjevec: 35.8, granesina: 34, vrapce: 35.1, sesvete: 34.3, klara: 27.8, gracani: 20.3, family: 18.9, tavelic: 24.4 }, set = VENUES.filter(v => v.set === 'parish');
  assert.deepEqual(set.map(v => v.name).sort(), Object.keys(high).sort());
  let all = 0;
  for (const v of set) {
    const m = v.build(), [, y] = reach(m, 1), [x0, x1] = reach(m, 0), [z0, z1] = reach(m, 2);
    assert.ok(y > high[v.name] && y < high[v.name] + 14, `${v.name}: ${y}`); assert.ok(m.pos.every(Number.isFinite), v.name);
    assert.ok(x0 < 0 && x1 > 0 && z0 < 0 && z1 > 0 && x1 - x0 < 60 && z1 - z0 < 60 && v.at.gids.length && v.since > 1600, v.name); all += m.idx.length / 3;
  }
  assert.ok(all < 40000, `${all} triangles`);
});
test('Mirogoj’s arcades follow the street down: a dome between every two stretches, none over a gap', () => {
  assert.equal(PAVILIONS.length, 12); assert.equal(ARCADES.length, 11);
  for (const [w0, w1] of ARCADES) for (const w of [w0, w1]) if (w > -130 && w < 320) assert.ok(PAVILIONS.some(p => Math.abs(p[0] - w) < 5.2), `${w}`);
  for (const list of [ARCADES, PAVILIONS]) for (let i = 1; i < list.length; i++) if (list[i][0] > 20 && list[i - 1][0] > 15) assert.ok(list[i].at(-1) <= list[i - 1].at(-1), `${list[i]}`);
});
test('a low house far out is drawn only from near, the others from all over the town', async () => {
  const uniforms = { uReal: { value: 1 }, uYear: { value: 2026 }, uBuilt: { value: null } }, venues = ['mirogoj', 'teachers'].map(of), v = makeVenues({ THREE, uniforms, surfaceAt: () => 0, venues });
  const eye = (x, z) => ({ position: new THREE.Vector3(x, 100, z) }), mirogoj = of('mirogoj'), teachers = of('teachers');
  v.step(eye(-464, 1500)); for (let i = 0; i < 40 && !v.group.children.length; i++) await new Promise(r => setTimeout(r, 10));
  v.step(eye(-464, 1500)); assert.equal(v.group.children[0].geometry.drawRange.count, teachers.build().idx.length);
  v.step(eye(0, -1500)); assert.equal(v.group.children[0].geometry.drawRange.count, teachers.build().idx.length + mirogoj.build().idx.length);
});
test('in one mesh each keeps its place and its own ground, and comes and goes alone', () => {
  const quad = (x, kind) => { const m = mason(); m.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], kind, [[x, 0], [x, 0], [x, 0], [x, 0]]); return m.out(); };
  const all = together([{ at: { x: 100, z: 200 }, mesh: quad(5, KIND.PAINT) }, { at: { x: -50, z: 10 }, mesh: quad(5, KIND.PHOTO) }]);
  all.raise(0, 12); all.raise(1, 30);
  assert.deepEqual([...all.out.pos.slice(0, 3)], [100, 12, 200]); assert.deepEqual([...all.out.pos.slice(12, 15)], [-50, 30, 10]);
  assert.equal(all.out.uv[0], 5, 'a wall keeps its metres'); assert.equal(all.out.uv[8], -45, 'a roof’s photograph is found by the map’s');
  all.show([1]); assert.equal(all.out.count, 6); assert.ok([...all.out.idx.slice(0, 6)].every(i => i >= 4 && i < 8));
  all.show([0, 1]); assert.equal(all.out.count, 12); assert.deepEqual(all.range(1), { v: 4, i: 6, n: 4 });
});
test('the set is one draw: made when somebody is near, with only the houses that stood that year, on ground that may still move', async () => {
  const uniforms = { uReal: { value: 1 }, uYear: { value: 1900 }, uBuilt: { value: null } }, venues = ['hnk', 'hoto'].map(of);
  let ground = 7;
  const v = makeVenues({ THREE, uniforms, surfaceAt: () => ground, venues }), eye = (x, z) => ({ position: new THREE.Vector3(x, 100, z) }), gone = () => uniforms.uBuilt.value.image.data;
  v.step(eye(30000, 0)); assert.equal(v.group.children.length, 0);
  v.step(eye(-600, 500)); for (let i = 0; i < 40 && !v.group.children.length; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(v.group.children.length, 1);
  const mesh = v.group.children[0], hnk = of('hnk'), hoto = of('hoto');
  v.step(eye(-600, 500));
  assert.equal(mesh.geometry.drawRange.count, hnk.build().idx.length); assert.ok(gone()[hnk.at.gids[0]] && !gone()[hoto.at.gids[0]]);
  uniforms.uYear.value = 2026; v.step(eye(-600, 500));
  assert.equal(mesh.geometry.drawRange.count, hnk.build().idx.length + hoto.build().idx.length); assert.ok(gone()[hoto.at.gids[0]]);
  const was = mesh.geometry.attributes.position.array[1]; ground = 9; v.step(eye(-600, 500));
  assert.ok(Math.abs(mesh.geometry.attributes.position.array[1] - was - 2) < 1e-4);
  uniforms.uYear.value = 1800; v.step(eye(-600, 500)); assert.equal(mesh.visible, false); assert.ok(!gone().some(Boolean));
});
test('letters read from left to right for who stands before the wall, and every one that is written has a shape', () => {
  const m = mason(), f = palace(m, KIND), s = f.side([-10, 0], [10, 0]);
  f.letters(s, 'L', 10, 0, 6, 0.1, [0, 0, 0], { wide: 1 });
  // The side's open air is on its right, z below 0: who stands there and looks at it has the map's west on the right hand.
  const { pos } = m.out(), upright = [], foot = [];
  for (let i = 0; i < pos.length; i += 3) (pos[i + 1] > 1 ? upright : foot).push(pos[i]);
  assert.ok(s.faces[1] < 0 && Math.min(...foot) < Math.min(...upright) - 1, 'the foot of an L runs to the reader’s right');
  const known = readFileSync(new URL('../palace.js', import.meta.url), 'utf8').match(/const LETTERS = \{([\s\S]+?)\n\};\nfor \((.+)/), shapes = new Set([...known[1].matchAll(/(\S): '/g)].map(q => q[1]).concat([...known[2].matchAll(/\['(.)'/g)].map(q => q[1]), ' '));
  let words = 0;
  for (const file of ['theatre', 'galleries', 'academy', 'towers', 'churches', 'houses']) for (const [, text] of readFileSync(new URL(`../${file}.js`, import.meta.url), 'utf8').matchAll(/letters\(\w+, '([^']+)'/g)) { words++; for (const c of text) assert.ok(shapes.has(c), `${c} in ${text}`); }
  assert.ok(words >= 8, `${words}`);
});
test('a wall with windows is whole: what is wall and what is opening make up all of it', () => {
  const m = mason(), f = palace(m, KIND), s = f.side([0, 0], [12, 0]), at = f.bays(0, 12, 4);
  assert.deepEqual(at, [1.5, 4.5, 7.5, 10.5]);
  f.storey(s, 0, 12, 0, 4, { at, half: 0.5, sill: 1, head: 3, tone: [200, 200, 200] });
  const { pos, nor, idx } = m.out(); let wall = 0, glass = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const p = [0, 1, 2].map(k => [0, 1, 2].map(c => pos[3 * idx[i + k] + c])), area = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
    if (Math.abs(nor[4 * idx[i] + 2]) > 0.9) { if (nor[4 * idx[i] + 3] === KIND.WINDOW) glass += area; else wall += area; }
  }
  assert.ok(Math.abs(glass - 8) < 1e-4 && Math.abs(wall - 40) < 1e-4, `${wall} ${glass}`);
  assert.equal(typeof frame(m, KIND).lathe, 'function');
});
