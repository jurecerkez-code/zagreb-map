// web/shed.js: the page's copy of the city goes once the graphics chip has one; what is asked later is read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shed, valuesOf, sizesOf } from '../shed.js';

test('an attribute lets go of its array at the upload, and its values can still be read', () => {
  const chip = new Map([['corners', Int16Array.of(1, 2, 3)], ['list', Uint16Array.of(0, 1, 2)]]);
  let read = null;
  const gl = { ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_READ_BUFFER: 3, getParameter: p => (p === 1 ? 'corners' : 'list'),
    bindBuffer: (at, b) => { assert.equal(at, 3); read = b; }, getBufferSubData: (at, from, out) => out.set(chip.get(read)) };
  for (const [index, own] of [[false, chip.get('corners')], [true, chip.get('list')]]) {
    const attribute = { array: own, onUpload(f) { this.up = f; } };
    assert.equal(shed(attribute, gl, index), attribute);
    assert.equal(valuesOf(attribute), own, 'before the upload: the page\'s own');
    attribute.up();
    assert.equal(attribute.array, null);
    assert.deepEqual(valuesOf(attribute), own);
    assert.equal(read, null, 'nothing stays bound');
  }
});

test('of a tile stay the heights of its buildings and, where asked, the boxes round them', () => {
  const pos = Int16Array.of(10, 0, 20, 30, 90, 40, 10, 60, 40, -5, 0, 0, 5, 12, 10), bld = Uint16Array.of(0, 0, 0, 1, 1);
  const { tops, box } = sizesOf({ pos, bld, nB: 2 }, true);
  assert.deepEqual([...tops], [90, 12]);
  assert.deepEqual([...box], [10, 20, -30, -40, -5, 0, -5, -10]);
  assert.equal(sizesOf({ pos, bld, nB: 2 }, false).box, null);
});
