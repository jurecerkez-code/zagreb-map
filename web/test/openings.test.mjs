import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { AWNING, CANOPY, Extra, INSIDE, PORTAL, POST, cutWall, headOf, mouthsOf, notchOf, openRoof, passages, readStreets, tablesUnder } from '../openings.js';
import { nearest, setting } from '../cafe.js';
import { offTheRoad } from '../veg.js';
import { parse } from '../tile.js';

globalThis.self ??= globalThis;
const { build } = await import('../worker.js');

const data = f => new URL(`../data/${f}`, import.meta.url);
const current = JSON.parse(readFileSync(data('current.json')));
const doc = JSON.parse(readFileSync(data(`${current.streets_version}/streets.json`)));

const area = (e, from = 0) => {                      // of the triangles over a wall in the plane z = 0
  let a = 0;
  for (let i = from; i < e.idx.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map(k => e.pos.slice(3 * e.idx[i + k], 3 * e.idx[i + k] + 3));
    a += ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
  }
  return a;
};
const gate = { x: 100, z: 0, dx: 0, dz: 1, w: 30, h: 40, old: true };

test('a wall is cut round its passage: what is left is the wall less the opening, once, and all of it faces out', () => {
  const notch = notchOf(0, 0, 200, 0, 120, [gate]);
  assert.deepEqual([notch.s0, notch.s1, notch.h], [85, 115, 40]);
  const e = new Extra();
  cutWall(e, 0, 0, 0, 200, 0, 120, notch);
  const stone = e.idx.findIndex(i => e.wall[i] === PORTAL), wall = e.idx.slice(0, stone);
  let hole = 0;
  const head = headOf(notch);
  for (let k = 0; k < head.length - 1; k++) hole += 30 * (head[k + 1][0] - head[k][0]) * (head[k + 1][1] + head[k][1]) / 2;
  assert.ok(Math.abs(Math.abs(area({ ...e, idx: wall })) - (200 * 120 - hole)) < 60, 'the area');
  // the shader reads the wall's length and height off a triangle's last corner, so that one is a corner of the wall itself
  for (let i = 2; i < wall.length; i += 3) {
    assert.equal(Math.abs(e.wall[wall[i]]), 200);
    assert.equal(e.pos[3 * wall[i] + 1], 120);
  }
  for (const i of wall) assert.notEqual(e.wall[i], 0, 'nothing of it reads as a roof');
});

test('no opening where there is no room for one, and a wall has one opening', () => {
  assert.equal(notchOf(0, 0, 15, 0, 120, [gate]), null, 'too short a wall');
  assert.equal(notchOf(0, 50, 200, 50, 120, [gate]), null, 'another wall');
  assert.equal(notchOf(0, 0, 200, 0, 22, [gate]), null, 'no lintel');
  const two = notchOf(0, 0, 200, 0, 120, [{ ...gate, x: 80 }, gate]);
  assert.deepEqual([two.s0, two.s1, two.of.length], [65, 115, 2], 'gates side by side are one');
  assert.equal(notchOf(0, 0, 400, 0, 120, [{ ...gate, x: 300, w: 40 }, gate]).s0, 280, 'of two apart the wider');
});

test('a passage has two mouths and what lies between; a gate ends in the dark', () => {
  const at = [10, 0, 10, 12], through = mouthsOf([{ w: 30, h: 40, old: true, shut: false, at }], [0, 0]);
  const e = new Extra();
  for (const [ax, az, cx, cz] of [[0, 0, 200, 0], [200, 120, 0, 120]]) {
    const n = notchOf(ax, az, cx, cz, 120, through.flatMap(a => [a.first, a.last]));
    assert.ok(n, 'a mouth in each wall');
    for (const m of n.of) { m.frame = [[ax + n.ux * n.s0, az], [ax + n.ux * n.s1, az]]; m.head = n; }
  }
  passages(e, 0, through);
  const deep = e.wall.map(w => INSIDE - w);
  assert.ok(e.idx.length > 0 && Math.max(...deep) === 60, 'darkest in its middle, 6 m from either end');
  assert.ok(e.pos.every((v, i) => i % 3 !== 2 || (v >= 0 && v <= 120)), 'from wall to wall and no further');
  const shut = mouthsOf([{ w: 30, h: 40, old: false, shut: true, at }], [0, 0]), g = new Extra();
  shut[0].first.frame = [[85, 0], [115, 0]]; shut[0].first.head = { s0: 85, s1: 115, h: 40, old: false };
  passages(g, 0, shut);
  assert.ok(g.idx.length > 0 && Math.max(...g.pos.filter((_, i) => i % 3 === 2)) <= 120);
});

test('an awning has an underside, a hem and posts, and no wall', () => {
  const ring = [[0, 0], [60, 0], [60, 60], [0, 60]], up = [[0, 30, 0], [0, 30, 60], [60, 30, 60], [0, 30, 0], [60, 30, 60], [60, 30, 0]];
  const e = new Extra();
  openRoof(e, 3, up, [ring], () => 30, true);
  assert.ok(e.bld.every(b => b === 3));
  const posts = e.idx.filter(i => e.wall[i] === POST);
  assert.equal(posts.length / 3 / 8, 4, 'a post at each corner');
  for (let i = 0; i < e.idx.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map(k => e.pos.slice(3 * e.idx[i + k], 3 * e.idx[i + k] + 3));
    if (e.wall[e.idx[i]] !== POST) assert.ok(Math.min(p[1], q[1], r[1]) >= 27, 'nothing but the posts reaches the ground');
  }
  assert.ok(e.tables.length / 3 >= 4, 'tables under it');
  const roof = new Extra();
  openRoof(roof, 0, up, [ring], () => 30, false);
  assert.equal(roof.tables.length, 0, 'none under a filling station');
});

