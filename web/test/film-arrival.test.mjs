import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S } from '../unknown.js';
import { WAVE_S } from '../fall.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const source = (startMarker, endMarker) => {
  const start = app.indexOf(startMarker);
  const end = app.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `cannot isolate ${startMarker}`);
  return app.slice(start, end);
};
const showArrivalSource = source('function showFilmArrival()', 'function startPlay(');
const unknownNowSource = source('function unknownNow()', 'uniforms.uShowUnknown.value =');
const stepUnknownSource = source('function stepUnknown(dt)', '// The switch changes in place');
const flipUnknownSource = source('function flipUnknown()', '// ---------- Facing north');
const invalidateSource = source('const invalidate = (ms = 0)', '// Something has come in from the network');
const rateSource = source('  const moving = cameraMoves(now)', '  updateLods();');

// Drive the actual unknown and rate-decision functions through the production frame order. renderer.render is the
// observational seam: reaching uShowUnknown = 1 in cheap steps after the last due frame does not satisfy these tests.
function unknownDrawLifecycle({ playing = true, pref = 'auto', shown = 0 } = {}) {
  const env = {
    uniforms: { uYearFrom: { value: 1199 }, uYear: { value: 2026 }, uShowUnknown: { value: shown }, uReal: { value: 0 },
      uLast: { value: { x: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } } },
    config: { yearMin: 1200, yearMax: 2026, tiles: [0] }, maskTarget: [true],
    calm: { matches: false }, easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S, WAVE_S, controls: { target: { x: 5, z: -7 } },
    filmNote: { hidden: true, textContent: '' }, T: id => id,
    store: {}, writePref() {}, syncUnknownSwitch() {}, drawHist() {},
    clearTimeout() {}, setTimeout() { return 1; },
    postcard: { on: false }, camera: {}, trams: null, ride: null,
    quality: { frame() {} }, stepHoverTips() {}, cameraMoves: () => false,
    realWant: 0, life: null, mapRevealed: true, loaded: 1, frameMs: [16],
    draws: [],
  };
  const factory = new Function('env', `
    const { uniforms, config, maskTarget, calm, easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S, WAVE_S, controls, filmNote, T, store, writePref,
      syncUnknownSwitch, drawHist, clearTimeout, setTimeout, postcard, camera, trams, ride, quality, cameraMoves,
      stepHoverTips, realWant, life, mapRevealed, loaded, frameMs, draws } = env;
    let playing = ${playing}, unknownPref = ${JSON.stringify(pref)}, unknownSolo = false, unknownWas = null;
    let arrivalTimer = null, dirtyUntil = 0, frameDue = -1, weatherMoved = false, lastDueAt = 0, due = 0;
    let arrivedUntil = 0, settled = true, drew = false, drawnMs = 16;
    let now = 0, lastFrameAt = null;
    const performance = { now: () => now };
    ${invalidateSource}
    ${unknownNowSource}
    ${stepUnknownSource}
    ${showArrivalSource}
    ${flipUnknownSource}
    const renderer = { render() {
      draws.push({ at: now, unknown: uniforms.uShowUnknown.value, playing });
    } };
    function frame(at) {
      now = at;
      const dt = lastFrameAt === null ? 0 : (now - lastFrameAt) / 1000;
      lastFrameAt = now;
      stepUnknown(dt);
      if (playing) {
        if (now >= 1000) { playing = false; showFilmArrival(); }
        else invalidate(150); // the final film orbit's normal controls-change wake-up
      }
      ${rateSource}
      renderer.render();
    }
    let elapsed = 0;
    frame(elapsed);
    return { uniforms, draws, flipUnknown, invalidate,
      run(ms) {
        const end = elapsed + ms;
        while (elapsed < end - 1e-9) { elapsed = Math.min(end, elapsed + 1000 / 60); frame(elapsed); }
      },
      get dirtyUntil() { return dirtyUntil; }, get frameDue() { return frameDue; },
    };
  `);
  return factory(env);
}

test('a natural film arrival draws the final undated rise, not only its offscreen uniform', () => {
  const film = unknownDrawLifecycle();
  film.run(1000 + WAVE_S * 500);
  assert.equal(film.uniforms.uLast.value.z, 1, 'the last wave runs');
  assert.ok(Math.abs(film.uniforms.uShowUnknown.value - 0.5) < 0.02, 'half its time, half the wave');
  film.run(WAVE_S * 500 + 1000);
  assert.equal(film.uniforms.uLast.value.z, 0, 'and is over once everything stands');
  const last = film.draws.at(-1);
  assert.equal(film.uniforms.uShowUnknown.value, 1, 'cheap steps settle the value even after the map idles');
  assert.equal(last.playing, false, 'the film completed naturally');
  assert.equal(last.unknown, 1,
    `the last actual render must show the completed rise; last draw ${JSON.stringify(last)}`);
});

test('a map at rest draws again for a drag, a resize or a tile, and then rests again', () => {
  const map = unknownDrawLifecycle({ playing: false, pref: 'show', shown: 1 });
  map.run(100);
  assert.equal(map.frameDue, Infinity);
  const before = map.draws.length;
  map.run(1000);
  assert.equal(map.draws.length, before, 'nothing moves, nothing is drawn');
  map.invalidate(150);
  map.run(400);
  assert.ok(map.draws.length > before + 5, 'the hand on the map gets its frames');
  assert.equal(map.frameDue, Infinity);
});

test('unknown switches wake an idle map through both the sink and the rise', () => {
  const map = unknownDrawLifecycle({ playing: false, pref: 'show', shown: 1 });
  map.run(100);
  assert.equal(map.frameDue, Infinity, 'start from a genuinely idle scheduler');
  map.flipUnknown();
  map.run(1200);
  assert.equal(map.draws.at(-1).unknown, 0, 'renderer.render draws the fully hidden state');
  map.flipUnknown();
  map.run(1600);
  assert.equal(map.draws.at(-1).unknown, 1, 'renderer.render draws the fully risen state');
});
