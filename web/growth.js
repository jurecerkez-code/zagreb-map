// What the film of the city's growth in the real look needs besides the map, fetched when it opens: from when each house
// stands, from when its ground is town (growth.bin.gz, pipeline/s36_growth.py), and the land that lay there before
// (fields.avif, pipeline/s37_fields.py). The records date one house in seventy. The film lets the others come with their
// neighbours; that is a guess, it is told on the screen, and no card, count or filter of the map knows of it.
import { paceTime, LAND } from './fall.js';

export const CLOCK = 250, OWN = 254;           // the file's steps from the film's start to its end; a house that has a year of its own
export const GROWS = 2;                        // added to the share of a house that grows instead of falling
export const COMES_W = 512;                    // texels a row of the texture
const MAPS = 3;                                // town, main roads, as today: the first three bytes of a texel

export function parseGrowth(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0) !== 0x47525731) throw new Error('growth: not GRW1');
  const n = v.getUint32(4, true), side = v.getUint32(8, true), cell = v.getFloat32(12, true), cells = side * side;
  if (side !== LAND.side || cell !== LAND.cell || bytes.length !== 16 + n + MAPS * cells) throw new Error('growth: not this map');
  const houses = bytes.subarray(16, 16 + n), land = new Uint8Array(4 * cells);
  for (let k = 0; k < MAPS; k++) {
    const from = bytes.subarray(16 + n + k * cells, 16 + n + (k + 1) * cells);
    for (let j = 0, o = 0; j < side; j++) for (let i = 0, a = 0; i < side; i++, o++) { a = (a + from[o]) & 255; land[4 * o + k] = a; }
  }
  return { n, houses, land };
}

const dice = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
// The film's share at which each house comes: a dated one touches the ground then, some time in its year; one that grows
// (GROWS more) begins to. yearOf(gid): the records' year, asked only for those that have one.
export function comes(houses, yearOf) {
  const out = new Float32Array(COMES_W * Math.ceil(houses.length / COMES_W)).fill(9);
  for (let i = 0; i < houses.length; i++) {
    const own = houses[i] === OWN ? yearOf(i) : 0;
    out[i] = own > 0 ? paceTime(own + 0.96 * dice(i)) : GROWS + Math.max(0, houses[i] + 2 * dice(i) - 1) / CLOCK;
  }
  return out;
}
export const comesAt = share => (share >= GROWS ? share - GROWS : share);

// How many houses stand at a share of the film.
export function standsBy(all, n = all.length) {
  const at = Float32Array.from(all.subarray(0, n), comesAt).sort();
  return t => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (at[m] <= t) a = m + 1; else b = m; } return a; };
}

// The two pictures of the land, one over the other in the file, as the layers of one texture. small: at half their size.
export async function landTexture(THREE, blob, { small = false, anisotropy = 1 } = {}) {
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none' }), w = small ? bmp.width >> 1 : bmp.width, h = small ? bmp.height >> 1 : bmp.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, h).data.buffer), w, h / 2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}
