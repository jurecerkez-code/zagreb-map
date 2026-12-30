// The plan of the tram's inside (web/tram-plan.js): the model, the people and the visitor's eyes all stand on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAN, RAIL, ROOM, SECTION_MESH, PICTURES } from '../tram-plan.js';
import { SECTIONS, WIDTH, LEAVES } from '../tram-model.js';
import { SEATS, STRAPS, DRIVER } from '../street.js';
import { SHEET, shortName } from '../tram-panels.js';

const rad = Math.PI / 180, inside = WIDTH / 2 - 0.045;          // to the lining
const car = SECTION_MESH.flatMap((m, s) => PLAN[m].seats.map(([x, y, a]) => ({ m, s, x: SECTIONS[s].at + x, y, a })));

test('forty-one seats, as in the cars from 2271 on, and the sections are the model\'s', () => {
  assert.equal(car.length, 41);
  assert.equal(SEATS.length, 41);
  assert.deepEqual(SECTION_MESH, SECTIONS.map(s => s.mesh));
});

test('Blender reads the tables as they stand: the text of each is JSON', () => {
  const text = readFileSync(new URL('../tram-plan.js', import.meta.url), 'utf8');
  for (const [name, value] of Object.entries({ PLAN, RAIL })) {
    const a = text.indexOf(`export const ${name} = `) + `export const ${name} = `.length;
    assert.deepEqual(JSON.parse(text.slice(a, text.indexOf(';\n', a))), value, name);
  }
});

test('every seat stands inside the car, off the doors, and none in another', () => {
  for (const s of car) {
    // Its shell: 0.44 wide, 0.46 from the back to the front edge, the back 0.23 behind the middle.
    const c = Math.cos(s.a * rad), n = Math.sin(s.a * rad), across = Math.abs(n) * 0.23 + Math.abs(c) * 0.22, along = Math.abs(c) * 0.23 + Math.abs(n) * 0.22;
    assert.ok(Math.abs(s.y) + across < inside, `${s.m} ${s.x.toFixed(2)}, ${s.y}: through the wall`);
    const [a, b] = ROOM[s.m], x = s.x - SECTIONS[s.s].at;
    assert.ok(x - along > a - 0.06 && x + along < b + 0.06, `${s.m} ${x}: out of the room`);
    if (s.y < 0) for (const [p, q] of LEAVES[s.m] ?? []) assert.ok(x + along < p + 0.03 || x - along > q - 0.03, `${s.m} ${x}: in the door ${p}..${q}`);
  }
  for (let i = 0; i < car.length; i++) for (let k = i + 1; k < car.length; k++) assert.ok(Math.hypot(car[i].x - car[k].x, car[i].y - car[k].y) > 0.43, `${JSON.stringify(car[i])} and ${JSON.stringify(car[k])}`);
});

test('one can walk from end to end: the aisle is never narrower than half a metre', () => {
  for (let x = SECTIONS[4].at + ROOM.rear[0]; x < SECTIONS[0].at + ROOM.front[1]; x += 0.05) {
    let left = inside, right = -inside;
    for (const s of car) {
      const c = Math.cos(s.a * rad), n = Math.sin(s.a * rad), along = Math.abs(c) * 0.23 + Math.abs(n) * 0.22, across = Math.abs(n) * 0.23 + Math.abs(c) * 0.22;
      if (Math.abs(s.x - x) > along) continue;
      if (s.y > 0) left = Math.min(left, s.y - across); else right = Math.max(right, s.y + across);
    }
    assert.ok(left - right > 0.5, `${(left - right).toFixed(2)} m at ${x.toFixed(2)}`);
  }
});

test('straps hang along both rails of every section, clear of the poles', () => {
  SECTION_MESH.forEach((m, s) => STRAPS[s].forEach((row, k) => {
    assert.ok(row.length >= 3, `${m}: ${row.length}`);
    for (const x of row) for (const [px, py] of PLAN[m].poles) assert.ok(Math.hypot(px - x, py - (k ? 1 : -1) * RAIL.y) > 0.08, `${m}: a strap in the pole at ${px}, ${py}`);
  }));
});

test('the driver sits in the cab, ahead of everyone', () => {
  assert.equal(DRIVER.s, 0);
  assert.ok(DRIVER.x > ROOM.front[1] && Math.abs(DRIVER.y) < 0.3);
});

test('the pictures lie side by side on their sheet', () => {
  const all = Object.entries(PICTURES);
  for (const [name, [x, y, w, h]] of all) {
    assert.ok(x >= 0 && y >= 0 && x + w <= SHEET[0] && y + h <= SHEET[1], name);
    for (const [other, [a, b, c, d]] of all) if (other !== name) assert.ok(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `${name} on ${other}`);
  }
});

test('a stop\'s name is cut to what a map over a door has room for', () => {
  assert.equal(shortName('Trg bana Josipa Jelačića'), 'Trg bana Jelačića');
  assert.equal(shortName('Zrinjevac'), 'Zrinjevac');
  for (const n of ['Klinički bolnički centar Rebro', 'Studentski dom Stjepan Radić', 'Autobusni kolodvor']) assert.ok(shortName(n).length <= 17, shortName(n));
});
