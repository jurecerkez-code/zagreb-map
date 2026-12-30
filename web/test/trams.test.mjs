// web/trams.js: the timetable read into shapes, trips and stop calls; where a trip is at a second of the day (on its
// shape, between the stops the timetable puts it between); which stop comes next; where a live vehicle's point falls
// along its shape; how many trams run at once; and what the tooltip says, in both languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrams, makeNet, matchLive, tramClock, tramNow, kindOfDay, dayBefore, tramInfo, tramHtml, ZONE, RIDE_PROFILE, runProfile, dwellFor, glide, glideAll, spacing, DOOR, HEAVY, easeLate } from '../trams.js';
import { makeT } from '../i18n.js';

const I18N = Object.fromEntries(['en', 'hr'].map(l => [l, JSON.parse(readFileSync(new URL(`../i18n/${l}.json`, import.meta.url), 'utf8'))]));
const EN = makeT(I18N, 'en'), HR = makeT(I18N, 'hr');

// Two shapes in local metres: 200 m east along z=0, and 100 m south along x=0. Two trips, the first with three stop
// calls (0 m at 0 s, 100 m at 200 s, 200 m at 400 s), the second with two (0 m at 0 s, 80 m at 200 s).
const shapes = [0, 0, 100, 0, 200, 0, 0, 0, 0, 100];
const trips = [0, 0, 600, 0, 0, 1, 100, 300, 0, 1];
const stops = [
  0, 0, 0, 0, 0, 0, 200, 220, 10000, 1, 0, 400, 420, 20000, 2,
  1, 100, 100, 0, 0, 1, 200, 210, 8000, 1,
];
const JSON_T = {
  day: '2026-11-03', lines: [{ id: '17', short: '17', long: 'Prečko-Borongaj', colour: '#1c3f94', text: '#ffffff' }],
  shapes: [{ shape: 's0', offset: 0, count: 3, length_m: 200 }, { shape: 's1', offset: 3, count: 2, length_m: 100 }],
  rails: { ways: 0, points: 0, index: [] }, trip_ids: ['t-a', 't-b'], headsigns: ['Prečko', 'Borongaj'],
  stop_names: ['First', 'Second', 'Third'], vehicle: { model: 'TMK 2200', length_m: 32, width_m: 2.3, height_m: 3.4 },
  columns: { trip: ['shape', 'start_s', 'end_s', 'line', 'headsign'], stops: ['trip', 'arrive_s', 'depart_s', 'dist_cm', 'name'] },
};
const f32 = a => new Float32Array(a).buffer, i32 = a => new Int32Array(a).buffer;
const net = makeNet(parseTrams(JSON_T), f32(shapes), i32(trips), i32(stops));

test('a feed without its blocks is refused, not drawn empty', () => {
  assert.throws(() => parseTrams(null), /not a tram feed/);
  assert.throws(() => parseTrams({ lines: [] }), /not a tram feed/);
  assert.equal(parseTrams(JSON_T).vehicle.length, 32);
  assert.equal(parseTrams(JSON_T).tripIds.length, 2);
});

test('a trip stands at its first stop before it leaves, and between two stops the timetable sets the distance', () => {
  // Issue #26: the hop runs by the ride's own profile (acc 1.0, brake 1.2, arrival unchanged) — a tram just gone
  // has covered only metres. The first call stands its clamped minimum (a 0 s stand reads as 8 before the run).
  const run = net.runAt(0, 1);
  assert.equal(run.arr, 200, 'the seconds of the stand come off the ride: it arrives when the timetable says');
  const prof = runProfile(run.arr - run.dep, 100);
  assert.equal(run.dep - run.d0, run.dep, 'run starts after the dwell window');
  const go = net.positionAt(0, 10);
  assert.ok(Math.abs(go.x - prof.at(10 - run.dep)) < 0.01, `just gone by the profile, got x=${go.x}`);
  const mid = net.positionAt(0, 100);
  assert.ok(Math.abs(mid.x - prof.at(100 - run.dep)) < 0.01, `midway by the profile, got x=${mid.x}`);
  assert.equal(mid.z, 0);
  assert.ok(Math.abs(mid.heading) < 1e-6, 'east along the shape');
  // its invariants, tested without the map: never faster than the cap, exact arrival, never backwards
  assert.ok(prof.v <= RIDE_PROFILE.cruise + 1e-9, 'cruise capped at 70 km/h');
  assert.ok(Math.abs(prof.at(200 - run.dep) - 100) < 1e-6, 'arrives on time, on the metre');
  let last = -1;
  for (let s = 0; s <= 200; s += 7) { const d = prof.at(s); assert.ok(d >= last - 1e-9, `monotone at ${s}`); last = d; }
});

