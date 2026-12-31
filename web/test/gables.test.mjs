// The roofs of the houses past the centre (web/gables.js, web/worker.js buildV1): out of a ridge and two heights.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.self = globalThis;
globalThis.postMessage = () => {};
const { wingOf, planesOf, heightAt, pieces, topOf, wingFaces, GABLE, HIP, LEAN, WHOLE } = await import('../gables.js');
const { build } = await import('../worker.js');

const HOUSE = [[0, 0], [0, 80], [120, 80], [120, 0]];                // 12 x 8 m, decimetres, wound as a tile's outlines are
const wing = (kind, whole = true, rest = {}) => ({ ax: 0, az: 40, bx: 120, bz: 40, half: 40, ridge: 90, eaves: 60, kind, whole, ...rest });
const area = ring => Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

// A tile with one house of one or more parts.
function tile(parts) {
  const rings = parts.map(p => p.ring), nV = rings.flat().length, vertStart = [0];
  for (const r of rings) vertStart.push(vertStart.at(-1) + r.length);
  return {
    v: 3, nB: 1, nP: parts.length, nR: parts.length, nV, origin: [0, 0], gid: Uint32Array.of(7), year: Int16Array.of(1970), yflag: Uint8Array.of(0),
    period: Uint8Array.of(0), floors: Uint8Array.of(2), ground: Int16Array.of(1200), lay0: Uint32Array.of(0), lay1: Uint32Array.of(0),
    partStart: Uint32Array.of(0, parts.length), height: Float32Array.from(parts, p => p.height), ringStart: Uint32Array.from({ length: parts.length + 1 }, (_, i) => i),
    vertStart: Uint32Array.from(vertStart), hole: new Uint8Array(parts.length), xz: Int16Array.from(rings.flat(2)),
    wings: Uint8Array.from(parts, p => (p.rows?.length ?? 0) / 8), rows: Int16Array.from(parts.flatMap(p => p.rows ?? [])),
  };
}
// Every triangle of the built tile: its corners, its normal, and whether it is a wall with windows.
function faces(m) {
  const out = [], at = i => [m.pos[3 * i], m.pos[3 * i + 1], m.pos[3 * i + 2]];
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => at(m.idx[i + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    out.push({ corners: [a, b, c], normal: [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], wall: m.wall[m.idx[i]] !== 0 });
  }
  return out;
}

test('a wing is told from the middle of its house and from the height of its walls', () => {
  assert.deepEqual(wingOf(Int16Array.of(0, 0, 0, 0, 0, 0, 0, 0, 5, -3, 60, 0, 40, 30, 2, HIP | WHOLE), 1, 60, 40, 58),
    { ax: 5, az: 37, bx: 125, bz: 37, half: 40, ridge: 90, eaves: 60, kind: HIP, whole: true });
});

test('a gable is highest along its ridge, a hip falls to its ends as well, a lean-to climbs to the left of its line', () => {
  const gable = planesOf(wing(GABLE)), hip = planesOf(wing(HIP)), lean = planesOf(wing(LEAN));
  for (const x of [0, 60, 120]) { assert.ok(Math.abs(heightAt(gable, x, 40) - 90) < 1e-9); assert.ok(Math.abs(heightAt(gable, x, 0) - 60) < 1e-9); }
  assert.ok(Math.abs(heightAt(hip, 60, 40) - 90) < 1e-9 && Math.abs(heightAt(hip, 0, 40) - 60) < 1e-9 && Math.abs(heightAt(hip, 120, 80) - 60) < 1e-9);
  assert.ok(Math.abs(heightAt(lean, 30, 0) - 90) < 1e-9 && Math.abs(heightAt(lean, 30, 80) - 60) < 1e-9);
});

test('the pieces of a roof cover the outline once, whatever its shape', () => {
  const bent = [[0, 0], [0, 80], [50, 80], [50, 100], [70, 100], [70, 80], [120, 80], [120, 0]];
  for (const ring of [HOUSE, bent]) for (const kind of [GABLE, HIP, LEAN]) {
    const got = pieces(ring, planesOf(wing(kind))).reduce((s, p) => s + area(p.ring), 0);
    assert.ok(Math.abs(got - area(ring)) < 1, `${kind}: ${got} of ${area(ring)}`);
  }
});

test('a wall under a gable ends in a point where the ridge meets it, one under the eaves is level', () => {
  const planes = planesOf(wing(GABLE));
  assert.deepEqual(topOf(0, 0, 0, 80, planes).map(p => Math.round(p[1])), [60, 90, 60]);
  assert.deepEqual(topOf(0, 80, 120, 80, planes).map(p => Math.round(p[1])), [60, 60]);
});

test('a house gets its walls, its gables and its roof, every face turned to be seen', () => {
  const m = build(tile([{ ring: HOUSE, height: 6, rows: [0, 0, 60, 0, 40, 30, 0, GABLE | WHOLE] }])), all = faces(m);
  assert.equal(m.top, 90);
  const roof = all.filter(f => Math.abs(f.normal[1]) > 1), gable = all.filter(f => Math.abs(f.normal[1]) <= 1 && !f.wall);
  assert.equal(roof.length, 4);
  assert.ok(roof.every(f => f.normal[1] > 0), 'a slope looks at the ground');
  assert.equal(gable.length, 2);
  for (const f of gable) assert.equal(Math.sign(f.normal[0]), f.corners[0][0] < 60 ? -1 : 1, 'a gable is seen from inside');
  assert.ok(Math.max(...all.filter(f => f.wall).flatMap(f => f.corners.map(c => c[1]))) === 60, 'the windows end at the eaves');
});

test('a house of several wings keeps a cover at its eaves and carries the roofs on it', () => {
  const ell = [[0, 0], [0, 80], [80, 80], [80, 160], [120, 160], [120, 0]];
  const m = build(tile([{ ring: ell, height: 6, rows: [0, -40, 60, 0, 40, 30, 0, GABLE, 40, 0, 0, 80, 20, 15, 0, GABLE] }])), all = faces(m);
  const cover = all.filter(f => f.corners.every(c => c[1] === 60)), flat = cover.reduce((s, f) => s + f.normal[1] / 2, 0);
  assert.equal(flat, area(ell));
  assert.ok(all.filter(f => Math.abs(f.normal[1]) > 1).every(f => f.normal[1] > 0));
  for (const kind of [GABLE, HIP, LEAN]) for (const f of wingFaces(wing(kind, false)).upright) {
    const [a, b, c] = f, u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], 0, u[0] * w[1] - u[1] * w[0]];
    assert.ok(n[0] * (a[0] + b[0] - 120) + n[2] * (a[2] + b[2] - 80) > 0, `an upright face of kind ${kind} looks inwards`);
  }
});

test('a tower on a podium reaches its own height and stands on the wall it shares', () => {
  const m = build(tile([{ ring: HOUSE, height: 3 }, { ring: [[0, 0], [0, 80], [40, 80], [40, 0]], height: 53 }])), all = faces(m);
  assert.equal(m.top, 530);
  const shared = all.filter(f => f.wall && f.corners.every(c => c[0] === 0));
  assert.deepEqual([...new Set(shared.flatMap(f => f.corners.map(c => c[1])))].sort((a, b) => a - b), [0, 30, 530]);
  assert.equal(shared.length, 4, 'one wall below the other, none twice');
  assert.equal(m.attr[9], 530, 'all its walls are told how high the house is');
});
