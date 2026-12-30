// web/comeback.js: a map that lost its graphics opens again over the same place, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comeBack, cameBackTo, AGAIN_MS, FRESH_MS } from '../comeback.js';

const box = () => { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
const view = { at: [1, 2, 3], to: [4, 5, 6] };

test('it reloads over the same view, and the view is given once', () => {
  const store = box(); let reloads = 0;
  assert.equal(comeBack(view, { store, now: 1000, reload: () => reloads++ }), true);
  assert.equal(reloads, 1);
  assert.deepEqual(cameBackTo({ store, now: 4000 }), view);
  assert.equal(cameBackTo({ store, now: 4100 }), null, 'a reload by hand opens the map as always');
});

test('a second loss within a minute is told, not reloaded; a later one is a new one', () => {
  const store = box(); let reloads = 0; const reload = () => reloads++;
  comeBack(view, { store, now: 0, reload }); cameBackTo({ store, now: 3000 });
  assert.equal(comeBack(view, { store, now: AGAIN_MS - 1, reload }), false);
  assert.equal(comeBack(view, { store, now: AGAIN_MS - 1, reload, again: true }), true, 'the graphics are back');
  assert.equal(comeBack(view, { store, now: 2 * AGAIN_MS + 1, reload }), true);
  assert.equal(reloads, 3);
});

test('without storage, with a stale or a broken note, the map opens as always', () => {
  const none = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); } };
  assert.equal(comeBack(view, { store: none, reload: () => assert.fail('a loop') }), false);
  assert.equal(cameBackTo({ store: none }), null);
  const store = box(); assert.equal(cameBackTo({ store }), null);
  comeBack(view, { store, now: 0, reload() {} });
  assert.equal(cameBackTo({ store, now: FRESH_MS + 1 }), null);
  comeBack({ at: [1, null, 3], to: [4, 5, 6] }, { store, now: AGAIN_MS * 2, reload() {} });
  assert.equal(cameBackTo({ store, now: AGAIN_MS * 2 + 1 }), null);
});
