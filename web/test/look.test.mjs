import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLooks, OLD_KEYS, DEFAULT_LOOK } from '../look.js';
import { THEMES } from '../themes.js';

// A page for the look: its URL, its history and its localStorage, all in memory.
function page(href = 'https://husforhus.se/', stored = {}) {
  const location = new URL(href);
  const history = { calls: 0, replaceState(_state, _title, url) { this.calls++; location.href = String(url); } };
  const data = new Map(Object.entries(stored));
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k) };
  return { location, history, storage, data };
}
const fail = () => { throw new Error('SecurityError'); };
// localStorage throws in some private windows and with blocked site data.
const broken = { getItem: fail, setItem: fail, removeItem: fail };

test('there is one look, the city as it is', () => {
  assert.equal(DEFAULT_LOOK, 'foto');
  assert.ok(THEMES[DEFAULT_LOOK]);
  assert.equal(createLooks(page()).current, 'foto');
});

// pipeline/city.py's PERIODS colours are the default look's, so the pipeline's stockholm.json and
// the viewer's first paint agree.
test("city.py's PERIODS colours are the default look's period colours", () => {
  const py = readFileSync(new URL('../../pipeline/city.py', import.meta.url), 'utf8');
  const block = py.slice(py.indexOf('PERIODS = ['), py.indexOf(']', py.indexOf('PERIODS = [') + 12));
  const colours = [...block.matchAll(/^\s*\("p\d+",.*"(#[0-9a-f]{6})"\),$/gm)].map(m => m[1]);
  assert.equal(colours.length, 6, 'Zagreb has six dated construction bands');
  assert.deepEqual(colours, THEMES[DEFAULT_LOOK].periods);
});

test('a palette picked before, or in an old link, does not come back, and what it left behind is cleared', () => {
  const p = page('https://husforhus.se/?debug=1&theme=lab&lang=hr', { 'hfh-look': 'kalk', 'zagreb-real': '0', 'hfh-lang': 'hr' });
  assert.equal(createLooks(p).current, 'foto');
  assert.equal(p.location.href, 'https://husforhus.se/?debug=1&lang=hr');   // the other parameters stay
  assert.deepEqual([...p.data], [['hfh-lang', 'hr']]);
  assert.deepEqual(OLD_KEYS, ['hfh-look', 'zagreb-real']);
});

test('an address without ?theme= is left as it is', () => {
  const p = page('https://husforhus.se/?lang=hr#trg');
  createLooks(p);
  assert.equal(p.history.calls, 0);
});

test('storage that throws or is missing does not break the look', () => {
  for (const storage of [broken, null]) assert.equal(createLooks({ ...page('https://husforhus.se/?theme=paper'), storage }).current, 'foto');
});

// The page opens as the city is on every visit: nothing remembers the view by year (app.js opensReal, boot.js's picture).
test('no part of the page remembers a palette or the view by year', () => {
  for (const name of ['app.js', 'boot.js', 'switcher.js']) {
    const source = readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
    for (const key of OLD_KEYS) assert.ok(!source.includes(key), `${name}: ${key}`);
    assert.ok(!source.includes('data-look='), name);
    assert.ok(!/setItem\('zagreb-view'/.test(source), `${name}: only a test's browser is told to open by year`);
  }
});

test('atmospheres: only "none" for now, and an effect is started and stopped as it is switched', () => {
  const looks = createLooks(page());
  const atmos = looks.atmospheres;
  assert.deepEqual(atmos.items.map(a => a.id), ['none']);
  assert.equal(atmos.current, 'none');
  const calls = [];
  atmos.context = { scene: 'the scene' };
  atmos.add({ id: 'snow', name: 'Snow', start: ctx => calls.push(['start', ctx.scene]), stop: () => calls.push(['stop']) });
  const heard = [];
  atmos.subscribe(id => heard.push(id));
  assert.equal(atmos.set('snow'), true);
  assert.equal(atmos.set('rain'), false);
  assert.equal(atmos.set('none'), true);
  assert.deepEqual(calls, [['start', 'the scene'], ['stop']]);
  assert.deepEqual(heard, ['snow', 'none']);
  assert.equal(looks.current, DEFAULT_LOOK); // the look is a separate choice
});
