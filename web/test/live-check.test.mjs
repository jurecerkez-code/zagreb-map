import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = name => readFile(new URL(`../../.github/workflows/${name}`, import.meta.url), 'utf8');

test('the live snapshot is watched on a schedule, and an outage at ZET holds no pull request', async () => {
  const [ci, check] = await Promise.all([workflow('ci.yml'), workflow('live-check.yml')]);
  assert.doesNotMatch(ci, /trams_probe/);
  assert.match(check, /run: node scripts\/trams_probe\.mjs\s*$/);
  assert.match(check, /^ {2}schedule:\n {4}- cron: /m);
  assert.doesNotMatch(check, /pull_request|push:|continue-on-error|\|\| true/);
});
