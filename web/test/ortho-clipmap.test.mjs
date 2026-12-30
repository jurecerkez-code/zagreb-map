// web/ortho-clipmap.js (issue #36): which tiles the photograph's layers show, where each lands and in which order they
// are asked for. A tile must always land in the same slot (nothing on the card is ever moved), a window must hold the
// point it follows well inside its edge, and a slot must never go on showing another place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AT_ONCE, Clipmap, LEVELS, SIDE, TILE_PX, fadeLand, parseIndex, slotOf, tileM, tileUrl, wholeCity, windowAt } from '../ortho-clipmap.js';

const square = (a, b) => { const t = []; for (let z = a; z < b; z++) for (let x = a; x < b; x++) t.push([x, z]); return t; };
const doc = (tiles = square(-8, 8)) => ({ format: 'zagreb-ortho-tiles', tilePx: TILE_PX, ext: 'avif', true: [-2048, -2048, 3072, 2048],
  levels: LEVELS.map((l, i) => ({ dir: 'qh14s'[i], res: l.res, tiles })) });
const settle = async map => { for (let i = 0; i < 400 && map.busy; i++) { map.step(99); await new Promise(r => setImmediate(r)); } };
function made(tiles, load = async url => ({ bmp: { url, close() {} }, bytes: 10 })) {
  const card = LEVELS.map(() => new Array(SIDE * SIDE).fill(null)), asked = [];
  const map = new Clipmap({ index: parseIndex(doc(tiles), '/data/ortho'), load: url => { asked.push(url); return load(url); },
    put: (at, x, z, bmp) => { card[at][z * SIDE + x] = bmp?.url ?? null; } });
  return { map, card, asked };
}

test('each layer is a whole number of tiles, and wider and coarser than the last', () => {
  for (const l of LEVELS) assert.equal(tileM(l), TILE_PX * l.res);
  for (let i = 1; i < LEVELS.length; i++) assert.equal(LEVELS[i].span / LEVELS[i].res, LEVELS[0].span / LEVELS[0].res);
});

test('an index this build cannot read is refused', () => {
  const ix = parseIndex(doc(), '/data/ortho');
  assert.equal(tileUrl(ix, 0, -3, 2), '/data/ortho/q/-3_2.avif');
  assert.throws(() => parseIndex({ format: 'something-else', levels: [] }), /not a zagreb-ortho-tiles index/);
  assert.throws(() => parseIndex({ ...doc(), tilePx: 256 }), /tiles are 256 px/);
  assert.throws(() => parseIndex({ ...doc(), levels: doc().levels.slice(1) }), /no 0.25 m level/);
});

test('a window holds its point at least a tile and a half from its edge', () => {
  for (const l of LEVELS) for (const x of [-1000.3, -64, 0, 63.9, 64.1, 777]) {
    const { tx } = windowAt(l, x, 0), m = tileM(l);
    assert.ok(x - tx * m >= 1.5 * m - 1e-6 && (tx + SIDE) * m - x >= 1.5 * m - 1e-6, `${l.res} m at ${x}`);
  }
});

test('every slot shows the tile of its own place, wherever the map has been', async () => {
  const { map, card } = made(square(-40, 40));
  for (const [x, z] of [[0, 0], [130, -70], [-900, 400], [-880, 420], [3000, 3000], [0, 0]]) {
    map.update(x, z);
    await settle(map);
    for (const level of map.levels) for (let i = 0; i < SIDE * SIDE; i++) {
      const { tx, tz } = map.tileAt(level, i);
      assert.equal(slotOf(tx), i % SIDE);
      assert.equal(slotOf(tz), Math.floor(i / SIDE));
      assert.ok(tx >= level.tx && tx < level.tx + SIDE && tz >= level.tz && tz < level.tz + SIDE);
      const cut = Math.abs(tx + 0.5) < 40 && Math.abs(tz + 0.5) < 40;
      assert.equal(card[level.at][i], cut ? tileUrl(map.index, level.at, tx, tz) : null, `level ${level.at} at ${x}, ${z}`);
    }
  }
});

