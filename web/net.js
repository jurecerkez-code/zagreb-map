// Fetching on a phone's line: it drops in a tunnel, in a lift, between two masts. Nothing the page asks for is given up at
// the first silence: a request that breaks (before the answer or in the middle of the body), or that a busy server turns
// away, is asked again after a rest that grows, at once when the phone says it is back on line. Only an answer that no
// repeat can change (a file that is not there) comes back as it is. No DOM, no three.js (node --test: web/test/net.test.mjs).
export const RESTS = [400, 1000, 2000, 4000, 8000];           // ms between one try and the next; the last one stays
const PASSING = new Set([408, 425, 429, 500, 502, 503, 504]);

// The rest between two tries: over early when the line comes back, or when nobody wants the file any more.
function pause(ms, signal) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); globalThis.removeEventListener?.('online', done); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    globalThis.addEventListener?.('online', done);
    signal?.addEventListener('abort', done);
  });
}

// What the opening map is about to ask for, sent for at once and side by side: file by file, each layer waited for the one
// before it to come down, unpack and be drawn. The first steady() for such an address gets the answer that is on its way.
// got(url, bytes, all) says how far each is.
const sent = new Map();
export function ahead(urls, got = () => {}) {
  for (const url of urls) {
    if (sent.has(url)) continue;
    const answer = steady(url, undefined, { got: (n, all) => got(url, n, all) });
    answer.catch(() => {});                                 // whoever needs it asks again, and is told
    sent.set(url, answer);
  }
}

// As fetch(url, init), with the body already in. tries: how often, Infinity for a file the map cannot do without.
// got(bytes, all): how far this try is (all: 0 when the server does not say). missed(n, error): try number n broke.
export async function steady(url, init = undefined, { tries = 6, rests = RESTS, rest = pause, got = null, missed = null } = {}) {
  const signal = init?.signal, early = !init?.cache && sent.get(url);
  if (early) {
    sent.delete(url);
    try { const answer = await early; if (answer.ok) return answer; } catch { /* once more, the ordinary way */ }
  }
  for (let n = 1; ; n++) {
    try {
      const response = await fetch(url, init);
      if (!response.ok && !PASSING.has(response.status)) return response;
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const body = await bodyOf(response, got);
      return new Response(body, { status: response.status, headers: response.headers });
    } catch (error) {
      if (signal?.aborted || n >= tries) throw error;
      missed?.(n, error);
      await rest(rests[Math.min(n, rests.length) - 1], signal);
      if (signal?.aborted) throw error;
    }
  }
}

async function bodyOf(response, got) {
  if (!got || !response.body?.getReader) { const all = await response.arrayBuffer(); got?.(all.byteLength, all.byteLength); return all; }
  const size = Number(response.headers.get('content-length')) || 0, reader = response.body.getReader(), parts = [];
  let n = 0;
  got(0, size);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    n += value.byteLength;
    got(n, size);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.byteLength; }
  return all.buffer;
}
