// Dense legacy RGBA and v2 HDR18 ground-grid readers. Photos are real samples; a zero-alpha pixel stays unsampled.
import { decodeHDR18 } from './compact-data.js';
import { gunzip } from './gz.js';

const size = value => Number.isSafeInteger(value) && value > 0 && value <= 65535;

export function decodeHDRGrid(doc, bytes) {
  if (doc?.version !== 2 || doc.format !== 'zagreb-ground2' || !size(doc.w) || !size(doc.h)
      || doc.count !== doc.w * doc.h || !Number.isFinite(doc.cell) || doc.cell <= 0
      || !Number.isFinite(doc.x0) || !Number.isFinite(doc.z0)) {
    throw new RangeError('HDR grid format, count or dimensions');
  }
  if (bytes.byteLength !== doc.count * 18) throw new RangeError('HDR grid length');
  const palette = new Set(Array.isArray(doc.palette) ? doc.palette.map(p => p.index) : []);
  if (!palette.has(1)) throw new RangeError('HDR grid has no measured orthophoto palette entry');
  const rows = decodeHDR18(bytes), rgba = new Uint8Array(doc.count * 4), slope = new Float64Array(doc.count);
  const xyz = new Float64Array(doc.count * 3);
  rows.forEach((r, i) => {
    if (r.ortho !== 1) throw new RangeError('HDR grid palette index');
    const row = Math.floor(i / doc.w), col = i % doc.w;
    // Census is regular and global, including both tile seams. Coordinates never come from a floating x/cell cast.
    if (r.x !== Math.round((doc.x0 + col * doc.cell) * 10) / 10
        || r.z !== Math.round((doc.z0 + row * doc.cell) * 10) / 10) {
      throw new RangeError('HDR grid coordinate/order differs from its metadata');
    }
    xyz.set([r.x, r.y, r.z], i * 3);
    rgba.set([r.r, r.g, r.b, 255], i * 4);
    slope[i] = r.slope;
  });
  return { w: doc.w, h: doc.h, rgba, xyz, slope, palette: doc.palette };
}

const fetched = async (base, name, fetchImpl) => {
  const response = await fetchImpl(`${base}${name}`);
  if (!response.ok) throw new Error(`orthophoto ${response.status}: ${name}`);
  const raw = await response.arrayBuffer();
  return name.endsWith('.gz') ? gunzip(raw) : raw;
};
export const loadRoofs = async (base, config = null, fetchImpl = globalThis.fetch) =>
  decodeRGBAHeader(await fetched(base, `roof_rgb.bin${config?.orthoGz === true ? '.gz' : ''}`, fetchImpl));

// A picture's pixels as they are in the file: no colour management, no alpha to multiply by.
async function pixels(bytes) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width: w, height: h } = bitmap, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { w, h, rgba: new Uint8Array(g.getImageData(0, 0, w, h).data.buffer) };
}

// roofs: who has the roofs' colours, where they are not all asked for at once.
export async function loadOrthoData(base, config = null, fetchImpl = globalThis.fetch, roofs = null) {
  const bytes = name => fetched(base, name, fetchImpl);
  // The version config makes gzip opt-in, so an old city never probes a nonexistent new file.
  const photoName = name => `${name}.bin${config?.orthoGz === true ? '.gz' : ''}`;
  const roofPromise = roofs ? roofs() : loadRoofs(base, config, fetchImpl);
  let ground;
  if (config?.groundWebp === true) ground = await pixels(await bytes('ground_rgb.webp'));
  else if (config?.ground2 === 'ground2.json') {
    const response = await fetchImpl(`${base}ground2.json`);
    if (!response.ok) throw new Error(`orthophoto ground index ${response.status}`);
    const doc = await response.json();
    if (doc.file !== 'ground0.bin') throw new Error('ground2: bad sibling file');
    ground = decodeHDRGrid(doc, await bytes('ground0.bin'));
  } else {
    ground = decodeRGBAHeader(await bytes(photoName('ground_rgb')));
  }
  return { roof: await roofPromise, ground };
}

export function decodeRGBAHeader(bytes) {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 8) throw new RangeError('RGBA header length');
  const v = new DataView(bytes);
  const w = v.getUint32(0, true), h = v.getUint32(4, true);
  if (!size(w) || !size(h) || bytes.byteLength !== 8 + w * h * 4) throw new RangeError('RGBA dimensions/length');
  return { w, h, rgba: new Uint8Array(bytes.slice(8)) };
}