test('a tram stands still while it is at a stop, and the trip is over at its end', () => {
  assert.equal(net.positionAt(0, 210).x, 100, 'dwell at the second stop');
  const run = net.runAt(0, 101);
  assert.ok(run.inRun, 'past the stop its own call window ends');
  const prof2 = runProfile(run.arr - run.dep, run.d1 - run.d0);
  const hop = net.positionAt(0, 300);
  assert.ok(Math.abs(hop.x - (100 + prof2.at(300 - run.dep))) < 0.01, `part way by the profile, got ${hop.x}`);
  assert.equal(net.positionAt(0, 500).x, 200, 'arrived at the last stop');
  assert.equal(net.positionAt(0, 601), null, 'after its end it is not on the street');
  assert.equal(net.positionAt(0, -1), null, 'nor before its start');
});

test('a tram never leaps: twenty stops without a stand in the timetable, and it still rides into its last one', () => {
  const n = 20, calls = [], L = 400;
  for (let i = 0; i <= n; i++) calls.push(0, i * 60, i * 60, i * L * 100, 0);
  calls[5 * 7 + 1] = calls[5 * 7 + 2] = 6 * 60 + 5;                  // and one ride of 400 m in five seconds
  const long = makeNet(parseTrams({ ...JSON_T, trip_ids: ['t'], shapes: [{ shape: 's', offset: 0, count: 2, length_m: n * L }] }),
    f32([0, 0, n * L, 0]), i32([0, 0, n * 60 + 60, 0, 0]), i32(calls));
  let was = 0;
  for (let t = 0; t <= n * 60; t++) {
    const { d } = long.positionAt(0, t);
    assert.ok(d >= was - 1e-6 && d - was < 50 / 3.6 + 0.01, `${(d - was).toFixed(1)} m in the second to ${t}`);
    was = d;
  }
  assert.ok(Math.abs(was - n * L) < 0.01, `at its last stop on time, not at ${was}`);
  assert.ok(Math.abs(long.positionAt(0, 600).d - 10 * L) < 0.01, 'and at the tenth');
});

test('the ride itself: dwell is clamped into 8–20 s, the delay is seconds of the segment\'s slope, short trips triangulate', () => {
  assert.equal(dwellFor(5), 8, 'a shorter timetable stand: 8 at least');
  assert.equal(dwellFor(12), 12, 'a stand the timetable has');
  assert.equal(dwellFor(45), 20, 'a long one: 20 at most');
  // a two-second hop (no cruise section): its profile is a triangle with no cruise and still lands
  const tiny = runProfile(4, 6);
  assert.equal(tiny.tc, 0);
  assert.ok(Math.abs(tiny.at(4) - 6) < 1e-6, 'arrives even without a cruise span');
  let speedPeak = 0;
  for (let s = 0.1; s < 4; s += 0.2) speedPeak = Math.max(speedPeak, tiny.speed(s));
  assert.ok(speedPeak <= RIDE_PROFILE.cruise, 'a triangle never breaks the cap either');
});

test('the point is clamped to the shape when a stop lies past its drawn end', () => {
  const p = net.pointAt(0, 9999);
  assert.equal(p.x, 200);
  assert.equal(p.z, 0);
});

