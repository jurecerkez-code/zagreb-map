// node's gunzipSync for the map's own files: unpacked and, where pipeline/dense.py packed them closer, as they were.
import { readFileSync } from 'node:fs';
import { gunzipSync as gunzip } from 'node:zlib';
import { undense } from '../dense.js';

export function gunzipSync(file) {
  const b = gunzip(file);
  return Buffer.from(undense(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
}

// One tile of a pack, as web/worker.js gets it: a pack is only unpacked, for each of its tiles is dense by itself.
const packs = new Map();
export function tileBytes(dir, t) {
  const url = new URL(t.pack, dir).href;
  if (!packs.has(url)) packs.set(url, gunzip(readFileSync(new URL(url))));
  const p = packs.get(url), at = p.byteOffset + t.offset;
  return undense(p.buffer.slice(at, at + t.length));
}
