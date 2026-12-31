// web/net.js: a file is asked for until it is here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { steady, RESTS } from '../net.js';

// A server that answers from a list; what is left at the end stays the answer.
function served(t, ...answers) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async url => {
    asked.push(url);
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    return typeof answer === 'number' ? new Response('no', { status: answer }) : answer();
  });
  return asked;
}
const rested = [], rest = async ms => { rested.push(ms); };
const dropped = () => new TypeError('Load failed');
const file = (...parts) => () => new Response(new ReadableStream({ start(c) {
  for (const p of parts) { if (p instanceof Error) { c.error(p); return; } c.enqueue(new TextEncoder().encode(p)); }
  c.close();
} }), { headers: { 'content-length': '9' } });

test('a line that drops is asked again, with longer and longer rests', async t => {
  rested.length = 0;
  const asked = served(t, dropped(), dropped(), 503, file('the city!')), missed = [];
  const answer = await steady('a.bin', undefined, { rest, missed: n => missed.push(n) });
  assert.equal(await answer.text(), 'the city!');
  assert.equal(asked.length, 4);
  assert.deepEqual(rested, RESTS.slice(0, 3));
  assert.deepEqual(missed, [1, 2, 3]);
});

test('a body that breaks off half way is fetched whole, and the count starts again', async t => {
  served(t, file('the ', dropped()), file('the ', 'city!'));
  const seen = [];
  const answer = await steady('a.bin', undefined, { rest, got: (n, all) => seen.push([n, all]) });
  assert.equal(await answer.text(), 'the city!');
  assert.deepEqual(seen.slice(-3), [[0, 9], [4, 9], [9, 9]]);
});

test('a dropped connection resumes with a Range against a real server', async () => {
  const asks = [];
  const server = http.createServer((req, res) => {
    const range = req.headers.range;
    asks.push(range || null);
    if (!range) {
          res.writeHead(200, { 'content-length': '9' });
          res.write('the ');
          setTimeout(() => res.destroy(), 200);   // four bytes read, then the socket dies
          return;
        }
    res.writeHead(206, { 'content-range': 'bytes 4-8/9' });
    res.end('city!');
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  try {
    const answer = await steady(`http://127.0.0.1:${server.address().port}/a.bin`);
    assert.equal(await answer.text(), 'the city!');
    assert.equal(asks.length, 2);
    assert.deepEqual(asks, [null, 'bytes=4-']);
  } finally {
    server.close();
  }
});

test('a file that is not there is not asked for twice, and a dead line is given up in the end', async t => {
  const asked = served(t, 404);
  assert.equal((await steady('no.bin', undefined, { rest })).status, 404);
  assert.equal(asked.length, 1);
  t.mock.restoreAll();
  const again = served(t, dropped());
  await assert.rejects(steady('a.bin', undefined, { rest, tries: 3 }), /Load failed/);
  assert.equal(again.length, 3);
});

test('a download nobody wants any more stops', async t => {
  const asked = served(t, dropped()), stop = new AbortController();
  await assert.rejects(steady('a.bin', { signal: stop.signal }, { tries: Infinity, rest: async () => stop.abort() }));
  assert.equal(asked.length, 1);
});

test('a rest ends when the phone is back on line', async t => {
  const target = new EventTarget();
  t.mock.method(globalThis, 'fetch', globalThis.fetch);
  globalThis.addEventListener = target.addEventListener.bind(target);
  globalThis.removeEventListener = target.removeEventListener.bind(target);
  try {
    served(t, dropped(), file('the city!'));
    const answer = steady('a.bin', undefined, { rests: [60000] });
    setTimeout(() => target.dispatchEvent(new Event('online')), 5);
    assert.equal(await (await answer).text(), 'the city!');
  } finally { delete globalThis.addEventListener; delete globalThis.removeEventListener; }
});

test('what is sent for ahead comes once, and a broken answer is asked for again', async t => {
  const { ahead, steady } = await import('../net.js'), asked = [], far = [];
  let broken = true;
  t.mock.method(globalThis, 'fetch', async url => { asked.push(url); return url === 'b' && broken ? new Response('', { status: 404 }) : new Response(`body of ${url}`); });
  ahead(['a', 'b'], (url, n) => far.push([url, n]));
  ahead(['a']);
  assert.equal(await (await steady('a')).text(), 'body of a');
  broken = false;
  assert.equal(await (await steady('b')).text(), 'body of b');
  assert.deepEqual(asked, ['a', 'b', 'b']);
  assert.equal(await (await steady('a')).text(), 'body of a', 'the next time it is fetched as ever');
  assert.deepEqual(asked, ['a', 'b', 'b', 'a']);
  assert.ok(far.some(([url, n]) => url === 'a' && n === 9));
  });

  test('a completed download is cached, so the next visit does not fetch it again', async t => {
    const store = new Map();
    globalThis.caches = {
      match: async url => store.get(url) || null,
      open: async () => ({ put: async (url, resp) => { store.set(url, resp.clone()); } }),
    };
    try {
      let calls = 0;
      t.mock.method(globalThis, 'fetch', async url => { calls++; return new Response(`body of ${url}`); });
      const first = await steady('a.bin');
      assert.equal(await first.text(), 'body of a.bin');
      assert.equal(calls, 1);
      const second = await steady('a.bin');
      assert.equal(await second.text(), 'body of a.bin');
      assert.equal(calls, 1);   // served from the cache, no second fetch
    } finally {
      delete globalThis.caches;
    }
  });
