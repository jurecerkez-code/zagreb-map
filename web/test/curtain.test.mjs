// web/curtain.js: what stands in front of the opening map goes once, when the map is whole, and always goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeCurtain, shareOf, farLine, LONGEST_MS } from '../curtain.js';

const stage = () => {
  const timers = [], log = [];
  const box = { classList: { add: c => log.push(c) }, remove: () => log.push('gone') };
  return { log, timers, box, later: (f, ms) => { timers.push([ms, f]); } };
};

test('it lifts once, fades, and leaves the page', () => {
  const s = stage(), c = makeCurtain(s);
  assert.equal(c.up, true);
  c.lift(); c.lift();
  assert.deepEqual(s.log, ['lifted']);
  assert.equal(c.up, false);
  s.timers.at(-1)[1]();
  assert.deepEqual(s.log, ['lifted', 'gone']);
});

test('a map that never gets whole does not stay behind it', () => {
  const s = stage(), c = makeCurtain(s);
  assert.deepEqual(s.timers, [], 'while the city is on the line the picture stays, with the count in front of it');
  c.opened();
  assert.equal(s.timers[0][0], LONGEST_MS);
  s.timers[0][1]();
  assert.deepEqual(s.log, ['lifted']);
});

test('without a picture there is nothing to lift', () => {
  const s = stage(), c = makeCurtain({ ...s, box: null });
  c.lift(); c.opened();
  assert.deepEqual([s.log, s.timers, c.up], [[], [], false]);
});

test('the bar: files first, then the work on them, and it never goes back', () => {
  assert.equal(shareOf({ files: [[0, 0], [5e6, 10e6]] }).all, 0, 'no total before every file has told its length');
  assert.equal(shareOf({ files: [[5e6, 10e6], [5e6, 10e6]] }).pct, 37);
  assert.equal(shareOf({ files: [[10e6, 10e6]], houses: 1, layers: 0.5 }).pct, 92);
  assert.equal(shareOf({ files: [[10e6, 10e6]], houses: 1, layers: 1 }).pct, 99, 'not 100 over a page that still waits');
  assert.equal(farLine({ got: 5.04e6, all: 24.3e6, pct: 15 }, 'hr'), '5,0 / 24,3 MB · 15 %');
  assert.equal(farLine({ got: 5.04e6, all: 0, pct: 15 }, 'en'), '5.0 MB · 15 %');
  const said = {}, part = name => ({ set textContent(v) { (said[name] ??= []).push(v); }, setAttribute: (k, v) => (said[k] ??= []).push(v) });
  const c = makeCurtain({ box: { style: { setProperty: (k, v) => (said[k] ??= []).push(v) }, querySelector: part, classList: { add() {} }, remove() {} }, later() {} });
  for (const pct of [10, 40, 30]) c.show({ got: 0, all: 0, pct }, 'hr', 'Skidam grad');
  assert.deepEqual([said['--came'], said['aria-valuenow'], said['.curtain-far'].at(-1)], [[0.1, 0.4, 0.4], [10, 40, 40], '40 %']);
});

test('no touch takes it away: nobody watches the city being put together', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.equal(app.match(/curtain\.lift\(\)/g).length, 2, 'when the map is whole, and when the city cannot be had');
});
