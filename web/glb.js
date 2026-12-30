// A reader for the map's own models (blender/tmk2200.py writes them): one gzipped GLB, whole-number positions, one
// primitive per material. It answers typed arrays and nothing else, so it needs neither three.js nor its GLTFLoader
// (60 KB for the parts of glTF these files do not use). web/tram-model.js turns the arrays into geometry.
import { steady } from './net.js';
import { gunzip } from './gz.js';

const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// { meshes: Map name -> { scale, parts: [{ material, index, fittings, attributes: { POSITION: { array, size } } }] }, images: [Blob] }
export function parseGlb(buffer) {
  const v = new DataView(buffer);
  if (v.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLength = v.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const bin = 28 + jsonLength;
  const read = i => {
    const a = json.accessors[i], view = json.bufferViews[a.bufferView], T = TYPE[a.componentType], size = SIZE[a.type];
    // step: the numbers from one corner's to the next one's; more than size where the file fills up to four bytes.
    const at = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = (view.byteStride ?? 0) / T.BYTES_PER_ELEMENT || size;
    return { array: new T(buffer.slice(at, at + a.count * step * T.BYTES_PER_ELEMENT)), size, step, normalized: !!a.normalized };
  };
  const meshes = new Map();
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    meshes.set(node.name.split('.')[0], {
      scale: node.scale?.[0] ?? 1,
      parts: json.meshes[node.mesh].primitives.map(p => ({
        material: (json.materials?.[p.material]?.name ?? '').split('.')[0],
        index: read(p.indices).array,
        fittings: p.extras?.fittings ?? 0,        // how many of them, the last ones, are small things inside
        attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, read(i)])),
      })),
    });
  }
  const images = (json.images ?? []).map(im => {
    const view = json.bufferViews[im.bufferView], at = bin + (view.byteOffset ?? 0);
    return new Blob([buffer.slice(at, at + view.byteLength)], { type: im.mimeType });
  });
  return { meshes, images };
}

export async function loadGlb(url) {
  const res = await steady(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return parseGlb(await gunzip(await res.arrayBuffer()));
}
