import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { funicularMesh } from '../funicular.js';

test('the funicular is one mesh on its two mapped tracks, a blue car at either end standing on the rails', () => {
  const f = JSON.parse(readFileSync(new URL('../data/funicular.json', import.meta.url))), { position: p, color: c } = funicularMesh(f);
  assert.equal(p.length % 9, 0); assert.equal(p.length, c.length);
  assert.ok(p.length / 9 < 2500, 'a mark at this scale, not a model');
  for (const [x, y, z] of f.cabins) {
    let low = Infinity, blue = 0;
    for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i] - x, p[i + 2] - z) < 3.5 && c[i + 2] > 2 * c[i] && c[i + 2] > 0.1) { blue++; low = Math.min(low, p[i + 1] - y); }
    assert.ok(blue > 50 && low > -2.5 && low < 1.2, `${blue} ${low}`);
  }
  assert.ok(p.every(Number.isFinite) && c.every(v => v >= 0 && v <= 1));
});
