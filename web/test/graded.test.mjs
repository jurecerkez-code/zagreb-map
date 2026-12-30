// The houses in the order a frame needs them (web/graded.js): sorting loses nothing, what is left out is out of sight or
// too small to see, and a house never gets holes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Matrix4 } from '../vendor/three.core.js';
import { graded, viewFrom, runsIn, horizonFrom, hides, drawGraded, CELLS, SHARE } from '../graded.js';

// Boxes of w × w × h metres with a roof, some with a chimney of their own, in a tile of 1.2 km.
function town(houses) {
  const pos = [], bld = [], idx = [], ground = [];
  const box = (b, x, z, y, w, h) => {
    const at = pos.length / 3;
    for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]) { pos.push((x + i * w) * 10, (y + j * h) * 10, (z + k * w) * 10); bld.push(b); }
    for (const [a, c, d, e] of [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) idx.push(at + a, at + c, at + d, at + a, at + d, at + e);
  };
  houses.forEach(({ x, z, w, h, chimney = false, up = 0 }, b) => { box(b, x, z, 0, w, h); if (chimney) box(b, x + w / 2, z + w / 2, h, 0.6, 1.5); ground.push(up * 10); });
  return { pos: Int16Array.from(pos), bld: Uint16Array.from(bld), idx: Uint16Array.from(idx), ground: Int16Array.from(ground) };
}
const keys = idx => Array.from({ length: idx.length / 3 }, (_, i) => [...idx.slice(3 * i, 3 * i + 3)].join()).sort();
const spread = (n, step = 60) => Array.from({ length: n * n }, (_, i) => ({ x: (i % n) * step + 5, z: Math.floor(i / n) * step + 5, w: 8, h: 5, chimney: i % 3 === 0 }));
// A camera at `eye` that looks at `at`, its picture 800 pixels high.
function look(eye, at, limit = 0) {
  const cam = new PerspectiveCamera(50, 1.5, 0.2, 30000);
  cam.position.set(...eye); cam.lookAt(...at); cam.updateMatrixWorld();
  const m = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  return Object.assign(viewFrom(m, eye, cam.projectionMatrix.elements[5], 800), { relief: 1, lift: 0, limit, horizon: null });
}
const drawn = (runs, idx) => { const s = []; for (let k = 0; k < runs.length; k += 2) s.push(...idx.slice(runs[k], runs[k] + runs[k + 1])); return s; };

test('sorting keeps every triangle, once, with its corners in their order', () => {
  const t = town(spread(19)), before = keys(t.idx), g = graded(t.pos, t.bld, t.idx, t.ground);
  assert.deepEqual(keys(t.idx), before);
  assert.equal(g.runs.at(-1), t.idx.length);
  // From high above, with no limit of size, all of it is drawn, and in one run.
  assert.deepEqual(runsIn(g, look([600, 3000, 601], [600, 0, 600]), [0, 0], 0), [0, t.idx.length]);
});

test('what lies beside or behind the view is left out, and only that', () => {
  const t = town(spread(19)), g = graded(t.pos, t.bld, t.idx, t.ground);
  const view = look([1300, 2, 1300], [2000, 2, 1300]);
  assert.deepEqual(runsIn(g, view, [0, 0], 0), []);
  const some = look([600, 2, 600], [600, 2, 0]), runs = runsIn(g, some, [0, 0], 0), seen = new Set(drawn(runs, t.idx));
  assert.ok(seen.size > 0 && drawn(runs, t.idx).length < t.idx.length);
  for (let v = 0; v < t.pos.length / 3; v++) {           // a corner inside the picture is drawn
    const p = [t.pos[3 * v] / 10, t.pos[3 * v + 1] / 10, t.pos[3 * v + 2] / 10];
    let inside = true;
    for (let k = 0; k < 24 && inside; k += 4) inside = some.planes[k] * p[0] + some.planes[k + 1] * p[1] + some.planes[k + 2] * p[2] + some.planes[k + 3] >= 0;
    if (inside) assert.ok(seen.has(v), `corner ${v} at ${p}`);
  }
});

test('from afar the chimneys go first, then whole houses: none is drawn with a hole in it', () => {
  const t = town(spread(19)), g = graded(t.pos, t.bld, t.idx, t.ground), counts = [];
  for (const up of [300, 1200, 4000, 20000]) {
    const got = drawn(runsIn(g, look([600, up, 601], [600, 0, 600], 2), [0, 0], 0), t.idx), n = new Map();
    for (let i = 0; i < got.length; i += 3) n.set(t.bld[got[i]], (n.get(t.bld[got[i]]) ?? 0) + 1);
    // 10 triangles are a house's body, 10 more its chimney.
    for (const [b, c] of n) assert.ok(c === 10 || c === 20 && b % 3 === 0, `house ${b} has ${c}`);
    counts.push([n.size, [...n.values()].filter(c => c === 20).length]);
  }
  assert.ok(counts[0][0] === 49 && counts[0][1] === 16);                 // the middle of the tile, with every chimney
  assert.deepEqual(counts[1], [361, 0]);
  assert.deepEqual(counts[3], [0, 0]);
});

