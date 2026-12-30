// The city's walls and streets are a third of a gigabyte, and a phone that holds them twice, once for the graphics chip
// and once for the page, runs out: it stutters, and then the browser throws the page away. So the page's own copy goes as
// soon as the chip has one, and the rare question about a single house (the outline of a pick) reads the chip's.
const kept = new WeakMap();       // attribute → { gl, buffer, Type, length }

// Lets go of an attribute's array once three.js has uploaded it. index: whether it is a geometry's index.
export function shed(attribute, gl, index = false) {
  attribute.onUpload(function () {
    if (!this.array) return;
    // three.js calls back with the new buffer still bound (its createBuffer).
    kept.set(this, { gl, buffer: gl.getParameter(index ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING), Type: this.array.constructor, length: this.array.length });
    this.array = null;
  });
  return attribute;
}

// An attribute's values, from the page or from the chip.
export function valuesOf(attribute) {
  if (attribute.array) return attribute.array;
  const { gl, buffer, Type, length } = kept.get(attribute), out = new Type(length);
  gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
  gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  return out;
}

// What stays with the page of a tile: how high each building's highest corner is over its ground (decimetres) and, near
// the middle of the city, the box round it. pos, bld: the tile's corners and whose they are; boxes: whether the boxes are wanted.
export function sizesOf({ pos, bld, nB }, boxes) {
  const tops = new Int16Array(nB), box = boxes ? new Int16Array(4 * nB).fill(32767) : null;
  for (let v = 0; v < bld.length; v++) {
    const b = bld[v], y = pos[3 * v + 1];
    if (y > tops[b]) tops[b] = y;
    if (!box) continue;
    const x = pos[3 * v], z = pos[3 * v + 2], i = 4 * b;           // least x and z, and the least of both turned round
    if (x < box[i]) box[i] = x; if (z < box[i + 1]) box[i + 1] = z; if (-x < box[i + 2]) box[i + 2] = -x; if (-z < box[i + 3]) box[i + 3] = -z;
  }
  return { tops, box };
}
