// A street's name is never upside down (web/names.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { turnedAbout } from '../names.js';

test('a name reads from left to right from both sides of its street', () => {
  assert.equal(turnedAbout(0, [1, 0]), false, 'from the south, east is to the right');
  assert.equal(turnedAbout(0, [-1, 0]), true, 'from the north it is to the left');
  for (let deg = -90; deg <= 90; deg += 10) for (let cam = 0; cam < 360; cam += 7) {
    const right = [Math.cos(cam * Math.PI / 180), Math.sin(cam * Math.PI / 180)], turn = turnedAbout(deg, right) ? -1 : 1;
    const along = turn * (Math.cos(deg * Math.PI / 180) * right[0] + Math.sin(deg * Math.PI / 180) * right[1]);
    assert.ok(along > -0.12, `${deg} from ${cam}`);
  }
});

test('looked at end on it stays as it was', () => {
  for (const was of [false, true]) for (const lean of [-0.1, 0, 0.1]) assert.equal(turnedAbout(0, [lean, 1], was), was);
});
