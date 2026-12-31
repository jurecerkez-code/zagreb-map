// The trams drawn on the map (web/trams.js says where each one is): the mapped rails, and every TMK 2200 that is out now.
// While ZET's live feed is fresh the trams are the feed's own, each at its place and carried on from stop to stop
// between two answers; when the feed is down or old they are the timetable's, and every reader of the list is told
// which (`live`). A visitor is never shown a timetable as if it were the street.
//
// The vehicle is the Blender model (web/tram-model.js): a 3 KB shell for the whole fleet, and the full one with its
// cabin (360 KB, fetched when the first one comes near) for the few round the eye. Both are instanced, so a day's
// fleet is some thirty draw calls near one and four from the air. Between the two, a tram too far off to look into is the
// full model without its seats, straps, bogies and cab, on the same buffers: a third of the triangles. The one tram the
// visitor rides is a closer model still, its inside made for the eye that sits in it, fetched as the ride begins.
//
// Under the pointer, hitAt walks the drawn trams' own boxes (the pick pass leaves the trams out, as it leaves the boats
// out: it reads a building id from a pixel) and reports how far along the ray the tram lies, so app.js can ask the pick
// pass whether a building stands in front of it. The tooltip itself is web/boat-tip.js, mounted a second time.
import { steady } from './net.js';
import { parseTrams, makeNet, tramNow, tramInfo, tramHtml, matchLive, LIVE, spaceOut, spacing, glideAll, easeLate } from './trams.js';
import { gunzip } from './gz.js';
import { poseTram, hitTram, makeTramSet, makeCarSun, loadTram } from './tram-model.js';
import { makePanels, makeDesk } from './tram-panels.js';
import { MOVER_LAYER } from './real.js';
import { localRtAllowed } from './startup-load.js';

const LIVE_MS = 15000;      // ZET refreshes its feed about once a minute; a quarter of that keeps the map current
const NEAR_M = 260;         // metres from the eye inside which a tram is the full model
const NEAR_CAP = 9;         // and how many can be
const LOOK_M = 110;         // and inside which its seats can be told: past it the model goes without them
const LIFT = 0.02;          // metres of the rail's head over the ground