test('the next stop is the first one at or after the distance along the shape', () => {
  assert.equal(net.nextStopAt(0, 0).name, 'First');
  assert.equal(net.nextStopAt(0, 10).name, 'Second');
  assert.equal(net.nextStopAt(0, 100).name, 'Second', 'at the stop itself');
  assert.equal(net.nextStopAt(0, 101).name, 'Third');
  assert.equal(net.nextStopAt(0, 5000).name, 'Third', 'past the last: it is the last');
});

test('a live point becomes a distance along the trip\'s own shape', () => {
  const p = net.projectAt(0, 120, 7);           // 20 m off the line at x=120
  assert.ok(Math.abs(p.d - 120) < 0.01, `distance along, got ${p.d}`);
  assert.ok(Math.abs(p.off - 7) < 0.01, `distance off, got ${p.off}`);
  assert.ok(Math.abs(p.heading) < 1e-6, 'the shape runs east');
});

test('the trips running, and the most that ever run at once', () => {
  assert.deepEqual(net.runningAt(50), [0], 'only the first trip has started');
  assert.deepEqual(net.runningAt(250), [0, 1]);
  assert.deepEqual(net.runningAt(650), [], 'both are over');
  assert.equal(net.peakRunning(), 2);
});

test('a live vehicle\'s trip id finds its trip in the schedule', () => {
  assert.equal(net.tripByExternalId.get('t-b'), 1);
  assert.equal(net.tripByExternalId.get('nope'), undefined);
});

test('the clock is Zagreb\'s, whatever the machine\'s zone says', () => {
  // 2026-11-03 12:34:56 UTC is 13:34:56 in Zagreb, still on summer time (CET+1 until the last Sunday of October... it
  // has ended by then): 13:34:56 on 3 November is CET, UTC+1.
  const t = tramClock(new Date('2026-11-03T12:34:56Z'), ZONE);
  assert.equal(Math.round(t), 13 * 3600 + 34 * 60 + 56);
  const summer = tramClock(new Date('2026-07-01T10:00:00Z'), ZONE);
  assert.equal(Math.round(summer), 12 * 3600, 'CEST, UTC+2');
});

test('the tooltip says the line, the heading, the next stop and where the place came from', () => {
  const info = tramInfo(net, { trip: 0, live: true, next: { name: 'Second' } }, EN);
  assert.equal(info.title, 'Line 17');
  assert.equal(info.route, 'Prečko-Borongaj');
  assert.equal(info.heading, 'Heading for Prečko');
  assert.equal(info.next, 'Next stop: Second');
  assert.equal(info.note, "Live position, ZET's feed");
  const hr = tramInfo(net, { trip: 0, live: false, next: { name: 'Second' } }, HR);
  assert.equal(hr.title, 'Linija 17');
  assert.equal(hr.heading, 'Na putu prema Prečko');
  assert.equal(hr.next, 'Sljedeća stanica: Second');
  assert.equal(hr.note, 'Položaj po voznom redu, nije vozilo uživo');
  assert.ok(!hr.note.includes('{'), 'no placeholder left behind');
});

test('the tooltip\'s HTML is escaped and leaves out the lines with nothing to say', () => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const bare = tramInfo(net, { trip: 0, live: false, next: null }, EN);
  const html = tramHtml(bare, esc);
  assert.ok(html.includes('tram-title'));
  assert.ok(!html.includes('tram-next'), 'no next stop, no line');
  assert.equal(tramHtml({ ...bare, route: '<b>x</b>' }, esc).includes('&lt;b&gt;'), true);
});

