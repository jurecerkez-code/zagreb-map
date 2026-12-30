// The growth film in the real look: how a building falls and the film's clock (web/fall.js), its path and names (web/film.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { falling, waved, risen, onItsWay, paceYear, paceTime, PACE, FALL_GLSL, LANDS, FALL_S, RISE_S, WAVE_S } from '../fall.js';
import { pathAt } from '../film.js';
import { FILM_NAMES } from '../film-names.js';
import { readAttrs } from '../tile.js';

test('a building falls ever faster, stops on the ground and settles at its own height', () => {
  for (const seed of [0, 0.4, 1]) {
    let was = Infinity, pace = 0;
    for (let s = 0; s < LANDS; s += 0.01) {
      const [up, tall] = falling(s, seed);
      assert.ok(up < was && up >= 0 && tall === 1, `${seed} ${s}: ${up}`);
      if (was < Infinity) { assert.ok(was - up > pace, 'faster all the way down'); pace = was - up; }
      was = up;
    }
    assert.ok(falling(LANDS - 1e-9, seed)[0] < 1e-3, 'no jump as it lands');
    for (let s = LANDS; s <= 1; s += 0.01) { const [up, tall] = falling(s, seed); assert.equal(up, 0); assert.ok(tall > 0.85 && tall < 1.06, `${tall}`); }
    assert.ok(Math.abs(falling(1, seed)[1] - 1) < 1e-9);
  }
  assert.ok(FALL_GLSL.includes(LANDS.toFixed(4)) && FALL_GLSL.includes(RISE_S.toFixed(4)) && FALL_S > 1, 'the shader has the same numbers');
});

test('the last wave has every building at its full height before it ends, and nobody hangs in the air', () => {
  assert.ok(waved(0, 0, 0) <= 0, 'nobody is up before it starts');
  assert.ok(waved(1e6, 1, 1) >= 1, `the furthest building is at ${waved(1e6, 1, 1)}`);
  assert.ok(waved(0, 0, 0.3) > waved(1500, 0, 0.3), 'it runs outwards');
  assert.ok(WAVE_S < 6);
  let was = 0;
  for (let s = 0; s <= 1; s += 0.02) { const h = risen(s); assert.ok(h >= was && h <= 1); was = h; }
  assert.deepEqual([risen(-1), risen(0), risen(1), risen(3)], [0, 0, 1, 1]);
});

test('the film’s clock runs one way, and a paused year finds its place in it again', () => {
  let was = 0;
  for (let t = 0; t <= 1.0001; t += 0.005) {
    const y = paceYear(t);
    assert.ok(y >= was, `${t}`); was = y;
    assert.ok(Math.abs(paceYear(paceTime(y)) - y) < 1e-6, `${y}`);
  }
  assert.equal(paceYear(0), 1200); assert.equal(paceYear(1), 2026); assert.equal(paceYear(1, 2025), 2025);
  assert.ok(paceTime(1945) - paceTime(1850) > 0.3, 'the century of the Lower Town has a third of the film');
  assert.ok(paceTime(1991) - paceTime(1945) > 0.25, 'and so has the one that built most of today’s city');
  assert.equal(paceTime(1100), 0); assert.equal(paceTime(2100), 1);
  const py = readFileSync(new URL('../../pipeline/s36_growth.py', import.meta.url), 'utf8').match(/^PACE = (\[.+\])/m)[1];
  assert.deepEqual(JSON.parse(py.replaceAll('(', '[').replaceAll(')', ']')), PACE, 'the file of who stands when runs on the same clock');
});

test('the camera glides: no jump and no jolt at any stop', () => {
  for (const k of ['x', 'z', 'dist', 'az', 'el']) {
    const v = [], n = 2000;
    for (let i = 0; i <= n; i++) v.push(pathAt(i / n)[k]);
    const d = v.slice(1).map((a, i) => a - v[i]), span = Math.max(...v) - Math.min(...v);
    for (let i = 1; i < d.length; i++) assert.ok(Math.abs(d[i] - d[i - 1]) < span / n * 0.2, `${k} at ${i / n}`);
  }
  let far = 0;
  for (let t = 0; t <= 1; t += 0.02) {
    const p = pathAt(t), tall = pathAt(t, 0.46);
    assert.ok(p.el > 12 && p.el < 38 && p.dist > 700 && p.dist < 9000, JSON.stringify(p));
    assert.ok(p.dist >= far, 'it only ever backs away'); far = p.dist;
    assert.ok(tall.dist > p.dist * 1.4 && tall.dist < 16000 && tall.el >= p.el, 'a tall screen steps back');
  }
  assert.ok(pathAt(0).el < 17.5 && pathAt(0, 0.46).el < 17.5, 'it opens with the sky over the hills: half the lens is 17.5 degrees');
});

test('every name in the film is a building of the data, with a known year and a card of its own', () => {
  const root = new URL('../data/', import.meta.url), { version } = JSON.parse(readFileSync(new URL('current.json', root))), dir = new URL(`${version}/`, root);
  const config = JSON.parse(readFileSync(new URL(readdirSync(dir).find(f => f === 'zagreb.json'), dir)));
  const b = gunzipSync(readFileSync(new URL('attrs.bin.gz', dir))), view = new DataView(b.buffer, b.byteOffset, b.byteLength), cards = {};
  for (const [gid, names] of Object.entries(FILM_NAMES)) {
    const a = readAttrs(view, +gid, config.attrStride), nn = String(gid % 64).padStart(2, '0');
    assert.ok(a.year >= 1200 && a.year <= 2026 && a.yflag !== 7, `${names[0]}: ${a.year}`);
    cards[nn] ??= JSON.parse(readFileSync(new URL(`cards/${nn}.json`, dir)));
    assert.ok(cards[nn][gid]?.name, `${names[0]} has a card`);
    assert.equal(names.length, 2);
  }
});

test('a dated building touches the ground in its year, however long the film is', () => {
  for (const falls of [36.5, 1e4]) {
    assert.equal(onItsWay(0.4, 0.4, falls), LANDS);
    assert.ok(onItsWay(0.4 - 1 / falls, 0.4, falls) < 0 && onItsWay(0.4 + 1 / falls, 0.4, falls) > 1);
  }
});
