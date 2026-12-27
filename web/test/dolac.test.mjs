// The Dolac market (web/dolac.js) and the slip in the city's model it stands on (web/worker.js openSquares).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SQUARE, TERRACE, GROUND, stalls, within } from '../dolac.js';

globalThis.self ??= {};
const { openSquares, OPEN_SQUARES, SLIP_M, build } = await import('../worker.js');
const { parse } = await import('../tile.js');

const DATA = new URL(`../data/${JSON.parse(readFileSync(new URL('../data/current.json', import.meta.url))).version}/`, import.meta.url);
const DOLAC = 89781;
function tileOf(gid) {
  const config = JSON.parse(readFileSync(new URL('zagreb.json', DATA))), packs = new Map();
  for (const t of config.tiles) {
    const name = typeof t.pack === 'number' ? config.packs[t.pack].file ?? config.packs[t.pack] : t.pack;
    if (!packs.has(name)) packs.set(name, gunzipSync(readFileSync(new URL(name, DATA))));
    const p = packs.get(name), at = p.byteOffset + t.offset, parsed = parse(p.buffer.slice(at, at + t.length)), b = parsed.gid.indexOf(gid);
    if (b >= 0) return [parsed, b];
  }
  throw new Error('no such building');
}

test('the plate over the market comes down to the terrace the model gives it', () => {
  const [t, b] = tileOf(DOLAC);
  const heights = () => [...t.height.slice(t.partStart[b], t.partStart[b + 1])];
  assert.ok(heights().some(h => Math.abs(h - SLIP_M) < 0.05), 'the source still has its slip; without it this correction can go');
  assert.ok(Math.abs(heights()[0] - TERRACE) < 0.1);
  assert.ok(Math.abs(t.ground[b] / 10 - GROUND) < 0.1);
  openSquares(t);
  assert.ok(Math.max(...heights()) < 12);
  assert.ok(Math.max(...t.roofs[b].ry) < 120);
  const m = build(t);
  let top = 0;
  for (let v = 0; v < m.bld.length; v++) if (m.bld[v] === b) top = Math.max(top, m.pos[3 * v + 1]);
  assert.ok(top < 120, `${top} dm`);
});
test('no other building is touched', () => {
  assert.deepEqual([...OPEN_SQUARES], [DOLAC]);
});
test('the parasols stand inside the square and never in one another', () => {
  const all = stalls();
  assert.ok(all.length > 120 && all.length < 260, `${all.length} stalls`);
  for (const [i, [x, z]] of all.entries()) {
    assert.ok(within(SQUARE, x, z, 1.8));
    for (const [u, w] of all.slice(i + 1)) assert.ok(Math.hypot(u - x, w - z) > 2.85);
  }
});

test('the same plate leaves the houses on the square: none of them is a tower of 36 m', async () => {
  const { withoutLid } = await import('../worker.js');
  for (const gid of [92279, 89865, 89785, 89777]) {
    const [t, b] = tileOf(gid), roof = t.roofs[b], ground = t.ground[b];
    assert.ok(Math.max(...roof.ry) + ground > 600, `${gid}: the source still has the plate`);
    const v = [t.partStart[b], t.partStart[b] + 1].map(p => t.vertStart[t.ringStart[p]]);
    let area = 0;
    for (let i = v[0], j = v[1] - 1; i < v[1]; j = i++) area += t.xz[2 * j] * t.xz[2 * i + 1] - t.xz[2 * i] * t.xz[2 * j + 1];
    const left = withoutLid(roof, Math.abs(area) / 200, 603 - ground), top = Math.max(...Array.from(left.rtri, i => left.ry[i]));
    assert.ok(top < 280, `${gid} still rises to ${top / 10} m`);
    const m = build(t);                              // nor does a wall of it stay behind, over a yard no eave runs along
    let wall = 0;
    for (const v of m.idx) if (m.bld[v] === b) wall = Math.max(wall, m.pos[3 * v + 1]);
    assert.ok(wall < 280, `a wall of ${gid} rises to ${wall / 10} m`);
  }
});