test('a step to the side fetches only the row that came in, and wipes the one that left at once', async () => {
  const { map, card, asked } = made(square(-40, 40));
  map.update(0, 0);
  await settle(map);
  asked.length = 0;
  map.update(tileM(LEVELS[0]), 0);
  map.step(0);
  assert.equal(card[0].filter(v => v === null).length, SIDE, 'the slots of the row that left are empty before the new ones are in');
  await settle(map);
  assert.equal(asked.filter(u => u.includes('/q/')).length, SIDE);
  assert.equal(asked.filter(u => u.includes('/4/')).length, 0);
});

test('the coarse layers come first, the nearest tiles before the others, and only so many at a time', async () => {
  const { map, asked } = made(square(-8, 8), () => new Promise(() => {}));
  map.update(10, 10);
  assert.equal(asked.length, AT_ONCE);
  assert.ok(asked.every(u => u.includes('/s/')));
  assert.ok(['0_0', '-1_0', '0_-1', '-1_-1'].every(k => asked.slice(0, 4).some(u => u.endsWith(`/${k}.avif`))));
});

test('from high up the finest layers are not fetched, and coming down brings them', async () => {
  const { map, asked } = made();
  map.update(0, 0, 1.2);
  await settle(map);
  assert.deepEqual([...new Set(asked.map(u => u.split('/')[3]))].sort(), ['1', '4', 's']);
  map.update(0, 0, 0.2);
  await settle(map);
  assert.deepEqual([...new Set(asked.map(u => u.split('/')[3]))].sort(), ['1', '4', 'h', 'q', 's']);
});

test('a tile that was never cut is not asked for, and one that fails is asked for once', async () => {
  const { map, asked } = made([[0, 0]], async () => { throw new Error('404'); });
  map.update(0, 0);
  await settle(map);
  assert.equal(asked.length, LEVELS.length);
  map.update(tileM(LEVELS[0]), 0);
  await settle(map);
  assert.equal(asked.length, LEVELS.length);
  assert.equal(map.stats.failed, LEVELS.length);
});

test('a picture that comes in after its window has moved on is dropped, not drawn', async () => {
  let answer;
  const { map, card } = made([[0, 0]], url => (url.includes('/q/') ? new Promise(r => { answer = () => r({ bmp: { url, close() { this.shut = true; } } }); }) : Promise.reject(new Error('no'))));
  map.update(0, 0);
  await new Promise(r => setTimeout(r, 5));
  map.update(5000, 5000);
  answer();
  await new Promise(r => setTimeout(r, 5));
  map.step();
  assert.ok(card[0].every(v => v === null));
});

test('the shader is told each layer\'s middle and width', () => {
  const { map } = made();
  assert.deepEqual(map.place(0), [0, 0, 0], 'before the first frame a layer covers nothing');
  map.update(0, 0);
  LEVELS.forEach((l, i) => assert.deepEqual(map.place(i), [0, 0, l.span]));
});

test('the ground shows today\'s roofs only while every house of today stands', () => {
  const now = { from: 1199, to: 2026, first: 1199, last: 2026, unknown: 1, playing: false };
  assert.ok(wholeCity(now));
  for (const held of [{ to: 1890 }, { from: 1950 }, { unknown: 0 }, { unknown: 0.6 }, { playing: true }]) assert.ok(!wholeCity({ ...now, ...held }), JSON.stringify(held));
  let land = 1, frames = 0;
  while (land > 0) { land = fadeLand(land, false, 1 / 60); assert.ok(++frames < 70); }
  assert.ok(frames > 40, 'a fade, not a cut');
  assert.equal(fadeLand(0.99, true, 5), 1);
  for (const [name, line] of [['app.js', 'clip.a *= uClipLand;'], ['roads-layer.js', 'seen.a *= farGround(eyeD) * uClipLand;']]) {
    assert.ok(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8').includes(line), `${name}: ground and streets fade together`);
  }
});

test('a visitor who saves data, and the picture gate, get the map without the photograph', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('if (clipTried || !base || (navigator.connection?.saveData && !asked)) return;'));
  assert.ok(app.includes("base = asked === 'off' ? null : /^\\/[^/\\\\]/.test(asked ?? '') ? asked : current.ortho?.base;"), 'and ?ortho= only names tiles of this site');
});
