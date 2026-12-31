// Who stands when in the growth film (web/growth.js, pipeline/s36_growth.py), and the film's clock (web/reel.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync as plain } from 'node:zlib';
import { gunzipSync } from './unpack.mjs';
import { parseGrowth, comes, comesAt, standsBy, CLOCK, OWN, GROWS } from '../growth.js';
import { makeReel, BACK_S, BEAT_S } from '../reel.js';
import { paceTime, paceYear, LAND, LANDS, onItsWay, FALL_S } from '../fall.js';
import { readAttrs } from '../tile.js';
import { YFLAG } from '../codes.js';

const root = new URL('../data/', import.meta.url), current = JSON.parse(readFileSync(new URL('current.json', root)));
const g = parseGrowth(new Uint8Array(plain(readFileSync(new URL(`${current.streets_version}/growth.bin.gz`, root)))));
const dir = new URL(`${current.version}/`, root), config = JSON.parse(readFileSync(new URL(readdirSync(dir).find(f => f === 'zagreb.json'), dir)));
const b = gunzipSync(readFileSync(new URL('attrs.bin.gz', dir))), view = new DataView(b.buffer, b.byteOffset, b.byteLength), row = i => readAttrs(view, i, config.attrStride);
const at = (x, z) => { const o = 4 * (Math.floor(z / LAND.cell + LAND.side / 2) * LAND.side + Math.floor(x / LAND.cell + LAND.side / 2)); return [...g.land.subarray(o, o + 3)]; };

test('the film guesses only what has no year, and says so', () => {
  assert.equal(g.n, config.stats.buildings);
  let own = 0;
  const loose = [YFLAG.UNKNOWN, YFLAG.BOUND, YFLAG.LONG];      // no year, "before 1968", and a span of a century or more
  for (let i = 0; i < g.n; i++) {
    const r = row(i), dated = !loose.includes(r.yflag);
    own += dated;
    assert.equal(g.houses[i] === OWN, dated, `${i}`);
    if (dated) { assert.ok(r.year > 0, `${i}`); continue; }
    assert.ok(g.houses[i] <= CLOCK, `${i}`);
    const y = paceYear(g.houses[i] / CLOCK);
    if (r.yflag === YFLAG.BOUND) assert.ok(r.year <= 1968 ? y < 1971 : y > 1965, `${i}: ${r.year}, comes in ${y}`);
    if (r.yflag === YFLAG.LONG) assert.ok(y > r.yearFrom - 45 && y < r.yearTo + 5, `${i}: ${r.yearFrom} to ${r.yearTo}, comes in ${y}`);
  }
  assert.ok(own > 6000 && own < 8000, `${own}`);
});

test('the town spreads from the two hills, and by today every house stands', () => {
  const all = comes(g.houses, i => row(i).year), stands = standsBy(all, g.n), n = y => stands(paceTime(y));
  assert.ok(n(1200) < 60, `${n(1200)} in 1200`);
  assert.ok(n(1850) > 1000 && n(1850) < 3000 && n(1914) < 16000 && n(1945) > 30000 && n(1991) > 230000, [1850, 1914, 1945, 1991].map(n).join());
  assert.equal(stands(1), g.n);
  const [hill, main, now] = at(-230, -330);
  assert.ok(paceYear(hill / CLOCK) < 1700 && main <= hill && now > hill, 'the Upper Town is town early, and as today much later');
  assert.ok(paceYear(at(-960, 4450)[0] / CLOCK) > 1930, 'Trnsko was fields');
  // What the satellites saw (pipeline/s41_satellite.py): Dugave was fields in 1976 and stood by 1985, the Zapruđe flats stood before.
  const by = (x, z, r, y) => { let k = 0, m = 0; for (let i = 0; i < g.n; i++) { const q = row(i); if (Math.abs(q.x - x) < r && Math.abs(q.z - z) < r) { k++; m += comesAt(all[i]) < paceTime(y); } } return m / k; };
  assert.ok(by(1500, 5830, 250, 1976) < 0.4 && by(1500, 5830, 250, 1991) > 0.8, `${by(1500, 5830, 250, 1976)}, ${by(1500, 5830, 250, 1991)}`);
  assert.ok(by(1250, 3700, 250, 1976) > 0.6, `${by(1250, 3700, 250, 1976)}`);
  assert.equal(at(-14000, 14000)[0], 255, 'and some land still is');
});

test('a dated house falls in its year and the others grow, each at a moment of its own', () => {
  const all = comes(Uint8Array.from([OWN, OWN, 100, 100]), i => [1900, 1900][i]);
  assert.ok(all[0] !== all[1] && all[0] >= paceTime(1900) && all[1] < paceTime(1901));
  assert.ok(all[2] >= GROWS && Math.abs(comesAt(all[2]) - 100 / CLOCK) <= 1 / CLOCK && all[2] !== all[3]);
  assert.equal(all[4], 9, 'no house, never');
});

test('the film opens on today, runs back to the two hills, breathes, and plays', () => {
  const r = makeReel({ seconds: 40 }), seen = [];
  assert.equal(r.mode, 'wait'); assert.equal(r.year, 2026);
  r.begin();
  for (let s = 0; s < BACK_S + BEAT_S + 41; s += 1 / 60) { const was = r.fall; const over = r.step(1 / 60); if (seen.at(-1) !== r.mode) seen.push(r.mode); if (r.mode === 'play') assert.ok(r.fall >= was - 1e-9, 'time runs on'); if (over) break; }
  assert.deepEqual(seen, ['back', 'play', 'end']);
  assert.equal(r.year, 2026); assert.ok(!r.runs);
  r.toggle();
  assert.equal(r.mode, 'back', 'again');
});

test('no house hangs still in the air before the first year begins', () => {
  const r = makeReel({ seconds: 40 });
  r.begin();
  while (r.mode === 'back') r.step(1 / 60);
  assert.equal(r.t, 0);
  assert.ok(onItsWay(r.fall, paceTime(1200), r.falls) < LANDS - 0.5, 'the first is not in sight yet');
  const before = r.fall; r.step(1 / 60); assert.ok(r.fall > before && r.t === 0);
});

test('a pause holds the houses in the air; a year from the line has them all on the ground', () => {
  const r = makeReel({ seconds: 40 });
  r.begin(); r.jump(0.4); r.toggle();
  assert.equal(r.mode, 'pause'); assert.equal(r.step(1), false); assert.equal(r.t, 0.4);
  assert.ok(Math.abs(r.falls - 40 / FALL_S) < 1e-9);
  r.seek(1900);
  assert.equal(Math.floor(r.year), 1900);
  assert.ok(onItsWay(r.t, paceTime(1900.9), r.falls) > 1 && onItsWay(r.t, paceTime(1901), r.falls) < 0, 'the whole of 1900 and nothing of 1901');
  r.toggle(); for (let s = 0; s < 1; s += 1 / 60) r.step(1 / 60);
  assert.ok(Math.abs(r.falls - 40 / FALL_S) < 1e-9 && r.year > 1900, 'and it plays on as before');
  r.seek(2026); assert.ok(r.t < 1 && r.year >= 2025.9);
});

test('who asks for less motion gets the years with every house in its place', () => {
  const r = makeReel({ seconds: 40, calm: true });
  r.begin();
  assert.equal(r.mode, 'play'); assert.equal(r.t, 0); assert.ok(r.falls > 1000); assert.equal(r.fall, 0);
});