test('after midnight the night trams run: the timetable writes them 24:30, the clock says 0:30', () => {
  const night = makeNet(parseTrams(JSON_T), f32(shapes), i32([0, 86000, 87000, 0, 0, 1, 90000, 90200, 0, 1]),
    i32([0, 86000, 86000, 0, 0, 0, 87000, 87000, 20000, 2, 1, 90000, 90000, 0, 0, 1, 90200, 90200, 8000, 1]));
  assert.deepEqual(night.runningAt(86200), [0], 'ten to midnight and a bit');
  assert.deepEqual(night.runningAt(300), [0], 'the same tram, five past midnight');
  assert.deepEqual(night.runningAt(3700), [1], '25:01:40 is 1:01:40');
  assert.deepEqual(night.runningAt(43300), [], 'noon knows no night tram');
  assert.ok(night.positionAt(0, 300).d > night.positionAt(0, 86200).d, 'it keeps going');
  assert.equal(night.clockOf(0, night.clockOf(0, 300)), 86700, 'put in again it stays itself');
  const [m] = matchLive(night, [{ id: 'v', trip: 'x', route: '17', x: 40, z: 0, ts: 0 }], () => 300).values();
  assert.equal(m.trip, 0, 'the feed finds it too');
  assert.ok(Math.abs(m.late) < 900, `late by ${m.late} s, not by a day`);
});

// One pattern of three calls on shape 0, driven by three trips: a weekday's at 100 s, a Sunday's at 200 s, and one that
// leaves at 23:58:20 on both and arrives after midnight.
const PACKED = { ...JSON_T, trip_ids: ['1501_15_1', '1501_15_2', '1501_15_3'], calendar: { '2026-12-25': 1, '2026-12-27': 1, '2026-12-28': 0,
  '2026-12-29': 0, '2027-01-03': 1, '2027-01-04': 0 }, columns: { trips: ['shape', 'start_s', 'end_s', 'line', 'headsign', 'pattern', 'days'] } };
const packed = () => makeNet(parseTrams(PACKED), f32(shapes), i32([0, 100, 700, 0, 0, 0, 1, 0, 200, 800, 0, 0, 0, 2, 0, 86300, 86900, 0, 0, 0, 1]),
  i32([0, 0, 0, 0, 0, 0, 200, 220, 10000, 1, 0, 600, 600, 20000, 2]));

test('each date has its own trips, and a tram past midnight still belongs to the day it left on', () => {
  const n = packed();
  assert.deepEqual(n.runningAt(300), [0, 1, 2], 'no date yet: every trip of the file');
  n.setDay('2026-12-28');
  assert.deepEqual(n.runningAt(300), [0], 'a Monday; the night tram would be Sunday\'s, and Sunday has none');
  assert.deepEqual(n.runningAt(86350), [2]);
  n.setDay('2026-12-29');
  assert.deepEqual(n.runningAt(300), [0, 2], 'Monday\'s night tram is still out in Tuesday\'s first minutes');
  n.setDay('2027-01-03');
  assert.deepEqual(n.runningAt(300), [1], 'a Sunday');
  assert.equal(n.nextStopAt(1, 50).sec, 400, 'the pattern\'s seconds count from the trip\'s own start');
  assert.equal(n.peakRunning(), 1, 'the most of one kind of day, not of all together');
});

test('a date ZET has not planned is taken for what its day of the week mostly is', () => {
  const { calendar } = PACKED;
  assert.equal(kindOfDay(calendar, '2026-12-25'), 1, 'Christmas, a Friday');
  assert.equal(kindOfDay(calendar, '2027-06-07'), 0, 'a Monday after the timetable has run out');
  assert.equal(kindOfDay(calendar, '2027-06-06'), 1, 'and a Sunday');
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
  assert.equal(dayBefore('2027-03-29'), '2027-03-28', 'across the change of the clock');
});

test('the date and the second are Zagreb\'s', () => {
  assert.deepEqual(tramNow(new Date('2026-12-26T23:30:05.250Z')), { day: '2026-12-27', sec: 1805.25 });
  assert.equal(tramNow(new Date('2027-06-06T22:00:00Z')).day, '2027-06-07');
});

test('the feed\'s name of a trip is taken only for the day\'s own trip, on its line and near its time', () => {
  const n = packed(), v = trip => ({ id: 'v', trip, route: '17', x: 50, z: 0, ts: 0 });
  n.setDay('2026-12-28');
  assert.equal(n.tripOf('0_5_1501_15_1'), 0, 'the service in front of it does not matter');
  assert.equal(matchLive(n, [v('0_5_1501_15_1')], () => 250).get('v').trip, 0);
  assert.equal(matchLive(n, [v('0_5_1501_15_2')], () => 250).get('v').trip, 0, 'trip 1 is a Sunday\'s: the tram finds the Monday\'s own');
  assert.equal(matchLive(n, [v('0_5_1501_15_3')], () => 250).get('v').trip, 0, 'a tram of the late evening does not run at 0:04');
});

