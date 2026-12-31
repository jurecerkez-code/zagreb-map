// Fetching on a phone's line: it drops in a tunnel, in a lift, between two masts. Nothing the page asks for is given up at
// the first silence: a request that breaks (before the answer or in the middle of the body), or that a busy server turns
// away, is asked again after a rest that grows, at once when the phone says it is back on line. Only an answer that no
// repeat can change (a file that is not there) comes back as it is. No DOM, no three.js (node --test: web/test/net.test.mjs).
export const RESTS = [400, 1000, 2000, 4000, 8000];           // ms between one try and the next; the last one stays
const PASSING = new Set([408, 425, 429, 500, 502, 503, 504]);
const STALL_MS = 30_000;                                      // no byte for this long = a dead line: abandon and resume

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

// Rejects the read once STALL_MS pass with no chunk, and cancels the reader so the abandoned attempt stops holding the
// line. A chunk in time clears the clock. A stream the caller's signal aborts rejects here like any other error.
function readOrStall(reader) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      void reader.cancel('stalled').catch(() => {});
      reject(new Error('stalled'));
    }, STALL_MS);
    reader.read().then(
      value => { clearTimeout(timer); resolve(value); },
      err => { clearTimeout(timer); reject(err); },
    );
  });
}

// The full length a 206 answers (`content-range: bytes a-b/TOTAL`), so a resumed progress bar still reaches 100%.
function rangedTotal(response) {
  const m = /(\d+)\s*$/.exec(response.headers.get('content-range') || '');
  return m ? Number(m[1]) : 0;
}

// The Cache Storage API (browsers, HTTPS only): a download that completes is stored under its URL, so the next visit
// serves it from disk instead of the line. A phone that drops mid-way gets further every visit, and a reload never
// re-fetches what it already has. The data path carries the build version (data/<version>/...), so a new build is a new
// URL and nothing stale is ever served. Away from a browser (node --test) `caches` does not exist: both helpers no-op.
const CACHE_NAME = 'zagreb-data';
// The cache key is the absolute URL, so a relative data path never depends on how the Cache API parses strings.
// `location` is absent where `caches` is absent (node --test), so the fallback is the bare URL.
const abs = url => (typeof location === 'undefined' ? url : new URL(url, location.href).href);
async function cached(url) {
  if (typeof caches === 'undefined') return null;
  try {
    const hit = await caches.match(abs(url));
    return hit?.ok ? hit : null;
  } catch { return null; }
}
function store(url, response) {
  if (typeof caches === 'undefined') return;
  try {
    const copy = response.clone();   // clone now: the caller reads the original a moment later
    caches.open(CACHE_NAME).then(cache => cache.put(abs(url), copy)).catch(() => {});
  } catch { /* a body already read, or storage unavailable */ }
}

// Read the body, appending every chunk to `parts` and advancing `st.n` the moment a chunk is in, so a download that breaks
// mid-body keeps every byte it fetched so far and the next try resumes from there (a dropped read must not lose the count).
// `got(bytes, all)` reports from the running total, which never goes back.
async function bodyOf(response, got, parts, st) {
  if (!response.body?.getReader) {
    const all = new Uint8Array(await response.arrayBuffer());
    parts.push(all);
    st.n += all.byteLength;
    return;
  }
  const reader = response.body.getReader();
  got?.(st.n, st.size);   // the answer is here and this is how far we already are: a sign of life before the first chunk
  for (;;) {
    const { done, value } = await readOrStall(reader);
    if (done) break;
    parts.push(value);
    st.n += value.byteLength;
    got?.(st.n, st.size);
  }
}

// As fetch(url, init), with the body already in, and a dropped or stalled download resumed, not started over: `parts`
// keeps every byte fetched so far, and a retry asks the server for only the rest with `Range: bytes=n-` (the site serves
// these with Accept-Ranges: bytes). The held bytes plus the tail are byte-identical to the whole file. A server that
// ignores Range (a 200 for a ranged ask) is answered by starting over; an HTTP error and a download stopped by `signal`
// are never retried. tries: how often, Infinity for a file the map cannot do without. got(bytes, all): how far the whole
// file is. missed(n, error): try number n broke.
export async function steady(url, init = undefined, { tries = 6, rests = RESTS, rest = pause, got = null, missed = null } = {}) {
  const signal = init?.signal, early = !init?.cache && sent.get(url);
  if (early) {
    sent.delete(url);
    try { const answer = await early; if (answer.ok) return answer; } catch { /* once more, the ordinary way */ }
  }
  const hit = await cached(url);
  if (hit) return hit;
  const parts = [];          // bytes fetched so far, across tries
  const st = { n: 0, size: 0 };   // n: their total length (the next try resumes from here); size: the whole file's length once known
  for (let k = 1; ; k++) {
    try {
      const headers = st.n ? { ...(init?.headers || {}), Range: `bytes=${st.n}-` } : (init?.headers || undefined);
      const response = await fetch(url, st.n ? { ...init, headers } : init);
      const overshot = st.n && response.status === 416;   // the whole file is already here
      if (!response.ok && !overshot && !PASSING.has(response.status)) return response;
      if (!response.ok && !overshot) throw new Error(`${url}: HTTP ${response.status}`);
      if (!overshot) {
        if (st.n && response.status !== 206) { parts.length = 0; st.n = 0; }   // 200 for a ranged ask: sender restarting whole
        if (!st.size) st.size = response.status === 206 ? rangedTotal(response) : (Number(response.headers.get('content-length')) || 0);
        await bodyOf(response, got, parts, st);
      }
      const all = new Uint8Array(st.n);
      let at = 0;
      for (const part of parts) { all.set(part, at); at += part.byteLength; }
      const full = new Response(all.buffer, { status: 200, headers: response.headers });
      store(url, full);
      return full;
    } catch (error) {
      if (signal?.aborted || k >= tries) throw error;
      missed?.(k, error);
      await rest(rests[Math.min(k, rests.length) - 1], signal);
      if (signal?.aborted) throw error;
    }
  }
}