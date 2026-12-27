// Which trams a visitor is offered (web/boarding.js), and the radio's own rules (web/radio.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardingList, busyStops } from '../boarding.js';
import { STATIONS, pickStreams, makeRadio } from '../radio.js';

const row = (trip, o = {}) => ({ trip, x: 0, z: 0, stop: 'Trg bana J. Jelačića', standing: false, arrives: 30, leaves: null, left: 5000, ...o });

test('a tram standing at a stop comes before one that is on its way, the near one before the far', () => {
  const l = boardingList([row(1), row(2, { standing: true, leaves: 12 }), row(3, { standing: true, leaves: 12, x: 900 })]);
  assert.deepEqual(l.map(r => r.trip), [2, 3, 1]);
});

test('a tram about to shut its doors, or at the end of its way, is not worth running for', () => {
  const l = boardingList([row(1, { standing: true, leaves: 1 }), row(2, { left: 300 }), row(3)]);
  assert.deepEqual(l.map(r => r.trip), [3, 1]);
});

test('one stop alone, when it is asked for', () => {
  assert.deepEqual(boardingList([row(1), row(2, { stop: 'Zrinjevac' })], { stop: 'Zrinjevac' }).map(r => r.trip), [2]);
  assert.deepEqual(busyStops([row(1), row(2), row(3, { stop: 'Zrinjevac' }), row(4, { stop: 'Dubec', x: 9000 })]), ['Trg bana J. Jelačića', 'Zrinjevac']);
});

test('the stations asked for are there: HRT 1 and 2, Otvoreni, Antena, Extra and Yammat, all over https', () => {
  assert.deepEqual(STATIONS.map(s => s.id), ['hr1', 'hr2', 'otvoreni', 'antena', 'extra', 'yammat']);
  for (const s of STATIONS) for (const u of s.urls) assert.match(u, /^https:\/\//);
});

test('from the directory only a working Croatian https stream of that very name is taken', () => {
  const s = { countrycode: 'HR', lastcheckok: 1, hls: 0, name: 'Antena Zagreb', votes: 1, url_resolved: 'https://a/1' };
  assert.deepEqual(pickStreams([s, { ...s, votes: 9, url_resolved: 'https://a/2' }, { ...s, url_resolved: 'http://a/3' }, { ...s, countrycode: 'GR' },
    { ...s, lastcheckok: 0, url_resolved: 'https://a/4' }, { ...s, name: 'Antena 1', url_resolved: 'https://a/5' }], 'Antena Zagreb'), ['https://a/2', 'https://a/1']);
  assert.deepEqual(pickStreams(null, 'x'), []);
});

// An <audio> that plays only the addresses it is told to.
function fakeAudio(works) {
  const on = { playing: new Set(), error: new Set() }, heard = [];
  return { heard, addEventListener: (k, f) => on[k].add(f), removeEventListener: (k, f) => on[k].delete(f), pause() {}, load() {}, removeAttribute() { this.src = ''; },
    play() { const ok = works(this.src); heard.push(this.src); queueMicrotask(() => [...on[ok ? 'playing' : 'error']].forEach(f => f())); return Promise.resolve(); } };
}

test('the radio is silent until a station is pressed, asks the directory only when its own address fails, and says so when nothing plays', async () => {
  const states = [], asked = [];
  const ask = async u => { asked.push(String(u)); return { ok: true, json: async () => [{ countrycode: 'HR', lastcheckok: 1, name: 'Yammat FM', url_resolved: 'https://found/yammat' }] }; };
  const audio = fakeAudio(u => /PROGRAM1|found/.test(u)), radio = makeRadio({ audio, ask, changed: s => states.push(s.state) });
  assert.equal(radio.state, 'off');
  assert.deepEqual(asked, []);
  assert.equal(await radio.play('hr1'), true);
  assert.deepEqual(asked, [], 'its own stream answered');
  assert.equal(await radio.play('yammat'), true);
  assert.equal(asked.length, 1);
  assert.equal(await radio.play('otvoreni'), false);
  assert.equal(radio.state, 'failed');
  await radio.off();
  assert.equal(radio.state, 'off');
  assert.deepEqual(states, ['loading', 'playing', 'loading', 'playing', 'loading', 'failed', 'off']);
});

test('a second press wins over a first that is still loading', async () => {
  const audio = fakeAudio(() => true), radio = makeRadio({ audio, ask: async () => ({ ok: false }) });
  const [a, b] = await Promise.all([radio.play('hr1'), radio.play('hr2')]);
  assert.deepEqual([a, b, radio.station.id], [false, true, 'hr2']);
});