test('a house whose roof is a hundred small pieces is no pile of slivers', () => {
  const t = town([{ x: 100, z: 100, w: 12, h: 9 }]), n = 24;              // and beside it a dome of 1 m² panes, one house
  const pos = [...t.pos], bld = [...t.bld], idx = [...t.idx], at = pos.length / 3;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { pos.push(3000 + 10 * i, 100, 3000 + 10 * j); bld.push(1); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = at + j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const list = Uint16Array.from(idx), g = graded(Int16Array.from(pos), Uint16Array.from(bld), list, new Int16Array(2));
  const got = drawn(runsIn(g, look([315, 900, 316], [315, 0, 315], 2), [0, 0], 0), list).filter(v => bld[v] === 1);
  assert.equal(got.length, 6 * n * n);
  assert.ok(SHARE < 0.5);
});

test('a hill counts with the relief drawn, and the film with the height its houses fall from', () => {
  const t = town([{ x: 100, z: 100, w: 12, h: 9, up: 300 }]), g = graded(t.pos, t.bld, t.idx, t.ground);
  const over = look([600, 290, 106], [106, 300, 106]);                    // looks at the hill's house, with no ground under it in view
  assert.deepEqual(runsIn(g, over, [0, 0], 0), [0, t.idx.length]);
  over.relief = 0;
  const up = look([600, 290, 106], [106, 400, 106]);
  up.relief = 0;
  assert.deepEqual(runsIn(g, up, [0, 0], 0), []);
  up.lift = 440;
  assert.deepEqual(runsIn(g, up, [0, 0], 0), [0, t.idx.length]);
});

test('houses round the eye hide what is lower than their roofs, never what looks over them or through a gap', () => {
  const wall = gap => (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)); return d > 20 && d < 32 && !(gap && x > 0 && Math.abs(z) < gap) ? 15 : -Infinity; };
  const eye = [0, 1.7, 0], shut = horizonFrom(wall(0), ...eye, 280), open = horizonFrom(wall(1.5), ...eye, 280);
  assert.ok(hides(shut, eye, 400, -200, 800, 200, 60));
  assert.ok(!hides(shut, eye, 400, -200, 800, 200, 400));                 // a tower
  assert.ok(!hides(open, eye, 400, -200, 800, 200, 60));                  // through a gate of 3 m
  assert.ok(hides(open, eye, -800, -200, -400, 200, 60));                 // which is not on that side
  assert.ok(!hides(shut, eye, -50, -50, 50, 50, 5));                      // the block one stands in
  assert.equal(horizonFrom(() => 15, ...eye, 280), null);                 // inside a house one sees out
  assert.ok(!hides(horizonFrom(() => -Infinity, ...eye, 280), eye, 400, -200, 800, 200, 60));       // where nothing is known, nothing is hidden
});

test('the runs are drawn as one mesh, and its geometry is whole again after it', () => {
  const t = town(spread(19)), g = graded(t.pos, t.bld, t.idx, t.ground), calls = [], ranges = [];
  const mesh = {}, geometry = { boundingBox: { min: { y: 0 } }, setDrawRange: (a, n) => ranges.push([a, n]) };
  const view = look([600, 1200, 601], [600, 0, 600], 2), runs = runsIn(g, view, [0, 0], 0);       // every cell without its chimneys
  assert.equal(runs.length, 2 * CELLS * CELLS);
  drawGraded(mesh, geometry, g, [0, 0], 2, () => view);
  const gl = { TRIANGLES: 4, UNSIGNED_SHORT: 5123, UNSIGNED_INT: 5125, drawElements: (...a) => calls.push(a) }, render = { calls: 0 };
  const renderer = { getContext: () => gl, extensions: { get: () => null }, info: { render, update: () => render.calls++ } }, rest = runs.length / 2 - 1;
  mesh.onBeforeRender(renderer, null, {}); mesh.onAfterRender(renderer);
  assert.deepEqual(ranges, [[runs[0], runs[1]], [0, Infinity]]);
  assert.deepEqual(calls, Array.from({ length: rest }, (_, k) => [4, runs[2 * k + 3], 5123, runs[2 * k + 2] * 2]));
  assert.equal(render.calls, rest);
  // Where the browser can draw many runs in one call, they are the same runs.
  const at = [];
  renderer.extensions.get = () => ({ multiDrawElementsWEBGL: (mode, many, i, type, from, j, n) => { for (let k = 0; k < n; k++) at.push([mode, many[i + k], type, from[j + k]]); } });
  mesh.onBeforeRender(renderer, null, {}); mesh.onAfterRender(renderer);
  assert.deepEqual(at, calls);
  assert.equal(render.calls, rest + 1);
  view.planes.fill(-1);                                                   // nothing in view: no call at all
  mesh.onBeforeRender(renderer, null, {}); mesh.onAfterRender(renderer);
  assert.deepEqual(ranges.at(-2), [0, -1]);
  assert.equal(render.calls, rest + 1);
});
