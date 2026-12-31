// Bundek's stage and steps, Jarun's piers and the Hipodrom's stand (web/shores.js), and the sand they stand by.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { ShapeUtils, Vector2 } from '../vendor/three.core.js';
import { builder, parseFurniture, LINE } from '../furniture.js';
import { parseSquares, areaPieces } from '../carpet.js';
import { shoresInto, DECKS, ARENA, STAND, RISE } from '../shores.js';

const cut = ring => ShapeUtils.triangulateShape(Array.from({ length: ring.length / 2 }, (_, i) => new Vector2(ring[2 * i], ring[2 * i + 1])), []);
const read = f => { const b = gunzipSync(fs.readFileSync(new URL(f, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const built = (x, z) => { const b = builder(); shoresInto(b, Math.floor(x / 120), Math.floor(z / 120), 120, () => 12, cut, () => 11); return b; };

test('each stands in one square of the streets, with whole corners and normals of length one', () => {
  let all = 0;
  const squares = new Set([...DECKS.map(d => [d.ring[0], d.ring[1]]), [650, 3130], [STAND.x, STAND.z]].map(([x, z]) => `${Math.floor(x / 120)},${Math.floor(z / 120)}`));
  for (const s of squares) {
    const [i, j] = s.split(',').map(Number), b = built(120 * i + 1, 120 * j + 1), n = b.what.length;
    assert.ok(n > 0 && n % 3 === 0 && b.pos.length === 3 * n && b.nor.length === 3 * n && b.col.length === 3 * n && b.uv.length === 2 * n, s);
    assert.ok([...b.pos, ...b.nor, ...b.uv].every(Number.isFinite), s);
    for (let k = 0; k < n; k++) assert.ok(Math.abs(Math.hypot(b.nor[3 * k], b.nor[3 * k + 1], b.nor[3 * k + 2]) - 1) < 0.02, `${s}: corner ${k}`);
    all += n;
  }
  assert.ok(all < 90_000, `${all} corners`);
  assert.equal(built(0, 0).what.length, 0);
});

test('the decks lie over the water, and the steps climb away from the stage', () => {
  const b = built(650, 3130), tops = new Map();
  for (let k = 0; k < b.what.length; k++) if (b.what[k] === 19 && b.nor[3 * k + 1] === 1) {
    const r = Math.round(Math.hypot(b.pos[3 * k] - ARENA.x, b.pos[3 * k + 2] - ARENA.z)), y = b.pos[3 * k + 1];
    assert.ok(y > 11.2, `a board at ${y}`);
    tops.set(r, Math.max(tops.get(r) ?? 0, y));
  }
  assert.ok(tops.get(59) - tops.get(42) > 14 * RISE.bundek);
  const stand = built(STAND.x, STAND.z), rows = new Set(stand.pos.filter((_, i) => i % 3 === 1).map(y => y.toFixed(2)));
  for (let k = 1; k <= STAND.rows; k++) assert.ok(rows.has((12 + 1.3 + k * RISE.hipodrom).toFixed(2)), `row ${k}`);
});

test('the beaches and the racecourse are sand, inside their outlines and without a pavement’s edge', () => {
  const sands = parseSquares(read('../data/sands.bin.gz')), near = (x, z) => sands.some(a => a.sand && x > a.box[0] && x < a.box[2] && z > a.box[1] && z < a.box[3]);
  assert.ok(sands.length >= 20 && sands.every(a => a.sand && !a.lawn && !a.wood));
  for (const [x, z] of [[-200, 3230], [-120, 3250], [700, 3200]]) assert.ok(near(x, z), `${x}, ${z}`);
  const { corners, edges } = areaPieces(sands, -200, 3240, 60, rings => ShapeUtils.triangulateShape(...(f => [f[0], f.slice(1)])(rings.map(q => Array.from({ length: q.length / 2 }, (_, i) => new Vector2(q[2 * i], q[2 * i + 1]))))).flat());
  assert.ok(corners.length > 0 && corners.every((v, i) => i % 3 !== 2 || v === 3) && edges.length === 0);
});

test('white rails run outside the sand and outside the grass of the racecourse', () => {
  const parks = parseFurniture(read('../data/parks.bin.gz')), rails = parks.lines.filter((_, i) => parks.lineKind[i] === LINE.rail);
  const long = rails.reduce((s, p) => { for (let k = 2; k < p.length; k += 2) s += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); return s; }, 0);
  assert.ok(long > 3000 && long < 3800, `${long | 0} m`);
  assert.ok(rails.every(p => p[0] > -560 && p[0] < 160 && p[1] > 2820 && p[1] < 3320));
});
