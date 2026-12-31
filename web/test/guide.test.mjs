// The digital tour (web/guide.js, web/data/guide.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stay, round, viewOf, between, flightTime, stand } from '../guide.js';

const stops = JSON.parse(readFileSync(new URL('../data/guide.json', import.meta.url), 'utf8'));
const web = new URL('../', import.meta.url);
test('every stop says what it is in both languages, names its source and shows a photograph with its author', () => {
  assert.ok(stops.length >= 12 && new Set(stops.map(s => s.id)).size === stops.length);
  for (const s of stops) {
    assert.match(s.id, /^[a-z-]+$/, 'it stands in a link');
    for (const l of ['hr', 'en']) assert.ok(s[l].name && s[l].when && s[l].text.length > 60 && s[l].text.length < 330, `${s.id} ${l}`);
    assert.ok(s.src.length && s.src.every(u => u.startsWith('https://')), s.id);
    if (!s.photo) continue;
    assert.ok(existsSync(new URL(s.photo.url, web)), s.photo.url);
    assert.ok(s.photo.by && s.photo.lic && s.photo.page.startsWith('https://commons.wikimedia.org/'), s.id);
  }
});
test('the way round starts and ends gently and goes the whole way', () => {
  assert.equal(round(0), 0); assert.equal(round(1), 1); assert.ok(Math.abs(round(0.5) - 0.5) < 1e-9);
  let was = 0, pace = 0;
  for (let u = 0.01; u <= 1; u += 0.01) { const v = round(u); assert.ok(v >= was); assert.ok(Math.abs(v - was - pace) < 0.0009, `a jolt at ${u}`); pace = v - was; was = v; }
  assert.ok(stay('kratko') === 13 && stay('riječ '.repeat(200)) === 26);
});
test('a flight leaves and lands where it should, goes over the roofs when it is far and turns the short way', () => {
  const a = viewOf(stops[0], 1), b = viewOf(stops.at(-1), 0), near = viewOf(stops[1], 0);
  for (const q of ['x', 'z', 'up', 'dist', 'el']) { assert.ok(Math.abs(between(a, b, 0)[q] - a[q]) < 1e-6); assert.ok(Math.abs(between(a, b, 1)[q] - b[q]) < 1e-6); }
  assert.ok(between(a, b, 0.5).dist > 2500, 'ten kilometres to the mountain');
  assert.ok(between(a, near, 0.5).dist < 1.2 * Math.max(a.dist, near.dist), 'next door');
  const c = between({ ...a, az: 170 }, { ...a, az: -170 }, 0.5);
  assert.ok(Math.abs(c.az - 180) < 1e-6);
  assert.ok(flightTime(a, near) < 5 && flightTime(a, b) > 6 && flightTime(a, b) <= 9);
});
test('the place stands beside the card on a wide screen and over it on a tall one', () => {
  const v = { x: 0, z: 0, up: 0, dist: 100, az: 0, el: 0 }, wide = stand(v, 0, { aspect: 2, aside: 0.3 }), tall = stand(v, 0, { aspect: 0.5, below: 0.4 });
  // from the south, east is right: the camera looks to the west of it
  assert.ok(wide[0][0] < -10 && Math.abs(wide[0][1]) < 1e-9 && Math.abs(wide[1][2] - 100) < 1e-9);
  assert.ok(tall[0][1] < -10 && Math.abs(tall[0][0]) < 1e-9);
  assert.ok(viewOf({ ...v, sweep: 0 }, 0, 0.46).dist > 150, 'a phone steps back');
});
test('the tour comes with its button, its link and a clock that waits for the city', () => {
  const app = readFileSync(new URL('app.js', web), 'utf8'), page = readFileSync(new URL('index.html', web), 'utf8');
  assert.ok(page.includes('class="guide-open"') && app.includes("if (QUERY.has('tour')) openGuide(QUERY.get('tour'))"));
  assert.ok(app.includes('guide?.step(curtain.up ? 0 : dt)') && app.includes('!flight && !ride && !guide?.leads'));
});
