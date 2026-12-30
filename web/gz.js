// Fetching the pipeline's *.bin.gz files. They are served as plain files (no Content-Encoding), so the page
// unpacks them itself: with DecompressionStream where the browser has it, otherwise with the vendored fflate
// (Safari before 16.4). A file the server or browser already unpacked passes through unchanged.

import { steady } from './net.js';
import { undense } from './dense.js';

export const decoder = () => (typeof DecompressionStream === 'function' ? 'native' : 'fflate');

// Unpacked, and as it was before pipeline/dense.py put its numbers in columns.
export const gunzip = async buf => undense(await inflated(buf));

// Only unpacked: a pack is many tiles, each dense by itself, and the workers undo each (web/worker.js).
export async function inflated(buf) {
  const u8 = new Uint8Array(buf);
  if (u8.length < 2 || u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  if (decoder() === 'native') {
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }
  const { gunzipSync } = await import('./vendor/fflate.js');
  const out = gunzipSync(u8);
  return out.byteOffset === 0 && out.byteLength === out.buffer.byteLength ? out.buffer : out.slice().buffer;
}

// A line that drops is asked again (web/net.js); an HTTP error is not, nor a download stopped by `signal` (an AbortSignal:
// it stops the request and the body's read alike). progress, when given, is called on the answer and on each chunk of the
// body as it arrives (web/terrain.js withTimeout's sign of life).
export async function fetchGz(url, tries = 6, signal = undefined, progress = undefined) {
  const r = await steady(url, signal && { signal }, { tries, got: progress && (() => progress()) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return gunzip(await r.arrayBuffer());
}
