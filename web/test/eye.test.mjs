import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEye, SHADE, SOFT, SUN } from '../eye.js';

const DT = 0.05;
// `seen` is what the probe last answered; the eye asks it a few times a second.
const rider = (seen = null) => {
  const eye = makeEye(), probe = { seen, asks: 0, ask() { this.asks++; } };
  let now = 0;
  const ride = (seconds, how = {}) => { for (let t = 0; t < seconds; t += DT) eye.step(DT, now += DT * 1000, { probe, p: {}, ...how }); return eye.gain; };
  return { eye, probe, ride };
};
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.01, `${why}: ${a}, not ${b}`);

test('the eye opens in a shaded street and closes again in the sun', () => {
  const { probe, ride } = rider(0);
  near(ride(6), SHADE, 'in the shade');
  probe.seen = 1;
  near(ride(6), SUN, 'in the sun');
});

test('it takes a moment: a gap of sun between two houses does not flash', () => {
  const { eye, probe, ride } = rider(0), shade = ride(6);
  probe.seen = 1;
  ride(DT);
  assert.ok(shade - eye.gain < 0.08 * shade, `one frame took it from ${shade} to ${eye.gain}`);
});

test('until the shadow map has answered it is taken for sun, and it is asked four times a second at most', () => {
  const { probe, ride } = rider();
  near(ride(6), SUN, 'before an answer');
  assert.ok(probe.asks <= 25, `${probe.asks} asks in 6 s`);
});

test('rain has one light of its own, night and the view from outside none', () => {
  const { probe, ride } = rider(0);
  near(ride(6, { soft: true }), SOFT, 'in the rain');
  assert.equal(probe.asks, 0, 'no shadow to ask about');
  near(ride(6, { dark: true }), 1, 'at night');
  ride(6);
  near(ride(6, { on: false }), 1, 'from outside');
});

test('at rest it asks for no new light, and off the tram the map has its own back', () => {
  const { eye, probe, ride } = rider(0);
  ride(12);
  assert.equal(eye.step(DT, 1e6, { probe, p: {} }), false);
  assert.equal(eye.reset(), true);
  assert.equal(eye.gain, 1);
  assert.equal(eye.reset(), false);
});

test('over the city it opens only as far as the street is near', () => {
  const { probe, ride } = rider(0);
  near(ride(6, { part: 0 }), 1, 'from the air');
  assert.equal(probe.asks, 0, 'nothing is asked');
  near(ride(6, { part: 0.5 }), 1 + (SHADE - 1) / 2, 'half way down');
  near(ride(6, { part: 1 }), SHADE, 'in the street');
  near(ride(6, { part: 0 }), 1, 'and up again');
});

test('the shadow is asked about as wide as the street that is looked at', () => {
  const eye = makeEye(), asked = [], probe = { seen: 0, ask: (p, wide) => asked.push(wide) };
  eye.step(DT, 0, { probe, p: {} }); eye.step(DT, 1000, { probe, p: {}, wide: 40 });
  assert.deepEqual(asked, [3, 40]);
});
