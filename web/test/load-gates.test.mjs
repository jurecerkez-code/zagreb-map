// The load gates of scripts/load-probe.mjs: what CI lets a first and a second visit cost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadProbeFailures, MAX_REVEAL_BYTES, SECOND_REVEAL_MS, SECOND_WHOLE_MS, SECOND_REVEAL_BYTES } from '../../scripts/load-gates.mjs';

const good = { criticalBytes: 1, cachedCriticalBytes: 0, cachedCityMs: 1, cachedRevealMs: 1 }, fail = more => loadProbeFailures({ phases: { ...good, ...more } });
test('a visit is held to its bytes and its clock, for the city and for the whole first view', () => {
  assert.deepEqual(fail({}), []);
  assert.equal(fail({ criticalBytes: MAX_REVEAL_BYTES + 1 }).length, 1);
  assert.equal(fail({ cachedCriticalBytes: SECOND_REVEAL_BYTES + 1 }).length, 1);
  assert.match(fail({ cachedCityMs: SECOND_REVEAL_MS })[0], /second-load city 12000 ms/);
  assert.match(fail({ cachedCityMs: NaN })[0], /not measured/);
  assert.equal(fail({ cachedRevealMs: SECOND_WHOLE_MS }).length, 1);
});
test('both gates hold the first view to the same bytes, and the page marks the moment the probe reads', () => {
  const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  assert.equal(JSON.parse(read('scripts/perf-budget.json')).bytesBeforeReveal, MAX_REVEAL_BYTES);
  assert.ok(read('web/app.js').includes("performance.mark('city-in')") && read('scripts/load-probe.mjs').includes("'city-in'"));
});
