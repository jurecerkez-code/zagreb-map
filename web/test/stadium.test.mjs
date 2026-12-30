import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from './unpack.mjs';
import * as THREE from '../vendor/three.module.js';
import { STANDS, MASTS, MAST_M, MIDDLE, PICTURE, PITCH, BOWL, BOXES, boxesOf, standsMesh, mastsMesh, floorMesh, seatsOf, seatForm, inside, makeStadium } from '../stadium.js';

const data = new URL('../data/', import.meta.url), { version } = JSON.parse(readFileSync(new URL('current.json', data)));
const attrs = gunzipSync(readFileSync(new URL(`${version}/attrs.bin.gz`, data))), config = JSON.parse(readFileSync(new URL(`${version}/zagreb.json`, data)));

test('the four boxes of the city model it stands for are found by their places', () => {
  const view = new DataView(attrs.buffer, attrs.byteOffset, attrs.byteLength), found = boxesOf(view, config.stats.buildings, config.attrStride);
  assert.equal(found.length, 4);
  assert.ok(found.every(g => g >= 0) && new Set(found).size === 4, String(found));
  assert.equal(BOXES.length, 4);
});
test('the stands ring the pitch, inside the picture they carry', () => {
  for (const s of STANDS) {
    assert.equal(s.front.length, s.back.length, s.name);
    for (const [x, z] of [...s.front, ...s.back]) {
      assert.ok(x > PICTURE.x && x < PICTURE.x + PICTURE.side && z > PICTURE.z && z < PICTURE.z + PICTURE.side, s.name);
      const u = (x - PITCH.x) * PITCH.c + (z - PITCH.z) * PITCH.s, v = (z - PITCH.z) * PITCH.c - (x - PITCH.x) * PITCH.s;
      assert.ok(Math.abs(u) > PITCH.l / 2 || Math.abs(v) > PITCH.w / 2, `${s.name} stands on the pitch`);
    }
    const run = Math.hypot(s.back[0][0] - s.front[0][0], s.back[0][1] - s.front[0][1]) / s.rows, rise = (s.top - s.low) / s.rows;
    assert.ok(run > 0.55 && run < 1.05 && rise > 0.2 && rise < 0.65, `${s.name}: a row of ${run.toFixed(2)} by ${rise.toFixed(2)} m`);
  }
  assert.ok(inside(BOWL, MIDDLE.x, MIDDLE.z) && !inside(BOWL, 3300, -600));
});
test('the meshes are whole, and the treads look up', () => {
  for (const m of [standsMesh(), mastsMesh()]) {
    assert.ok(m.pos.every(Number.isFinite) && m.idx.every(i => i < m.pos.length / 3));
    assert.equal(m.aux.length / 4, m.pos.length / 3);
    assert.equal(m.uv.length / 2, m.pos.length / 3);
  }
  const m = mastsMesh(), tall = m.pos.reduce((a, v, i) => (i % 3 === 1 ? Math.max(a, v) : a), 0);
  assert.ok(tall > MAST_M && tall < MAST_M + 8);
  assert.equal(MASTS.length, 4);
  assert.ok(floorMesh().idx.length > 1000);
});
test('forty thousand places in the rows, the stairs still among them, every one looking at the pitch', () => {
  const seats = seatsOf();
  assert.ok(seats.length / 4 > 36_000 && seats.length / 4 < 46_000, String(seats.length / 4));
  for (let i = 0; i < seats.length; i += 400) assert.ok(-seats[i] * Math.cos(seats[i + 3]) - seats[i + 2] * Math.sin(seats[i + 3]) > 0);
  assert.equal(seatForm().pos.length, seatForm().nor.length);
});
test('the boxes stay until it is there, go while it stands, and come back in the other look or before it was built up', async () => {
  const vec = () => ({ a: [-1, -1, -1, -1], fromArray(v) { this.a = [...v]; } });
  const uniforms = { uReal: { value: 1 }, uYear: { value: 2026 }, uRelief: { value: 1 }, uGoneMore: { value: [vec(), vec(), vec(), vec()] } }, was = THREE.TextureLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  try {
    let height = 18;
    const s = makeStadium({ THREE, uniforms, surfaceAt: () => height }), camera = { position: new THREE.Vector3(3173, 100, -300) }, gone = () => uniforms.uGoneMore.value[2].a;
    s.step({ position: new THREE.Vector3(-3000, 100, 0) }, [1, 2, 3, 4]);
    assert.equal(s.group.children.length, 0, 'not asked for from afar');
    s.step(camera, [1, 2, 3, 4]);
    assert.deepEqual(gone(), [-1, -1, -1, -1]);
    await new Promise(r => setTimeout(r, 300));
    s.step(camera, [1, 2, 3, 4]);
    assert.deepEqual(gone(), [1, 2, 3, 4]);
    assert.equal(s.group.getObjectByName('tribine').position.y, 18);
    assert.equal(s.group.getObjectByName('sjedala')?.visible, undefined, 'seats only from close by');
    camera.position.set(3173, 40, -560); height = 19; s.step(camera, [1, 2, 3, 4]);
    assert.ok(s.group.getObjectByName('sjedala').visible);
    assert.equal(s.group.getObjectByName('reflektori').position.y, 19);
    uniforms.uYear.value = 1950; s.step(camera, [1, 2, 3, 4]);
    assert.deepEqual(gone(), [-1, -1, -1, -1]);
    assert.equal(s.on, false);
  } finally { THREE.TextureLoader.prototype.loadAsync = was; }
});
