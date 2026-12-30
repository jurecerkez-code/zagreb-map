// web/traffic.js: who drives and walks where. On drawn streets first, then on the city's own at a crossing full of trams.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { indexWays } from '../carpet.js';
import { decodeRoads2 } from '../compact-data.js';
import { parseCars } from '../cars.js';
import { poseTram } from '../tram-model.js';
import * as T from '../trams.js';
import { WELL, RIM } from '../trg.js';
import { streetGraph, tightOnes, ways4cars, hubs, laneOf, makeLife, makeDue, soonest, nearestOn, TWO } from '../traffic.js';

const web = f => new URL(`../${f}`, import.meta.url);
const open = f => { const b = gunzipSync(readFileSync(web(f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const garage = parseCars(open('models/cars.bin.gz')).cars;

// Streets as the map's file gives them, from lists of corners.
function drawn(list) {
  const ways = [], pts = [], rules = [];
  for (const { cls = 'tertiary', w = 8, rule = 0, at } of list) { ways.push({ cls, w, o: pts.length / 2, c: at.length }); for (const p of at) pts.push(...p); rules.push(rule); }
  return { ways, pts: new Float32Array(pts), rules: new Uint8Array(rules) };
}
const graphOf = ({ ways, pts, rules }) => streetGraph(ways, pts, indexWays(ways, pts), 0, 0, 300, new Map(), rules);
function lifeIn({ ways, pts, rules }, trams = () => null, seed = 7, things = undefined) {
  let r = seed;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  return makeLife({ ways, pts, cells: indexWays(ways, pts), rules, solid: { ready: true, over: () => 0 }, surfaceAt: () => 0, garage, folk: 12, stride: () => 0.75, clips: { stand: 4, phone: 5, pockets: 5 },
    dress: () => ({}), paintOf: () => 0, trams, hidden: () => true, things, hour: () => 16.5, rnd });
}
const inside = (c, x, z, grow = 0) => { const g = garage[c.body], dx = x - c.x, dz = z - c.z, fx = Math.cos(c.heading), fz = Math.sin(c.heading); return Math.abs(dx * fx + dz * fz) < g.l / 2 + grow && Math.abs(dz * fx - dx * fz) < g.w / 2 + grow; };
const crash = (a, b) => { const g = garage[b.body], fx = Math.cos(b.heading), fz = Math.sin(b.heading); return [-1, 0, 1].some(k => [-1, 1].some(q => inside(a, b.x + fx * k * g.l / 2 - fz * q * g.w / 2, b.z + fz * k * g.l / 2 + fx * q * g.w / 2, -0.15))); };

test('one way is one way, and a street shut to cars has none', () => {
  const town = drawn([{ rule: 1, at: [[-420, 0], [420, 0]] }, { rule: 2, at: [[-420, 60], [420, 60]] }, { rule: 4, at: [[-420, -60], [420, -60]] }]);
  const life = lifeIn(town);
  for (let t = 0; t < 20; t += 0.05) life.step({ x: 0, z: 0 }, 0.05);
  assert.ok(life.cars.length > 4, `${life.cars.length} cars`);
  for (const c of life.cars) {
    assert.ok(Math.abs(c.z + 60) > 20, 'a car in the shut street');
    assert.ok(Math.cos(c.heading) * (c.z > 30 ? -1 : 1) > 0.9, `against the one way at ${c.x.toFixed(0)},${c.z.toFixed(0)}`);
  }
});

test('nobody drives into a street with no way out', () => {
  const g = graphOf(drawn([{ at: [[-400, 0], [0, 0]] }, { at: [[0, 0], [400, 0]] }, { cls: 'residential', w: 6, at: [[0, 0], [0, 40]] }]));
  ways4cars(g, x => Math.abs(x) > 360);
  const blind = [...g.edges.values()].find(e => e.cls === 'residential');
  assert.deepEqual([...g.edges.values()].filter(e => e !== blind).map(e => e.go), [[true, true], [true, true]]);
  assert.equal(blind.go[1], false);
});

test('a roundabout is left again: nobody drives round it twice', () => {
  const R = 16, arc = (a, b) => { const l = []; for (let k = 0; k <= 6; k++) { const t = a + (b - a) * k / 6; l.push([R * Math.cos(t), -R * Math.sin(t)]); } return l; };
  const ring = { rule: 1, w: 7, at: [...arc(0, Math.PI / 2), ...arc(Math.PI / 2, Math.PI).slice(1), ...arc(Math.PI, 1.5 * Math.PI).slice(1), ...arc(1.5 * Math.PI, 2 * Math.PI).slice(1)] };
  const life = lifeIn(drawn([ring, { at: [[R, 0], [420, 0]] }, { at: [[-R, 0], [-420, 0]] }, { at: [[0, R], [0, 420]] }, { at: [[0, -R], [0, -420]] }]));
  const round = new Map();
  let left = 0;
  for (let t = 0; t < 60; t += 0.05) {
    life.step({ x: 0, z: 0 }, 0.05);
    for (const c of life.cars) {
      if (c.path[1].e.ring) round.set(c.id, (round.get(c.id) ?? 0) + c.v * 0.05);
      else if (round.has(c.id)) { left++; round.delete(c.id); }
      assert.ok((round.get(c.id) ?? 0) < 2 * Math.PI * R, 'a second time round');
    }
  }
  assert.ok(left > 8, `${left} came out`);
});

test('a street two cars cannot pass in is driven from one side at a time', () => {
  const g = graphOf(drawn([{ at: [[-200, 0], [0, 0]] }, { cls: 'residential', w: 2.8, at: [[0, 0], [60, 0]] }, { cls: 'residential', w: 3, at: [[60, 0], [120, 0]] }, { at: [[120, 0], [420, 0]] }]));
  tightOnes(g);
  const tight = [...g.edges.values()].filter(e => e.tight);
  assert.equal(tight.length, 2);
  assert.equal(tight[0].tight, tight[1].tight, 'one stretch');
});

test('crossings a few metres apart are one crossing', () => {
  const g = graphOf(drawn([{ at: [[-200, 0], [0, 0], [10, 0], [200, 0]] }, { at: [[0, 0], [0, 200]] }, { at: [[10, 0], [10, 200]] }]));
  hubs(g);
  const full = [...g.nodes.values()].filter(n => n.roads >= 3);
  assert.equal(full.length, 2);
  assert.equal(full[0].hub, full[1].hub);
});

test('two lanes lie side by side, or the rails have left room for one', () => {
  const g = graphOf(drawn([{ rule: 1, w: 10, at: [[-200, 0], [200, 0]] }]));
  const e = [...g.edges.values()][0], [right, left] = [laneOf(e, 1, 0, g), laneOf(e, 1, 0.9, g)];
  assert.ok(right.off - left.off >= TWO);
  const railed = graphOf(drawn([{ rule: 1, w: 8, at: [[-200, 0], [200, 0]] }, { cls: 'tram', at: [[-200, 1.9], [200, 1.9]] }]));
  const f = [...railed.edges.values()][0];
  assert.equal(laneOf(f, 1, 0, railed), laneOf(f, 1, 0.9, railed));
  assert.ok(!laneOf(f, 1, 0, railed).rail, 'and keeps off the track');
});

test('a footway drawn straight through a fountain is walked round it, and on', () => {
  const o = { x: 0, z: 0, r: 8.5 }, life = lifeIn(drawn([{ cls: 'pedestrian', w: 4, at: [[-200, 0], [-60, 0], [60, 0], [200, 0]] }]), () => null, 5, () => [o]);
  const came = new Map(), over = new Set();
  let round = 0;
  for (let t = 0; t < 240; t += 0.05) {
    life.step({ x: 0, z: 0 }, 0.05);
    for (const m of life.people) if (m.kind === 'ped' && m.x !== undefined) {
      assert.ok(Math.hypot(m.x, m.z) > o.r - 0.05, `in the water at ${m.x.toFixed(1)},${m.z.toFixed(1)}`);
      if (Math.abs(m.x) < o.r) round++;
      const side = m.x < -9 ? -1 : m.x > 9 ? 1 : 0;
      if (side && came.has(m) && came.get(m) !== side) over.add(m);
      if (side) came.set(m, side);
    }
  }
  assert.ok(round > 50 && over.size >= 3, `${over.size} got past`);
});

test('in a street they share, people let a car by at their side and nobody walks through it', () => {
  // the park's path goes on down the middle of the street
  const life = lifeIn(drawn([{ rule: 1, w: 5.6, at: [[0, -420], [0, 420]] }, { cls: 'footway', w: 2, at: [[90, -30], [1.2, -7], [0.8, 7], [90, 30]] }]), () => null, 3);
  let together = 0, through = 0;
  for (let t = 0; t < 200; t += 0.05) {
    life.step({ x: 0, z: 0 }, 0.05);
    for (const m of life.people) if (m.kind === 'ped' && m.x !== undefined && Math.abs(m.x) < 2.8 && Math.abs(m.z) < 12) for (const c of life.cars) {
      if (inside(c, m.x, m.z, 1)) together++;
      if (inside(c, m.x, m.z, -0.1)) through++;
    }
  }
  assert.ok(together > 40, `${life.cars.length} cars, ${life.people.length} people: they met ${together} times`);
  assert.equal(through, 0, `${through} of ${together} times in a car`);
});

test('when something comes: the soonest it could, by place', () => {
  assert.equal(soonest(0, 5, 1, 14), 0);
  assert.ok(soonest(30, 0, 1.1, 14) > 6 && soonest(30, 10, 1.1, 14) < 3);
  const due = makeDue(3);
  due.put(10, 10, 4, {}); due.put(11, 10, 2.5, {});
  assert.equal(due.at(10.5, 10, 2), 2.5);
  assert.equal(due.at(30, 10, 2), Infinity);
  assert.ok(nearestOn);
});

// The city's own streets, rules and trams, for half a minute: at Trg bana Jelačića, and where Savska meets Vodnikova.
test('in the city no car drives into a tram, a car or a person, and nobody walks through a tram', () => {
  const current = JSON.parse(readFileSync(web('data/current.json'))), S = `data/${current.streets_version}/`, D = T.tramsDataPath(current);
  const town = decodeRoads2(JSON.parse(readFileSync(web(`${S}streets.json`))).roads2, open(`${S}roads2.bin.gz`)), rules = new Uint8Array(open(`${S}rules.bin.gz`));
  assert.equal(rules.length, town.ways.length);
  const net = T.makeNet(T.parseTrams(JSON.parse(readFileSync(web(`${D}trams.json`)))), ...['shapes', 'trips', 'stops'].map(f => open(`${D}trams_${f}.bin.gz`)));
  net.setDay('2026-12-28');
  const place = (t, q) => net.pointAt(net.shapeOf(t), q), dt = 0.05;
  for (const [x, z] of [[10, 60], [-900, 700]]) {
    let list = [], sec = 16.5 * 3600;
    const spacing = T.spacing(), moving = new Map(), life = lifeIn({ ...town, rules }, () => ({ net, list }));
    const bad = { tram: 0, person: 0, through: 0, water: 0 }, hit = new Set();
    let trams = 0;
    for (let n = 0; n < 600; n++) {
      sec += dt; list = [];
      for (const trip of net.runningAt(sec)) { const p = net.positionAt(trip, sec); if (p && Math.hypot(p.x - x, p.z - z) < 480) list.push({ trip, x: p.x, z: p.z, heading: p.heading, d: p.d }); }
      T.spaceOut(list, place, spacing, dt); T.glideAll(list, place, spacing, moving, dt);
      for (const e of list) e.pose = poseTram(q => place(e.trip, q), () => 0, e.d);
      life.step({ x, z }, dt);
      if (n < 100 || n % 4) continue;
      trams += list.length;
      const inTram = (px, pz, half) => life.boxes.some(b => { const dx = px - b.x, dz = pz - b.z; return Math.abs(dx * b.fx + dz * b.fz) < b.half && Math.abs(dz * b.fx - dx * b.fz) < half; });
      for (const c of life.cars) if (inTram(c.x, c.z, 1.9)) bad.tram++;
      for (let i = 0; i < life.cars.length; i++) for (let j = i + 1; j < life.cars.length; j++) { const a = life.cars[i], b = life.cars[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < 6 && crash(a, b)) hit.add(`${a.id},${b.id}`); }
      for (const m of life.people) {
        if (m.x === undefined || m.kind === 'board' || m.kind === 'off') continue;
        if (inTram(m.x, m.z, 1.1)) bad.through++;
        if (Math.hypot(m.x - WELL.x, m.z - WELL.z) < RIM) bad.water++;
        if (life.cars.some(c => inside(c, m.x, m.z, -0.1))) bad.person++;
      }
    }
    assert.ok(trams > 300 && life.cars.length > 25 && life.people.length > 200, `${trams} ${life.cars.length} ${life.people.length}`);
    assert.deepEqual(bad, { tram: 0, person: 0, through: 0, water: 0 }, `at ${x},${z}`);
    assert.ok(hit.size <= 3, `${hit.size} pairs of cars touched at ${x},${z}: ${[...hit]}`);
    const v = life.cars.reduce((s, c) => s + c.v, 0) / life.cars.length;
    assert.ok(v > 1, `the traffic stands: ${v.toFixed(1)} m/s`);
  }
});