test('tables stand under their cloth, apart, in rows', () => {
  const ring = [[0, 0], [80, 20], [70, 60], [-10, 40]], t = tablesUnder(ring);
  assert.ok(t.length >= 4);
  t.forEach(([x, z], i) => t.slice(i + 1).forEach(([a, b]) => assert.ok(Math.hypot(a - x, b - z) > 20)));
  assert.equal(tablesUnder([[0, 0], [10, 0], [10, 10], [0, 10]]).length, 0, 'none under a parasol a metre wide');
});

test('the worker draws the open ones without walls, cuts the others and leaves out what is gone, and touches no other', () => {
  const root = `${current.version}/`, config = JSON.parse(readFileSync(data(`${root}zagreb.json`))), known = readStreets(doc), packs = new Map();
  const tileOf = t => { if (!packs.has(t.pack)) packs.set(t.pack, gunzipSync(readFileSync(data(root + t.pack)))); const p = packs.get(t.pack).subarray(t.offset, t.offset + t.length); return parse(p.buffer.slice(p.byteOffset, p.byteOffset + p.length)); };
  const near = config.tiles.filter(t => t.pack === config.tiles[0].pack).slice(0, 8), met = { open: 0, cut: 0, gone: 0 };
  for (const t of near) {
    const old = build(tileOf(t)), now = build(tileOf(t), known), gids = [...tileOf(t).gid];
    const drawn = m => { const by = gids.map(() => []); for (let i = 0; i < m.idx.length; i += 3) by[m.bld[m.idx[i + 2]]].push(Math.abs(m.wall[m.idx[i + 2]])); return by; };
    const a = drawn(old), b = drawn(now);
    gids.forEach((gid, k) => {
      if (!a[k].length) return;
      if (known.gone.has(gid)) { met.gone++; assert.equal(b[k].length, 0); }
      else if (known.open.has(gid)) { met.open++; assert.ok(b[k].length > 0 && b[k].every(w => w === 0 || w === POST), `${gid} has a wall`); }
      else if (known.arches.has(gid)) { if (b[k].some(w => w >= INSIDE - 999)) met.cut++; assert.ok(b[k].length >= a[k].length); }
      else assert.deepEqual(b[k], a[k], `${gid} is another`);
    });
  }
  assert.ok(met.open > 5 && met.cut > 5, JSON.stringify(met));
});

test('streets.json: the shipped one reads, and says what a house is once', () => {
  const s = readStreets(doc);
  assert.ok(s.open.size > 500 && s.arches.size > 500 && s.gone.size > 10);
  for (const gid of s.gone) assert.ok(!s.open.has(gid) && !s.arches.has(gid));
  for (const gid of s.arches.keys()) assert.ok(!s.open.has(gid));
  assert.ok([...s.open.values()].some(o => o.cloth && o.paint > 0));
  for (const list of s.arches.values()) for (const a of list) assert.ok(a.w >= 20 && a.h >= 20 && a.at.length >= 4 && a.at.length % 2 === 0);
  assert.equal(doc.roads2.file, 'roads2.bin.gz');
  assert.deepEqual([AWNING, CANOPY], [5, 6]);
  const none = readStreets(null);
  assert.equal(none.open.size + none.gone.size + none.arches.size, 0);
});

test('trees off the asphalt: moved, or gone with their own scale', () => {
  const trees = new Float32Array([1, 0, 1, 2, 0, 2, 3, 0, 3]), scales = new Float32Array([10, 20, 30]);
  const out = offTheRoad({ trees, scales, items: null }, [[0, 1.5, -1], [1, null]]);
  assert.deepEqual([...out.trees], [2.5, 0, 0, 3, 0, 3]);
  assert.deepEqual([...out.scales], [10, 30]);
  assert.deepEqual([...trees], [1, 0, 1, 2, 0, 2, 3, 0, 3], 'the given ones as they were');
  const same = { trees, scales };
  assert.equal(offTheRoad(same, undefined), same);
});

test('a cafe\'s table: light enough to be there by the hundred, the nearest first', () => {
  const { pos, nor, what } = setting();
  assert.equal(pos.length, nor.length);
  assert.equal(what.length * 3, pos.length);
  assert.ok(what.length / 3 < 200, `${what.length / 3} triangles`);
  assert.ok(Math.max(...pos.filter((_, i) => i % 3 === 1)) < 0.9 && Math.min(...pos.filter((_, i) => i % 3 === 1)) >= 0);
  const all = [[500, 0, 0], [10, 0, 0], [3, 0, 0]];
  assert.deepEqual(nearest(all, 0, 0), [[3, 0, 0], [10, 0, 0]]);
  assert.deepEqual(nearest(all, 0, 0, 130, 1), [[3, 0, 0]]);
});
