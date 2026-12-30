// The statues of the real look (web/statues.js, blender/statues.py): every statue and bust has a figure, the well-known
// ones their own, and nobody stands seven metres tall because nothing was on record.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { modelFor, FRONT, PLOTS, benchesRight } from '../statues.js';
import { parseMeshes } from '../trg.js';
import { gunzipSync } from './unpack.mjs';

const at = p => new URL(`../${p}`, import.meta.url);
const head = JSON.parse(readFileSync(at('models/statues.json'), 'utf8')), current = JSON.parse(readFileSync(at('data/current.json'), 'utf8'));
const list = JSON.parse(readFileSync(at(`data/${current.version}/monuments.json`), 'utf8'));
const raw = gunzipSync(readFileSync(at('models/statues.bin.gz'))), parts = parseMeshes(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));

test('every statue and bust has a model, and the named ones their own', () => {
  for (const m of list) if (m.kind === 'statue' || m.kind === 'bust') assert.ok(modelFor(m, head)?.[0] >= 0, m.id);
  const own = id => { const [i, mine] = modelFor(list.find(m => m.id === id), head); return mine && head[i].name; };
  assert.equal(own('way/580203365'), 'strossmayer');
  assert.equal(own('way/581658851'), 'tesla');
  assert.equal(own('node/299374312'), 'fernkorn');
  assert.equal(own('way/779172393'), 'bust-beard', 'the map data calls this head a statue');
  assert.equal(own('node/4636099158'), false, 'another Tesla is a plain bust');
  for (const h of head) for (const k of h.of) if (k[0] !== '*') assert.ok(list.some(m => m.id === k || m.name?.startsWith(k)), `${k} is no monument`);
  for (const id of Object.keys(FRONT)) assert.ok(list.some(m => m.id === id), id);
});

test('the models are as many as their names, of a true size and light enough', () => {
  assert.equal(parts.length, head.length);
  let triangles = 0;
  parts.forEach((p, i) => {
    triangles += p.idx.length / 3;
    let top = 0;
    for (let k = 1; k < p.pos.length; k += 4) top = Math.max(top, p.pos[k] / 1000);
    assert.ok(Math.abs(top - head[i].tall) < 0.02 && top > 1.2 && top < 7.1, `${head[i].name} is ${top} m tall`);
    assert.ok(Math.max(...p.idx) < p.pos.length / 4);
  });
  assert.ok(triangles < 230000);
});

test('who stands on the square, the column and the king keep the models they have', () => {
  const app = readFileSync(at('app.js'), 'utf8');
  assert.ok(app.includes("skip: [...(trg?.stands || []), ...(parks?.stands || []), COLUMN.id]"));
});

test('the ground and the benches at their feet are as in the City\'s photograph', () => {
  for (const p of PLOTS) {
    const [x0, z0, x1, z1] = p.box, q = p.rings[0];
    assert.ok(x0 < x1 && z0 < z1 && q.length >= 8);
    for (let i = 0; i < q.length; i += 2) assert.ok(q[i] >= x0 && q[i] <= x1 && q[i + 1] >= z0 && q[i + 1] <= z1);
  }
  const data = { n: 3, at: Float32Array.of(-561, 333, 0, 0, -560, 337), turn: Float32Array.of(0, 1, 2), kind: Uint8Array.of(3, 3, 5), number: new Uint8Array(3), lines: [] };
  const now = benchesRight(data);
  assert.deepEqual([...now.at.slice(0, 4)], [0, 0, -560, 337], 'the wooden bench in the stone ring is gone, the bin stays');
  assert.equal(now.n, now.kind.length);
  assert.equal(now.at.length, 2 * now.n);
  assert.ok(now.n > 2, 'and iron ones stand by Matoš');
});
