// The names over the shops: that the page, its shader and the pipeline mean the same bay, that the file holds what the page
// reads, and that a name hangs on its board.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOARDS, DRAW, SHOP_TABLE, SHOPS, STYLES, WALLS_GLSL, baysOf, chance, putShop, share, shopKey } from '../walls.js';
import { FACES, heightOf, lettersOf, readSigns, setText } from '../signs.js';
import { gunzipSync } from './unpack.mjs';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const at = (x, z, r) => s => Math.hypot(s.x - x, s.z - z) < r;

test('a throw of the dice is the same here, in the shader and in the pipeline', () => {
  // tests/test_signs.py holds pipeline/s35_signs.py to the same numbers
  assert.deepEqual([chance(89788, 1), chance(1, 2), chance(298674, 64 * 512 + 3)], [3486675, 2017156448, 1243539151]);
  const glsl = WALLS_GLSL.match(/uint chance\(uint a, uint b\) \{([\s\S]*?)\n {2}\}/)[1], js = chance.toString();
  const numbers = s => [...s.matchAll(/0x[0-9A-F]{8}/g)].map(m => m[0]), shifts = s => [...s.matchAll(/>>>? (\d+)/g)].map(m => +m[1]).filter(Boolean);
  assert.deepEqual(numbers(glsl), numbers(js));
  assert.deepEqual(shifts(glsl), shifts(js));
  const n = 4000, mean = Array.from({ length: n }, (_, i) => share(i * 7, DRAW.door)).reduce((a, b) => a + b, 0) / n;
  assert.ok(Math.abs(mean - 0.5) < 0.02, `mean ${mean}`);
});

test('a wall is shared out as the shader does it: bays, ground floor, door, the board over a window', () => {
  const wall = baysOf({ len: 20, top: 16, style: 0, gid: 89788 }), [bay, , ground] = [STYLES[0].bay, STYLES[0].floor, STYLES[0].ground];
  assert.equal(wall.n, Math.floor(20 / bay + 0.5));
  assert.ok(Math.abs(wall.wide * wall.n - 20) < 1e-9 && wall.g === ground && wall.door >= 0 && wall.door < wall.n);
  assert.deepEqual(wall.board, BOARDS[0]);
  assert.equal(baysOf({ len: 5, top: 16, style: 0, gid: 1 }).door, -1, 'too short for one');
  assert.equal(baysOf({ len: 6, top: 3, style: 0, gid: 1 }).g, 3, 'no higher than the house');
  for (const st of STYLES.keys()) { const [x0, y0, x1, y1] = baysOf({ len: 12, top: 15, style: st, gid: 5 }).board; assert.ok(x0 < x1 && y0 < y1 && x1 < 1 && y1 < 1, `type ${st}`); }
  for (const b of BOARDS) assert.ok(WALLS_GLSL.includes(`vec4(${b.map(v => v.toFixed(4)).join(', ')})`), 'the same board in the shader');
});

test('the shader finds the trade of a bay where the page has put it', () => {
  const table = new Uint8Array(SHOP_TABLE[0] * SHOP_TABLE[1] * 4), n = SHOP_TABLE[0] * SHOP_TABLE[1];
  const find = key => { for (let j = 0; j < 4; j++) { const o = ((key + j) & (n - 1)) * 4; if (!table[o + 3]) return -1; if (table[o] === key >>> 24 && table[o + 1] === (key >>> 16 & 255) && table[o + 2] === (key >>> 8 & 255)) return table[o + 3] - 1; } return -1; };
  const put = [];
  for (let i = 0; i < 170; i++) { const key = shopKey(1000 + i * 37, 120 + i, i % 9); if (putShop(table, key, i % SHOPS.length)) put.push([key, i % SHOPS.length]); }
  assert.ok(put.length >= 168, `${put.length} of 170`);
  for (const [key, room] of put) assert.equal(find(key), room);
  assert.equal(find(shopKey(5, 5, 5)), -1);
});

test('a name is set in the middle of its board and never wider than it', () => {
  const advance = () => 0.6, { em, out, wide } = setText('DM A', 3, 0.5, advance);
  assert.equal(em, 0.5);
  assert.equal(out.length, 3, 'a space is no letter');
  assert.ok(Math.abs(out[0][1] - out[0][2] / 2 + wide / 2) < 1e-9 && Math.abs(out[2][1] + out[2][2] / 2 - wide / 2) < 1e-9);
  assert.ok(Math.abs(setText('ŠKOLSKA KNJIGA', 2, 0.5, advance).wide - 2) < 1e-9);
});

test('a board goes up and down with the street before it, as the wall\'s own ground floor does', () => {
  const s = { ground: 10, up: 3, foot: 0.25 };
  assert.equal(heightOf(s, 10), 13);
  assert.equal(heightOf(s, 11), 13.25);
  assert.ok(heightOf(s, 30) <= 13.35 && heightOf(s, 0) >= 12.5, 'but only so far');
  assert.equal(heightOf({ ground: 10, up: 2.34, foot: 1 }, 9.4), 11.74, 'a kiosk stands on the street');
  assert.equal(heightOf(s, 0, 0), 3, 'and on a flat map everything is flat');
});

test('the file: the names round the main square are the ones in its photographs, each a sign that can be drawn', () => {
  const current = JSON.parse(read('web/data/current.json')), buf = gunzipSync(readFileSync(new URL(`../data/${current.streets_version}/signs.json.gz`, import.meta.url)));
  const doc = JSON.parse(buf.toString()), signs = readSigns(doc), columns = read('pipeline/s35_signs.py').match(/^COLUMNS = \((.*)\)$/m)[1].match(/\w+/g);
  assert.deepEqual(Object.keys(doc), ['names', 'looks', ...columns]);
  for (const c of columns) assert.equal(doc[c].length, signs.length, c);
  assert.ok(signs.length > 4000);
  for (const s of signs) {
    assert.ok(s.text && s.w > 0.5 && s.w < 12 && s.high >= 0.2 && s.high < 2 && s.up > 1.5 && s.up < 24, JSON.stringify(s));
    assert.ok(/^[0-9a-f]{6}$/.test(s.ink) && (s.back === null || /^[0-9a-f]{6}$/.test(s.back)) && s.face < FACES.length && s.room < SHOPS.length);
  }
  const names = new Set(signs.filter(at(10, 10, 130)).map(s => s.text));
  for (const n of ['KRAŠ', 'ŠKOLSKA KNJIGA', 'VARTEKS', 'Müller', 'TISAK']) assert.ok(names.has(n), n);
  assert.ok(signs.every(s => !(s.more === 2 && ['Müller', 'dm', 'BIPA'].includes(s.text))), 'a drugstore is no pharmacy');
  assert.ok(lettersOf(signs).every(l => l.length < 160), 'the sheet stays small');
});
