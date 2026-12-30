// The packed files of a data version (pipeline/dense.py): what web/dense.js gives back, and how the map is cut for its opening.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { isDense, undense } from '../dense.js';
import { decodeRoads3, joinRoads } from '../compact-data.js';

const data = new URL('../data/', import.meta.url), current = JSON.parse(readFileSync(new URL('current.json', data)));
const city = new URL(`${current.version}/`, data), streets = new URL(`${current.streets_version}/`, data);
const config = JSON.parse(readFileSync(new URL('zagreb.json', city)));
const clean = f => { const b = gunzipSync(readFileSync(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

// 'DNS1' by hand: one section of steps, one of plain bytes.
function sample() {
  const b = new Uint8Array(12 + 16 + 12 + 3), v = new DataView(b.buffer);
  v.setUint32(0, 0x31534e44, true); v.setUint32(4, 15, true); v.setUint32(8, 2, true);
  b.set([1, 2, 2, 1], 12); v.setUint32(16, 3, true);      // three rows of two u16, told as steps
  b.set([0, 1, 1, 0], 20); v.setUint32(24, 3, true);
  // x: 5, 3, 300 -> steps 5, -2, 297 -> 10, 3, 594; y: 65535, 0, 1 -> steps -1, 1, 1 -> 1, 2, 2
  b.set([10, 3, 594 & 255, 0, 0, 594 >> 8, 1, 2, 2, 0, 0, 0, 7, 8, 9], 28);
  return b.buffer;
}

test('a dense file comes back as the bytes it was made of, and any other file as it is', () => {
  const out = undense(sample());
  assert.deepEqual([...new Uint16Array(out.slice(0, 12))], [5, 65535, 3, 0, 300, 1]);
  assert.deepEqual([...new Uint8Array(out, 12)], [7, 8, 9]);
  const plain = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]).buffer;
  assert.ok(!isDense(plain));
  assert.equal(undense(plain), plain);
});

test('a dense file that was cut short, or that says more than it holds, is refused', () => {
  const b = sample();
  for (const n of [20, 30, 41]) assert.throws(() => undense(b.slice(0, n)));
  const more = b.slice(0);
  new DataView(more).setUint32(16, 1e9, true);
  assert.throws(() => undense(more));
});

test('the streets of the opening picture and the rest of them are the whole city, each way once and in its old place', () => {
  const doc = JSON.parse(readFileSync(new URL('streets.json', streets))).roads2;
  const near = decodeRoads3(doc, clean(new URL(doc.near, streets))), far = decodeRoads3(doc, clean(new URL(doc.far, streets)));
  const all = joinRoads(near, far);
  assert.equal(all.ways.length, near.ways.length + far.ways.length);
  assert.ok(near.ways.length > 5000 && near.ways.length < all.ways.length / 4);
  assert.ok(all.ways.every(Boolean));
  assert.ok(all.pts.length >= near.pts.length + far.pts.length - 4);
});

test('the map opens on a few packs, and what it needs before that stays small', () => {
  const packs = [...new Set(config.tiles.map(t => t.pack))], size = (f, dir = city) => statSync(new URL(f, dir)).size;
  assert.equal(config.revealPacks, 3);
  assert.ok(config.packs.length > config.revealPacks && packs.length === config.packs.length);
  const first = config.packs.slice(0, config.revealPacks).reduce((s, p) => s + size(p), 0);
  assert.ok(first < 3.2e6, `${first} bytes of houses before the map opens`);
  assert.ok(size(config.opening) < 0.4e6);
});
