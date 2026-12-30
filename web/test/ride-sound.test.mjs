// What the ride sounds like (web/ride-sound.js), heard by a graph that only writes down what it is told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRideSound, pitchAt, jointsBetween, squealAt } from '../ride-sound.js';

function fake() {
  const made = [], param = v => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.top = Math.max(this.top ?? 0, x); }, exponentialRampToValueAtTime() {} });
  const node = kind => { const n = { kind, to: [], gain: param(1), frequency: param(440), Q: param(1), playbackRate: param(1), connect(o) { this.to.push(o); return o; }, start(t, at) { this.started = t ?? 0; this.once = at !== undefined || this.once; }, stop() { this.once = true; } }; made.push(n); return n; };
  class Context {
    constructor() { this.sampleRate = 1000; this.currentTime = 0; this.state = 'running'; this.destination = { kind: 'out' }; }
    createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
    createGain() { return node('gain'); } createBiquadFilter() { return node('filter'); }
    createBufferSource() { return node('noise'); } createOscillator() { return node('tone'); }
    resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  }
  const sound = makeRideSound({ Context, speech: null });
  sound.start();
  const all = made.length;
  // The passing sounds since the last ask: what was started to be stopped again.
  let from = all;
  return { sound, made, passing(kind) { const l = made.slice(from).filter(n => n.kind === kind && n.once); from = made.length; return l; } };
}

test('the drives climb with the speed, the joints come one by one, and the flanges squeal in tight bends only', () => {
  assert.ok(pitchAt(10) > pitchAt(2));
  assert.equal(jointsBetween(17, 18), 1);
  assert.equal(jointsBetween(18, 30), 0);
  assert.equal(squealAt(8, 1 / 300), 0, 'a wide bend');
  assert.equal(squealAt(0.5, 1 / 20), 0, 'a crawl');
  assert.ok(squealAt(5, -1 / 22) > 0.8 && squealAt(5, 1 / 22) <= 1);
});

test('a door is heard while it moves and when it shuts, and the street comes in by it', () => {
  const { sound, made, passing } = fake(), at = { v: 0, along: 100, stop: { id: 'A1', words: null } };
  const loud = () => made.filter(n => n.kind === 'gain').map(n => n.gain.value);
  sound.step({ ...at, door: 0 });
  const shut = loud();
  passing('noise');
  sound.step({ ...at, door: 0.5 });
  const moving = loud();
  assert.ok(moving.reduce((a, b) => a + b) > shut.reduce((a, b) => a + b) + 0.05, 'the motor and the street');
  assert.equal(passing('noise').length, 0, 'no thud on the way');
  sound.step({ ...at, door: 1 });
  assert.equal(passing('noise').length, 1);
  sound.step({ ...at, door: 1 });
  assert.equal(passing('noise').length, 0, 'an open door is still');
  sound.step({ ...at, door: 0.4 }); sound.step({ ...at, door: 0 });
  assert.equal(passing('noise').length, 1, 'it shuts with one thud');
});

test('a STOP button rings once before a stop, and not before every one', () => {
  const { sound, passing } = fake();
  let rung = 0;
  passing('tone');
  for (let k = 0; k < 40; k++) {
    const stop = { id: `Stanica ${k}`, words: null };
    for (const arrives of [40, 12, 8, 4, 1]) sound.step({ v: 6, along: 0, arrives, stop });
    const n = passing('tone').length;
    assert.ok(n === 0 || n === 2, `${n} tones at stop ${k}`);
    rung += n / 2;
  }
  assert.ok(rung > 18 && rung < 38, `${rung} of 40`);
});

test('muted, nothing passing is started', () => {
  const { sound, passing } = fake();
  sound.set(false);
  passing('tone');
  for (const leaves of [6, 3, 2, 1.5]) sound.step({ v: 0, along: 0, leaves, arrives: null, stop: { id: 'x', words: null }, door: 1 });
  for (const arrives of [12, 8]) sound.step({ v: 5, along: 0, arrives, stop: { id: 'y', words: null } });
  assert.equal(passing('tone').length, 0);
});
