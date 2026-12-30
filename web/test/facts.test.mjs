// web/facts.js: the marks where something happened, on a screen of any sharpness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { makeFacts } from '../facts.js';

// The picture is sharper at rest than while the map moves (web/quality.js). three.js already multiplies a point's size by
// the pixel ratio; doing it here as well made the marks twice as wide on a phone, and had them jump with every drag.
test('a mark is as wide on every screen, and does not change with the sharpness of the picture', () => {
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    for (const [quiet, width] of [[true, 17], [false, 22]]) {
      let ratio = 1;
      const renderer = { domElement: { clientWidth: 390, clientHeight: 664 }, getPixelRatio: () => ratio };
      const camera = new THREE.PerspectiveCamera(45, 390 / 664, 1, 5000);
      camera.position.set(0, 500, 500); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      const facts = makeFacts({ THREE, list: [{ id: 'a', x: 0, z: 0, year: 1900 }], surfaceAt: () => 0, camera, renderer, quiet: () => quiet });
      const marks = facts.group.children.find(o => o.isPoints);
      for (ratio of [0.6, 1, 2]) {
        facts.step();
        assert.equal(marks.geometry.drawRange.count, 1);
        assert.equal(marks.material.size, width);
      }
    }
  } finally { delete globalThis.document; }
});
