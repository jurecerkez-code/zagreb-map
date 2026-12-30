// The main station and the Hotel Esplanade (blender/landmarks.py, web/landmarks.js) stand where the city's model has them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import { parseMeshes } from '../trg.js';
import { HOTEL, STATION, UNIT, boxesFor, makeLandmarks } from '../landmarks.js';

const bytes = gunzipSync(readFileSync(new URL('../models/landmarks.bin.gz', import.meta.url)));
const parts = parseMeshes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
function reach(pieces, at) {
  const b = { x: [1e9, -1e9], y: [1e9, -1e9], z: [1e9, -1e9] };
  for (const i of pieces) {
    const p = parts[i].pos;
    for (let k = 0; k < p.length; k += 4) ['x', 'y', 'z'].forEach((a, j) => { const v = p[k + j] / UNIT + (a === 'x' ? at.x : a === 'z' ? at.z : 0); b[a][0] = Math.min(b[a][0], v); b[a][1] = Math.max(b[a][1], v); });
  }
  return b;
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test('both stand on the outlines and at the heights of the city’s model', () => {
  const h = reach(HOTEL.pieces, HOTEL), s = reach(STATION.pieces, STATION);
  near(h.x[0], -134, 1.2, 'the hotel’s west'); near(h.x[1], -75.3, 1.9, 'its east, with the columns'); near(h.z[0], 844.6, 0.4, 'the glass roof over its door'); near(h.z[1], 896.9, 1.2, 'its south');
  near(h.y[1], 31.3, 0.3, 'its height');
  near(s.x[0], 24, 3, 'the station’s west'); near(s.x[1], 203, 3, 'its east'); near(s.y[1], 25.2, 0.2, 'its height');
});

test('every window has its own number, for its curtain and its lamp', () => {
  const ids = new Set();
  for (const p of parts) for (let k = 3; k < p.pos.length; k += 4) if (p.pos[k] > 99) { assert.equal(p.pos[k] % 100, 21); ids.add(p.pos[k]); }
  assert.equal(ids.size, 300);
});

const attrsOf = list => { const v = new DataView(new ArrayBuffer(24 * list.length)); list.forEach(([x, z, h], g) => { v.setUint16(g * 24, Math.round(h * 10), true); v.setFloat32(g * 24 + 12, x, true); v.setFloat32(g * 24 + 16, z, true); }); return v; };
test('the boxes they stand for are found by place and height', () => {
  const list = [[0, 0, 5], ...HOTEL.boxes, [-104.5, 872.3, 9], ...STATION.boxes], [hotel, station] = boxesFor(attrsOf(list), list.length, 24);
  assert.deepEqual(hotel, [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(station, [9]);
});

test('nothing is fetched and no box goes until somebody is near, nor in the drawn look', () => {
  class Node { constructor() { this.children = []; this.visible = true; } add(m) { this.children.push(m); } }
  const vec = n => ({ a: [], fromArray(l, o = 0) { this.a = l.slice(o, o + n); } });
  const uniforms = { uReal: { value: 1 }, uYear: { value: 2026 }, uRise: { value: 0.01 }, uPlaying: { value: 0 }, uRelief: { value: 1 }, uGoneMore: { value: [vec(4), vec(4)] } };
  const THREE = { Group: Node, Vector3: class { set(x, y, z) { Object.assign(this, { x, y, z }); return this; } } };
  let asked = 0;
  const old = globalThis.fetch;
  globalThis.fetch = async () => { asked++; return new Promise(() => {}); };
  try {
    const l = makeLandmarks({ THREE, uniforms, surfaceAt: () => 110 }), eye = far => ({ position: { distanceTo: () => far } }), boxes = [HOTEL.boxes.map((_, i) => i), [9]];
    l.step(eye(9000), boxes);
    assert.equal(asked, 0);
    uniforms.uReal.value = 0; l.step(eye(100), boxes);
    assert.equal(asked, 0); assert.equal(l.group.visible, false);
    uniforms.uReal.value = 1; l.step(eye(100), boxes);
    assert.deepEqual(uniforms.uGoneMore.value.flatMap(v => v.a), Array(8).fill(-1), 'the boxes stay until the houses are there');
  } finally { globalThis.fetch = old; }
});
