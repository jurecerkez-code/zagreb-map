// Two trams the timetable puts on one spot stand one behind the other (web/trams.js spaceOut).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceOut, spacing, GAP, CATCH, bodyOf, touching } from '../trams.js';

const straight = z => (trip, d) => ({ x: d, z, heading: 0 });
const tram = (trip, d, place = straight(0)) => ({ trip, d, ...place(trip, d) });

test('of two trams at one stop the later waits a tram behind', () => {
  const l = spaceOut([tram(7, 500), tram(3, 490)], straight(0), spacing(), 0);
  assert.equal(l[0].d, 500);
  assert.ok(Math.abs(l[1].d - (500 - GAP)) < 0.02);
  assert.ok(Math.abs(l[1].held - (490 - 500 + GAP)) < 0.02);
});

test('three on one spot queue up, and exactly level ones too', () => {
  const l = spaceOut([tram(1, 300), tram(2, 300), tram(3, 300)], straight(0), spacing(), 0);
  const d = l.map(e => e.d).sort((a, b) => b - a);
  assert.ok(d[0] - d[1] >= GAP - 0.02 && d[1] - d[2] >= GAP - 0.02, d.join());
});

test('the other track and the other direction are nobody\'s queue', () => {
  const track = (trip, d) => [{ x: d, z: 0, heading: 0 }, { x: d, z: 3.1, heading: 0 }, { x: 510 - d, z: 0, heading: Math.PI }][trip - 1];
  const l = spaceOut([tram(1, 500, track), tram(2, 500, track), tram(3, 10, track)], track, spacing(), 0);
  assert.deepEqual(l.map(e => e.held), [0, 0, 0]);
});

test('the one behind never rolls back, never leaps, and is on time again once the first has left', () => {
  const state = spacing(), place = straight(0), dt = 0.1;
  let was = null, most = 0;
  // The first stands at 400 for 30 s and leaves at 8 m/s; the second is due there at 10 s and leaves at 20 s.
  for (let t = 0; t < 90; t += dt) {
    const first = t < 30 ? 400 : 400 + 8 * (t - 30), second = t < 10 ? 320 + 8 * t : t < 20 ? 400 : 400 + 8 * (t - 20);
    const [, b] = spaceOut([tram(1, first), tram(2, Math.min(second, 700))], place, state, dt);
    if (was !== null) { assert.ok(b.d >= was - 1e-6, `rolls back at ${t}`); assert.ok(b.d - was <= CATCH * dt + 1e-6, `leaps at ${t}`); }
    if (t < 29) assert.ok(first - b.d >= GAP - 0.05, `too near at ${t}`);
    was = b.d; most = Math.max(most, b.held);
  }
  assert.ok(most > 30);
  assert.equal(was, 700);
});

test('a tram alone keeps its own time to the centimetre', () => {
  const state = spacing();
  for (let t = 0; t < 5; t++) assert.equal(spaceOut([tram(4, 100 + t * 9)], straight(0), state, 1)[0].held, 0);
});

// Two tracks that join: trip 1's is straight along x; trip 2's comes in on a 25 m bend from the side and joins it at 500.
const joining = (trip, d) => {
  if (trip === 1 || d >= 500) return { x: d, z: 0, heading: 0 };
  const a = (500 - d) / 25;
  return a < Math.PI / 2 ? { x: 500 - 25 * Math.sin(a), z: 25 * (1 - Math.cos(a)), heading: -a } : { x: 475, z: 25 + (500 - d - 25 * Math.PI / 2), heading: -Math.PI / 2 };
};

test('where two tracks join one tram lets the other go first: they never stand in each other', () => {
  for (const lead of [-25, -9, 0, 6, 14, 30]) {
    const state = spacing(), dt = 0.1, was = new Map();
    let near = 0;
    for (let t = 0; t < 80; t += dt) {
      const own = [440 + 7 * t, 440 + lead + 7 * t].map(d => Math.min(d, 900));
      const l = spaceOut(own.map((d, i) => ({ trip: i + 1, d, ...joining(i + 1, d) })), joining, state, dt);
      if (t > 0) for (const e of l) {
        assert.ok(e.d >= was.get(e.trip) - 1e-6, `lead ${lead}: rolls back at ${t.toFixed(1)}`);
        assert.ok(e.d - was.get(e.trip) <= CATCH * dt + 1e-6, `lead ${lead}: leaps at ${t.toFixed(1)}`);
      }
      for (const e of l) was.set(e.trip, e.d);
      if (Math.abs(l[0].d - l[1].d) < 60) near++;
      if (t < 60) assert.equal(touching(bodyOf(joining, 1, l[0].d), bodyOf(joining, 2, l[1].d), 2.2), null, `lead ${lead}: in each other at ${t.toFixed(1)} s, ${l.map(e => e.d.toFixed(1))}`);
    }
    assert.ok(near > 50, 'they did meet');
    assert.ok(Math.max(...was.values()) === 900 && Math.min(...was.values()) >= 900 - GAP - 0.1, `lead ${lead}: both arrive, ${[...was.values()]}`);
  }
});

test('trams that pass head on do not wait for each other, however near their tracks are drawn', () => {
  const pass = (trip, d) => (trip === 1 ? { x: d, z: 0, heading: 0 } : { x: 1000 - d, z: 2, heading: Math.PI });
  const l = spaceOut([{ trip: 1, d: 500, ...pass(1, 500) }, { trip: 2, d: 495, ...pass(2, 495) }], pass, spacing(), 0);
  assert.deepEqual(l.map(e => e.held), [0, 0]);
});
