import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeOpening, viewBetween, glide, OPENING, OPENING_RULE } from '../opening.js';

const run = (o, from, to, dt = 16, how = { ready: true, cost: 10 }) => { const out = []; for (let t = from; t <= to; t += dt) out.push(o.step(t, how)); return out; };

test('it waits for the colours, glides once and is over', () => {
  const o = makeOpening({ asked: true });
  assert.ok(run(o, 0, 5000, 16, { ready: false, cost: 10 }).every(k => k === null));
  const ks = run(o, 5016, 5016 + OPENING_RULE.seconds * 1000 + 64).filter(k => k !== null);
  assert.equal(ks[0], 0); assert.equal(ks.at(-1), 1);
  assert.ok(ks.every((k, i) => !i || k >= ks[i - 1]), 'never backwards');
  assert.equal(o.state, 'over');
  assert.equal(o.step(1e6, { ready: true, cost: 10 }), null, 'and does not come again');
});

test('not when it was not asked for, not on a slow machine, not after a long wait, not after a touch', () => {
  assert.equal(makeOpening({ asked: false }).step(0, { ready: true, cost: 5 }), null);
  assert.ok(run(makeOpening({ asked: true }), 0, 20000, 100, { ready: true, cost: 90 }).every(k => k === null));
  const late = makeOpening({ asked: true }); late.step(0, { ready: false, cost: 10 });
  assert.equal(late.step(OPENING_RULE.before + 1, { ready: true, cost: 10 }), null); assert.equal(late.state, 'over');
  const touched = makeOpening({ asked: true }); run(touched, 0, 3000); assert.equal(touched.state, 'glides'); touched.stop();
  assert.equal(touched.step(3016, { ready: true, cost: 10 }), null);
});

test('a stumble holds the camera instead of jumping; a machine that keeps stumbling is left alone', () => {
  const o = makeOpening({ asked: true }); run(o, 0, 3000);
  const a = o.step(3008, { ready: true, cost: 10 }), b = o.step(3508, { ready: true, cost: 10 });
  assert.ok((b - a) * OPENING_RULE.seconds < 0.11);
  for (let i = 0, t = 4000; i < 6; i++, t += 300) o.step(t, { ready: true, cost: 10 });
  assert.equal(o.state, 'over');
});

test('the way starts and ends exactly at its two views, and rests at both', () => {
  const home = { azimuth: 20, elevation: 32, span: 1100, x: 150, z: -190, y: 3 }, end = { ...OPENING, y: 9 };
  const near = (p, q) => { for (const k of Object.keys(q)) assert.ok(Math.abs(p[k] - q[k]) < 1e-9, k); };
  near(viewBetween(home, end, 0), home); near(viewBetween(home, end, 1), end);
  assert.ok(glide(0.01) < 1e-5 && 1 - glide(0.99) < 1e-5);
});

test('the page gives it only to a bare address, and gives the camera back at the first touch', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("asked: !location.search.replace(/^\\?(lang=\\w+)?$/, '') && !location.hash && !calm.matches"));
  for (const e of ['pointerdown', 'wheel', 'keydown']) assert.ok(app.includes(`'${e}'`));
  assert.match(app, /opening\.stop\(\)/);
});
