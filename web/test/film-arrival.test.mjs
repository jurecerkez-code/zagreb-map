import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S } from '../unknown.js';
import { WAVE_S } from '../fall.js';
import { cityFirst, restOf } from '../quality.js';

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
const arriveSource = source('const arrive = (ms = 0)', "controls.addEventListener('change'");
const rateSource = source('  const moving = cameraMoves(now)', '  updateLods();');

// Drive the actual unknown and rate-decision functions through the production frame order. renderer.render is the
// observational seam: reaching uShowUnknown = 1 in cheap steps after the last due frame does not satisfy these tests.
function unknownDrawLifecycle({ playing = true, pref = 'auto', shown = 0, settled = true, cost = 16 } = {}) {
  const env = {
    uniforms: { uYearFrom: { value: 1199 }, uYear: { value: 2026 }, uShowUnknown: { value: shown }, uReal: { value: 0 }, uFilm: { value: { x: 0 } },
      uLast: { value: { x: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } } },
    config: { yearMin: 1200, yearMax: 2026, tiles: [0] }, maskTarget: [true],
    calm: { matches: false }, easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S, WAVE_S, controls: { target: { x: 5, z: -7 } },
    filmNote: { hidden: true, textContent: '' }, T: id => id,
    store: {}, writePref() {}, syncUnknownSwitch() {}, drawHist() {},
    clearTimeout() {}, setTimeout() { return 1; },
    postcard: { on: false }, camera: {}, trams: null, ride: null,
    quality: { frame() {} }, stepHoverTips() {}, cameraMoves: () => false,
    realWant: 0, life: null, mapRevealed: true, loaded: 1, frameMs: [16],
    draws: [], curtain: { up: false }, cityFirst, restOf,
  };
  const coveredSource = app.match(/covered: (.+?) \}\)\) return;/)[1];
  const factory = new Function('env', `
    const { uniforms, config, maskTarget, calm, easeShown, prefAfterClick, unknownShown, UNKNOWN_IN_S, WAVE_S, controls, filmNote, T, store, writePref,
      syncUnknownSwitch, drawHist, clearTimeout, setTimeout, postcard, camera, trams, ride, quality, cameraMoves,
      stepHoverTips, realWant, life, mapRevealed, loaded, frameMs, draws, curtain, cityFirst, restOf } = env;
    let playing = ${playing}, unknownPref = ${JSON.stringify(pref)}, unknownSolo = false, unknownWas = null;
    let arrivalTimer = null, dirtyUntil = 0, frameDue = -1, weatherMoved = false, lastDueAt = 0, due = 0, peeking = 0;
    let arrivedUntil = 0, settled = ${settled}, drew = false, drewAt = -Infinity, drawnMs = ${cost}, pace = 0;
    let now = 0, lastFrameAt = null;
    const performance = { now: () => now };
    ${invalidateSource}
    ${arriveSource}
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
      if (${coveredSource}) return;   // web/quality.js holds the picture then: its own test
      ${rateSource}
      renderer.render();
    }
    let elapsed = 0;
    frame(elapsed);
    return { uniforms, draws, flipUnknown, invalidate, arrive, all() { settled = true; }, peek(n) { peeking = n; invalidate(400); }, curtain,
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

test('while the city loads on a slow device what arrives waits its turn for a frame, and the hand does not', () => {
  const load = over => {
    const map = unknownDrawLifecycle({ playing: false, pref: 'show', shown: 1, settled: false, ...over });
    map.run(100);
    // a layer comes in every fifth of a second, and each wants to be seen
    return { map, drawn(ms) { const before = map.draws.length; for (let t = 0; t < ms; t += 200) { map.arrive(100); map.run(200); } return map.draws.length - before; } };
  };
  const slow = load({ cost: 100 });
  assert.ok(slow.drawn(4000) <= 10, 'a frame that takes 100 ms, and four times that for the city');
  slow.map.invalidate(500);
  assert.ok(slow.drawn(400) > 20, 'the hand gets every frame');
  slow.map.run(200);
  assert.ok(slow.drawn(2000) <= 6, 'and when it rests the city goes on');
  const before = slow.map.draws.length;
  slow.map.arrive(100); slow.map.all(); slow.map.run(50);
  assert.ok(slow.map.draws.length > before, 'the last layer is drawn at once');
  assert.ok(load({ cost: 16 }).drawn(1000) > 25, 'a fast device never notices');
});

test('behind the loading bar just the pictures asked for are drawn, and the map is drawn when it goes', () => {
  const map = unknownDrawLifecycle({ playing: false, pref: 'show', shown: 1, settled: false });
  map.curtain.up = true;
  map.run(100);
  const before = map.draws.length;
  for (let t = 0; t < 2000; t += 200) { map.arrive(100); map.run(200); }
  assert.equal(map.draws.length, before, 'nobody sees them');
  map.peek(1); map.run(400);
  assert.equal(map.draws.length, before + 1, 'one was asked for');
  map.curtain.up = false; map.invalidate(400); map.run(200);
  assert.ok(map.draws.length > before + 5);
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

test('the shadows are drawn again for a house near the middle, not for a square at the edge of the city', () => {
  const run = new Function('THREE', `
    const ride = null, camera = { position: { distanceTo: () => 1000 } }, controls = { target: {} }, config = { tileSize: 500 }, shadowAt = { x: 100, z: -200 };
    let housesMoved = 0;
    ${source('function houseMoved(', '\nlet carpet')}
    return (x, z) => { const before = housesMoved; houseMoved({ x, z }); return housesMoved > before; };`)({ MathUtils: { clamp: (v, a, b) => Math.min(b, Math.max(a, v)) } });
  assert.ok(run(0, -500), 'the square one looks at');
  assert.ok(run(1500, -500) && run(-2000, -500), 'one whose tower throws its shadow in');
  assert.ok(!run(8000, -500) && !run(0, 6000), 'the edge of the city');
});