test('a tram moves as forty tons do: no leap in its speed, never back, and to rest at its stop', () => {
  const run = runProfile(60, 420), w = { d: 0, v: 0, due: 0 }, dt = 1 / 30;
  let was = 0;
  for (let t = 0; t < 90; t += dt) {
    const d0 = w.d;
    glide(w, t < 60 ? run.at(t) : 420, dt);
    assert.ok(w.d >= d0 && Math.abs(w.v - was) / dt <= HEAVY.hard + 0.6, `${t}: ${was} -> ${w.v}`);
    was = w.v;
  }
  assert.ok(Math.abs(w.d - 420) < 0.6 && w.v < 0.02, `${w.d} ${w.v}`);
  // Its time jumps on by twenty metres (a new fix): it catches up, it does not leap.
  for (let t = 0; t < 1; t += dt) { const d0 = w.d; glide(w, 440, dt); assert.ok(w.d - d0 < 0.1); }
  for (let t = 0; t < 30; t += dt) glide(w, 440, dt);
  assert.ok(Math.abs(w.d - 440) < 0.05);
  // What is out of all proportion (the page slept) is set right at once.
  glide(w, 4000, dt); assert.equal(w.d, 4000);
});

test('a tram behind another stops short of it, and does not creep after it metre by metre', () => {
  const w = { d: 0, v: 12, due: 0 }, dt = 1 / 30;
  for (let t = 0; t < 20; t += dt) glide(w, Math.min(60, 12 * t), dt, 60.5);
  assert.ok(w.d <= 60.5 && w.v < 0.05, `${w.d} ${w.v}`);
  const at = w.d;
  glide(w, at + 2, dt, at + 2.5); assert.equal(w.d, at);
  for (let t = 0; t < 8; t += dt) glide(w, at + 12, dt, at + 12.5);
  assert.ok(w.d > at + 8);
});

test('a rough fix does not hurry a tram; a real delay is made up gently', () => {
  assert.equal(easeLate(30, 37, 1), 30);
  assert.ok(Math.abs(easeLate(30, 60, 1) - 30.22) < 1e-9 && Math.abs(easeLate(60, 30, 1) - 59.78) < 1e-9);
  let l = 0; for (let i = 0; i < 600; i++) l = easeLate(l, 60, 1);
  assert.ok(l > 50 && l <= 60);
});

test('no tram moves with a door open: they open once it stands, and are shut before it goes', () => {
  // It comes to its stop at 100 m, stands 20 s by its timetable, and goes on.
  const place = (_, d) => ({ x: d, z: 0, heading: 0 }), state = spacing(), moving = new Map(), dt = 0.05;
  const due = t => (t < 14 ? 100 * Math.sin(Math.PI / 2 * t / 14) : t < 34 ? 100 : 100 + 0.55 * (t - 34) ** 2), leaves = t => (t >= 14 && t < 34 ? 34 - t : null);
  let opened = 0, gone = null;
  for (let t = 0; t < 44; t += dt) {
    const e = { trip: 1, x: due(t), z: 0, heading: 0, d: due(t) };
    glideAll([e], place, state, moving, dt, () => leaves(t));
    if (e.door > 0) assert.ok(e.speed < 0.02, `${e.speed.toFixed(2)} m/s with the doors ${e.door.toFixed(2)} open at ${t.toFixed(1)} s`);
    if (e.door === 1) opened += dt;
    if (t > 34 && gone === null && e.speed > 0.1) gone = t;
  }
  assert.ok(opened > 20 - DOOR.opens - DOOR.before - 8, `open for ${opened.toFixed(1)} s`);
  assert.ok(gone !== null && gone < 35.5, 'and it is not kept');
});
