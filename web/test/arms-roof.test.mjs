// St Mark's glazed roof (web/arms-roof.js) on the city model's own slopes (pipeline/s19_wall_kinds.py glazed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { place, paintRoof, LAID } from '../arms-roof.js';
import { readLooks, COPPER } from '../walls.js';

const kinds = JSON.parse(readFileSync(new URL('../models/wall-kinds.json', import.meta.url)));
const tris = Array.from({ length: kinds.glazed.tris.length / 9 }, (_, i) => kinds.glazed.tris.slice(9 * i, 9 * i + 9).map(v => v / 10));

test('the arms lie on the nave\'s south slope alone, the right way round', () => {
  const arms = tris.filter(t => place(t).arms);
  assert.ok(arms.length >= 4);
  for (const t of arms) {
    const { n, uv } = place(t);
    assert.ok(n[2] > 0.75 && n[1] > 0.4, 'it faces south, to the square');
    for (let k = 0; k < 3; k++) {
      assert.ok(uv[k][1] >= 0.49 && uv[k][1] <= 1.01);
      for (let j = 0; j < 3; j++) if (t[3 * k] > t[3 * j] + 2) assert.ok(uv[k][0] > uv[j][0], 'west is on the left');
    }
  }
  const area = arms.reduce((s, t) => { const u = [3, 4, 5].map((i, k) => t[i] - t[k]), w = [6, 7, 8].map((i, k) => t[i] - t[k]); return s + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }, 0);
  assert.ok(area > 0.8 * 24.8 * 15.7, `the slope is whole: ${area.toFixed(0)} m2`);
});

test('every other slope takes plain tiles, from the half of the picture without arms', () => {
  const rest = tris.map(place).filter(p => !p.arms);
  assert.ok(rest.length > 10);
  for (const { uv, n } of rest) { assert.ok(n[1] > 0); for (const [, v] of uv) assert.ok(v > 0 && v < 0.5); }
});

test('the picture is painted within the canvas, both arms in the upper half', () => {
  const calls = [];
  const g = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, a]); }, set: () => true });
  paintRoof(g);
  assert.equal(calls.filter(([k]) => k === 'save').length, calls.filter(([k]) => k === 'restore').length);
  const shields = calls.filter(([k]) => k === 'bezierCurveTo');
  assert.equal(shields.length, 2 * 3 * 2);
  for (const [, a] of shields) assert.ok(a[5] < 648 * 0.75);
  assert.equal(LAID, 1880);
});

test('green copper is a mark beside a building\'s other looks', () => {
  const m = readLooks({ seen: [[5, 'dcae5a', 0, 3, 5.5]], copper: [5, 6] });
  assert.equal(m.get(5).kind % COPPER, 3 + 10 + 1100);
  assert.ok(m.get(5).kind >= COPPER && m.get(6).kind === COPPER && m.get(6).paint === 0);
});
