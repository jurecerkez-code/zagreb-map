// Two trams the timetable puts on one spot stand one behind the other (web/trams.js spaceOut).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceOut, spacing, GAP, CATCH } from '../trams.js';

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
  const back = () => ({ x: 500, z: 0, heading: Math.PI });
  const l = spaceOut([tram(1, 500), { trip: 2, d: 500, x: 500, z: 3.1, heading: 0 }, { trip: 3, d: 10, ...back() }], straight(0), spacing(), 0);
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
