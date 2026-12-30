// web/curtain.js: the picture in front of the opening map goes once, and always goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCurtain, LONGEST_MS } from '../curtain.js';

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