// small: a phone, which takes the smaller sheet of printed things and the smaller map of the sun in the car.
export async function makeTrams({ THREE, renderer, base, scene, camera, surfaceAt, uniforms, on = true, small = false, models = 'models/', compiled = async () => {} }) {
  const meta = await (await steady(`${base}trams.json`)).json();
  const trams = parseTrams(meta);
  const [shapeBuf, tripBuf, stopBuf, railBuf] = await Promise.all(['trams_shapes.bin.gz', 'trams_trips.bin.gz',
    'trams_stops.bin.gz', 'trams_rails.bin.gz'].map(f => steady(`${base}${f}`).then(r => r.arrayBuffer()).then(gunzip)));
  const net = makeNet(trams, shapeBuf, tripBuf, stopBuf);
  // The second of the day in Zagreb; with it the timetable turns to the date's own, past midnight too.
  let today = '';
  const tramClock = () => {
    const now = tramNow();
    if (now.day !== today) net.setDay(today = now.day);
    return now.sec;
  };

  const group = new THREE.Group();
  group.name = 'trams';

  // ---- the rails: the mapped railway=tram ways, at the ground's height, one draw call
  const railPts = new Float32Array(railBuf);
  const segs = [];
  for (const way of trams.rails.index) {
    for (let k = 0; k < way.count - 1; k++) segs.push(way.offset + k, way.offset + k + 1);
  }
  const railPos = new Float32Array(segs.length * 3);
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.BufferAttribute(railPos, 3));
  const railMat = new THREE.LineBasicMaterial({ color: 0x4b5157, transparent: true, opacity: 0.85 });
  const rails = new THREE.LineSegments(railGeo, railMat);
  rails.frustumCulled = false;
  group.add(rails);
  // The rails follow the ground: the hills slider and a terrain that arrives after the trams move it, so it is
  // lifted again on the same slow beat as the trams' own heights.
  function liftRails() {
    for (let i = 0; i < segs.length; i++) {
      const p = segs[i];
      railPos[i * 3] = railPts[p * 2];
      railPos[i * 3 + 1] = surfaceAt(railPts[p * 2], railPts[p * 2 + 1]) + 0.07;
      railPos[i * 3 + 2] = railPts[p * 2 + 1];
    }
    railGeo.getAttribute('position').needsUpdate = true;
  }
  liftRails();

  // ---- the vehicles
  const cap = Math.max(net.peakRunning(), 320);
  const far = makeTramSet({ THREE, uniforms, model: await loadTram(THREE, models, '-far'), cap, name: 'tram', detailed: false });
  far.group.traverse(o => o.layers.enable(MOVER_LAYER));     // the shells cast the shadows of the whole fleet
  group.add(far.group);
  let near = null, mid = null, asked = null;
  // The full model, once: when a tram first comes near the eye, or at once for a ride.
  const loadNear = () => (asked ??= loadTram(THREE, models).then(async model => {
    const set = makeTramSet({ THREE, uniforms, model, cap: NEAR_CAP, name: 'tram-near', detailed: true });
    await compiled(set.group);
    near = set;
    mid = makeTramSet({ THREE, uniforms, cap: NEAR_CAP, name: 'tram-mid', detailed: false, like: set });
    group.add(near.group, mid.group);
    return near;
  }));
  // The ridden tram's own model. Until it is here the ride is in the plain one, and stays there if it never comes.
  let inner = null, askedIn = null, carSun = null;
  let panels = null;
  const loadInside = () => (askedIn ??= Promise.all([loadNear(), loadTram(THREE, models, '-in')]).then(async ([plain, model]) => {
    panels ??= { ...makePanels({ THREE, scale: small ? 1 : 2 }), desk: makeDesk({ THREE }) };
    const set = makeTramSet({ THREE, uniforms, model, cap: 1, name: 'tram-in', detailed: true, panels });
    carSun = makeCarSun({ THREE, renderer, near: plain, shared: set.shared, size: small ? 1024 : 2048, every: small ? 3 : 2 });
    await Promise.all([compiled(set.group), set.lit]);
    group.add(set.group);
    inner = set;
    return inner;
  }).catch(e => { askedIn = null; throw e; }));

  const ground = (x, z) => surfaceAt(x, z) + LIFT;
  // A point of trip t's track, straight on past both of its ends: a tram at the terminus is as long as any other.
  const trackOf = t => {
    const s = net.shapeOf(t), total = net.lengthOf(t);
    return d => {
      const p = net.pointAt(s, d);
      const past = d < 0 ? d : d > total ? d - total : 0;
      return past ? { x: p.x + Math.cos(p.heading) * past, z: p.z + Math.sin(p.heading) * past, heading: p.heading } : p;
    };
  };

  // ---- the live feed: ZET's own positions, already in engine metres (scripts/serve.py projects them)
  // ZET's feed sends no CORS header, so a browser cannot read it directly and the dev server parses it at /rt. A
  // static host has no such endpoint, so a scheduled workflow publishes the same JSON to the `live` branch, and
  // raw.githubusercontent serves that with CORS. Local first, snapshot second.
  const RT_SNAPSHOT = 'https://raw.githubusercontent.com/jurecerkez-code/zagreb-map/refs/heads/live/rt.json';
  let matched = new Map();      // vehicle id -> what matchLive made of it
  let liveAt = 0;
  async function fetchRt() {
    const bust = Math.floor(Date.now() / 60000);
    const sources = localRtAllowed(location.hostname) ? [new URL('rt', location.href).href, `${RT_SNAPSHOT}?t=${bust}`] : [`${RT_SNAPSHOT}?t=${bust}`];
    for (const url of sources) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && Array.isArray(json.vehicles) && json.vehicles.length) return json;
      } catch { /* the next source may still answer */ }
    }
    return null;
  }
  // A live tram between two answers: the trip it was matched to, run `late` seconds after its timetable. The lateness is
  // what a new answer moves, gently (web/trams.js easeLate), so the tram catches up or holds back on its
  // own track and stands where trams stand; it never jumps and never backs up.
  const lateOf = new Map();    // trip -> { now, target }
  let easedAt = 0;
  async function poll() {
    const feed = await fetchRt().catch(() => null);
    if (!feed) return;                                 // the timetable, or the last good answer until it is old
    liveAt = Number(feed.ts) || 0;
    if (Date.now() / 1000 - liveAt > LIVE.staleS) { matched = new Map(); lateOf.clear(); return; }
    const now = Date.now() / 1000, sec = tramClock();
    const seen = new Set(), trams_ = (feed.vehicles || []).filter(v => v.kind === 'tram' && !seen.has(v.id) && seen.add(v.id)
      && now - (v.ts || liveAt) < LIVE.staleS);
    matched = matchLive(net, trams_, v => sec - (now - (v.ts || liveAt)), matched);
    const kept = new Set();
    for (const m of matched.values()) {
      kept.add(m.trip);
      const l = lateOf.get(m.trip);
      if (!l || Math.abs(l.now - m.late) > 420) lateOf.set(m.trip, { now: m.late, target: m.late });
      else l.target = m.late;
    }
    for (const t of lateOf.keys()) if (!kept.has(t)) lateOf.delete(t);
  }
  const fresh = () => matched.size > 0 && Date.now() / 1000 - liveAt <= LIVE.staleS;

  let show = on;
  group.visible = show;
  let ticks = 0, drawn = [], riding = null, eyeAt = { section: 1, x: 0 };
  const apart = spacing(), moving = new Map();    // who waits behind whom; where each tram really is, and how fast
  const rows = new Map();      // trip -> its row of the display's texture

  let riddenLate = 0;
  const hold = (t, sec) => { const p = net.positionAt(t, sec - riddenLate); return p && { ...p, live: false, late: riddenLate }; };
  // Where trip t is now: { d, x, z, heading, live, late }, or null when it is not out.
  function placeOf(t, sec) {
    const l = fresh() ? lateOf.get(t) : null;
    if (t === riding) { if (l) riddenLate = l.now; else return hold(t, sec); }
    const p = net.positionAt(t, sec - (l ? l.now : 0));
    return p && { ...p, live: !!l, late: l ? l.now : 0 };
  }

  // show: whether the trams belong on the map this frame.
  function step(visible) {
    show = visible;
    group.visible = show;
    if (!show) return;
    const t0 = performance.now(), dt = easedAt ? Math.min(1, (t0 - easedAt) / 1000) : 0;
    easedAt = t0;
    for (const l of lateOf.values()) l.now = easeLate(l.now, l.target, dt);
    const sec = tramClock();
    const out = fresh() ? [...lateOf.keys()] : net.runningAt(sec);
    // The feed may lose sight of the tram the visitor sits in: it runs on by its last lateness, it does not dissolve.
    if (riding !== null && !out.includes(riding)) out.push(riding);
    drawn = [];
    for (const trip of out) {
      if (drawn.length >= cap) break;
      const p = placeOf(trip, sec);
      if (!p) continue;
      drawn.push({ k: `tram:${trip}`, trip, live: p.live, late: p.late, x: p.x, y: 0, z: p.z, heading: p.heading, d: p.d });
    }
    spaceOut(drawn, (trip, d) => net.pointAt(net.shapeOf(trip), d), apart, dt || 0);
    // Then each goes there as heavy as it is (web/trams.js glideAll).
    glideAll(drawn, (trip, d) => net.pointAt(net.shapeOf(trip), d), apart, moving, dt, e => statusOf(e, sec)?.leaves ?? null);
    for (const e of drawn) {
      e.y = surfaceAt(e.x, e.z);
      e.next = net.nextStopAt(e.trip, e.d);
      e.eye = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z);
    }
    // The full model for the nearest few, the shell for the rest.
    const close = drawn.filter(e => e.eye < NEAR_M || e.trip === riding).sort((a, b) => (b.trip === riding) - (a.trip === riding) || a.eye - b.eye).slice(0, NEAR_CAP);
    if (close.length) loadNear().catch(() => {});
    const full = new Set(near ? close.map(e => e.trip) : []);
    for (const t of rows.keys()) if (!full.has(t)) rows.delete(t);
    let n = 0, m = 0, q = 0, own = 0;
    for (const e of drawn) {
      e.pose = poseTram(trackOf(e.trip), ground, e.d);
      far.put(n++, e.pose);
      if (!full.has(e.trip)) continue;
      if (!rows.has(e.trip)) {
        const used = new Set(rows.values());
        let r = 0;
        while (used.has(r)) r++;
        rows.set(e.trip, r);
        const line = net.lineOf(e.trip);
        near.writeSign(r, line?.short || line?.id || '', (net.headsignOf(e.trip) || '').toLocaleUpperCase('hr'));
      }
      const as = { row: rows.get(e.trip), ridden: e.trip === riding, speed: e.speed, notch: e.notch, door: e.door };
      if (as.ridden && inner) { dressInside(e); inner.put(own++, e.pose, { ...as, row: 0 }); }
      else if (as.ridden || e.eye < LOOK_M) near.put(m++, e.pose, as);
      else mid.put(q++, e.pose, as);
    }
    // The shells of the trams drawn in full stay in the buffers' tail: the shadow pass wants them, the eye does not.
    far.end(n);
    near?.end(m);
    mid?.end(q);
    inner?.end(own);
    far.hide(new Set(drawn.map((e, i) => (full.has(e.trip) ? i : -1)).filter(i => i >= 0)));
    rails.visible = !(uniforms.uCarOn?.value > 0.5);          // the real street has its own, of steel (web/carpet.js)
    // heights follow the ground slowly: the hills slider and a terrain that lands after the trams
    if (++ticks % 120 === 1 && rails.visible) liftRails();
  }

  // What the ridden tram says inside: its sign, the line's map with the stops of this very run, the stop that comes next,
  // and the sun where it stands.
  function dressInside(e) {
    const line = net.lineOf(e.trip), number = line?.short || line?.id || '', to = net.headsignOf(e.trip) || '';
    inner.writeSign(0, number, to.toLocaleUpperCase('hr'));
    const s = statusOf(e), sec = tramClock();
    panels.desk.show({ speed: (e.speed || 0) * 3.6, stop: s?.stop || to, doors: e.door > 0.05, line: `${number} ${to}`, clock: `${Math.floor(sec / 3600) % 24}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}` });
    inner.say((s?.stop || to).toLocaleUpperCase('hr'));
    panels.line({ number, colour: /^#?f{3,6}$/i.test(line?.colour || 'fff') ? '#1450b4' : line.colour, stops: net.stopsOf(e.trip) });
    carSun.step({ pose: e.pose, ...eyeAt, sun: uniforms.uSun.value, night: uniforms.uNight.value > 0.5, door: e.door });
  }

  // ---- under the pointer
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), F = new THREE.Vector3();
  // The tram under (px, py) on a screen w by h: {trip, live, next, depth}, depth as the camera's own (view space -z,
  // where its far plane cuts) so app.js can draw the far plane in to it and ask the pick pass what stands in front.
  function hitAt(px, py, w, h) {
    if (!group.visible || !drawn.length) return null;
    ray.setFromCamera(ndc.set(px / w * 2 - 1, 1 - py / h * 2), camera);
    const o = ray.ray.origin.toArray(), v = ray.ray.direction.toArray();
    let best = null, at = Infinity;
    for (const e of drawn) {
      // the ray must pass within the tram's own ball before its five boxes are asked
      const cx = e.x - o[0], cy = e.y + 1.7 - o[1], cz = e.z - o[2], t = cx * v[0] + cy * v[1] + cz * v[2];
      if (t < -17 || cx * cx + cy * cy + cz * cz - t * t > 17.5 * 17.5) continue;
      const d = hitTram(e.pose.sections, o, v);
      if (d < at) { at = d; best = e; }
    }
    return best ? { ...best, depth: at * ray.ray.direction.dot(camera.getWorldDirection(F)) } : null;
  }

  // Where a drawn tram is on its timetable, its own lateness counted in: at a stop until `leaves` seconds from now, or
  // `arrives` seconds short of the next one. `at` is that stop's place along the track.
  function statusOf(e, sec = tramClock()) {
    const run = net.runAt(e.trip, e.d), own = net.clockOf(e.trip, sec - e.late), stop = net.nextStopAt(e.trip, e.d);
    if (!run || !stop) return null;
    const standing = Math.abs(stop.d - e.d) < 1 && run.dep > own && Math.abs(run.d0 - e.d) < 1;
    return { stop: stop.name || '', at: stop.d, standing, leaves: standing ? run.dep - own : null, arrives: standing ? 0 : Math.max(0, run.arr - own, (e.held || 0) / 8) };
  }
  // The trams a visitor could step into now (web/boarding.js sorts them).
  function boarding(sec = tramClock()) {
    const list = [];
    for (const e of drawn) {
      const s = e.next && statusOf(e, sec);
      if (!s) continue;
      const line = net.lineOf(e.trip);
      list.push({ trip: e.trip, live: e.live, x: e.x, z: e.z, line: line?.short || line?.id || '', colour: line?.colour,
        to: net.headsignOf(e.trip), ...s, left: net.lengthOf(e.trip) - e.d });
    }
    return list;
  }
  // When the first tram goes out, "4:05", for the hours when none is.
  function wakes(sec = tramClock()) {
    let best = Infinity;
    for (let t = 0; t < net.nTrips; t++) if (net.runs(t, sec)) { const s = net.startOf(t) + sec - net.clockOf(t, sec); if (s > sec && s < best) best = s; }
    return best === Infinity ? null : `${Math.floor(best / 3600) % 24}:${String(Math.floor(best / 60) % 60).padStart(2, '0')}`;
  }

  await compiled(group);
  scene.add(group);
  poll();
  setInterval(poll, LIVE_MS);
  // Scratch for inView(): one frustum projection per ask, never an allocation in the frame loop.
  const inViewFrustum = new THREE.Frustum();
  const inViewProj = new THREE.Matrix4();
  const inViewPoint = new THREE.Vector3();
  const inViewSphere = new THREE.Sphere();
  return {
    group, net,
    // The track that is newer than the map's streets (line 8 to Kamenarka), as points: the street is laid with it too.
    newRails: trams.rails.index.filter(w => w.zet).map(w => railPts.slice(w.offset * 2, (w.offset + w.count) * 2)),
    step, hitAt, boarding, statusOf, wakes, placeOf, trackOf, loadNear,
    // The tram the visitor sits in: it is always the full model, and its panes know which side they are seen from.
    ride(trip) { riding = trip ?? null; if (riding === null) { carSun?.off(); return null; } return loadInside(); },
    // Where in it the visitor is: the section, and metres forward of its middle.
    eyeIn(section, x) { eyeAt = { section, x }; },
    setNight() {},                                     // the model takes the map's own light (web/real.js)
    get on() { return show; },
    get near() { return near; }, get inner() { return inner; }, get panels() { return panels; },
    // Issue #23: the render loop asks this before it grants trams their 20 fps idle tier — one drawn tram inside the
    // camera's frustum keeps the cadence, an empty frustum drops the frame rate to zero.
    inView(cam) {
      if (!show) return false;
      inViewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      inViewFrustum.setFromProjectionMatrix(inViewProj);
      return drawn.some(d => inViewFrustum.intersectsSphere(inViewSphere.set(inViewPoint.set(d.x, d.y, d.z), 16)));
    },
    get list() { return drawn; },                      // what is on the screen now (scripts/trams_check.mjs)
    get drawn() { const live = drawn.filter(e => e.live).length; return { schedule: drawn.length - live, live, total: drawn.length }; },
    get liveAt() { return liveAt; },
    get live() { return fresh(); },
    // Seconds a followed trip runs behind its timetable: the ride's arrival minute adds them.
    liveDelay: t => lateOf.get(t)?.now ?? null,
    get vehicles() { return matched.size; },
    // the tooltip: web/boat-tip.js mounts a second time on this
    html: (hit, T, esc) => (hit && hit.trip !== undefined ? tramHtml(tramInfo(net, hit, T), esc) : ''),
  };
}
