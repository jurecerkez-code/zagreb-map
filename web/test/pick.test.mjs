import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The pick pass writes vGid + 1 as RGB and app.js decodes it back to a gid. An interpolated varying can land one
// ULP under the integer even when the three vertices agree, and floor(id / 256) then returns the previous
// building's gid (a neighbour's card). A flat varying is never interpolated. The shader is GLSL inside app.js,
// which node cannot run, so this pins the qualifier in both stages; the e2e card click exercises the pick itself.
test('the pick id travels as a flat varying', () => {
  const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(src, /^\s*flat out float vGid;/m);
  assert.match(src, /^\s*flat in float vGid;/m);
  assert.doesNotMatch(src, /^\s*(out|in) float vGid;/m);
});

// The ground is drawn in the pick pass as nothing (id 0, which decodes to -1) but with depth, so a hill hides
// what stands behind it; e2e/terrain.spec.mjs finds such a building and picks it.
test('the ground draws as id 0 in the pick pass', () => {
  const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(src, /#ifdef PICK\s+outColor = vec4\(0\.0\);/);
  assert.match(src, /for \(const m of terrainMeshes\) m\.material = m\.userData\[as\];/);
  assert.match(src, /function pickSetup\(x, y\) \{[^}]*pickDress\('pick'\);/);
  assert.match(src, /function pickRestore\(\) \{[^}]*pickDress\('draw'\);/);
});

test('a tile and its far twin with flat roofs both wear the pick paint, and both get their own back', () => {
  const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('function pickDress(as) {'), src.indexOf('\n}\n', src.indexOf('function pickDress(as) {')) + 2);
  const flat = { material: 'draw', userData: { draw: 'draw', pick: 'pick' } }, near = { material: 'draw', userData: { draw: 'draw', pick: 'pick', flat } };
  const alone = { material: 'draw', userData: { draw: 'draw', pick: 'pick' } }, ground = { material: 'g', userData: { draw: 'g', pick: 'gp' } };
  const dress = new Function('meshes', 'terrainMeshes', `${body}; return pickDress;`)([near, alone], [ground]);
  dress('pick');
  assert.deepEqual([near, flat, alone, ground].map(m => m.material), ['pick', 'pick', 'pick', 'gp']);
  dress('draw');
  assert.deepEqual([near, flat, alone, ground].map(m => m.material), ['draw', 'draw', 'draw', 'g']);
});
