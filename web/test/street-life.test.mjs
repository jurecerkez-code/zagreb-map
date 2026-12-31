// The people, the cars, the wires and the walls of the real street: their files and their pure parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { BONE, CLIPS, parsePeople, poseBones, strideOf } from '../people.js';
import { parseCars } from '../cars.js';
import { SEATS, sitsAt } from '../street.js';
import { idm, laneOff, busyness, tramAt, stepAside, CLEAR } from '../traffic.js';
import { layout, CONTACT, SPAN } from '../wires.js';
import { shownHour } from '../sun.js';
import { STYLES, PLASTER, HOUSE, styleOf, markLooks, markStoreys, readLooks, KIND_FLOAT, PAINT_FLOAT, STYLE_GLSL } from '../walls.js';

const model = f => new URL(`../models/${f}`, import.meta.url);
const open = f => { const b = gunzipSync(readFileSync(model(f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const raw = open('people.bin.gz'), n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
const parents = head.bones.map(b => b[1]), joints = p => head.bones.map((_, b) => p.joints.slice(b * 3, b * 3 + 3));
const at = (rows, J, b) => [0, 1, 2].map(r => { const o = b * 12 + r * 4; return rows[o] * J[b][0] + rows[o + 1] * J[b][1] + rows[o + 2] * J[b][2] + rows[o + 3]; });

test('the files the street loads stay small: people, their skins, cars and facades under 1.6 MB together', () => {
  const sum = ['people.bin.gz', 'people.webp', 'cars.bin.gz', 'cars.png', 'facade-colour.webp', 'facade-mask.webp', 'facade-normal.webp', 'wall-kinds.json'].reduce((s, f) => s + statSync(model(f)).size, 0);
  assert.ok(sum < 1.6e6, `${sum} bytes`);
  assert.ok(parsePeople(raw).people.length >= 6);
  assert.ok(parseCars(open('cars.bin.gz')));
});

test('who walks or stands lets the arms hang: hands below the hips\' height and close to the side', () => {
  for (const p of head.people) for (const clip of ['walk', 'stand']) for (let t = 0; t < 1; t += 0.125) {
    const J = joints(p), { rows } = poseBones(J, parents, clip, t);
    for (const [arm, hand] of [[BONE.armL, BONE.handL], [BONE.armR, BONE.handR]]) {
      const a = at(rows, J, arm), h = at(rows, J, hand);
      assert.ok(a[1] - h[1] > 0.36, `${p.name} ${clip} ${t}: the hand is ${(a[1] - h[1]).toFixed(2)} m under the shoulder`);
      assert.ok(Math.abs(h[2] - a[2]) < 0.34, `${p.name} ${clip} ${t}: the hand is ${(h[2] - a[2]).toFixed(2)} m before it`);
    }
  }
});

test('a foot always stands on the ground, and a stride is a stride', () => {
  for (const p of head.people) {
    const J = joints(p);
    for (let t = 0; t < 1; t += 0.05) {
      const low = Math.min(...poseBones(J, parents, 'walk', t).soles.flat().map(q => q[1]));
      assert.ok(Math.abs(low) < 1e-6, `${p.name} at ${t}: ${low}`);
    }
    const s = strideOf(J, parents);
    assert.ok(s > 1.0 && s < 1.9, `${p.name}: ${s} m`);
  }
  assert.ok(CLIPS);
});

test('a car keeps its distance: it brakes for one that stands and pulls away on an empty street', () => {
  assert.ok(idm(12, 13.9, 6, 0) < -2);
  assert.ok(idm(0, 13.9, 1e4, 0) > 1.2);
  // Driven at a wall it stops short of it.
  let x = 0, v = 13.9;
  for (let t = 0; t < 40; t += 0.05) { v = Math.max(0, v + idm(v, 13.9, 100 - x, 0) * 0.05); x += v * 0.05; }
  assert.ok(x > 90 && x < 100 && v < 0.3, `${x} ${v}`);
  assert.ok(typeof laneOff === 'function' && SEATS.length === 41);
  assert.ok(busyness(17, 300) > busyness(3, 300));
});

test('the contact wire runs over every rail at the pantograph\'s height, tied every span to a house or a pole', () => {
  const rails = Array.from({ length: 20 }, (_, i) => [i * 20, 0, (i + 1) * 20, 0]);
  const bare = layout(rails, { over: () => 0, ground: x => x * 0.01 });
  const contact = bare.wires.filter(w => w[2] === 0 && w[5] === 0 && Math.abs(w[1] - w[0] * 0.01 - CONTACT) < 1e-9);
  assert.equal(contact.length, rails.length);
  assert.ok(bare.poles.length >= Math.floor(400 / SPAN), 'no house near: poles');
  const town = layout(rails, { over: (x, z) => (Math.abs(z) > 7 ? 18 : 0), ground: () => 0 });
  assert.ok(town.poles.length < bare.poles.length, 'houses on both sides carry the wires themselves');
  for (const p of bare.poles) assert.ok(Math.abs(p[2]) > 1.5, 'no pole stands on the track');
});

test('a wall takes the type of its year; an undated one that of its place', () => {
  assert.equal(PLASTER.length, STYLES.length);
  for (let i = 0; i < STYLES.length - 1; i++) if (Number.isFinite(STYLES[i].until) && i < 5) assert.equal(styleOf({ year: STYLES[i].until - 1, top: 20, r: 3000 }), i);
  assert.equal(styleOf({ top: 6, r: 5000 }), HOUSE);
  assert.ok(styleOf({ top: 18, r: 400, seed: 0.1 }) <= 2, 'the old town');
  assert.ok(styleOf({ top: 30, r: 5000, seed: 0.9 }) === 3, 'a slab of flats');
  assert.match(STYLE_GLSL, /styleOf/);
});

test('what a photograph or a floor count says of a building lands on that building alone', () => {
  const attr = new Float32Array(4 * 12);
  [70, 71, 72, 73].forEach((g, b) => { attr[b * 12 + 3] = g; });
  assert.deepEqual([...readLooks({ church: [70], hall: [60, 10, 5] })].map(([g, l]) => [g, l.kind]), [[60, 7], [70, 2], [75, 7]], 'halls are listed by their distance from the one before; a church stays one');
  const looks = readLooks({ church: [70], seen: [[71, 'ff8000', 0, 3, 6.5], [73, '', -1, 1, 0]] });
  assert.equal(markLooks(attr, 4, looks), 3);
  assert.deepEqual([0, 1, 2, 3].map(b => attr[b * 12 + KIND_FLOAT]), [2, 3 + 10 + 1300, 0, 1]);
  assert.deepEqual([0, 1, 2, 3].map(b => attr[b * 12 + PAINT_FLOAT]), [0, 1 + 0xff8000, 0, 0]);
  const floors = { 70: null, 71: { height: 30, floors: 10 }, 72: { height: 21, floors: 6 }, 73: { height: 40, floors: 1 } };
  assert.equal(markStoreys(attr, 4, g => floors[g]), 1);
  assert.equal(attr[2 * 12 + KIND_FLOAT], 700, 'three and a half metres a storey');
  assert.equal(attr[12 + KIND_FLOAT], 1313, 'the photograph said it better');
  assert.equal(attr[3 * 12 + KIND_FLOAT], 1, 'forty metres are no storey');
});

test('the list of known walls names real buildings, each once', () => {
  const k = JSON.parse(readFileSync(model('wall-kinds.json'), 'utf8')), ids = k.seen.map(s => s[0]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [gid, hex, style, kind, storey] of k.seen) {
    assert.ok(Number.isInteger(gid) && gid >= 0 && gid < 298675 && /^([0-9a-f]{6})?$/.test(hex) && style >= -1 && style < STYLES.length && [0, 1, 2, 3, 7].includes(kind), JSON.stringify([gid, hex, style, kind]));
    assert.ok(storey === 0 || (storey >= 2.4 && storey <= 7.5));
  }
});

test('who holds a strap in the tram has a hand at it, and stands in the aisle', async () => {
  const { gunzipSync } = await import('./unpack.mjs');
  const { parsePeople, gripOf, GRIP } = await import('../people.js');
  const { atStrap, STRAPS } = await import('../street.js');
  const { RAIL } = await import('../tram-plan.js');
  const g = gunzipSync(readFileSync(new URL('../models/people.bin.gz', import.meta.url)));
  const { people, parents } = parsePeople(g.buffer.slice(g.byteOffset, g.byteOffset + g.length));
  for (const p of people) {
    const grip = gripOf(p.joints, parents);
    assert.ok(Math.abs(grip[1] - GRIP) < 0.06, `${p.name}: the hand is ${grip[1].toFixed(2)} m up`);
    for (const y of [0.4, -0.4]) for (const turn of [-0.5, 0, 0.5]) {
      const at = atStrap({ s: 1, x: 0.05, y }, turn, grip), f = [Math.cos(at.h), -Math.sin(at.h)], l = [Math.sin(at.h), Math.cos(at.h)];
      const hand = [0, 1].map(k => [at.x, at.y][k] + grip[2] * f[k] + grip[0] * l[k]);
      assert.ok(Math.abs(hand[1] - Math.sign(y) * RAIL.y) < 1e-9);
      assert.ok(STRAPS[1][y > 0 ? 1 : 0].some(x => Math.abs(x - hand[0]) < 1e-9));
      assert.ok(Math.abs(at.y) < 0.45, `stands ${at.y.toFixed(2)} m off the middle`);
    }
  }
});

// A tram whose front section's middle is at the origin, coming along +x at 8 m/s.
const tramBox = (speed = 8) => [{ x: 0, z: 0, fx: 1, fz: 0, half: 3.7, front: true, e: { speed } }, { x: -7, z: 0, fx: 1, fz: 0, half: 3.5, front: false, e: { speed } }];

test('who is on the rails when a tram comes steps off them, to the side they stand on or are crossing to', () => {
  const o = {};
  stepAside(tramBox(), 25, 0.4, 0, 1.3, o);                    // walking along the track, a little to its right
  assert.ok(Math.abs(0.4 + o.z - CLEAR) < 1e-9 && Math.abs(o.x) < 1e-9, JSON.stringify(o));
  stepAside(tramBox(), 25, -0.4, 0, 1.3, o);
  assert.ok(Math.abs(-0.4 + o.z + CLEAR) < 1e-9, JSON.stringify(o));
  stepAside(tramBox(), 25, -0.4, Math.PI / 2, 1.3, o);         // crossing towards +z: on, not back
  assert.ok(Math.abs(-0.4 + o.z - CLEAR) < 1e-9, JSON.stringify(o));
  stepAside(tramBox(), 60, 0, 0, 1.3, o);                      // far off, or behind it, nobody moves
  assert.deepEqual(o, { x: 0, z: 0 });
  stepAside(tramBox(), 25, 3, 0, 1.3, o);
  assert.deepEqual(o, { x: 0, z: 0 });
});

test('nobody steps out before a tram that will be there in a few seconds; one that stands at its stop holds no one', () => {
  assert.ok(tramAt(tramBox(), 25, 0, 1.1, 4));
  assert.equal(tramAt(tramBox(0), 25, 0, 1.1, 4), undefined);
  assert.equal(tramAt(tramBox(), 60, 0, 1.1, 4), undefined);
  // A car across the track waits; one that drives ahead of the tram, the same way, drives on.
  assert.ok(tramAt(tramBox(), 15, 0, 0.9, 2.5, Math.PI / 2));
  assert.equal(tramAt(tramBox(), 15, 0, 0.9, 2.5, 0), undefined);
});

test('the streets are as busy as the light says: an afternoon in the golden look at midnight, an evening at Night', () => {
  const midnight = new Date('2026-12-26T23:30:00Z'), noon = new Date('2026-12-26T11:00:00Z');      // 00:30 and 12:00 in Zagreb
  assert.equal(shownHour('golden', midnight), 15);
  assert.equal(shownHour('day', midnight), 12);
  assert.equal(shownHour('live', midnight), 0.5);
  assert.equal(shownHour('live', { hour: 7, minute: 30 }), 7.5);
  assert.equal(shownHour('night', midnight), 0.5);
  assert.equal(shownHour('night', noon), 21);
});

test('whoever sits by the wall sits inside the car: elbows, knees and feet too', () => {
  const folk = parsePeople(raw), wall = 1.13 - 0.02;            // the body's half width at the feet (blender/tmk2200.py PROFILE), less the sheet
  const flesh = { foreL: 0.045, handL: 0.04, thighL: 0.08, shinL: 0.06, footL: 0.045, toeL: 0.045 };
  const at = Math.max(...SEATS.map(s => Math.abs(sitsAt(s))));
  for (const p of folk.people) for (const clip of ['sit', 'sitPhone']) for (const t of [0, 0.25, 0.5, 0.75]) {
    const { rows } = poseBones(p.joints, folk.parents, clip, t);
    for (const [name, round] of Object.entries(flesh)) {
      const o = BONE[name] * 12, j = p.joints[BONE[name]], x = Math.abs(rows[o] * j[0] + rows[o + 1] * j[1] + rows[o + 2] * j[2] + rows[o + 3]);
      assert.ok(at + (x + round) * 1.05 < wall + 0.02, `${p.name} ${clip} ${name}: ${(at + (x + round) * 1.05).toFixed(3)} m from the middle`);
    }
  }
});
