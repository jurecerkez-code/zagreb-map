import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holdsPicture, ladder, median, refreshOf, verdict, makeQuality, crawlStep, makeStopwatch, CRAWL_MS, REST_MS, RETRY_MS, STEPS } from '../quality.js';

// A device and the page's loop over it (web/app.js), without the page: the screen beats every `hz`; a frame takes `base` ms
// plus `perMpx` for every million pixels, and is on screen at the first beat after that. `scene(t)` says what the visitor
// and the city do: { moving, tier } with the tier the loop asks for (0 as fast as it goes, 33 people, 50 a tram, Infinity).
function drive({ dpr, hz, points = 390 * 664, base = 4, perMpx = 5, start = 1, quality = null }, seconds, scene) {
  let ratio = 0;
  const seen = [], said = [], plain = [], beat = 1000 / hz;
  const q = quality ?? makeQuality({ renderer: { setPixelRatio: r => { ratio = r; } }, dpr, start, say: m => said.push(m), onLite: on => plain.push(on) });
  let due = -1, freeAt = 0, drew = false, lastBeat = 0, movedAt = -1e9, pending = null;
  for (let n = 1; n * beat < seconds * 1000; n++) {
    const now = n * beat + ((n * 7919) % 3 - 1);                 // a millisecond early or late, as a browser's clock is
    if (now < freeAt) continue;                                  // the device is busy: no beat reaches the page
    const { moving: hand = false, tier: asked = Infinity } = scene(now);
    if (hand) movedAt = now;
    const moving = now - movedAt < REST_MS;
    q.beat(now - lastBeat, drew); lastBeat = now; drew = false;
    if (now < 1500) continue;                                    // the page still opens, nothing is drawn
    if (pending && now >= pending.done) { q.cost(now - pending.from, now, pending.moving); pending = null; }
    const tier = moving ? 0 : asked;
    if (tier < Infinity && due === Infinity) due = -1;
    if (now < due - 4) continue;
    due = now + tier;
    q.frame(now, { moving, free: moving, still: tier === Infinity });
    const cost = (typeof base === 'function' ? base(q) : base) + perMpx * points * (ratio || q.ratio) ** 2 / 1e6;
    freeAt = now + cost; drew = true;
    pending ??= { from: now, done: now + cost, moving };
    seen.push({ t: now, ratio: ratio || q.ratio, moving, tier });
  }
  const of = (from, moving) => seen.filter(f => f.t > from * 1000 && f.moving === moving).map(f => f.ratio);
  return { q, seen, said, plain, of };
}
const dragging = t => t % 6000 < 2500;                             // drags for two and a half seconds of every six

test('the steps: at most two pixels a point, never under one on a fine screen, never under 0.6 on a plain one', () => {
  assert.deepEqual(ladder(3), [2, 1.75, 1.5, 1.25, 1]);
  assert.deepEqual(ladder(2), ladder(3));
  assert.deepEqual(ladder(1), [1, 0.875, 0.75, 0.625]);
  assert.ok(ladder(1.5).at(-1) >= 1 && ladder(1.5)[0] === 1.5);
  assert.deepEqual(ladder(undefined), ladder(1));
});

test('the screen\'s own rate is read from the beats nothing was drawn in', () => {
  assert.ok(Math.abs(refreshOf([]) - 16.7) < 0.1, 'unknown: sixty');
  assert.equal(refreshOf(Array(20).fill(33)), 33);
  assert.equal(refreshOf([...Array(20).fill(8), 90, 80, 70]), 8);
  assert.equal(median([]), null);
});

test('the verdict: slow is slow on any screen, and a device that keeps up with its screen has room', () => {
  const run = ms => Array(20).fill(ms);
  assert.equal(verdict(run(50), 16.7), 1);
  assert.equal(verdict(run(33), 16.7), 0, 'thirty of sixty: neither');
  assert.equal(verdict(run(17), 16.7), -1);
  assert.equal(verdict(run(33), 33), -1, 'thirty of thirty: all the screen has');
  assert.equal(verdict(run(66), 33), 1);
  assert.equal(verdict(run(90).slice(0, 5), 16.7), 0, 'five frames are a guess');
});

// The report of 2026-12-27: an iPhone on low power, the map in 0.75 pixels a point on a screen of three, for good.
test('an iPhone that saves its battery shows a sharp city, at rest, with trams in view and while it is dragged', () => {
  for (const tier of [33, 50, Infinity]) {
    const { q, of, said } = drive({ dpr: 3, hz: 30, base: 10, perMpx: 9 }, 90, t => ({ moving: dragging(t), tier }));
    assert.ok(of(0, false).every(r => r === 2), `at rest, every ${tier} ms`);
    assert.ok(of(0, true).every(r => r >= 1.75), `dragged: ${Math.min(...of(0, true))}`);
    assert.equal(q.step, 0);
    assert.equal(q.lite, false);
    assert.ok(said.length <= 2, said.join('; '));
  }
});

test('frames the page itself holds back say nothing about the device', () => {
  const { q, said } = drive({ dpr: 2, hz: 60, base: 5, perMpx: 2, start: 2 }, 60, () => ({ tier: 50 }));
  assert.equal(q.step, 2);
  assert.deepEqual(said, []);
  assert.equal(q.ratio, 2, 'and what stands still is as sharp as it gets');
});

test('a phone short of pixels: coarser while it moves, sharp when it stands, and it does not hunt up and down', () => {
  const { q, of, said } = drive({ dpr: 3, hz: 60, base: 8, perMpx: 42 }, 240, t => ({ moving: dragging(t) }));
  assert.ok(of(20, false).every(r => r === 2));
  assert.ok(Math.min(...of(20, true)) >= 1, 'never so coarse that the points show');
  assert.ok(q.step >= 1);
  assert.ok(said.length <= 14, `${said.length} changes in four minutes`);
});

