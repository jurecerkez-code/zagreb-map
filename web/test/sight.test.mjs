// web/sight.js: the target finds the ground along the line of sight, and the picture stands still by it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sightToGround } from '../sight.js';

// A pan over rolling ground: the camera moves level, the target follows the ground.
function pan({ elevation, dist, hills, speed = 4, frames = 400, dt = 1 / 60 }) {
  const up = Math.sin(elevation), along = Math.cos(elevation);
  let tx = 0, ty = hills(0), cx = -dist * along, cy = ty + dist * up;
  const bend = [], gaps = [];
  for (let i = 0; i < frames; i++) {
    tx += speed; cx += speed;
    const d = Math.hypot(tx - cx, ty - cy), before = Math.atan2(cy - ty, tx - cx);
    const to = sightToGround({ gap: hills(tx) - ty, rise: (cy - ty) / d, dist: d, share: 1 - Math.exp(-dt / 0.25) }) / d;
    tx += (cx - tx) * to; ty += (cy - ty) * to;
    bend.push(Math.abs(Math.atan2(cy - ty, tx - cx) - before));
    gaps.push(Math.abs(hills(tx) - ty));
  }
  return { cy, bend: Math.max(...bend), gap: Math.max(...gaps.slice(100)) };
}

test('over hills the camera keeps its height and its direction, and the target stays near the ground', () => {
  const hills = x => 20 * Math.sin(x / 180) + 3 * Math.sin(x / 23);
  for (const elevation of [0.35, 0.56, 1.2]) {
    const { cy, bend, gap } = pan({ elevation, dist: 800, hills });
    assert.equal(cy, hills(0) + 800 * Math.sin(elevation), 'level');
    assert.ok(bend < 1e-9, `the line of sight does not turn: ${bend}`);
    assert.ok(gap < 14, `${gap} m off the ground`);
  }
});

test('it comes to rest on the ground, and a flat glance takes small steps', () => {
  let ty = 0, cy = 400, n = 0;
  for (; Math.abs(30 - ty) > 0.01 && n < 500; n++) ty += (cy - ty) * sightToGround({ gap: 30 - ty, rise: 0.5, dist: 800, share: 0.07 }) / 800;
  assert.ok(n < 300, `${n} frames`);
  assert.equal(sightToGround({ gap: 500, rise: 0.02, dist: 800, share: 1 }), 0.12 * 800);
  assert.equal(sightToGround({ gap: -500, rise: 0.02, dist: 800, share: 1 }), -0.12 * 800);
});
