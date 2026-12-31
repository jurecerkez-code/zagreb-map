// The President's Office and Parliament's porticoes (web/government.js), and the flags that hang there (web/lamps.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VILLA, SABOR, PORTICOES, WALL, villaMesh, saborMesh } from '../government.js';
import { HUNG } from '../lamps.js';
import { mason, KIND, VENUES } from '../venues.js';

const made = mesh => { const m = mason(); mesh(m, KIND); return m.out(); };
const points = m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[3 * i], m.pos[3 * i + 1], m.pos[3 * i + 2], m.nor[4 * i + 3]]);
test('the villa is as high and as long as the City measured it, its roof wears the photograph', () => {
  const m = made(villaMesh), p = points(m), c = Math.cos(0.2087), s = Math.sin(0.2087), u = p.filter(q => q[1] > 8 && q[1] < 9.2 && Math.abs(q[0] * s + q[2] * c) < 15.1).map(([x, , z]) => x * c - z * s);
  assert.ok(Math.max(...p.map(q => q[1])) < 10.8);
  assert.ok(Math.max(...u) - Math.min(...u) > 46.8 && Math.max(...u) - Math.min(...u) < 48);
  assert.ok(p.some(q => q[3] === KIND.PHOTO && Math.abs(q[1] - 8.9) < 0.01));
  assert.ok(p.some(q => q[3] === KIND.CURTAIN));
  assert.ok(m.idx.length / 3 < 6000 && m.pos.every(Number.isFinite), `${m.idx.length / 3}`);
});
test('both porticoes stand on the street’s side of the wall, four columns each, a gable eighteen metres up', () => {
  const m = made(saborMesh), p = points(m), out = [WALL[1], -WALL[0]];
  assert.ok(Math.abs(Math.hypot(...WALL) - 1) < 0.001);
  assert.ok(out[0] < 0, 'west, where the square is');
  const top = Math.max(...p.map(q => q[1]));
  assert.ok(top > 18.4 && top < 18.8, `${top}`);
  for (const [cx, cz] of PORTICOES) {
    const near = p.map(([x, y, z, k]) => [x + SABOR.x - cx, y, z + SABOR.z - cz, k]).filter(([x, , z]) => Math.hypot(x, z) < 13.5);
    const along = near.map(([x, , z]) => x * WALL[0] + z * WALL[1]);
    assert.ok(Math.max(...along) < 13.1 && Math.min(...along) > -13.1);
    // The gable's own roof runs back over the wall; nothing else does.
    assert.ok(near.every(([x, y, z]) => y > 15.6 || x * out[0] + z * out[1] > -0.02), 'nothing in the house itself');
    assert.ok(near.every(([x, y, z]) => x * out[0] + z * out[1] < 3.7 || y > 5 && y < 8.7), 'nor far into the street, but for the flags’ staffs');
  }
  assert.ok(m.idx.length / 3 < 6000 && m.pos.every(Number.isFinite), `${m.idx.length / 3}`);
});
test('the villa takes the place of the model’s block, Parliament keeps its own', () => {
  const by = Object.fromEntries(VENUES.map(v => [v.name, v]));
  assert.deepEqual([by.villa.at, by.villa.since, by.villa.at.gids], [VILLA, 1964, [90573]]);
  assert.deepEqual([by.sabor.at, by.sabor.since, by.sabor.at.gids], [SABOR, 1911, undefined]);
});
test('every flag hangs from a staff that falls or a pole, and is one the page can draw', () => {
  const src = readFileSync(new URL('../posts.js', import.meta.url), 'utf8'), known = src.match(/export const FLAG = \{([^}]+)\}/)[1];
  assert.equal(HUNG.length, 6);
  for (const [x, z, up, , fall, which, hoist, fly, stiff] of HUNG) {
    assert.ok(Math.abs(x) < 9000 && Math.abs(z) < 9000 && up > 5 && up < 12);
    assert.ok(fall < 0 && fall >= -Math.PI / 2 && stiff >= 0 && stiff < 1.2);
    assert.ok(new RegExp(`\\b${which}:`).test(known), which);
    assert.equal(fly / hoist, 2, 'one by two, as both are');
  }
});