test('a phone whose trouble is not the pixels keeps them, and draws less instead', () => {
  const device = { dpr: 3, hz: 60, base: q => (q.lite ? 12 : 60), perMpx: 1 };
  const { q, of, plain } = drive(device, 60, t => ({ moving: dragging(t) }));
  assert.deepEqual(plain, [true]);
  assert.ok(q.lite && of(30, true).every(r => r >= 1.75), `${Math.min(...of(30, true))}`);
});

test('a quick computer climbs to the finest, one step at a time', () => {
  const { q, said } = drive({ dpr: 2, hz: 144, points: 1440 * 900, base: 2, perMpx: 0.8, start: 2 }, 30, () => ({ moving: true }));
  assert.equal(q.step, 0);
  assert.equal(said.length, 2);
});

test('people in a still picture: when it is too much, the picture gives way by two steps and no more, and comes back', () => {
  let heavy = true;
  const { q, of } = drive({ dpr: 2, hz: 60, points: 1440 * 900, base: () => (heavy ? 80 : 6), perMpx: 6, start: 2 }, 60, t => { heavy = t < 15000; return { tier: 33 }; });
  assert.equal(Math.min(...of(0, false)), 1.5);
  assert.equal(q.rest, 0);
  assert.equal(q.lite, false);
});

test('a machine that crawls is judged by three frames, further down the slower, then drawn the plain way', () => {
  const bottom = STEPS.length - 1;
  assert.deepEqual(crawlStep(0, [900, 900]), { step: 0, lite: false }, 'two frames are no run');
  assert.deepEqual(crawlStep(0, [900, CRAWL_MS - 1, 900]), { step: 0, lite: false }, 'a stall between good frames is a stall');
  assert.deepEqual(crawlStep(0, [150, 160, 170]), { step: 1, lite: false });
  assert.deepEqual(crawlStep(0, [250, 260, 270]), { step: 2, lite: false });
  assert.deepEqual(crawlStep(0, [600, 700, 800]), { step: bottom, lite: true });
  assert.deepEqual(crawlStep(bottom, [150, 160, 170]), { step: bottom, lite: true }, 'nothing left but to draw less');
  const { q, plain } = drive({ dpr: 1, hz: 60, points: 1280 * 720, base: 300, perMpx: 700, start: 0 }, 30, t => ({ moving: t < 15000, tier: 1000 }));
  assert.deepEqual([q.step, q.lite, plain], [q.steps.length - 1, true, [true]]);
});

test('a crawl that passes (a phone learning its shaders) is forgotten', () => {
  let base = 700;
  const { q, plain, of } = drive({ dpr: 3, hz: 30, base: () => base, perMpx: 9 }, 60, t => { base = t < 4000 ? 700 : 10; return { moving: true }; });
  assert.deepEqual([q.step, q.lite, plain], [0, false, [true, false]]);
  assert.ok(of(6, true).every(r => r >= 1.75), 'within two seconds');
  const still = drive({ dpr: 3, hz: 30, base: () => base, perMpx: 9 }, 30, t => { base = t < 6000 ? 700 : 10; return { tier: 33 }; });
  assert.ok(still.of(20, false).every(r => r === 2), 'and where nobody moves the map as well');
});

test('a scale the address asks for stays', () => {
  const set = [], q = makeQuality({ renderer: { setPixelRatio: r => set.push(r) }, dpr: 3, start: 0, locked: true, say: () => assert.fail('silent') });
  for (let i = 1; i < 99; i++) { q.frame(i * 1000, { moving: i % 2 > 0 }); q.cost(1000, i * 1000, true); }
  assert.deepEqual(set, [2]);
  assert.deepEqual([q.step, q.lite, q.locked], [0, false, true]);
  assert.equal(makeQuality({ dpr: 3, start: 99 }).step, STEPS.length - 1);
  assert.equal(makeQuality({ dpr: 3, start: -3 }).step, 0);
  assert.ok(RETRY_MS > 10000);
});

test('the stopwatch asks the GPU without waiting, one frame at a time', () => {
  let done = false, open = 0;
  const gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, flush() {}, fenceSync: () => (open++, {}), deleteSync: () => open--, getSyncParameter: () => done ? 3 : 4 };
  const w = makeStopwatch(gl);
  assert.equal(w.back(5), null);
  assert.equal(w.sent(10), true);
  assert.equal(w.sent(20), false);
  assert.equal(open, 1, 'a second frame waits its turn');
  assert.equal(w.back(30), null);
  done = true;
  assert.equal(w.back(310), 300);
  assert.equal(w.back(320), null);
  assert.equal(open, 0);
  makeStopwatch({}).sent(1);                                           // an old context: no fences, no verdict, no error
});

test('while the page opens, the picture waits where it would cost the visitor time', () => {
  const at = over => holdsPicture({ opened: -1, houses: 3, ready: true, cost: 16, ...over });
  assert.equal(at({}), false, 'a quick machine shows the city arriving');
  assert.equal(at({ cost: 200 }), true, 'a slow one loads instead');
  assert.equal(at({ cost: 200, houses: 0 }), false, 'the empty sky costs nothing');
  assert.equal(at({ ready: false }), true, 'nobody waits on the driver');
  assert.equal(at({ opened: 0, cost: 200 }), true, 'the page first');
  assert.equal(at({ opened: 3, cost: 200, ready: false }), false, 'then the city, whatever it costs');
});
