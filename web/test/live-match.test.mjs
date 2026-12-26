// ZET's feed names its trips by numbers a new timetable no longer has, so a live tram is matched to the timetable by its
// line, its place and its way (web/trams.js matchLive). Tested on the day's own trams, moved off their time and named wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseTrams, makeNet, matchLive, tramsDataPath } from '../trams.js';

const at = f => new URL(`../${f}`, import.meta.url), dir = tramsDataPath(JSON.parse(readFileSync(at('data/current.json'), 'utf8')));
const bin = f => { const b = gunzipSync(readFileSync(at(dir + f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const net = makeNet(parseTrams(JSON.parse(readFileSync(at(`${dir}trams.json`), 'utf8'))), bin('trams_shapes.bin.gz'), bin('trams_trips.bin.gz'), bin('trams_stops.bin.gz'));
const SEC = 12 * 3600, lineOf = t => net.lineOf(t)?.short || net.lineOf(t)?.id;
// Every tram out at noon, `late` seconds behind its timetable and a few metres off its rail, as GPS has it.
const fleet = (sec, late) => net.runningAt(sec - 200).flatMap((t, i) => {
  const l = late(i), p = net.positionAt(t, sec - l);
  return p && p.d > 300 && p.d < net.lengthOf(t) - 300 ? [{ id: `v${i}`, trip: `gone-${i}`, route: lineOf(t), x: p.x + 4 * Math.sin(i), z: p.z + 4 * Math.cos(i), ts: 0, of: t, l, d: p.d }] : [];
});

test('nearly every tram of an unknown trip number finds its line and stands where the feed has it', () => {
  const v = fleet(SEC, i => 30 + (i * 37) % 90), m = matchLive(net, v, () => SEC);
  assert.ok(v.length > 60);
  assert.ok(m.size >= v.length * 0.95, `${m.size} of ${v.length}`);
  for (const [id, x] of m) {
    const was = v.find(q => q.id === id), p = net.positionAt(x.trip, SEC - x.late);
    assert.equal(lineOf(x.trip), was.route);
    if (p) assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 60, `${id} is drawn ${Math.hypot(p.x - was.x, p.z - was.z).toFixed(0)} m from its fix`);
  }
  assert.equal(new Set([...m.values()].map(x => x.trip)).size, m.size, 'no two trams share a trip');
});

test('once a tram has moved, its way is known: none is matched to a trip that runs against it', () => {
  const a = fleet(SEC, () => 45), first = matchLive(net, a, () => SEC), b = fleet(SEC + 60, () => 45);
  const second = matchLive(net, b, () => SEC + 60, first);
  let against = 0, seen = 0;
  for (const [id, x] of second) {
    const was = a.find(q => q.id === id), now = b.find(q => q.id === id);
    if (!was || Math.hypot(now.x - was.x, now.z - was.z) < 60) continue;
    seen++;
    const p = net.projectAt(x.trip, now.x, now.z);
    if ((now.x - was.x) * Math.cos(p.heading) + (now.z - was.z) * Math.sin(p.heading) < 0) against++;
  }
  assert.ok(seen > 40);
  assert.ok(against <= seen * 0.03, `${against} of ${seen}`);
});

test('a tram far from every track, or of a line that does not run, is left out rather than guessed', () => {
  assert.equal(matchLive(net, [{ id: 'a', trip: 'x', route: '6', x: 9000, z: -9000, ts: 0 }, { id: 'b', trip: 'y', route: '99', x: 0, z: 23, ts: 0 }], () => SEC).size, 0);
});
