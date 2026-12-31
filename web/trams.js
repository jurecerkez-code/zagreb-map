// Zagreb's trams: the real network and the real timetable (data/<version>/trams.json and the four .bin.gz files,
// pipeline/s16_zagreb_trams.py), plus ZET's live positions from /rt (scripts/serve.py).
//
// What is real here: every line, every shape (the geometry the vehicle actually drives, both directions separate),
// every trip's start and end, every stop call with its time and its distance along the shape. A vehicle between two
// stops is placed by spreading the timetable over the distance between them, the best the data allows without a
// stop-by-stop position feed. Live vehicles (a trip id in trip_ids, so a bus is left out) are drawn where the feed
// puts them, which is their real position to the metre.
//
// Pure: no three.js, no document. web/trams-layer.js draws it, web/app.js decides when it shows and shows the
// tooltip; tested by node --test (web/test/trams.test.mjs).

// The timetable is in Zagreb's own time, whatever the visitor's clock says: a tram on the screen must be the tram on
// the street, not one shifted by a laptop's time zone.
export const ZONE = 'Europe/Zagreb';

// Zagreb's date ("2026-12-27") and the seconds since its midnight, with the fraction of the second: the schedule counts
// in seconds of the day, and what runs depends on the date.
const clocks = new Map();
export function tramNow(date = new Date(), zone = ZONE) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
  const p = Object.fromEntries(clocks.get(zone).formatToParts(date).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`,
    sec: p.hour * 3600 + p.minute * 60 + Number(p.second) + (date.getMilliseconds() || 0) / 1000 };
}
export const tramClock = (date, zone) => tramNow(date, zone).sec;

// The kind of day a date is on ZET's own calendar ({ "2026-12-27": 3, … }). A date it does not have (the timetable has
// run out) is taken for what its day of the week mostly is there.
const utc = day => new Date(`${day}T12:00:00Z`);
export const dayBefore = day => new Date(utc(day) - 86400000).toISOString().slice(0, 10);
export function kindOfDay(calendar, day) {
  if (calendar[day] !== undefined) return calendar[day];
  const wd = utc(day).getUTCDay(), count = new Map();
  for (const [d, k] of Object.entries(calendar)) if (utc(d).getUTCDay() === wd) count.set(k, (count.get(k) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// ---------- The ride's pace (issue #26) ----------
// Between two stops a tram accelerates at 1.0 m/s², cruises at most 70 km/h, and brakes at 1.2 m/s², arriving at
// exactly the second the timetable says. The dwell is the timetable's own, clamped into 8–20 s: at a stop that
// stands 5 s, 8 means the timetable may run three late rather than ten early.
export const RIDE_PROFILE = { acc: 1.0, dec: 1.2, cruise: 70 / 3.6, dwell: 20, dwellMin: 8 };

// The pieces of one stop-to-stop run: { v (cruise m/s), ta (accel s), td (brake s), tc (cruise s), at(sec) rell < L+1}.
export function runProfile(runSec, distM, P = RIDE_PROFILE) {
  const L = Math.max(0, distM), T = Math.max(1e-3, runSec);
  if (L <= 0) return { v: 0, ta: 0, td: 0, tc: T, at: () => 0, speed: () => 0 };
  // T = L/v + v/2 * (1/acc + 1/dec): solve for the cruise speed; clamp it at the line's cap and accept being late.
  const inv = 1 / P.acc + 1 / P.dec;
  const disc = T * T - 2 * L * inv;
  let v = disc > 0 ? (T - Math.sqrt(disc)) / inv : 2 * L / Math.max(T, 1e-6);
  v = Math.min(P.cruise, Math.max(0.001, v));
  let ta = v / P.acc, td = v / P.dec, tc = T - ta - td;
  if (tc < 0) {   // a run too short for full speed: triangle, not trapezoid
    const total = ta + td;
    ta = T * (ta / total); td = T - ta; tc = 0;
    v = P.acc * ta;
  }
  const at = s => {
    if (s <= 0) return 0;
    if (s < ta) return 0.5 * P.acc * s * s;
    const s2 = Math.min(s, ta + tc);
    if (s < ta + tc) return 0.5 * P.acc * ta * ta + v * (s2 - ta);
    const b = Math.min(s - ta - tc, td);
    return L - 0.5 * P.dec * Math.max(0, td - b) ** 2;
  };
  const speed = s => (s <= 0 ? 0 : s < ta ? P.acc * s : s < ta + tc ? v : Math.max(0, v - P.dec * (s - ta - tc)));
  return { v, ta, td, tc, at, speed };
}

// The fewest seconds a tram needs for L metres from stand to stand in a town.
const BRISK = 50 / 3.6;
export function quickest(L, P = RIDE_PROFILE) {
  const inv = 1 / P.acc + 1 / P.dec, ramps = BRISK * BRISK / 2 * inv;       // metres to reach it and to brake from it
  return L <= 0 ? 0 : L < ramps ? Math.sqrt(2 * L * inv) : L / BRISK + BRISK / 2 * inv;
}

// The dwell the profile gives a stay, never below 8 s and never above 20.
export const dwellFor = ttStay => Math.max(RIDE_PROFILE.dwellMin, Math.min(RIDE_PROFILE.dwell, ttStay));


// ZET timetable releases move independently of the immutable city assets.
export const tramsDataPath = ({ version, trams_version }) => `data/${trams_version || version}/`;

export function parseTrams(json) {
  const ok = json && Array.isArray(json.lines) && Array.isArray(json.shapes) && Array.isArray(json.trip_ids)
    && Array.isArray(json.headsigns) && Array.isArray(json.stop_names);
  if (!ok) throw new Error('trams.json: not a tram feed');
  const vehicle = json.vehicle || {};
  return {
    lines: json.lines,
    shapes: json.shapes,
    rails: json.rails || { ways: 0, points: 0, index: [] },
    tripIds: json.trip_ids,
    calendar: json.calendar || null,
    byPattern: !!json.columns?.trips?.includes('pattern'),
    headsigns: json.headsigns,
    stopNames: json.stop_names,
    vehicle: { model: vehicle.model || '', length: Number(vehicle.length_m) || 0,
      width: Number(vehicle.width_m) || 0, height: Number(vehicle.height_m) || 0 },
  };
}

// The packed file has each pattern of stops once, in seconds from a trip's start, and seven ints a trip: the last two are
// its pattern and the kinds of day it runs on (a bit each). Written out: five ints a trip, its own stop calls, its days.
function unpack(packed, calls) {
  const n = packed.length / 7, trips = new Int32Array(n * 5), days = new Int32Array(n), from = [];
  for (let c = 0; c < calls.length; c += 5) from[calls[c]] ??= c;
  from.push(calls.length);
  let size = 0;
  for (let t = 0; t < n; t++) { const p = packed[t * 7 + 5]; size += from[p + 1] - from[p]; }
  const stops = new Int32Array(size);
  for (let t = 0, at = 0; t < n; t++) {
    for (let k = 0; k < 5; k++) trips[t * 5 + k] = packed[t * 7 + k];
    days[t] = packed[t * 7 + 6];
    const p = packed[t * 7 + 5], start = trips[t * 5 + 1];
    for (let c = from[p]; c < from[p + 1]; c += 5, at += 5) {
      stops[at] = t;
      stops[at + 1] = calls[c + 1] + start;
      stops[at + 2] = calls[c + 2] + start;
      stops[at + 3] = calls[c + 3];
      stops[at + 4] = calls[c + 4];
    }
  }
  return { trips, stops, days };
}

// The schedule over the three binaries: shape points (x, z), trips and stop calls (five ints each, once unpacked).
export function makeNet(trams, shapeBuf, tripBuf, stopBuf) {
  const pts = new Float32Array(shapeBuf);
  const { trips, stops, days } = trams.byPattern ? unpack(new Int32Array(tripBuf), new Int32Array(stopBuf))
    : { trips: new Int32Array(tripBuf), stops: new Int32Array(stopBuf), days: null };
  const nTrips = trips.length / 5;
  const nShapes = trams.shapes.length;

  // Cumulative distance along every shape, in one flat array indexed by the shape point: a trip's place is a
  // distance, and this is the only way from it to a point.
  const cum = new Float32Array(pts.length / 2);
  const shapeLength = new Float64Array(nShapes);
  for (let s = 0; s < nShapes; s++) {
    const { offset, count } = trams.shapes[s];
    let d = 0;
    for (let k = 1; k < count; k++) {
      const a = offset + k - 1, b = offset + k;
      d += Math.hypot(pts[b * 2] - pts[a * 2], pts[b * 2 + 1] - pts[a * 2 + 1]);
      cum[b] = d;
    }
    shapeLength[s] = d;
  }

  // Stop calls are contiguous and in order per trip (the pipeline writes them so): one start and count per trip.
  const stopStart = new Int32Array(nTrips + 1);
  for (let c = 0; c < stops.length; c += 5) {
    const t = stops[c];
    if (t >= 0 && t < nTrips) stopStart[t + 1]++;
  }
  for (let t = 0; t < nTrips; t++) stopStart[t + 1] += stopStart[t];

  // The feed's "0_4_1501_15_10007" is trip "1501_15_10007" on service 0_4; the file has the trip's own part.
  const tripByExternalId = new Map();
  trams.tripIds.forEach((id, i) => tripByExternalId.set(id, i));
  const tripOf = id => tripByExternalId.get(id) ?? tripByExternalId.get(String(id).replace(/^\d+_\d+_/, ''));

  const shapeOf = t => trips[t * 5];
  const startOf = t => trips[t * 5 + 1];
  const endOf = t => trips[t * 5 + 2];
  const lineOf = t => trams.lines[trips[t * 5 + 3]] || null;
  const headsignOf = t => trams.headsigns[trips[t * 5 + 4]] || '';

  // The timetable counts the hours of a service day, so a night tram leaves at 24:30 or 25:10. Before noon such a trip's
  // clock is the day's plus twenty-four hours: at ten past midnight it reads 24:10. An answer put in again stays itself.
  const clockOf = (t, sec) => (sec < 43200 && endOf(t) > 86400 ? sec + 86400 : sec);

  // Which trips the date has: until setDay is called, all of them. A trip on its second day (24:10) is the day before's.
  let today = -1, yesterday = -1;
  const bitOf = day => { const k = kindOfDay(trams.calendar, day); return k === null ? 0 : 1 << k; };
  function setDay(day) {
    if (!trams.calendar) return;
    today = bitOf(day);
    yesterday = bitOf(dayBefore(day));
  }
  const runs = (t, sec) => !days || (days[t] & (clockOf(t, sec) >= 86400 ? yesterday : today)) !== 0;

  // The point, and the direction of travel, `d` metres along shape s. The direction is the segment's, so a tram
  // always points the way its shape runs; on the last point it keeps the last segment's. `along` is the distance the
  // point was clamped to, which the trip's own answer already knows.
  function pointAt(s, d, along) {
    const { offset, count } = trams.shapes[s];
    let lo = 0, hi = Math.max(0, count - 1);
    const total = shapeLength[s];
    const want = Math.max(0, Math.min(total, d));
    while (lo < hi) {                       // the last point whose cumulative distance is at or before `want`
      const mid = (lo + hi + 1) >> 1;
      if (cum[offset + mid] <= want) lo = mid; else hi = mid - 1;
    }
    const k = Math.max(0, Math.min(count - 2, lo));
    const a = offset + k, b = a + 1;
    const seg = cum[b] - cum[a];
    const f = seg > 1e-6 ? Math.max(0, Math.min(1, (want - cum[a]) / seg)) : 0;
    const x = pts[a * 2] + (pts[b * 2] - pts[a * 2]) * f;
    const z = pts[a * 2 + 1] + (pts[b * 2 + 1] - pts[a * 2 + 1]) * f;
    return { x, z, heading: Math.atan2(pts[b * 2 + 1] - pts[a * 2 + 1], pts[b * 2] - pts[a * 2]), d: along ?? want };
  }

  // Where trip t is at second `sec` of the day: null before its start and after its end (a trip that has not left
  // the depot, or has arrived). Issue #26: between two stops the distance follows the ride's speed profile
  // (accelerate at 1.0 m/s², cruise at most 70 km/h, brake at 1.2 m/s², arrival unchanged), and the dwell is the
  // timetable's own clamped into 8–20 s. Where the timetable says the tram stands at a stop, it stands.
  // Every stop stands between 8 and 20 seconds (dwellFor), and the timetable gives most of them none. Those seconds come
  // off the ride to the next stop, so a tram is there when the timetable says; only a ride that would then be faster than
  // a tram goes through a town (BRISK) arrives late, and the rides after it win that back.
  const runsOf = t => {
    if (!runsOf._cache) runsOf._cache = new Map();
    let runs = runsOf._cache.get(t);
    if (runs) return runs;
    runs = [];
    const n = stopStart[t + 1] - stopStart[t];
    if (!n) { runsOf._cache.set(t, runs); return runs; }
    const c0 = stopStart[t] * 5, last = c0 + (n - 1) * 5;
    const calls = [];
    for (let c = c0; c <= last; c += 5) {
      const d = stops[c + 3] / 100, was = calls[calls.length - 1];
      const arr = was ? Math.max(stops[c + 1], was.dep + quickest(d - was.d)) : stops[c + 1];
      calls.push({ arr, dep: arr + dwellFor(stops[c + 2] - stops[c + 1]), d });
    }
    for (let i = 0; i + 1 < calls.length; i++) {
      const dep = calls[i].dep, arr = calls[i + 1].arr;
      runs.push({ dep, arr, d0: calls[i].d, d1: calls[i + 1].d, prof: runProfile(arr - dep, calls[i + 1].d - calls[i].d) });
    }
    runsOf._cache.set(t, runs);
    return runs;
  };
  // Where trip t is at second `sec` of the day on the ADJUSTED calls (the dwell rule lands here too): null outside
  // its [start,end] window.
  function positionAt(t, sec) {
    sec = clockOf(t, sec);
    const s = startOf(t), e = endOf(t);
    if (sec < s || sec > e) return null;
    const n = stopStart[t + 1] - stopStart[t];
    if (!n) return null;
    const c0 = stopStart[t] * 5;
    const first = c0, last = c0 + (n - 1) * 5;
    const runs = runsOf(t);
    let d;
    if (sec <= stops[first + 1]) d = stops[first + 3] / 100;
    else {
      const run = runs.find(r => sec < r.arr);
      if (!run) d = stops[last + 3] / 100;
      else if (sec < run.dep) {
        // Inside this call's stand: the adjusted dwell is its length minus the run's start, of the call before it.
        d = run.d0;
      } else {
        d = run.d0 + run.prof.at(sec - run.dep);
      }
    }
    return pointAt(shapeOf(t), d, d);
  }
  // The call window standing around `d` (for the delay model and the HUD): the tram stands between the previous
  // run's adjusted arrive and its adjusted depart; call windows are how a standing tram reads on the map.
  function standAt(t, sec) {
    sec = clockOf(t, sec);
    const n = stopStart[t + 1] - stopStart[t];
    if (!n) return null;
    const runs = runsOf(t);
    return runs.find(r => sec >= r.arr && sec < r.dep) || null;
  }
  // The same gates in public: the trip's run profile around distance `d` within its own calls, for the delay
  // model and the ride's HUD (issue #26): { inRun, dep, arr, d0, d1, prof } or null inside a stop's stay.
  function runAt(t, d) {
    const n = stopStart[t + 1] - stopStart[t];
    if (!n) return null;
    const c0 = stopStart[t] * 5, last = c0 + (n - 1) * 5;
    for (const r of runsOf(t, n, c0, last)) if (d < r.d1 - 1e-9) return { ...r, inRun: true };
    return null;
  }

  // The second of the day at which trip t is `d` metres along its shape by its own profile: positionAt the other way
  // round. In a stop's stand, where one place holds for many seconds, it is the middle of the stand.
  function secondAt(t, d) {
    const runs = runsOf(t);
    if (!runs.length) return startOf(t);
    if (d <= runs[0].d0 + 0.5) return runs[0].dep - 4;
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      if (d < r.d1 - 0.5) {
        let a = 0, b = r.arr - r.dep;
        for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (r.prof.at(m) < d - r.d0) a = m; else b = m; }
        return r.dep + (a + b) / 2;
      }
      if (d <= r.d1 + 0.5) return i + 1 < runs.length ? (r.arr + runs[i + 1].dep) / 2 : r.arr;
    }
    return runs[runs.length - 1].arr;
  }

  // The nearest point of the trip's own shape to (x, z), with the direction there: a live vehicle reports a point,
  // not a distance along the shape, and this is how its place becomes one.
  function projectAt(t, x, z) {
    const s = shapeOf(t), { offset, count } = trams.shapes[s];
    let best = 0, bestD = Infinity, bestX = 0, bestZ = 0, bestH = 0;
    for (let k = 0; k < count - 1; k++) {
      const a = offset + k, b = a + 1;
      const ax = pts[a * 2], az = pts[a * 2 + 1], bx = pts[b * 2], bz = pts[b * 2 + 1];
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      const f = len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      const px = ax + dx * f, pz = az + dz * f, dd = (x - px) ** 2 + (z - pz) ** 2;
      if (dd < bestD) {
        bestD = dd; best = cum[a] + Math.sqrt(len2) * f; bestX = px; bestZ = pz;
        bestH = Math.atan2(dz, dx);
      }
    }
    return { d: best, x: bestX, z: bestZ, heading: bestH, off: Math.sqrt(bestD) };
  }

  // The next stop call of trip t at or after distance `d` along its shape: {name, d, sec, index}. null for a trip
  // with no stop calls (never, in this feed, but a newer file could have none).
  function nextStopAt(t, d) {
    const n = stopStart[t + 1] - stopStart[t];
    const c0 = stopStart[t] * 5;
    for (let i = 0; i < n; i++) {
      const c = c0 + i * 5;
      if (stops[c + 3] / 100 >= d - 0.5) {
        return { name: trams.stopNames[stops[c + 4]] || '', d: stops[c + 3] / 100, sec: stops[c + 1], index: i };
      }
    }
    const c = c0 + (n - 1) * 5;
    return n ? { name: trams.stopNames[stops[c + 4]] || '', d: stops[c + 3] / 100, sec: stops[c + 1], index: n - 1 } : null;
  }

  // The names of trip t's stops, in the order it calls at them.
  function stopsOf(t) {
    const out = [];
    for (let i = stopStart[t]; i < stopStart[t + 1]; i++) { const name = trams.stopNames[stops[i * 5 + 4]] || ''; if (name && name !== out.at(-1)) out.push(name); }
    return out;
  }

  // Every trip running at second `sec` of the day: the schedule's own answer to how many trams are on the street.
  function runningAt(sec) {
    const out = [];
    for (let t = 0; t < nTrips; t++) { const own = clockOf(t, sec); if (own >= startOf(t) && own <= endOf(t) && runs(t, sec)) out.push(t); }
    return out;
  }

  // The most trams that can ever be running at once, from the starts and ends alone: the capacity of one
  // InstancedMesh, so a busy second never writes past it.
  function peakRunning() {
    let peak = 1;
    for (const kind of trams.calendar ? new Set(Object.values(trams.calendar)) : [null]) {
      const events = [];
      for (let t = 0; t < nTrips; t++) if (kind === null || !days || days[t] & 1 << kind) events.push([startOf(t), 1], [endOf(t), -1]);
      events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let n = 0;
      for (const [, k] of events) { n += k; peak = Math.max(peak, n); }
    }
    return peak;
  }

  return {
    trams, trips, nTrips, tripByExternalId, tripOf, setDay, runs,
    lineOf, headsignOf, pointAt, positionAt, projectAt, nextStopAt, stopsOf, runningAt, peakRunning, runAt, secondAt, clockOf,
    shapeOf, startOf, endOf, lengthOf: t => shapeLength[shapeOf(t)],
  };
}

// ---------- The live feed on the timetable ----------
// ZET's feed names a trip of the day's own service, and while this map's timetable is the one ZET drives by, that is the
// trip. ZET publishes a new one every few weeks and numbers its trips anew, so the name is taken only when the tram is on
// that trip's line, on its track and not far off its time. Otherwise a live tram is put on a trip by what can be checked:
// its line, the track it stands on, the way it moves, and then the smallest difference in time. What the trip lends it is
// the way from stop to stop; where it is, comes from the feed.
// The timetable lets two trams stand at one stop in the same minute, and a feed's fixes are only so exact; on the rails
// one of them waits behind the other. spaceOut moves the later of two trams on one track back until GAP metres lie
// between their middles, and lets it go on when the first has left. list: { trip, d, x, z, heading } each, changed in
// place (and `held`, the metres it waits behind its own time); place(trip, d) puts a tram on its track; state is kept
// between calls. No tram ever rolls back or leaps: it stands until its place is free, then catches up at CATCH m/s.
//
// That rule knows a queue on one straight track. Where two tracks join, cross or bend, the trams themselves are asked:
// ELEVEN points along each, and if any two come closer than TOUCH (two tracks lie 3 m apart) the one that runs in with its
// nose stands back until it is clear of the other.
export const GAP = 35.5, CATCH = 15, TOUCH = 2.4;
const ELEVEN = 11, HALF = 15.5;
export const bodyOf = (place, trip, d) => Array.from({ length: ELEVEN }, (_, i) => place(trip, Math.max(0, d + HALF - i * 2 * HALF / (ELEVEN - 1))));
// Where two trams come nearer than `near`: how many points behind its nose each first does, or null. Trams that pass
// head on are on tracks of their own, however near those were drawn.
export function touching(a, b, near = TOUCH) {
  let i0 = ELEVEN, j0 = ELEVEN;
  const against = (p, q, hit) => {                              // every point of p against every span of q
    for (let i = 0; i < ELEVEN; i++) for (let j = 0; j < ELEVEN - 1; j++) {
      if (Math.cos(p[i].heading - q[j].heading) < -0.3) continue;
      const x = q[j].x, z = q[j].z, ex = q[j + 1].x - x, ez = q[j + 1].z - z, px = p[i].x - x, pz = p[i].z - z;
      const t = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1)));
      if ((px - t * ex) ** 2 + (pz - t * ez) ** 2 < near * near) hit(i, j + t);
    }
  };
  against(a, b, (i, j) => { i0 = Math.min(i0, i); j0 = Math.min(j0, j); });
  against(b, a, (j, i) => { i0 = Math.min(i0, i); j0 = Math.min(j0, j); });
  return i0 < ELEVEN ? [i0, j0] : null;
}
export const spacing = () => ({ behind: new Map(), yields: new Map(), last: new Map() });
export function spaceOut(list, place, state, dt) {
  const cells = new Map(), key = (x, z) => Math.floor(x / 80) * 8192 + Math.floor(z / 80), of = new Map(list.map(e => [e.trip, e]));
  const put = (e, d) => { e.d = Math.max(0, d); const p = place(e.trip, e.d); e.x = p.x; e.z = p.z; e.heading = p.heading; };
  // Where a tram was drawn last, unless its own time jumped (a new clock, a new fix) or the page slept.
  const before = e => { const w = state.last.get(e.trip); return w && dt > 0 && dt < 1.5 && Math.abs(e.due - w.due) < 40 ? w : null; };
  for (const e of list) {
    e.due = e.d;
    const w = before(e);
    if (w && w.held > 0.05 && w.d + CATCH * dt < e.due) put(e, w.d + CATCH * dt);        // who waited goes on from where it stood
    const k = key(e.x, e.z);
    if (cells.has(k)) cells.get(k).push(e); else cells.set(k, [e]);
  }
  // How o lies from e: metres ahead along e's track, metres aside, and whether both go the same way.
  const seen = (e, o) => {
    const c = Math.cos(e.heading), s = Math.sin(e.heading), dx = o.x - e.x, dz = o.z - e.z, t = o.heading - e.heading;
    return { ahead: dx * c + dz * s, aside: Math.abs(dz * c - dx * s), same: Math.cos(t) > 0.76 };
  };
  for (const [a, b] of state.behind) {
    const e = of.get(a), o = of.get(b), q = e && o && seen(e, o);
    if (!q || !q.same || q.aside > 5 || Math.abs(q.ahead) > GAP * 2) state.behind.delete(a);
  }
  for (const [a, b] of state.yields) {
    const e = of.get(a), o = of.get(b);
    if (!e || !o || Math.hypot(o.x - e.x, o.z - e.z) > GAP * 1.5) state.yields.delete(a);
  }
  const bodies = new Map(), body = e => {
    const had = bodies.get(e.trip);
    if (had?.d === e.d) return had.at;
    const at = bodyOf(place, e.trip, e.d);
    bodies.set(e.trip, { d: e.d, at });
    return at;
  };
  // e runs into o's side, or into its tail in a bend: where on its track it is clear of it, or null if it need not wait.
  const clearOf = (e, o) => {
    const hit = touching(body(e), body(o));
    if (!hit) return null;
    if (state.yields.get(e.trip) !== o.trip) {
      if (hit[0] > hit[1] || (hit[0] === hit[1] && e.trip < o.trip)) return null;        // o runs into e: o will see it so
      state.yields.set(e.trip, o.trip);
    }
    const w = before(e);
    if (w && w.d < e.d && !touching(bodyOf(place, e.trip, w.d), body(o))) return w.d;
    let d = e.d;
    do d -= 1; while (d > 0 && e.d - d < 2 * GAP && touching(bodyOf(place, e.trip, d), body(o)));
    return d;
  };
  for (let turn = 0, moved = true; moved && turn < 6; turn++) {
    moved = false;
    for (const e of list) {
      const cx = Math.floor(e.x / 80), cz = Math.floor(e.z / 80);
      for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const o of cells.get(i * 8192 + j) ?? []) {
        if (o === e || state.behind.get(o.trip) === e.trip || state.yields.get(o.trip) === e.trip) continue;
        const q = seen(e, o);
        if (!q.same || q.aside > 1.7) {
          if ((o.x - e.x) ** 2 + (o.z - e.z) ** 2 > 34 * 34 || e.d <= 0) continue;
          const d = clearOf(e, o);
          if (d !== null) { put(e, d); moved = true; }
          continue;
        }
        if (q.ahead >= GAP - 0.01 || q.ahead <= -GAP) continue;
        if (state.behind.get(e.trip) !== o.trip) {
          if (q.ahead < -0.5 || (q.ahead < 0.5 && e.trip < o.trip)) continue;        // e leads: o will see it so
          state.behind.set(e.trip, o.trip);
        }
        put(e, e.d - (GAP - q.ahead));
        moved = true;
      }
    }
  }
  for (const e of list) {
    const w = before(e);
    if (w && e.d < w.d && e.d < e.due) put(e, Math.min(w.d, e.due));                      // and nobody rolls back
    e.held = Math.max(0, e.due - e.d);
  }
  state.last = new Map(list.map(e => [e.trip, { d: e.d, due: e.due, held: e.held }]));
  return list;
}

// ---------- Forty tons ----------
// The timetable, ZET's fixes and the tram ahead say where a tram should be; it gets there as forty tons of tram do. It
// pulls away at 1.1 m/s² and brakes at 1.3, harder only for what stands in its way, and never rolls back. w: { d, v, due },
// changed in place; due: metres along its track where it should be now; room: metres it may not pass (the tram ahead).
export const HEAVY = { acc: 1.1, dec: 1.3, hard: 2.8, top: 16.7, jump: 90 };
export function glide(w, due, dt, room = Infinity) {
  if (!(dt > 0)) return w;
  const pace = Math.max(0, Math.min(HEAVY.top, (due - w.due) / dt)), leap = Math.abs(due - w.d) > HEAVY.jump || dt > 1.5;
  w.due = due;
  if (leap) { w.d = Math.min(due, room); w.v = w.want = Math.min(pace, HEAVY.top); return w; }
  w.want = (w.want ?? w.v) + (pace - (w.want ?? w.v)) * Math.min(1, dt * 4);          // the pace of its time, a frame's jitter out of it
  const gap = due - w.d;
  if (w.v < 0.05 && room < Infinity && gap < 4) { w.v = w.a = 0; return w; }          // in a queue nobody creeps up metre by metre
  let v = gap > 0 ? Math.min(HEAVY.top, Math.min(w.want, pace + 0.3 * w.want) + Math.min(5, Math.sqrt(1.5 * gap))) : Math.max(0, w.want + gap * 0.8);
  const left = Math.max(0, room - w.d);
  v = Math.min(v, Math.sqrt(2 * HEAVY.dec * left));
  const must = w.v * w.v / (2 * Math.max(0.05, left)) > HEAVY.dec ? HEAVY.hard : HEAVY.dec;
  const was = w.v;
  w.v = Math.max(0, Math.max(w.v - must * dt, Math.min(w.v + HEAVY.acc * dt, v)));
  if (w.want < 0.05 && gap > 0) w.v = Math.min(w.v, Math.max(gap / dt, 0));               // and stops where it should, not past it
  w.a = (w.v - was) / dt;
  w.d = Math.min(w.d + (was + w.v) / 2 * dt, Math.max(w.d, room));
  if (gap > 0 && w.want < 0.05 && w.d > due) w.d = due;
  return w;
}

// All of them, once spaceOut has said where each should be: moved in place, with the tram's own `speed` and `notch` (how it
// pulls or brakes, -1 to 1). Who waits behind another keeps clear of where that one really is.
// leaves(e): seconds until tram e's timetable takes it away from the stop it is at, or null. Its doors (e.door, 0 shut to 1
// open) open there once it stands and shut before it goes: no tram moves with a door open.
export const DOOR = { opens: 1.2, shuts: 1.8, before: 2.6 };
export function glideAll(list, place, state, moving, dt, leaves = () => null) {
  const of = new Map(list.map(e => [e.trip, e])), due = new Map(list.map(e => [e.trip, e.d]));
  for (const e of list) {
    const w = moving.get(e.trip) ?? moving.set(e.trip, { d: e.d, v: 0, due: e.d }).get(e.trip), o = of.get(state.behind.get(e.trip)), l = o && moving.get(o.trip);
    let room = e.held > 0.05 ? e.d + 0.5 : Infinity;
    if (l) { const p = place(o.trip, due.get(o.trip)); room = e.d + Math.max(0, Math.hypot(p.x - e.x, p.z - e.z) - GAP) + 0.5 - Math.max(0, l.due - l.d); }
    else if (state.yields.has(e.trip) && e.held > 0.05) room = Math.max(w.d, e.d);
    const open = w.v < 0.02 && Math.abs(w.d - e.d) < 1 && (leaves(e) ?? 0) > DOOR.before;
    w.door = Math.max(0, Math.min(1, (w.door ?? (open ? 1 : 0)) + (open ? dt / DOOR.opens : -dt / DOOR.shuts)));
    if (w.door > 0 && dt < 1.5) room = Math.min(room, w.d);
    glide(w, e.d, dt, room);
    e.door = w.door;
    const p = place(e.trip, w.d);
    e.d = w.d; e.x = p.x; e.z = p.z; e.heading = p.heading; e.speed = w.v; e.notch = Math.max(-1, Math.min(1, (w.a ?? 0) / HEAVY.acc));
  }
  for (const t of moving.keys()) if (!of.has(t)) moving.delete(t);
  return list;
}

// How late a live tram runs, from one answer of the feed to the next: a fix is a few seconds rough, so a small difference
// is none, and a real one is made up gently. now, target: seconds; → the new `now`.
export const easeLate = (now, target, dt) => {
  const off = target - now, far = Math.abs(off);
  return far < 9 ? now : now + Math.sign(off) * Math.min(far - 8, dt * (far > 90 ? 0.5 : 0.22));
};

export const LIVE = { offTrack: 45, staleS: 600, moved: 35, maxShiftS: 5400, namedS: 2700 };

// vehicles: the feed's trams ({ id, trip, route, x, z, ts }); fixSec(v): the second of the day of its fix; was: the last
// answer's Map by vehicle id, for the way it moves and to keep a tram on its trip. Answers Map id -> { trip, d, late,
// x, z, ts, from }: late is how many seconds behind that trip's own timetable the fix is.
export function matchLive(net, vehicles, fixSec, was = new Map()) {
  const byLine = new Map();
  for (let t = 0; t < net.nTrips; t++) {
    const line = net.lineOf(t), key = line?.short || line?.id;
    if (!byLine.has(key)) byLine.set(key, []);
    byLine.get(key).push(t);
  }
  const out = new Map(), taken = new Set(), wanted = [];
  for (const v of vehicles) {
    const old = was.get(v.id), day = fixSec(v);
    let from = old?.from ?? null;                               // where it was, once it has moved enough to say which way
    if (old && Math.hypot(v.x - old.x, v.z - old.z) > LIVE.moved) from = { x: old.x, z: old.z };
    const shapes = new Map();                                    // one projection a shape: a line runs a handful of them
    const place = t => {
      const s = net.shapeOf(t);
      if (!shapes.has(s)) {
        const p = net.projectAt(t, v.x, v.z);
        let ok = p.off <= LIVE.offTrack;
        if (ok && from) ok = (v.x - from.x) * Math.cos(p.heading) + (v.z - from.z) * Math.sin(p.heading) > 0 || Math.hypot(v.x - from.x, v.z - from.z) < 1;
        shapes.set(s, ok ? p : null);
      }
      return shapes.get(s);
    };
    const named = net.tripOf(v.trip);
    const keep = [named, old?.trip].find(t => {
      if (t === undefined || taken.has(t) || !net.runs(t, day) || !place(t)) return false;
      if (t !== named || t === old?.trip) return true;
      const line = net.lineOf(t);
      return (!v.route || [line?.short, line?.id].includes(String(v.route)))
        && Math.abs(net.clockOf(t, day) - net.secondAt(t, place(t).d)) < LIVE.namedS;
    });
    if (keep !== undefined) {
      const p = place(keep);
      taken.add(keep);
      out.set(v.id, { trip: keep, d: p.d, late: net.clockOf(keep, day) - net.secondAt(keep, p.d), x: v.x, z: v.z, ts: v.ts, from });
      continue;
    }
    for (const t of byLine.get(String(v.route)) ?? []) {
      if (!net.runs(t, day)) continue;
      const sec = net.clockOf(t, day);
      if (sec < net.startOf(t) - LIVE.maxShiftS || sec > net.endOf(t) + LIVE.maxShiftS) continue;
      const p = place(t);
      if (!p) continue;
      const late = sec - net.secondAt(t, p.d);
      // Early is rarer than late, and a metre off the track says more than a second off the clock.
      wanted.push({ cost: (late < 0 ? -1.4 * late : late) + p.off * 6, v, t, p, late, from });
    }
  }
  wanted.sort((a, b) => a.cost - b.cost);
  for (const { v, t, p, late, from } of wanted) {
    if (out.has(v.id) || taken.has(t)) continue;
    taken.add(t);
    out.set(v.id, { trip: t, d: p.d, late, x: v.x, z: v.z, ts: v.ts, from });
  }
  return out;
}

// Everything the tooltip says about one tram, in T's language: which line, where it is headed, and its next stop.
// `live` says whether this is the feed's position or the timetable's, so the visitor is never told a timetable is
// a live vehicle. Names come from the file, never from here.
export function tramInfo(net, { trip, live = false, next = null }, T) {
  const line = net.lineOf(trip);
  const toward = net.headsignOf(trip);
  return {
    title: line ? T('tram.line', { ref: line.short || line.id }) : '',
    route: line && line.long ? line.long : '',
    heading: toward ? T('tram.heading', { place: toward }) : '',
    next: next && next.name ? T('tram.next', { name: next.name }) : '',
    note: live ? T('tram.live') : T('tram.schedule'),
    ride: trip !== undefined,   // a tram can be ridden (app.js startRide); a stop's sheet has no trip and no ride
  };
}

// The tooltip's HTML, each line escaped (esc), the empty ones left out, and last the button that rides the tram. The
// button's words are Croatian, as the ride's own way out is (app.js startRide), and it is a button, so the sheet's
// tapped state (styles.css .tram-tip.tapped) is what makes it take a click.
export const tramHtml = (info, esc) => [['tram-title', info.title], ['tram-route', info.route],
  ['tram-heading', info.heading], ['tram-next', info.next], ['tram-note', info.note]].filter(([, t]) => t)
  .map(([cls, t]) => `<p class="${cls}">${esc(t)}</p>`).join('')
  + (info.ride ? '<p class="tram-ride"><button type="button" class="tram-ride-btn">Vozim se</button></p>' : '');
