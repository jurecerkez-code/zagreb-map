// What stands in the streets (web/furniture.js): the file of the city's own street furniture, and the shapes laid on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFurniture, nearestOf, alongLine, insetRing, levelled, covers, ringArea, kioskInto, kioskSize, KIND, RAISED } from '../furniture.js';
import { decodeRoads2 } from '../compact-data.js';

const read = f => { const u = fs.readFileSync(new URL(f, import.meta.url)), b = f.endsWith('.gz') ? zlib.gunzipSync(u) : u; return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const current = JSON.parse(fs.readFileSync(new URL('../data/current.json', import.meta.url))), DIR = `../data/${current.streets_version}/`;
const data = parseFurniture(read(`${DIR}furniture.bin.gz`));
const roads = decodeRoads2(JSON.parse(fs.readFileSync(new URL(`${DIR}streets.json`, import.meta.url))).roads2, read(`${DIR}roads2.bin.gz`));

// Segments of the ways of some classes near (x, z).
const segments = roads.ways.flatMap(w => { const out = []; for (let k = w.o; k + 1 < w.o + w.c; k++) out.push([w, k]); return out; });
const toWay = (x, z, wanted, reach = 60) => {
  let best = Infinity;
  for (const [w, k] of segments) {
    if (!wanted(w)) continue;
    const ax = roads.pts[2 * k], az = roads.pts[2 * k + 1], bx = roads.pts[2 * k + 2], bz = roads.pts[2 * k + 3];
    if (Math.min(ax, bx) > x + reach || Math.max(ax, bx) < x - reach || Math.min(az, bz) > z + reach || Math.max(az, bz) < z - reach) continue;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
const near = (x, z, r, kind) => [...Array(data.n).keys()].filter(i => (kind === undefined || data.kind[i] === kind) && Math.hypot(data.at[2 * i] - x, data.at[2 * i + 1] - z) < r);

test('the file holds the city’s stops, benches, hedges and fences, each of a known kind', () => {
  assert.ok(data.n > 10_000 && data.isles.length > 150 && data.lines.length > 10_000);
  const count = k => data.kind.reduce((n, v) => n + (v === k), 0);
  assert.ok(count(KIND.shelter) > 600 && count(KIND.tramSign) > 200 && count(KIND.bench) > 4000);
  assert.ok(data.kind.every(k => k < Object.keys(KIND).length));
  assert.ok(data.at.every(Number.isFinite) && data.isles.every(r => r.length >= 6));
  assert.throws(() => parseFurniture(new ArrayBuffer(24)), /not the streets/);
});

test('nothing a tram would hit: signs, shelters and platforms by the main square keep clear of the rails', () => {
  const rail = w => w.cls === 'tram';
  for (const i of near(0, 200, 900)) if (data.kind[i] !== KIND.bollard) assert.ok(toWay(data.at[2 * i], data.at[2 * i + 1], rail) > 1.4, `kind ${data.kind[i]} at ${data.at[2 * i]}, ${data.at[2 * i + 1]}`);
  let isles = 0;
  for (const ring of data.isles) if (Math.hypot(ring[0], ring[1] - 200) < 900) { isles++; for (let k = 0; k < ring.length; k += 2) assert.ok(toWay(ring[k], ring[k + 1], rail) > 1.2, `platform at ${ring[k]}, ${ring[k + 1]}`); }
  assert.ok(isles > 12);
});

test('a tram stop’s shelter opens towards its track', () => {
  let seen = 0;
  for (const i of near(0, 200, 1500, KIND.shelter)) {
    const x = data.at[2 * i], z = data.at[2 * i + 1], t = data.turn[i], rail = w => w.cls === 'tram', d = toWay(x, z, rail, 8);
    if (d > 4) continue;
    seen++;
    assert.ok(toWay(x + Math.cos(t), z + Math.sin(t), rail, 10) < d - 0.7, `at ${x}, ${z}`);
  }
  assert.ok(seen > 12);
});

test('two kiosks stand by the stop before the station, as long as the map has them, off its rails', () => {
  const two = near(115, 881, 40, KIND.kiosk);
  assert.equal(two.length, 2);
  for (const i of two) {
    const [L, W] = kioskSize(data.number[i]), b = { pos: [], nor: [], col: [], what: [], uv: [] };
    assert.ok(L > 10 && L < 11.6 && W > 3 && W < 3.8, `${L} x ${W}`);
    kioskInto(b, [data.at[2 * i], data.at[2 * i + 1]], data.turn[i], data.number[i], () => 112);
    assert.equal(b.pos.length, b.nor.length); assert.equal(b.what.length * 3, b.pos.length);
    for (let k = 0; k < b.pos.length; k += 3) {
      assert.ok(Math.hypot(b.pos[k] - data.at[2 * i], b.pos[k + 2] - data.at[2 * i + 1]) < Math.hypot(L, W) / 2 + 0.6 && b.pos[k + 1] < 115.5);
      assert.ok(toWay(b.pos[k], b.pos[k + 2], w => w.cls === 'tram', 8) > 1.4);
    }
  }
});

test('the nearest things come first, no more than asked for', () => {
  const at = [0, 0, 10, 0, 3, 0, 500, 0];
  assert.deepEqual(nearestOf([0, 1, 2, 3], at, 1, 0, 9, 100), [0, 2, 1]);
  assert.deepEqual(nearestOf([0, 1, 2, 3], at, 1, 0, 2, 100), [0, 2]);
});

test('a line is cut to steps, a ring closes and shrinks to its inside', () => {
  const p = alongLine([0, 0, 10, 0], 3);
  assert.deepEqual(p.map(q => q[0]), [0, 2.5, 5, 7.5, 10]);
  assert.equal(alongLine([0, 0, 4, 0, 4, 4, 0, 4], 4, true).length, 4);
  for (const ring of [[0, 0, 4, 0, 4, 4, 0, 4], [0, 0, 0, 4, 4, 4, 4, 0]]) for (const [k, v] of insetRing(ring, 0.5).entries()) assert.ok(Math.abs(v - (ring[k] ? 3.5 : 0.5)) < 1e-6);
});

test('a platform follows the street’s slope and leaves out its bumps', () => {
  const ring = [0, 0, 40, 0, 40, 3, 0, 3], slope = (x, z) => 100 + 0.03 * x + 0.0004 * x * x + 0.02 * z;
  const flat = levelled(ring, slope), rough = levelled(ring, (x, z) => slope(x, z) + 0.06 * Math.sin(x * 2.1 + z));
  for (const [x, z] of [[1, 1], [20, 2], [39, 0]]) {
    assert.ok(Math.abs(flat(x, z) - slope(x, z)) < 0.01);
    assert.ok(Math.abs(rough(x, z) - slope(x, z)) < 0.05);
  }
  assert.ok(RAISED > 0.1 && RAISED < 0.3);
});

test('a sheet that closes over an island is told from one that fills its bed', () => {
  const square = [0, 0, 4, 0, 4, 4, 0, 4], horseshoe = [0, 0, 6, 0, 6, 6, 5, 6, 5, 1, 1, 1, 1, 6, 0, 6];
  assert.equal(ringArea(square), 16);
  assert.ok(covers(square, [[0, 1, 2], [0, 2, 3]]));
  assert.ok(!covers(horseshoe, [[0, 1, 2], [0, 2, 7]]), 'the whole square, its courtyard included');
  assert.ok(covers(horseshoe, [[0, 1, 4], [0, 4, 5], [1, 2, 3], [1, 3, 4], [0, 5, 6], [0, 6, 7]]));
});
