// The Lotrščak tower, the Art Pavilion and the National Library (web/sights.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOTRSCAK, ART, NSK, LIBRARY, frame, lotrscakMesh, artMesh, nskMesh } from '../sights.js';
import { mason, KIND, VENUES } from '../venues.js';

const made = mesh => { const m = mason(); mesh(m, KIND); return m.out(); };
const reach = (m, kinds = null) => [0, 1, 2].map(k => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < m.pos.length / 3; i++) if (!kinds || kinds.includes(m.nor[4 * i + 3])) { lo = Math.min(lo, m.pos[3 * i + k]); hi = Math.max(hi, m.pos[3 * i + k]); } return [lo, hi]; });
test('each is as high and as wide as the City measured it, and light enough for a phone', () => {
  const tower = made(lotrscakMesh), art = made(artMesh), nsk = made(nskMesh);
  assert.ok(Math.abs(reach(tower)[1][1] - 29.6) < 0.3, 'the ball over the lantern');
  const [x, y, z] = reach(art);
  assert.ok(x[1] - x[0] > 52.9 && x[1] - x[0] < 55.5 && z[1] - z[0] < 38, `${x} ${z}`);
  assert.ok(y[1] > 33.5 && y[1] < 35, `${y}`);
  assert.ok(Math.abs(reach(art, [KIND.LIGHTS])[1][1] - 29.7) < 0.1, 'the glass ends at the lantern’s foot');
  assert.ok(reach(nsk)[1][1] < 46.5 && reach(nsk)[1][1] > 43.1);
  for (const m of [tower, art, nsk]) { assert.ok(m.idx.length / 3 < 9000, `${m.idx.length / 3}`); assert.ok(m.pos.every(Number.isFinite) && m.nor.every(Number.isFinite)); }
});
test('the library steps down from the stone tower to the terraces', () => {
  const tops = LIBRARY.map(([, y]) => y);
  assert.deepEqual(tops.slice(0, 7), [43.1, 37, 33.2, 33.2, 25.2, 20.6, 16.1]);
  for (const [ring] of LIBRARY) for (const [a, b] of ring) assert.ok(a > -56 && a < 86 && b > 1737 && b < 1930);
});
test('what hangs on a wall hangs outside it, whichever way the plan runs', () => {
  const f = frame(mason(), KIND), square = f.rect(-5, -5, 5, 5);
  for (const ring of [square, [...square].reverse()]) {
    let n = 0;
    f.sides(ring, s => { const [x, , z] = s.on(s.l / 2, 0, 1); assert.ok(Math.abs(Math.max(Math.abs(x), Math.abs(z)) - 6) < 1e-9); n++; });
    assert.equal(n, 4);
    assert.deepEqual(f.wider(ring, 1).map(p => p.map(v => Math.abs(Math.round(v)))), [[6, 6], [6, 6], [6, 6], [6, 6]]);
  }
});
test('they stand in place of the model’s blocks, each from its own year', () => {
  const by = Object.fromEntries(VENUES.map(v => [v.name, v]));
  assert.deepEqual([by.lotrscak.at, by.art.at, by.nsk.at], [LOTRSCAK, ART, NSK]);
  assert.deepEqual([by.art.since, by.nsk.since], [1898, 1995]);
});
