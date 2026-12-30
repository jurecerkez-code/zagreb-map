// The city on a table (web/table.html, web/table.js, pipeline/s33_table.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SAY, WIDE, offer, handled, sized } from '../table.js';
import { parseGlb } from '../glb.js';

const at = f => new URL(`../${f}`, import.meta.url), page = readFileSync(at('table.html'), 'utf8');
const buf = gunzipSync(readFileSync(at('models/table.glb.gz'))), { meshes, images } = parseGlb(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

test('the model is small enough to open at once, on either kind of phone', () => {
  assert.ok(statSync(at('models/table.glb.gz')).size < 9e6);
  assert.ok(statSync(at('models/table.usdz')).size < 17e6);
});

test('it is 71 cm wide, stands on nought, and every corner and picture is there', () => {
  let wide = 0, low = Infinity, high = 0, faces = 0;
  for (const [, { scale, parts }] of meshes) {
    const { POSITION: p, TEXCOORD_0: uv } = parts[0].attributes, n = p.array.length / p.step;
    assert.equal(p.step, 4); assert.equal(uv.array.length / 2, n);
    assert.ok(parts[0].index.reduce((a, b) => Math.max(a, b), 0) < n);
    faces += parts[0].index.length / 3;
    for (let i = 0; i < n; i++) { wide = Math.max(wide, Math.hypot(p.array[4 * i], p.array[4 * i + 2]) * scale); low = Math.min(low, p.array[4 * i + 1] * scale); high = Math.max(high, p.array[4 * i + 1] * scale); }
  }
  assert.ok(Math.abs(wide * 2 - WIDE) < 0.003, `${wide * 2}`);
  assert.ok(Math.abs(low) < 1e-3 && high > 0.05 && high < 0.09, `${low} ${high}`);
  assert.equal(images.length, meshes.size);
  assert.ok(faces > 2e5 && faces < 4.5e5, `${faces}`);
});

test('the iPhone’s file is what Quick Look asks for: stored, in steps of 64 bytes, the scene first', () => {
  const b = readFileSync(at('models/table.usdz'));
  let o = 0, n = 0;
  while (b.readUInt32LE(o) === 0x04034b50) {
    const size = b.readUInt32LE(o + 18), name = b.toString('utf8', o + 30, o + 30 + b.readUInt16LE(o + 26)), from = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28);
    assert.equal(b.readUInt16LE(o + 8), 0, name); assert.equal(from % 64, 0, name);
    if (!n++) assert.match(name, /\.usdc$/);
    o = from + size;
  }
  assert.equal(n, 1 + images.length);
});

test('what is offered: AR where there is some, a code to scan at a desk, a word otherwise', () => {
  assert.equal(offer({ quick: true }), 'room'); assert.equal(offer({ xr: true, touch: true }), 'room');
  assert.equal(offer({ touch: true }), 'none'); assert.equal(offer({}), 'scan');
});

test('one finger turns it, two size and turn it', () => {
  assert.ok(handled([[0, 0]], [[100, 0]], 400).turn > 1);
  const two = handled([[0, 0], [100, 0]], [[0, 0], [0, 200]], 400);
  assert.equal(two.size, 2); assert.ok(Math.abs(two.turn + Math.PI / 2) < 1e-9);
  assert.deepEqual(handled([[0, 0]], [[0, 0], [1, 1]], 400), { turn: 0, size: 1 });
  assert.equal(sized(100), 4); assert.equal(sized(0), 0.3);
});

test('both languages say everything the page asks for, and the map leads here', () => {
  assert.deepEqual(Object.keys(SAY.hr), Object.keys(SAY.en));
  for (const [, key] of page.matchAll(/data-say="([a-z]+)"/g)) assert.ok(SAY.hr[key] && SAY.en[key], key);
  assert.match(readFileSync(at('index.html'), 'utf8'), /class="table-open" href="table\.html"/);
});
