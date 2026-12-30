// Who is in the streets and what they do, as numbers: cars that drive, stop and give way, people on the pavements, at the
// crossings, at the stops and through the trams' doors. Nobody publishes where people walk or cars drive, so all of it is
// a simulation on the mapped ways (OpenStreetMap), and the page says so; only the trams are the real ones. web/street.js
// draws it. No three.js, no DOM (node --test: web/test/traffic.test.mjs).
//
// Everything lives in a window round the eye. The ways in it are cut at their junctions into edges; a driver or a walker
// follows a path of three edges (behind, under, ahead) at its own distance from the middle line, and the corner between
// two of them is where the two offset lines really meet, so a right turn is short and a left one long.
//
// Three things are the law here. A car keeps off the rails: where its lane and a track share the street it moves to the
// kerb, or does not drive there at all, and it goes over a crossing only when no tram can come before it is across. People
// keep off carriageways and rails but to cross them, at a corner or a crosswalk, when the way is free. And one-way streets,
// streets shut to cars and crosswalks are the mapped ones (rules.bin.gz, pipeline/s23_traffic_rules.py).
import { MIDDLE, OBSTACLES, somewhere, aim, knot, crowdOf } from './square.js';

const ROADS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const WALKS = new Set(['footway', 'pedestrian', 'path', 'steps']);
const SPEED = { primary: 13.5, secondary: 12.5, tertiary: 11, residential: 8, unclassified: 9, living_street: 4 };
const BUSY = { primary: 3.2, secondary: 2.6, tertiary: 1.7, residential: 0.7, unclassified: 0.6, living_street: 0.4 };
const PARKED = new Set(['tertiary', 'residential', 'living_street', 'unclassified']);
const RULE = { along: 1, against: 2, shut: 4, crosswalk: 8 };
export const R = 300, CELL = 200;
export const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123; return x - Math.floor(x); };
const turnOf = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// ---------- the ways as edges between junctions ----------
// known: edges of the window before, by id, kept as they are so that whoever is on them stays on them. rules: a byte a way.
// An edge: road, there is a carriageway; car, cars may use it; oneway, +1 as drawn or -1; ring, a roundabout's.
export function streetGraph(ways, pts, cells, x, z, r, known = new Map(), rules = null) {
  const near = new Set();
  for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) {
    for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const i of cells.get(a * 4096 + b) ?? []) near.add(i);
  }
  const at = k => `${Math.round(pts[2 * k] * 4)},${Math.round(pts[2 * k + 1] * 4)}`;
  const arms = new Map(), rails = [];
  for (const i of near) {
    const w = ways[i];
    if (w.cls === 'tram') { for (let k = w.o; k < w.o + w.c - 1; k++) rails.push([pts[2 * k], pts[2 * k + 1], pts[2 * k + 2], pts[2 * k + 3]]); continue; }
    if (!ROADS.has(w.cls) && !WALKS.has(w.cls)) { near.delete(i); continue; }
    for (let k = w.o; k < w.o + w.c; k++) arms.set(at(k), (arms.get(at(k)) ?? 0) + (k === w.o || k === w.o + w.c - 1 ? 1 : 2));
  }
  const edges = new Map(), nodes = new Map();
  const node = (key, half) => { let n = nodes.get(key); if (!n) nodes.set(key, n = { key, arms: [], roads: 0, half: 0, ring: false, hold: null }); n.half = Math.max(n.half, half); return n; };
  for (const i of near) {
    const w = ways[i], bits = rules?.[i] ?? 0;
    if (w.cls === 'tram') continue;
    const road = ROADS.has(w.cls), car = road && !(bits & RULE.shut), oneway = !road ? 0 : bits & RULE.along ? 1 : bits & RULE.against ? -1 : 0;
    const ring = oneway !== 0 && rounds(w, pts);
    let from = w.o;
    for (let k = w.o + 1; k < w.o + w.c; k++) {
      if (k < w.o + w.c - 1 && arms.get(at(k)) < 3) continue;
      const id = `${i}:${from}`, start = from;
      from = k;
      let e = known.get(id);
      if (!e) {
        const n = k - start + 1, xs = new Float32Array(n), zs = new Float32Array(n), cum = new Float32Array(n);
        for (let q = 0; q < n; q++) {
          xs[q] = pts[2 * (start + q)]; zs[q] = pts[2 * (start + q) + 1];
          if (q) cum[q] = cum[q - 1] + Math.hypot(xs[q] - xs[q - 1], zs[q] - zs[q - 1]);
        }
        e = { id, seed: hash(i, start), cls: w.cls, road, car, ring, crosswalk: !!(bits & RULE.crosswalk), half: road ? w.w / 2 : Math.max(w.w, 1.8) / 2, xs, zs, cum, len: cum[n - 1], a: at(start), b: at(k), oneway, park: 0, free: null, lanes: null, open: null };
      }
      if (e.len < 0.3) continue;
      edges.set(id, e);
      for (const [key, dir] of [[e.a, 1], [e.b, -1]]) { const n = node(key, e.road ? e.half : 0); n.arms.push({ e, dir }); if (e.car) n.roads++; if (e.ring) n.ring = true; }
    }
  }
  const graph = { edges, nodes, rails, track: makeGrid(6), tarmac: makeGrid(10) };
  for (const r of rails) graph.track.add(r[0], r[1], r[2], r[3], 6, r);
  for (const e of edges.values()) if (e.road) for (let k = 0; k < e.xs.length - 1; k++) graph.tarmac.add(e.xs[k], e.zs[k], e.xs[k + 1], e.zs[k + 1], e.half, e);
  for (const e of edges.values()) if (e.car && !known.has(e.id)) lanes(e, edges, rails, !rules);
  return graph;
}
// A one-way street that turns to the left through a right angle and more on a radius of 5 to 45 m is a roundabout's.
function rounds(w, pts) {
  let turn = 0, len = 0, was = null, most = 0;
  for (let k = w.o; k < w.o + w.c - 1; k++) {
    const dx = pts[2 * k + 2] - pts[2 * k], dz = pts[2 * k + 3] - pts[2 * k + 1], h = Math.atan2(dz, dx);
    if (was !== null) { const t = turnOf(h, was); turn += t; most = Math.max(most, Math.abs(t)); }
    was = h; len += Math.hypot(dx, dz);
  }
  const radius = len / Math.max(1e-6, Math.abs(turn));
  return Math.abs(turn) > 1.7 && radius > 5 && radius < 45 && most < 0.9;
}

// Segments by the squares they pass, so that "what is here" asks a handful and not all of them.
export function makeGrid(size) {
  const cells = new Map(), key = (a, b) => (a + 32768) * 65536 + b + 32768;
  return {
    add(ax, az, bx, bz, reach, own) {
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / size)), seg = [ax, az, bx, bz, own], done = new Set(), g = Math.ceil(reach / size);
      for (let i = 0; i <= n; i++) {
        const a = Math.floor((ax + (bx - ax) * i / n) / size), b = Math.floor((az + (bz - az) * i / n) / size);
        for (let p = -g; p <= g; p++) for (let q = -g; q <= g; q++) {
          const k = key(a + p, b + q);
          if (!done.has(k)) { done.add(k); const c = cells.get(k); if (c) c.push(seg); else cells.set(k, [seg]); }
        }
      }
    },
    at: (x, z) => cells.get(key(Math.floor(x / size), Math.floor(z / size))) ?? NONE,
  };
}
const NONE = [];
// Metres from the nearest rail's middle line, Infinity when none is within some six.
export function toRail(graph, x, z) {
  let d = Infinity;
  for (const s of graph.track.at(x, z)) d = Math.min(d, near2(s, x, z));
  return d;
}
// Whether (x, z) lies on a carriageway, `room` metres inside its edge or outside it (negative); but: an edge not asked.
export function onRoad(graph, x, z, room = 0, but = null, cars = false) {
  for (const s of graph.tarmac.at(x, z)) if (s[4] !== but && (!cars || s[4].car) && near2(s, x, z) < s[4].half - room) return s[4];
  return null;
}

const mid = e => pointOn(e, 1, e.len / 2, 0, {});
// A street's sides. Parked cars take one side of the quieter streets. guess: no rules are known; two carriageways of one
// street are mapped as two ways side by side, and the other one lies on a driver's left, which says which way each runs.
export function lanes(e, edges, rails, guess = true) {
  const m = mid(e), fx = Math.cos(m.heading), fz = Math.sin(m.heading);
  if (guess && ['primary', 'secondary', 'tertiary'].includes(e.cls) && e.len > 12) {
    for (const o of edges.values()) {
      if (o === e || !o.car || o.cls !== e.cls || o.len < 12) continue;
      const p = nearestOn(o, m.x, m.z);
      if (!p || p.off < 6 || p.off > 32 || Math.abs(Math.cos(p.heading - m.heading)) < 0.97) continue;
      const side = (p.x - m.x) * -fz + (p.z - m.z) * fx;      // to the right of the way's own direction: positive
      if (Math.abs(side) > 0.9 * p.off) { e.oneway = side < 0 ? 1 : -1; break; }
    }
  }
  const nearRail = rails.some(r => { const p = near2(r, m.x, m.z); return p < e.half + 1.4; });
  if (PARKED.has(e.cls) && e.half >= 2.7 && !nearRail && !e.ring && e.len > 26) e.park = e.seed < 0.5 ? 1 : -1;
}
function near2([ax, az, bx, bz], x, z) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}
export function nearestOn(e, x, z) {
  let best = null, d = Infinity;
  for (let k = 0; k < e.xs.length - 1; k++) {
    const dx = e.xs[k + 1] - e.xs[k], dz = e.zs[k + 1] - e.zs[k], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - e.xs[k]) * dx + (z - e.zs[k]) * dz) / l2)), px = e.xs[k] + dx * t, pz = e.zs[k] + dz * t, q = Math.hypot(px - x, pz - z);
    if (q < d) { d = q; best = { x: px, z: pz, off: q, s: e.cum[k] + Math.sqrt(l2) * t, heading: Math.atan2(dz, dx) }; }
  }
  return best;
}
// The point s metres along an edge taken in direction dir (+1 as mapped), `off` metres to the right; straight on past both ends.
export function pointOn(e, dir, s, off, out) {
  const d = dir > 0 ? s : e.len - s, c = e.cum, n = c.length;
  let k = 0;
  while (k < n - 2 && c[k + 1] < d) k++;
  const l = c[k + 1] - c[k] || 1, ux = (e.xs[k + 1] - e.xs[k]) / l * dir, uz = (e.zs[k + 1] - e.zs[k]) / l * dir;
  const t = (d - c[k]) * dir;
  out.x = e.xs[k] + ux * t - uz * off;
  out.z = e.zs[k] + uz * t + ux * off;
  out.heading = Math.atan2(uz, ux);
  return out;
}
const A = {}, B = {};
// Where a mover leaves one edge and enters the next: the crossing of its two offset lines, as metres past the end of the
// first and past the start of the second.
export function corner(e, dir, off, f, fdir, foff) {
  pointOn(e, dir, e.len, 0, A); pointOn(f, fdir, 0, 0, B);
  const ax = Math.cos(A.heading), az = Math.sin(A.heading), bx = Math.cos(B.heading), bz = Math.sin(B.heading), den = ax * bz - az * bx;
  if (Math.abs(den) < 0.2) return [0, 0];
  // N + a*A + off*rA = N + b*B + foff*rB, with r = (-z, x)
  const px = -bz * foff + az * off, pz = bx * foff - ax * off;
  const a = (px * bz - pz * bx) / den, b = (px * az - pz * ax) / den;
  const lim = (v, l) => Math.max(-Math.min(14, l * 0.45), Math.min(9, v));
  return [lim(a, e.len), -lim(-b, f.len)];
}
// The lane's own distance from the middle, to the right of the direction of travel.
export function laneOff(e, dir, r = 0.5) {
  const parked = e.park ? 1.95 : 0, free = 2 * e.half - parked, shift = e.park ? -e.park * dir * parked / 2 : 0;
  if (e.oneway) return shift + (free > 7 ? (r < 0.62 ? 1 : -1) * free * 0.24 : 0);
  return shift + Math.min(free * 0.25, 2.6);
}


// ---------- a lane and the rails ----------
export const TWO = 2.4;                  // metres between the middles of two lanes side by side
export const CAR_CLEAR = 2.3;            // metres from a rail's middle line to a car's: half a tram, half a car and a hand's breadth
const PAD = 16, SHARED = 24;             // metres past an edge's ends that are looked at too; the longest way over a track that is a crossing
// The lane an edge has in direction dir, for a driver who likes the right one (r < 0.62) or the left where there are two:
// { off, rail: a byte a metre from PAD before its start, 1 where the lane is in a tram's way, shut: no lane fits beside the rails }.
export function laneOf(e, dir, r, graph) {
  const left = e.oneway && r >= 0.62 ? 1 : 0, key = (dir > 0 ? 0 : 2) + left;
  e.lanes ??= [];
  if (e.lanes[key]) return e.lanes[key];
  const base = laneOff(e, dir, left ? 0.9 : 0.1), P = {}, n = Math.ceil(e.len) + 2 * PAD + 1;
  const look = off => {
    const rail = new Uint8Array(n);
    let any = 0, run = 0, most = 0;
    for (let i = 0; i < n; i++) {
      pointOn(e, dir, i - PAD, off, P);
      rail[i] = toRail(graph, P.x, P.z) < CAR_CLEAR ? 1 : 0;
      any |= rail[i];
      if (i >= PAD - 4 && i <= n - PAD + 4) { run = rail[i] ? run + 1 : 0; most = Math.max(most, run); }
    }
    return { off, rail: any ? rail : null, most };
  };
  let best = look(base);
  if (best.most > SHARED) {                  // side by side with a track: towards the kerb, or, one way, to where there is room
    const lo = e.oneway ? 1 - e.half : 0.95, hi = e.half - 1.0;
    for (let k = 1; k <= 24 && best.most > SHARED; k++) for (const off of [base + k * 0.3, base - k * 0.3]) {
      if (off < lo || off > hi) continue;
      const l = look(off);
      if (l.most <= SHARED && (best.most > SHARED || l.most < best.most)) best = l;
    }
  }
  best.shut = best.most > SHARED;
  if (left) { const right = laneOf(e, dir, 0, graph); if (best.shut || right.off - best.off < TWO) best = right; }     // the rails left room for one
  return e.lanes[key] = best;
}

// Crossings a few metres apart, as where a street with a middle meets another, are one crossing: node.hub is the one that
// keeps the turn for them all.
export function hubs(graph) {
  const top = n => { while (n.hub !== n) n = n.hub; return n; };
  for (const n of graph.nodes.values()) n.hub = n;
  for (const e of graph.edges.values()) {
    const a = graph.nodes.get(e.a), b = graph.nodes.get(e.b);
    if (e.car && !e.ring && e.len < 15 && a && b && !a.ring && !b.ring && a.roads >= 3 && b.roads >= 3 && top(a) !== top(b)) top(a).hub = top(b);
  }
  for (const n of graph.nodes.values()) n.hub = top(n);
}

// Streets two cars cannot pass in, both ways open: e.tight names the stretch, from one place to pass to the next.
export const PASS = 3.7;
export function tightOnes(graph) {
  const tight = e => e.car && !e.oneway && 2 * e.half - (e.park ? 1.95 : 0) < PASS;
  let id = 0;
  for (const e of graph.edges.values()) e.tight = 0;
  for (const e of graph.edges.values()) {
    if (e.tight || !tight(e)) continue;
    id++;
    for (const todo = [e]; todo.length;) {
      const f = todo.pop();
      if (f.tight) continue;
      f.tight = id;
      for (const k of [f.a, f.b]) { const arms = graph.nodes.get(k)?.arms.filter(a => a.e.car) ?? []; if (arms.length === 2) for (const a of arms) if (!a.e.tight && tight(a.e)) todo.push(a.e); }
    }
  }
}

// Where cars can go on for ever, or out of the picture: an edge taken in a direction that ends blind, before a street shut
// to them or before a lane the rails take, is no way for them, nor is one that only leads there. Sets e.go[dir > 0 ? 1 : 0].
// away(x, z): whether a point is out of the picture.
export function ways4cars(graph, away) {
  const left = new Map(), P = {};
  for (const e of graph.edges.values()) {
    e.go = [false, false];
    if (e.car) for (const dir of [1, -1]) if ((!e.oneway || e.oneway === dir) && !laneOf(e, dir, 0, graph).shut) e.go[dir > 0 ? 1 : 0] = true;
  }
  const on = (e, dir) => graph.nodes.get(dir > 0 ? e.b : e.a)?.arms.filter(a => a.e !== e && a.e.go[a.dir > 0 ? 1 : 0]) ?? [];
  for (const e of graph.edges.values()) for (const dir of [1, -1]) {
    if (!e.go[dir > 0 ? 1 : 0]) continue;
    pointOn(e, dir, e.len, 0, P);
    if (!away(P.x, P.z)) left.set(`${e.id}${dir}`, { e, dir });
  }
  for (let again = true; again;) {
    again = false;
    for (const [k, { e, dir }] of left) if (!on(e, dir).length) { e.go[dir > 0 ? 1 : 0] = false; left.delete(k); again = true; }
  }
}

// ---------- a pavement ----------
// Whether people can walk along an edge: on side 1 (to the right of the way as drawn) or 0 of a street, or on a footway.
// Not where a track or another carriageway takes the place: the strip between two carriageways is nobody's pavement.
export function walkable(e, side, graph) {
  e.open ??= [null, null];
  if (e.open[side] !== null) return e.open[side];
  const P = {}, off = e.road ? (side ? 1 : -1) * (e.half + 1.0) : 0, ends = e.road ? Math.min(e.len * 0.3, 9) : 0;
  let track = 0, tar = 0, run = 0;
  for (let s = ends; s <= e.len - ends + 0.01; s += 2) {
    pointOn(e, 1, s, off, P);
    const t = toRail(graph, P.x, P.z) < 1.7, r = !!onRoad(graph, P.x, P.z, 0.2, e);
    track = t ? track + 2 : 0; tar = r ? tar + 2 : 0;
    run = Math.max(run, track > (e.road ? 4 : 13) || tar > (e.road ? 6 : 24) ? 1 : 0);
  }
  return e.open[side] = !run;
}

// ---------- a tram's way ahead ----------
// Seconds until something at speed v is d metres further on, if it pulls away now.
export function soonest(d, v, acc, top) {
  if (d <= 0) return 0;
  const up = Math.max(0, top - v), t = up / acc, run = v * t + acc * t * t / 2;
  return run >= d ? (Math.sqrt(v * v + 2 * acc * d) - v) / acc : t + (d - run) / Math.max(top, v, 0.1);
}
// Where things will be and when: points with the seconds until something is there.
export function makeDue(size = 3) {
  let cells = new Map();
  const key = (a, b) => (a + 32768) * 65536 + b + 32768;
  return {
    clear() { cells = new Map(); },
    put(x, z, eta, who) { const k = key(Math.floor(x / size), Math.floor(z / size)), c = cells.get(k); if (c) c.push(x, z, eta, who); else cells.set(k, [x, z, eta, who]); },
    // The fewest seconds until anything (but `but`) is within `reach` metres (at most the cell) of (x, z).
    at(x, z, reach, but = null) {
      let best = Infinity;
      const a = Math.floor(x / size), b = Math.floor(z / size);
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
        const c = cells.get(key(a + p, b + q));
        if (c) for (let i = 0; i < c.length; i += 4) if (c[i + 2] < best && c[i + 3] !== but && (c[i] - x) ** 2 + (c[i + 1] - z) ** 2 < reach * reach) best = c[i + 2];
      }
      return best;
    },
  };
}

// ---------- driving ----------
// The intelligent driver model: what a driver with speed v and wish v0 does behind something `gap` metres ahead at speed u.
export function idm(v, v0, gap, u, { a = 1.5, b = 2.0, T = 1.25, s0 = 1.6 } = {}) {
  const want = s0 + Math.max(0, v * T + v * (v - u) / (2 * Math.sqrt(a * b)));
  const free = 1 - Math.pow(v / Math.max(0.1, v0), 4);
  return Math.max(-7, a * (free - (gap < 1e8 ? (want / Math.max(0.3, gap)) ** 2 : 0)));
}


// The tram that stands or runs at (x, z), give or take `grow` metres, or will be there within `soon` seconds. For a car
// that drives the way the tram does (heading) only the tram beside it counts: the one behind it keeps its distance.
export function tramAt(boxes, x, z, grow, soon = 0, heading = null) {
  return boxes.find(b => {
    const dx = x - b.x, dz = z - b.z, a = dx * b.fx + dz * b.fz;
    const along = heading !== null && Math.abs(Math.cos(heading) * b.fx + Math.sin(heading) * b.fz) > 0.8;
    const ahead = b.front && !along ? grow + soon * (b.e.speed ?? 0) : grow * 0.4;
    return a > -b.half - grow * 0.4 && a < b.half + ahead && Math.abs(dz * b.fx - dx * b.fz) < 1.2 + grow;
  });
}
// How far someone at (x, z) steps aside for a tram that comes, into `out`: to 2.3 m from the middle of its track, on the
// side they stand on, or the one they are crossing to.
export const CLEAR = 2.3;
export function stepAside(boxes, x, z, heading, v, out) {
  out.x = out.z = 0;
  for (const b of boxes) {
    const dx = x - b.x, dz = z - b.z, a = dx * b.fx + dz * b.fz, off = dz * b.fx - dx * b.fz;
    if (Math.abs(off) >= CLEAR || a < -b.half - 0.8 || a > b.half + (b.front ? 5 + 4.5 * (b.e.speed ?? 0) : 0.8)) continue;
    const across = Math.sin(heading) * b.fx - Math.cos(heading) * b.fz;
    const side = v > 0.3 && Math.abs(across) > 0.5 ? Math.sign(across) : off < 0 ? -1 : 1, push = side * CLEAR - off;
    out.x = -b.fz * push; out.z = b.fx * push;
    return out;
  }
  return out;
}

// A TMK 2200's doors: [section, metres forward], all on its right side (blender/tmk2200.py).
export const DOORS = [[0, 0.82], [1, -1.72], [1, 1.72], [3, -1.72], [3, 1.72], [4, 2.55]];
// Where a door of a posed tram is, `out` metres from the tram's middle line.
export function doorAt(pose, k, out, to = {}) {
  const f = pose.sections[DOORS[k][0]], h = Math.hypot(f.fx, f.fz) || 1;
  to.x = f.x + f.fx * DOORS[k][1] - f.fz / h * out; to.z = f.z + f.fz * DOORS[k][1] + f.fx / h * out;
  to.heading = Math.atan2(f.fz, f.fx);
  return to;
}

// How busy the streets are, by Zagreb's clock and how far from the main square.
export function busyness(hour, away) {
  const h = [0.16, 0.10, 0.07, 0.06, 0.10, 0.30, 0.65, 0.95, 1, 0.9, 0.9, 0.95, 1, 1, 1, 1, 1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.26];
  const a = h[Math.floor(hour) % 24], b = h[(Math.floor(hour) + 1) % 24];
  return (a + (b - a) * (hour % 1)) * Math.max(0.22, 1 - Math.max(0, away - 900) / 4200);
}


// ---------- everybody ----------
const HAZARD = 1.75;                    // metres from a rail's middle where someone on foot is in a tram's way
const KEEP = 1.1;                       // metres past the kerb where people walk
// ways, pts, cells: the mapped ways (web/carpet.js indexWays). solid: { ready, over(x, z) } the houses. garage: car bodies
// { l, w, axles }. folk: how many people there are to choose from. stride(who): metres a step. clips: the clips' seconds.
// things(): what stands about and is walked round, circles { x, z, r }. trams(): { net, list } or nothing. hidden(x, z, far): whether nobody would see somebody appear there.
export function makeLife({ ways, pts, cells, rules = null, solid, surfaceAt, garage, folk, stride, clips, dress, paintOf, trams, hidden, things = () => OBSTACLES, hour = () => 15, small = false, rnd = Math.random }) {
  let graph = { edges: new Map(), nodes: new Map(), rails: [], track: makeGrid(6), tarmac: makeGrid(10) }, centre = null;
  let parked = [], stops = [], carEdges = [], walkEdges = [], walkSides = [];
  const cars = [], people = [], count = { cars: 0, walkers: 0 };
  let seq = 1;
  const pickBy = (list, w) => { let n = 0; for (const l of list) n += w(l); let r = rnd() * n; for (const l of list) if ((r -= w(l)) <= 0) return l; return list[list.length - 1]; };

  // ---- how wide the open pavement is beside each edge
  const STEP = 5;
  function freeOf(e) {
    if (e.free || !solid.ready) return e.free;
    const n = Math.ceil(e.len / STEP) + 1, f = [new Float32Array(n), new Float32Array(n)], p = {};
    for (let i = 0; i < n; i++) {
      for (const side of [0, 1]) {
        let o = e.road ? e.half + 0.3 : 0;
        const most = e.road ? e.half + 3.6 : e.half;
        for (; o < most; o += 0.3) { pointOn(e, 1, Math.min(e.len, i * STEP), side ? o : -o, p); if (solid.over(p.x, p.z) > 1.6) break; }
        f[side][i] = Math.max(e.road ? e.half + 0.35 : 0, Math.min(o, most) - 0.45);
      }
    }
    return e.free = f;
  }
  const walkOff = (e, dir, s, want) => {          // want: to the right of travel
    const f = freeOf(e);
    if (!f) return want;
    const d = Math.max(0, Math.min(e.len, dir > 0 ? s : e.len - s)) / STEP, i = Math.floor(d), row = f[want * dir > 0 ? 1 : 0], m = row[i] + ((row[i + 1] ?? row[i]) - row[i]) * (d - i);
    return Math.sign(want) * Math.min(Math.abs(want), m);
  };

  // ---- the window moves with the eye
  function survey(x, z) {
    graph = streetGraph(ways, pts, cells, x, z, R + 120, graph.edges, rules);
    centre = { x, z };
    carEdges = []; walkEdges = []; walkSides = [];
    for (const e of graph.edges.values()) {
      if (e.car) carEdges.push(e); else if (!e.road) walkEdges.push(e);
      if (e.road) { for (const side of [0, 1]) if (walkable(e, side, graph)) walkSides.push({ e, side }); } else if (walkable(e, 1, graph)) walkSides.push({ e, side: -1 });
    }
    hubs(graph);
    tightOnes(graph);
    ways4cars(graph, (px, pz) => Math.hypot(px - x, pz - z) > R + 60);
    const live = new Set(graph.edges.values());
    for (const list of [cars, people]) for (let i = list.length - 1; i >= 0; i--) if (list[i].path && list[i].path.some(p => p && !live.has(p.e))) { drop(list[i]); list.splice(i, 1); }
    park(x, z);
    findStops(x, z);
  }
  const bodyOf = r => (r < 0.36 ? 0 : r < 0.56 ? 1 : r < 0.75 ? 2 : r < 0.93 ? 3 : 4);
  function look(seed) {
    const body = bodyOf(hash(seed, 1));
    return { body, seed: hash(seed, 2), paint: paintOf(hash(seed, 3), body === 4), dirt: 0.15 + 0.75 * hash(seed, 4) ** 1.6 };
  }
  function park(x, z) {
    parked = [];
    const p = {}, q = {};
    for (const e of carEdges) {
      if (!e.park) continue;
      const m = mid(e);
      if (Math.hypot(m.x - x, m.z - z) > R + 60) continue;
      for (let s = 9 + 3 * e.seed, i = 0; s < e.len - 9; i++) {
        const seed = e.seed * 9973 + i, c = look(seed), l = garage[c.body].l;
        s += l / 2 + 0.55 + 0.7 * hash(seed, 7);
        if (s > e.len - 9) break;
        if (hash(seed, 6) < 0.80) {
          const dir = hash(seed, 8) < 0.88 ? e.park : -e.park, along = dir > 0 ? s : e.len - s, off = dir * e.park * (e.half - 0.98 + 0.10 * (hash(seed, 9) - 0.5));
          pointOn(e, dir, along - 1.3, off, p); pointOn(e, dir, along + 1.3, off, q);
          const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
          if (solid.over(mx, mz) < 1.5 && solid.over(p.x, p.z) < 1.5 && solid.over(q.x, q.z) < 1.5 && toRail(graph, mx, mz) >= 2.6 && !onRoad(graph, mx, mz, -0.4, e)) {
            const y0 = surfaceAt(p.x, p.z), y1 = surfaceAt(q.x, q.z);
            parked.push({ ...c, x: mx, z: mz, y: (y0 + y1) / 2, heading: Math.atan2(q.z - p.z, q.x - p.x), pitch: (y1 - y0) / 2.6, run: hash(seed, 5) * 9, steer: (hash(seed, 10) - 0.5) * 0.3 });
          }
        }
        s += l / 2;
      }
    }
  }

  // ---- the stops in the window, each with its waiting people's places
  function findStops(x, z) {
    const t = trams?.(), net = t?.net, list = t?.list ?? [], found = new Map(stops.filter(s => Math.hypot(s.x - x, s.z - z) < R).map(s => [s.key, s]));
    for (const e of list) {
      for (let d = e.d - 2, n = 0; n < 4; n++) {
        const next = net.nextStopAt(e.trip, d);
        if (!next || next.d > net.lengthOf(e.trip) - 1) break;
        d = next.d + 1;
        const p = net.pointAt(net.shapeOf(e.trip), next.d);
        if (Math.hypot(p.x - x, p.z - z) > R) continue;
        const key = `${next.name}|${Math.round(p.x / 25)},${Math.round(p.z / 25)}|${Math.round(p.heading / 1.2)}`;
        if (!found.has(key)) found.set(key, { key, name: next.name, x: p.x, z: p.z, heading: p.heading, seed: hash(p.x, p.z), here: 0, tram: null, since: 0 });
      }
    }
    stops = [...found.values()];
  }
  const openTo = (x, z, room = HAZARD) => solid.over(x, z) < 1.5 && toRail(graph, x, z) >= room && !onRoad(graph, x, z, -0.25, null, true);
  // A place to wait: beside the track, the length of a tram; off the rails and the carriageway, out of the walls. The stop's
  // own island first, and where the street has none, its pavement.
  function waitAt(s, k) {
    for (let t = 0; t < 14; t++) {
      const a = 4 - hash(s.seed * 991 + k, t) * 27, off = 2.0 + 2.0 * hash(s.seed * 77 + k, t + 9) ** 1.5 + Math.max(0, t - 5) * 0.85;      // the stop is where the tram's middle halts
      const x = s.x + Math.cos(s.heading) * (a + 9) - Math.sin(s.heading) * off, z = s.z + Math.sin(s.heading) * (a + 9) + Math.cos(s.heading) * off;
      if (openTo(x, z, 1.85) && !people.some(p => p.stop === s && Math.hypot(p.x - x, p.z - z) < 0.7)) return { x, z, face: s.heading - Math.PI / 2 + (hash(k, 3) - 0.5) * 1.9 };
    }
    return null;
  }

  // ---- paths
  // s0, s1: where on its edge this piece of the path begins and ends; gap: metres from the end of the piece before to its
  // start, where the two offset lines do not meet (a lane that shifts, a sharp corner): it is walked and driven straight.
  const seg = (e, dir, off) => ({ e, dir, off, s0: 0, s1: e.len, gap: 0 });
  const E = {}, S = {};
  function join(a, b, m) {
    const [p, q] = corner(a.e, a.dir, a.off, b.e, b.dir, b.off);
    a.s1 = a.e.len + p; b.s0 = q;
    on(m, a, a.s1, E); on(m, b, b.s0, S);
    b.gap = Math.hypot(S.x - E.x, S.z - E.z);
    if (b.gap < 0.1) b.gap = 0;
  }
  const endOf = p => graph.nodes.get(p.dir > 0 ? p.e.b : p.e.a);
  function onward(p, m) {
    const n = endOf(p);
    if (!n) return null;
    const h = pointOn(p.e, p.dir, p.e.len, 0, A).heading;
    if (m.kind === 'ped') return strollOn(p, m, n, h);
    let list = n.arms.filter(a => a.e !== p.e && a.e.go[a.dir > 0 ? 1 : 0]);
    if (!list.length) return null;                                       // the end of the street: they pull up there
    // Round the ring, and out of it: the first exit as likely as not, and nobody goes round a second time.
    const outs = p.e.ring ? list.filter(a => !a.e.ring) : null;
    if (outs?.length && (list.length === outs.length || rnd() < [0.34, 0.5, 0.75, 1][Math.min(3, m.round++)])) { m.round = 0; list = outs; }
    else if (outs) list = list.filter(a => a.e.ring);
    const next = pickBy(list, a => {
      const t = Math.cos(pointOn(a.e, a.dir, 0, 0, B).heading - h);
      return (BUSY[a.e.cls] ?? 0.5) * (t > 0.8 ? 3 : t < -0.5 ? 0.03 : 0.8);
    });
    return seg(next.e, next.dir, laneOf(next.e, next.dir, m.r, graph).off);
  }
  // Someone on foot goes on: round the corner on their own side, over a side street's mouth, or down a footway that leaves
  // from their side. The other side of the street is reached at a corner or where footways meet the street from both sides.
  const sideOf = (e, dir, off) => (off * dir > 0 ? 1 : 0);
  function strollOn(p, m, n, h) {
    const list = [];
    for (const a of n.arms) {
      if (a.e === p.e) continue;
      const g = pointOn(a.e, a.dir, 0, 0, B).heading;
      if (a.e.road) {
        // From a street the same side; from a footway the side it comes from.
        const right = p.e.road ? p.off > 0 : Math.sin(g) * Math.cos(h) - Math.cos(g) * Math.sin(h) > 0;
        if (walkable(a.e, right === a.dir > 0 ? 1 : 0, graph)) list.push({ a, right, t: Math.cos(g - h) });
      } else if (walkable(a.e, 1, graph)) {
        const away = Math.sin(g - h) > 0;        // the footway leaves to the right
        if (!p.e.road || n.roads >= 3 || p.off > 0 === away || a.e.crosswalk || footwaysOver(n, p.e)) list.push({ a, right: true, t: Math.cos(g - h) });
      }
    }
    if (!list.length) return seg(p.e, -p.dir, -p.off);
    const next = pickBy(list, o => (o.a.e.road ? 1 : 1.6) * (o.t < -0.6 ? 0.1 : 1));
    return seg(next.a.e, next.a.dir, pedOff(next.a.e, m, next.right ? 1 : -1));
  }
  const footwaysOver = (n, e) => {
    const h = pointOn(e, n.key === e.b ? 1 : -1, n.key === e.b ? e.len : 0, 0, B).heading, s = n.arms.filter(a => !a.e.road).map(a => Math.sign(Math.sin(pointOn(a.e, a.dir, 0, 0, B).heading - h)));
    return s.includes(1) && s.includes(-1);
  };
  const pedOff = (e, m, side) => (e.road ? side * (e.half + KEEP + m.r * 1.7) : (m.r * 2 - 1) * Math.max(0, e.half - 0.35));
  // path: the piece behind, the one it is on, and those ahead: one for who walks, AHEAD metres of them for a car.
  const AHEAD = 46;
  function lead(m) {
    const p = m.path, far = m.kind === 'ped' ? 0 : AHEAD;
    let d = p[1].s1 - m.s;
    for (let k = 2; k < p.length; k++) d += p[k].gap + p[k].s1 - p[k].s0;
    while (p.length < 3 || (d < far && p.length < 10)) {
      const last = p[p.length - 1], next = onward(last, m);
      if (!next) break;
      join(last, next, m);
      p.push(next);
      d += next.gap + next.s1 - next.s0;
    }
  }
  function advance(m) {
    lead(m);
    while (m.path[2] && m.s > m.path[1].s1 + m.path[2].gap) {
      m.s = m.path[2].s0 + (m.s - m.path[1].s1 - m.path[2].gap);
      m.path.shift();
      lead(m);
    }
  }
  // Where s, metres on its own edge, lies on its path: piece K, metre KS of it; KT > 0: that far over the gap before the piece.
  let K = 1, KS = 0, KT = 0;
  function locate(m, s) {
    const p = m.path;
    K = 1; KS = s; KT = 0;
    if (s < p[1].s0 && p[0]) {
      const t = p[1].gap - (p[1].s0 - s);
      if (t <= 0) { K = 0; KS = p[0].s1 + t; } else { KS = p[1].s0; KT = t; }
      return;
    }
    while (p[K + 1] && KS > p[K].s1) {
      const over = KS - p[K].s1, q = p[++K];
      if (over < q.gap) { KS = q.s0; KT = over; return; }
      KS = q.s0 + over - q.gap;
    }
  }
  const P = {}, Q = {};
  const on = (m, p, s, out) => pointOn(p.e, p.dir, s, m.kind === 'ped' ? walkOff(p.e, p.dir, s, p.off + (m.beside ?? 0) * (p.off < 0 ? -1 : 1)) : p.off, out);
  function sample(m, s, out) {
    locate(m, s);
    const b = m.path[K];
    if (!KT) return on(m, b, KS, out);
    const a = m.path[K - 1], t = KT / b.gap;
    on(m, a, a.s1, E); on(m, b, b.s0, S);
    out.x = E.x + (S.x - E.x) * t; out.z = E.z + (S.z - E.z) * t; out.heading = Math.atan2(S.z - E.z, S.x - E.x);
    return out;
  }
  function smooth(m, s, w, out) {
    let x = 0, z = 0;
    for (let i = -2; i <= 2; i++) { sample(m, s + i * w / 2, P); x += P.x; z += P.z; }
    out.x = x / 5; out.z = z / 5;
    return out;
  }
  function drop(m) { for (const n of m.holds ?? []) letGo(n, m); if (m.stop) m.stop.here--; }
  function letGo(n, c) { n.hold?.cars.delete(c); if (n.hold && !n.hold.cars.size) n.hold = null; c.holds.delete(n); }

  // ---- newcomers
  function newCar(first) {
    if (!carEdges.length) return false;
    const e = pickBy(carEdges, q => q.len * BUSY[q.cls]), dir = e.oneway || (rnd() < 0.5 ? 1 : -1), id = seq++, s = rnd() * e.len, r = rnd();
    pointOn(e, dir, s, 0, P);
    if (Math.hypot(P.x - centre.x, P.z - centre.z) > R || (!first && !hidden(P.x, P.z, 190))) return false;
    const lane = laneOf(e, dir, r, graph);
    if (!e.go[dir > 0 ? 1 : 0] || (lane.rail && lane.rail.subarray(Math.max(0, Math.floor(s) + PAD - 6), Math.floor(s) + PAD + 7).includes(1))) return false;
    const c = { kind: 'car', id, r, blocked: null, ...look(id * 1.618), path: [null, seg(e, dir, lane.off)], s, v: SPEED[e.cls] * (first ? 0.6 : 0.5), wish: 0.86 + 0.24 * rnd(), run: rnd() * 5, steer: 0, pitch: 0, roll: 0, holds: new Set(), acc: 0, slow: 0, round: 0, halt: Infinity, over: false, gave: 0, rude: 0, push: 0 };
    c.len = garage[c.body].l;
    pointOn(e, dir, s, lane.off, P);                       // with room before and behind, for one that comes at its own pace
    if (cars.some(o => o.path[1].e === e && o.path[1].dir === dir && Math.abs(o.s - s) < (o.len + c.len) / 2 + 9 || o.x !== undefined && Math.hypot(o.x - P.x, o.z - P.z) < (o.len + c.len) / 2 + (Math.cos(o.heading - P.heading) > 0.3 ? 9 : 2) || e.tight && o.path[1].e.tight === e.tight)) return false;
    const hx = Math.cos(P.heading), hz = Math.sin(P.heading);                      // and nobody on the road there, or within its braking
    if (people.some(m => { const a = (m.x - P.x) * hx + (m.z - P.z) * hz; return a > -c.len / 2 - 1 && a < c.len / 2 + 9 && Math.abs((m.z - P.z) * hx - (m.x - P.x) * hz) < 1.6; })) return false;
    lead(c);
    place(c, 0);
    cars.push(c);
    return true;
  }
  const newBody = () => { const id = seq++, who = Math.floor(rnd() * folk); return { id, who, look: dress(id, who), phase: rnd() }; };
  function newWalker(first) {
    if (!walkSides.length) return false;
    const { e, side } = pickBy(walkSides, ({ e: q }) => q.len * (q.cls === 'pedestrian' ? 6 : q.road ? (q.car ? 1.1 : 3) : q.cls === 'path' ? 0.4 : 1.3)), s = rnd() * e.len;
    const pair = rnd() < 0.28 ? 2 : 1, dir = rnd() < 0.5 ? 1 : -1, pace = 1.15 + 0.4 * rnd(), r = rnd();
    pointOn(e, dir, s, pedOff(e, { r }, side < 0 || side === (dir > 0 ? 1 : 0) ? 1 : -1), P);
    if (Math.hypot(P.x - centre.x, P.z - centre.z) > R * 0.8 || (!first && !hidden(P.x, P.z, 130)) || danger(P.x, P.z)) return false;
    let boss = null;
    for (let i = 0; i < pair; i++) {
      const m = { kind: 'ped', ...newBody(), r, pace, path: [null], s, v: pace, beside: 0, cross: null };
      if (i) { m.boss = boss; m.beside = 0.68; m.path = boss.path; }
      else { m.path[1] = seg(e, dir, pedOff(e, m, side < 0 || side === (dir > 0 ? 1 : 0) ? 1 : -1)); lead(m); boss = m; }
      people.push(m);
    }
    return true;
  }
  function newWaiting(s) {
    const b = newBody(), w = waitAt(s, b.id % 9973);
    if (!w) return false;
    const r = rnd();
    s.here++;
    people.push({ kind: 'wait', ...b, stop: s, x: w.x, z: w.z, heading: w.face, clip: r < 0.34 ? 'phone' : r < 0.62 ? 'pockets' : 'stand', patience: rnd() });
    return true;
  }

  // ---- the main square (web/square.js)
  const openAt = (x, z) => openTo(x, z, 1.9);
  function newOnSquare(kind) {
    if (kind === 'roam') {
      const at = somewhere(rnd), goal = somewhere(rnd);
      if (!at || !goal || !openAt(at.x, at.z)) return 0;
      const n = rnd() < 0.34 ? 2 : 1, pace = 1.0 + 0.45 * rnd();
      let boss = null;
      for (let i = 0; i < n; i++) {
        const m = { kind, ...newBody(), pace, v: pace, clip: 'walk', x: at.x + i * 0.4, z: at.z + i * 0.4, goal, heading: Math.atan2(goal.z - at.z, goal.x - at.x), rest: 0 };
        if (i) m.boss = boss; else boss = m;
        people.push(m);
      }
      return n;
    }
    const spots = knot(rnd, kind === 'tail', openAt);
    for (const s of spots) {
      const r = rnd();
      people.push({ kind, ...newBody(), x: s.x, z: s.z, heading: s.heading, clip: r < (kind === 'tail' ? 0.45 : 0.12) ? 'phone' : r < 0.6 ? 'pockets' : 'stand' });
    }
    return spots.length;
  }
  function stepRoamer(m, dt, aside) {
    if (m.boss) {
      const b = m.boss;
      if (b.kind !== 'roam') { m.boss = null; return; }
      const gx = b.x - Math.sin(b.heading) * 0.66, gz = b.z + Math.cos(b.heading) * 0.66, dx = gx - m.x, dz = gz - m.z, way = Math.min(Math.hypot(dx, dz), 2.2 * dt), l = Math.hypot(dx, dz) || 1;
      m.x += dx / l * way; m.z += dz / l * way;
      m.heading = b.heading; m.v = b.v; m.clip = b.clip; m.phase += m.clip === 'walk' ? m.v * dt / stride(m.who) : dt / clips.stand;
      return;
    }
    if (m.rest > 0) { m.rest -= dt; m.v = 0; } else {
      if (Math.hypot(m.goal.x - m.x, m.goal.z - m.z) < 1) { m.goal = somewhere(rnd) ?? m.goal; if (rnd() < 0.3) m.rest = 2 + 9 * rnd(); }
      aim(m.x, m.z, m.goal, aside);
      const nx = m.x + aside.x * 1.2, nz = m.z + aside.z * 1.2, shut = inTram(nx, nz, 0.9, 4), wall = !shut && solid.over(nx, nz) > 1.6;
      if (wall) m.goal = somewhere(rnd) ?? m.goal;
      m.v += ((shut || wall ? 0 : m.pace) - m.v) * Math.min(1, dt * 4);
      m.heading += turnOf(Math.atan2(aside.z, aside.x), m.heading) * Math.min(1, dt * 3.5);
      m.x += Math.cos(m.heading) * m.v * dt; m.z += Math.sin(m.heading) * m.v * dt;
    }
    m.clip = m.v > 0.25 ? 'walk' : 'stand';
    m.phase += m.clip === 'walk' ? m.v * dt / stride(m.who) : dt / clips.stand;
  }

  // ---- where the trams are, and where they will be
  let boxes = [], sinceDue = 1;
  const tramDue = makeDue(3), carDue = makeDue(3);
  function tramBoxes() {
    boxes = [];
    for (const e of trams?.()?.list ?? []) {
      if (!e.pose || Math.hypot(e.x - centre.x, e.z - centre.z) > R + 40) continue;
      for (const [i, f] of e.pose.sections.entries()) boxes.push({ x: f.x, z: f.z, fx: f.fx, fz: f.fz, half: [3.7, 3.5, 2.2, 3.5, 3.7][i] ?? 3.5, e, front: i === 0 });
    }
  }
  function tramTimes() {
    tramDue.clear();
    const t = trams?.(), net = t?.net;
    for (const e of t?.list ?? []) {
      if (Math.hypot(e.x - centre.x, e.z - centre.z) > R + 120) continue;
      const shape = net.shapeOf(e.trip), long = net.lengthOf(e.trip), v = e.speed ?? 8, stop = net.nextStopAt(e.trip, e.d - 1);
      for (let k = -17; k < 100; k += 2.5) {
        if (e.d + k < 0 || e.d + k > long + 17) continue;
        const p = net.pointAt(shape, e.d + k), late = stop && e.d + k > stop.d + 18 && stop.d > e.d + 1 ? 9 : 0;       // it stops there first
        tramDue.put(p.x, p.z, k <= 17 ? 0 : soonest(k - 17, v, 1.1, 14) + late, e);
      }
    }
  }
  const inTram = (x, z, grow, soon = 0, heading = null) => tramAt(boxes, x, z, grow, soon, heading);

  // ---- driving
  // The stretch of rails before a car, in metres from its middle: { from, to, on: its body is over them }. null: none near.
  function railsAhead(c, far) {
    if (!c.path.some(p => p && laneOf(p.e, p.dir, c.r, graph).rail)) return null;
    const lies = d => { locate(c, c.s + d); const p = c.path[K]; return laneOf(p.e, p.dir, c.r, graph).rail?.[Math.round(KS) + PAD] ?? 0; };
    let from = null, to = null;
    for (let d = Math.ceil(-c.len / 2); d <= far; d++) {
      if (lies(d)) { from ??= d; to = d + 1; } else if (from !== null && d > c.len / 2 + 1 && d - to > c.len + 1) break;      // room to stand before the next
    }
    return from === null ? null : { from: from - 0.5, to, on: from < c.len / 2 };
  }
  const isLeft = p => p.e.oneway && laneOf(p.e, p.dir, 0, graph).off - p.off > 1;
  function stepCars(dt) {
    const byLane = new Map(), key = p => p.e.id + (p.dir > 0 ? '+' : '-') + (isLeft(p) ? 'l' : '');
    for (const c of cars) { const k = key(c.path[1]); (byLane.get(k) ?? byLane.set(k, []).get(k)).push(c); }
    for (const l of byLane.values()) l.sort((a, b) => a.s - b.s);
    // People on the road and about to be: where they are now and in a moment, and the places at the kerb of those who wait.
    const road = new Map(), cell = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4), put = (x, z, m, wait) => { const k = cell(x, z), l = road.get(k); if (l) l.push(x, z, m, wait); else road.set(k, [x, z, m, wait]); };
    for (const m of people) {
      if (m.x === undefined || m.kind === 'gone') continue;
      put(m.x, m.z, m, 0);
      if (m.cross?.go) for (const t of [1.2, 2.4]) put(m.x + Math.cos(m.heading) * m.v * t, m.z + Math.sin(m.heading) * m.v * t, m, 0);
      if (m.cross && !m.cross.go && (m.cross.zebra || m.cross.wait > 4)) for (const c of m.cross.way) if (!c.rail) put(c.x, c.z, m, 1);
    }
    const about = (x, z, wait) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = road.get(cell(x + a * 4, z + b * 4)); if (l) for (let i = 0; i < l.length; i += 4) if (l[i + 3] === wait && Math.hypot(l[i] - x, l[i + 1] - z) < 1.4) return l[i + 2]; }
      return null;
    };
    // Somebody at a car's very nose, or under it but for the last metre: closer than the look ahead begins.
    const atNose = c => {
      if (c.x === undefined) return false;
      const hx = Math.cos(c.heading), hz = Math.sin(c.heading), x = c.x + hx * c.len / 2, z = c.z + hz * c.len / 2;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = road.get(cell(x + a * 4, z + b * 4)); if (l) for (let i = 0; i < l.length; i += 4) { const dx = l[i + 2].x - x, dz = l[i + 2].z - z, on = dx * hx + dz * hz; if (on > -1.6 && on < 1 && Math.abs(dz * hx - dx * hz) < 1.05) return true; } }
      return false;
    };
    const spots = new Map();                      // the cars' own places, for those who meet where two lanes do
    for (const c of cars) if (c.x !== undefined) { const k = cell(c.x, c.z); (spots.get(k) ?? spots.set(k, []).get(k)).push(c); }
    const near = (x, z, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = spots.get(cell(x + a * 4, z + b * 4)); if (l) for (const o of l) if (f(o)) return o; } return null; };
    // Another car's body, where the middle of this one would come: grown by what this one needs beside it.
    const body = (x, z, c, o) => near(x, z, k => {
      if (k === c || k === o) return false;
      const dx = x - k.x, dz = z - k.z, hx = Math.cos(k.heading), hz = Math.sin(k.heading);
      return Math.abs(dx * hx + dz * hz) < k.len / 2 + 0.25 && Math.abs(dz * hx - dx * hz) < 1.72;
    });
    const turnAt = (a, b) => Math.abs(turnOf(pointOn(b.e, b.dir, 0, 0, B).heading, pointOn(a.e, a.dir, a.e.len, 0, A).heading));
    const inTight = (b, a, n, end, c) => cars.some(k => {
      const p = k.path[1], q = k.path[2];
      if (k === c) return false;
      if (p.e.tight === b.e.tight) return !(p.e === b.e && p.dir === b.dir) && k.path[0]?.e !== b.e;
      return q?.e.tight === b.e.tight && endOf(p) !== n && p.s1 - k.s < 12 && (p.s1 - k.s < end || k.id < c.id);
    });
    for (const c of cars) {
      const p = c.path[1], front = c.len / 2, top = (SPEED[p.e.cls] ?? 8) * c.wish * (p.e.ring ? 0.65 : 1);
      let v0 = top, acc = 9, halt = Infinity, room = Infinity, o = null;      // room: how far it could go if whoever is ahead stopped now
      c.why = '';
      const behind = (gap, u, why) => { const q = idm(c.v, v0, gap, u); if (q < acc) { acc = q; c.why = why; } if (u < 2.5) halt = Math.min(halt, gap - 1.2); room = Math.min(room, gap - 1.2 + u * u / 6); };
      // Who drives ahead, on this street or the ones after it; and the end of the way.
      let end = p.s1 - c.s;
      for (let k = 1; c.path[k] && !o; k++) {
        const a = c.path[k], b = c.path[k + 1], list = byLane.get(key(a));
        const l = k === 1 ? list[list.indexOf(c) + 1] : list?.[0];
        if (l && l !== c) { o = l; behind((k === 1 ? l.s - c.s : end - (a.s1 - a.s0) + l.s - a.s0) - (l.len + c.len) / 2, l.v, 'leader'); }
        // Two lanes that go on as one: the car nearer the end goes first.
        if (b && a.e.oneway) for (const m of byLane.get(a.e.id + (a.dir > 0 ? '+' : '-') + (isLeft(a) ? '' : 'l')) ?? []) {
          const ml = m.path[1].s1 - m.s;
          if (m !== c && m.path[2] && key(m.path[2]) === key(b) && (ml < end || (ml === end && m.id < c.id))) behind(Math.max(0.05, end - ml - (m.len + c.len) / 2), m.v, 'zip');
        }
        if (!b) { if (end < AHEAD && !o) behind(Math.max(0.1, end - front - 1), 0, 'end'); break; }
        end += b.gap + b.s1 - b.s0;
      }
      // The crossings ahead, nearest first. A turn is taken slowly; one who cannot leave a crossing does not enter it.
      const track = railsAhead(c, 40), coming = new Set();
      end = p.s1 - c.s;
      for (let k = 1; c.path[k + 1] && end < 36; k++) {
        const a = c.path[k], b = c.path[k + 1], n = endOf(a), turn = turnAt(a, b);
        const vt = turn > 0.35 ? Math.max(3.2, 9.5 - 4.6 * turn) : 99;
        v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 1.7 * Math.max(0, end - 4)));
        const wait = (gap, why) => behind(Math.max(0.1, gap - front), 0, why);
        if (b.e.tight && b.e.tight !== a.e.tight && end < 30 && inTight(b, a, n, end, c)) wait(end - 1.5, 'tight');
        if (n?.ring && !a.e.ring) {                              // whoever is in the roundabout goes first
          coming.add(n);
          if (!c.holds.has(n) && inRing(n, c, b)) wait(end - b.e.half - 1.4, 'ring');
          else if (end < 7) c.holds.add(n);
        } else if (n && !n.ring && n.roads >= 3) {
          const x = n.hub, on = turn < 0.4 && endOf(b)?.hub !== x, h = x.hold, line = end - n.half - 2.2, within = c.path[k - 1] && endOf(c.path[k - 1])?.hub === x;
          coming.add(x);
          const same = h && h.from === a.e, past = end + n.half + c.len + 1.5;
          const free = c.over || !h || h.cars.has(c) || (same && (h.left === isLeft(a) || (on && h.straight))) || (on && h.straight && Math.cos(h.heading - A.heading) < -0.8);
          if (!within && !c.over && line > front && room < Math.min(past, 34) && !(c.waits > 9)) { wait(line, 'box'); if (h?.cars.has(c)) letGo(x, c); }
          else if (free) { x.hold ??= { from: a.e, left: isLeft(a), cars: new Set(), straight: on, heading: A.heading }; x.hold.cars.add(c); x.hold.straight &&= on; c.holds.add(x); }
          else if (!within) wait(line, 'hold');
        }
        end += b.gap + b.s1 - b.s0;
      }
      for (const n of c.holds) if (!coming.has(n) && c.s - p.s0 > front + n.half * 0.7) letGo(n, c);
      // People in the way, or at a crosswalk's kerb: one who can still stop well lets them go.
      const see = Math.max(22, front + 6 + c.v * c.v / 4, track ? Math.min(32, track.to + front + 1) : 0);
      if (atNose(c)) behind(0.1, 0, 'people'); else for (let d = front + 0.8; d < see; d += 1.8) {
        sample(c, c.s + d, Q);
        const hit = about(Q.x, Q.z, 0), kerb = hit || c.rude > 0 ? null : about(Q.x, Q.z, 1), stop = d - front - (hit ? 1.6 : 2.2);
        if (hit || (kerb && !c.over && c.v * c.v < 5 * Math.max(0.05, stop))) {
          behind(Math.max(0.1, stop), 0, 'people');
          if (kerb && c.v < 0.5 && (c.gave += dt) > 5) { c.gave = 0; c.rude = 7; }      // they had their time, and did not go
          break;
        }
        const solidCar = d < Math.max(9, front + 2 + c.v * c.v / 5) ? body(Q.x, Q.z, c, o) : null;
        if (solidCar) { behind(Math.max(0.05, d - front - 0.9), Math.max(0, solidCar.v * Math.cos(solidCar.heading - Q.heading)), 'body'); break; }
        if (inTram(Q.x, Q.z, 0.35, 0, c.heading ?? 0)) { behind(Math.max(0.1, d - front - 1.2), 0, 'tram'); break; }
        // Another car across the way: the one further on, or the elder, goes first.
        if (d < 13 && !(c.push > 0)) {
          const other = near(Q.x, Q.z, k => k !== c && k !== o && Math.hypot(k.x - Q.x, k.z - Q.z) < 2.1 && Math.cos(k.heading - (c.heading ?? 0)) > -0.6 && !(k.blocked === c && k.id > c.id));
          c.blocked = other ?? c.blocked;
          if (other) { behind(Math.max(0.1, d - front - 2.2), other.v * Math.max(0, Math.cos(other.heading - c.heading)), 'other'); break; }
          c.blocked = null;
        }
      }
      c.rude -= dt; c.push -= dt;
      if (c.why === 'other' && c.slow > 5 + 2 * (c.id % 4)) { c.push = 3; c.slow = 0; }                 // everybody waits for everybody: one goes
      // Rails: over them at one go, or not at all.
      c.over = !!track?.on;
      if (track && !track.on) {
        const stop = track.from - front - 1.6, need = track.to + front + 0.7;
        if (c.v * c.v < 11 * Math.max(0.02, stop) || c.v < 1) {         // it can still stop, if need be hard
          const time = soonest(need, c.v, 1.3, Math.max(4, v0)) + 1.6;
          let due = Infinity;
          for (let d = track.from; d <= track.to; d += 1.5) { sample(c, c.s + d, Q); due = Math.min(due, tramDue.at(Q.x, Q.z, 2.7)); }
          if (due < time || room < need) {
            behind(Math.max(0.05, stop), 0, 'rails');
            end = p.s1 - c.s;                                             // and the crossing beyond is not kept for one who waits here
            for (let k = 1; c.path[k + 1]; k++) { const n = endOf(c.path[k])?.hub; if (end > track.from && n && c.holds.has(n) && n.hold?.cars.size === 1) letGo(n, c); end += c.path[k + 1].gap + c.path[k + 1].s1 - c.path[k + 1].s0; }
          }
        }
      }
      acc = Math.min(acc, idm(c.v, v0, Infinity, 0));
      if (c.over && halt > 2 + c.v * c.v / 5) acc = Math.max(acc, Math.min(1.2, (4 - c.v) * 2));      // nobody lingers on the rails
      c.halt = halt;
      c.acc += (acc - c.acc) * Math.min(1, dt * 6);
      c.v = Math.max(0, c.v + acc * dt);
      if (c.v < 0.25 && acc < 0.05) c.v = 0;
      const ds = c.v * dt;
      c.s += ds; c.run += ds;
      c.slow = c.v < 0.3 ? c.slow + dt : 0;
      c.waits = c.why === 'box' ? (c.waits ?? 0) + dt : c.v > 2 ? 0 : c.waits;
      advance(c);
      place(c, dt);
    }
  }
  // Whether someone in the roundabout is where c would come in, or will be before it is in.
  function inRing(n, c, q) {
    on(c, q, q.s0 + 1.5, S);
    for (const o of cars) {
      if (o === c || o.x === undefined) continue;
      const p = o.path[1], dx = S.x - o.x, dz = S.z - o.z, d = Math.hypot(dx, dz);
      if (p.e.ring || o.path[0]?.e.ring) {
        if (d < 4.5) return true;
        if (p.e.ring && d < 7 + o.v * 2.4 && dx * Math.cos(o.heading) + dz * Math.sin(o.heading) > 0 && (o.path[2]?.e.ring ?? false)) return true;
      } else if (o.path[2]?.e.ring && endOf(p) === n && p.s1 - o.s < 3 && o.id < c.id) return true;
    }
    return false;
  }
  function place(c, dt) {
    const base = garage[c.body].axles, f = smooth(c, c.s + base[0], 4.4, {}), r = smooth(c, c.s + base[1], 4.4, {});
    const h = Math.atan2(f.z - r.z, f.x - r.x), ahead = smooth(c, c.s + base[0] + 1.6, 4.4, Q), wheel = Math.atan2(ahead.z - f.z, ahead.x - f.x) - h;
    const yf = surfaceAt(f.x, f.z), yr = surfaceAt(r.x, r.z), t = base[0] / (base[0] - base[1]);
    c.x = f.x + (r.x - f.x) * t; c.z = f.z + (r.z - f.z) * t; c.y = yf + (yr - yf) * t;
    const turnRate = c.heading === undefined ? 0 : turnOf(h, c.heading) / Math.max(dt, 1e-3);
    c.heading = h;
    c.steer += (Math.max(-0.6, Math.min(0.6, turnOf(wheel, 0) * 1.4)) - c.steer) * Math.min(1, dt * 8);
    c.slope = (yf - yr) / (base[0] - base[1]);
    c.pitch = c.slope + Math.max(-0.02, Math.min(0.02, c.acc * 0.007));
    c.roll += (Math.max(-0.04, Math.min(0.04, turnRate * c.v * 0.006)) - c.roll) * Math.min(1, dt * 4);
  }
  // Where each car will be, for those on foot: as far as it means to go.
  function carTimes() {
    carDue.clear();
    for (const c of cars) {
      if (c.x === undefined) continue;
      const front = c.len / 2, far = Math.max(front, Math.min(80, 8 + c.v * 6.5, front + c.halt));
      for (let d = -front; d < far + 2; d += 2) { sample(c, c.s + Math.min(d, far), Q); carDue.put(Q.x, Q.z, d <= front ? 0 : soonest(d - front, c.v, 1.2, 13), c); }
    }
  }

  // ---- walking
  const danger = (x, z) => { const rail = toRail(graph, x, z) < HAZARD; return rail || onRoad(graph, x, z, -0.1, null, true) ? { x, z, rail } : null; };
  // The way over what lies ahead of someone at the kerb: every 0.8 m until they are off it. zebra: painted, or a mapped one.
  function crossing(m) {
    const way = [];
    let clear = 0;
    for (let d = 0.5; d < 30; d += 0.8) {
      smooth(m, m.s + d, 1.8, Q);
      const at = danger(Q.x, Q.z);
      if (at) { at.d = d; way.push(at); clear = 0; } else if (way.length && ++clear > 1) break; else if (!way.length && d > 1.4) return null;
    }
    if (!way.length) return null;
    const p = m.path[1], n = endOf(p);
    return { way, wait: 0, go: false, zebra: !p.e.road || !!m.path[2] && !m.path[2].e.road || (n?.roads ?? 0) >= 3 };
  }
  const freeToCross = (m, late = 0) => m.cross.way.every(c => { const t = c.d / m.pace; return c.rail ? tramDue.at(c.x, c.z, 2.4) > t + 1.8 - late : carDue.at(c.x, c.z, 1.6) > t + 1.1 - late; });
  // Round the nose or the tail of a car that stands where someone crosses, or by the side of one in a street they share: how
  // far aside to be, a step or two before it.
  function pastCar(m, aside) {
    smooth(m, m.s + 1.2, 1.8, S2);
    const way = Math.atan2(S2.z - Q.z, S2.x - Q.x);
    for (let k = 0; k <= 4; k++) {
      if (k) smooth(m, m.s + k * 1.2, 1.8, S2); else { S2.x = Q.x; S2.z = Q.z; }
      for (const c of cars) {
        const dx = S2.x - c.x, dz = S2.z - c.z;
        if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || c.x === undefined) continue;
        const fx = Math.cos(c.heading), fz = Math.sin(c.heading), a = dx * fx + dz * fz, long = c.len / 2 + 0.45;
        if (Math.abs(a) > long || Math.abs(dz * fx - dx * fz) > 1.3) continue;
        const along = Math.abs(Math.cos(way - c.heading)) > 0.7;
        if (k > 2 && !along) continue;
        if (along) {            // along the street, as the car: by its side, the nearer one
          const off = (m.z - c.z) * fx - (m.x - c.x) * fz, by = (off < 0 ? -1.45 : 1.45) - (dz * fx - dx * fz);
          aside.x -= fz * by; aside.z += fx * by;
          return true;
        }
        const push = (a + (c.v > 0.2 ? -1 : 0.3) < 0 ? -long : long) - a;       // behind one that moves
        aside.x += fx * push; aside.z += fz * push;
        // Whoever is at its side yet goes along it to the corner first.
        const ma = (m.x - c.x) * fx + (m.z - c.z) * fz, mo = (m.z - c.z) * fx - (m.x - c.x) * fz;
        if (Math.abs(ma) < long - 0.3 && Math.abs(mo) > 0.9) { const by = Math.sign(mo) * 1.45 - (dz * fx - dx * fz); aside.x -= fz * by; aside.z += fx * by; }
        return true;
      }
    }
    // The way is past the car and they are not: round its end after it, not through it.
    if (m.x !== undefined) for (const c of cars) {
      if (c.x === undefined || Math.abs(m.x - c.x) > 5 || Math.abs(m.z - c.z) > 5) continue;
      const fx = Math.cos(c.heading), fz = Math.sin(c.heading), long = c.len / 2 + 0.45, at = (x, z) => [(x - c.x) * fx + (z - c.z) * fz, (z - c.z) * fx - (x - c.x) * fz], [ma, mo] = at(m.x, m.z), [qa, qo] = at(Q.x, Q.z);
      if (![0.2, 0.4, 0.6, 0.8].some(t => Math.abs(ma + (qa - ma) * t) < c.len / 2 + 0.1 && Math.abs(mo + (qo - mo) * t) < 0.95)) continue;
      const da = (ma + (c.v > 0.2 ? -1 : 0.3) < 0 ? -long : long) - qa, by = Math.abs(ma) < long - 0.3 ? (mo < 0 ? -1.45 : 1.45) - qo : 0;
      aside.x += fx * da - fz * by; aside.z += fz * da + fx * by;
      return m.past = true;                                  // and the way waits for them (stepWalker)
    }
    return false;
  }
  const S2 = {};
  // Nobody walks through a monument or a fountain, whatever the drawn way does: round it to where the way comes out, and
  // the way waits so long. A way that ends in it is one to somebody who has come to look.
  let about = [];
  function wayRound(m, o, dt, aside) {
    if (m.boss) { m.round = false; if (!o) return; } else m.round = !!o;
    if (!o) return;
    let d = 0;
    const most = 3 * o.r + 3;
    do { d += 0.8; smooth(m, m.s + d, 1.8, S2); } while (d < most && Math.hypot(S2.x - o.x, S2.z - o.z) < o.r + 0.4);
    if (d >= most) { m.kind = 'talk'; m.clip = m.id % 2 ? 'phone' : 'stand'; m.leave = 30; Q.x = m.x; Q.z = m.z; return; }
    if (!m.boss && Math.hypot(S2.x - m.x, S2.z - m.z) < 0.8) { m.s += d; m.round = false; }
    aim(m.x, m.z, S2, aside, [o]);
    Q.x = m.x + aside.x * m.v * dt; Q.z = m.z + aside.z * m.v * dt;
  }
  function stepWalker(m, dt, aside) {
    if (m.boss && m.boss.kind !== 'ped') m.boss = null;
    if (m.boss) { m.path = m.boss.path; m.s = m.boss.s - 0.12; m.v = m.boss.v; m.cross = m.boss.cross; m.among = m.boss.among; } else {
      let stop = false;
      if (m.x !== undefined) {
        const here = danger(m.x, m.z);
        m.among = !!here;
        if (here) { if (m.cross) m.cross.go = true; } else {
          if (m.cross?.go && (m.cross.wait += dt) > 0.6) m.cross = null;       // over, or not yet stepped down
          if (!m.cross) m.cross = crossing(m);
          if (m.cross && !m.cross.go) { m.cross.wait += dt; m.cross.go = freeToCross(m); if (m.cross.go) m.cross.wait = -1.6; stop = !m.cross.go; }
        }
        // Whatever the way says, nobody walks into a tram's side or steps out before one.
        if (!stop && boxes.length) {
          smooth(m, m.s + 0.8, 1.8, Q);
          const px = Q.x + (m.ax ?? 0), pz = Q.z + (m.az ?? 0);
          stop = !!inTram(px, pz, 0.35, m.cross?.go ? 0 : 1.2) && !inTram(m.x, m.z, 0.2);
        }
      }
      m.v += ((stop ? 0 : m.pace * (m.cross?.go ? 1.12 : 1)) - m.v) * Math.min(1, dt * (stop ? 9 : 5));
      if (!m.round && !m.past) m.s += m.v * dt;
      advance(m);
    }
    smooth(m, m.s, 1.8, Q);
    m.past = false;
    if (boxes.length || m.ax || m.az || m.cross?.go || m.among) {
      stepAside(boxes, Q.x, Q.z, m.heading ?? 0, m.v, aside);
      if (!aside.x && !aside.z) pastCar(m, aside);
      const ex = aside.x - (m.ax ??= 0), ez = aside.z - (m.az ??= 0), far = Math.hypot(ex, ez), go = Math.min(1, 1.9 * dt / Math.max(far, 1e-6));
      m.ax += ex * go; m.az += ez * go;
      Q.x += m.ax; Q.z += m.az;
    }
    const first = m.x === undefined;
    const o = about.length && !first ? about.find(o => Math.hypot(Q.x - o.x, Q.z - o.z) < o.r + 0.3) : null;
    if (o || m.round) wayRound(m, o, dt, aside);
    if (first) { const x = Q.x, z = Q.z; smooth(m, m.s + 0.6, 1.8, Q); m.heading = Math.atan2(Q.z - z, Q.x - x); Q.x = x; Q.z = z; m.x = x; m.z = z; }
    // A corner cut by the way's own geometry is walked at a walker's speed.
    const dx = Q.x - m.x, dz = Q.z - m.z, off = Math.hypot(dx, dz), way = Math.min(off, 2.4 * dt);
    if (way > 0.002) { m.heading += turnOf(Math.atan2(dz, dx), m.heading) * Math.min(1, dt * 6); m.x += dx / off * way; m.z += dz / off * way; }
    m.clip = m.v > 0.25 || way > 0.3 * dt ? 'walk' : 'stand';
    m.phase += m.clip === 'walk' ? way / stride(m.who) : dt / clips.stand;
  }

  // ---- the stops: off first, then on
  function stepStops(dt) {
    const list = trams?.()?.list ?? [];
    now.clear();
    for (const e of list) now.set(e.trip, e);
    for (const s of stops) {
      const was = s.tram?.trip;
      s.tram = null;
      for (const e of list) if (e.pose && (e.speed ?? 9) < 0.05 && (e.door ?? 1) > 0.7 && Math.hypot(e.x - s.x, e.z - s.z) < 9 && Math.cos(e.heading - s.heading) > 0.8 && !(e.held > 0.5)) s.tram = e;
      s.since = s.tram ? (s.tram.trip === was ? s.since + dt : 0) : 0;
      if (s.tram && s.tram.trip !== was) {
        const n = Math.round((0.8 + 5 * rnd()) * (0.4 + busyness(hour(), 0)));
        for (let i = 0; i < n; i++) people.push({ kind: 'off', ...newBody(), trip: s.tram.trip, door: Math.floor(rnd() * DOORS.length), after: 0.2 + i * 0.35 + rnd() * 0.6, stopAt: s, x: undefined, v: 0, pace: 1.1 + 0.3 * rnd(), clip: 'walk' });
      }
    }
  }
  // The tram someone gets on or off, as it is now (the layer makes its list anew with every frame); null once it has left.
  const now = new Map(), standing = trip => { const e = now.get(trip); return e?.pose && (e.speed ?? 9) < 0.15 && (e.door ?? 1) > 0.45 ? e : null; };
  const D = {};
  function walkTo(m, x, z, dt, pace) {
    const dx = x - m.x, dz = z - m.z, l = Math.hypot(dx, dz), go = Math.min(l, pace * dt);
    if (l > 0.01) { m.x += dx / l * go; m.z += dz / l * go; m.heading += turnOf(Math.atan2(dz, dx), m.heading) * Math.min(1, dt * 6); }
    m.v = go / Math.max(dt, 1e-3); m.clip = go > 0.2 * dt ? 'walk' : 'stand';
    m.phase += m.clip === 'walk' ? go / stride(m.who) : dt / clips.stand;
    return l - go;
  }
  function stepBoarder(m, dt) {
    const e = standing(m.trip);
    if (!e) {                                          // gone without them: they wait for the next
      if (m.inside) { m.kind = 'gone'; return; }
      m.kind = 'wait'; m.stop = m.to; m.stop.here++; m.clip = 'stand'; return;
    }
    doorAt(e.pose, m.door, m.inside ? 0.55 : 1.75, D);
    if (walkTo(m, D.x, D.z, dt, 1.35) < 0.08) { if (m.inside) m.kind = 'gone'; else m.inside = true; }
  }
  function stepAlighter(m, dt) {
    if (m.x === undefined) {
      const e = standing(m.trip);
      if (!e) { m.kind = 'gone'; return; }
      if ((m.after -= dt) > 0) return;
      doorAt(e.pose, m.door, 0.7, D);
      m.x = D.x; m.z = D.z; m.heading = D.heading + Math.PI / 2;
      doorAt(e.pose, m.door, 2.05 + 1.1 * rnd(), D);
      m.gx = D.x; m.gz = D.z;
      return;
    }
    if (walkTo(m, m.gx, m.gz, dt, m.pace) > 0.1) return;
    if (m.join) {                                             // on the pavement now, as everybody
      const j = m.join, dir = rnd() < 0.5 ? 1 : -1;
      Object.assign(m, { kind: 'ped', r: j.r, s: dir > 0 ? j.s : j.e.len - j.s, path: [null, seg(j.e, dir, j.e.road ? dir * j.off : dir * j.off)], beside: 0, cross: null, boss: null, join: null });
      lead(m);
      return;
    }
    m.join = joinAt(m);
    if (m.join) { m.gx = m.join.x; m.gz = m.join.z; return; }
    if ((m.lost = (m.lost ?? 0) + 1) > 3) { m.kind = 'talk'; m.clip = rnd() < 0.5 ? 'phone' : 'stand'; m.leave = 40; return; }
    const a = m.stopAt.heading + (rnd() < 0.5 ? 0 : Math.PI), l = 3 + 6 * rnd(), x = m.x + Math.cos(a) * l, z = m.z + Math.sin(a) * l;
    if (openTo(x, z)) { m.gx = x; m.gz = z; }
  }
  // The nearest pavement or footway someone can walk to without crossing anything.
  function joinAt(m) {
    const found = [];
    for (const { e, side } of walkSides) {
      if (Math.hypot(e.xs[0] - m.x, e.zs[0] - m.z) > e.len + 30) continue;
      const p = nearestOn(e, m.x, m.z), r = rnd(), off = side < 0 ? pedOff(e, { r }, 1) : pedOff(e, { r }, side ? 1 : -1);
      if (p.off > 26) continue;
      pointOn(e, 1, Math.max(0.5, Math.min(e.len - 0.5, p.s)), off, D);
      const l = Math.hypot(D.x - m.x, D.z - m.z);
      let free = true;
      for (let d = 0.6; d < l && free; d += 0.7) { const x = m.x + (D.x - m.x) * d / l, z = m.z + (D.z - m.z) * d / l; free = !danger(x, z) && solid.over(x, z) < 1.6; }
      if (free) found.push({ e, r, off, s: Math.max(0.5, Math.min(e.len - 0.5, p.s)), x: D.x, z: D.z, l });
    }
    found.sort((a, b) => a.l - b.l);
    return found[Math.floor(rnd() * Math.min(3, found.length))] ?? null;
  }

  // And whoever has come there some other way is put at its edge.
  function around() {
    for (const m of people) {
      if (m.x === undefined || m.kind === 'board' || m.kind === 'off') continue;
      const o = about.find(o => Math.hypot(m.x - o.x, m.z - o.z) < o.r);
      if (!o) continue;
      const dx = m.x - o.x, dz = m.z - o.z, l = Math.hypot(dx, dz) || 1;
      m.x = o.x + dx / l * o.r; m.z = o.z + (dz / l || 1e-3) * o.r;
    }
  }

  function stepPeople(dt) {
    const aside = {};
    stepStops(dt);
    for (const m of people) {
      if (m.kind === 'ped') stepWalker(m, dt, aside);
      else if (m.kind === 'roam') stepRoamer(m, dt, aside);
      else if (m.kind === 'talk' || m.kind === 'tail') { m.phase += dt / (clips[m.clip] ?? clips.stand); if (m.leave !== undefined && (m.leave -= dt) < 0 && hidden(m.x, m.z, 60)) m.kind = 'gone'; }
      else if (m.kind === 'off') stepAlighter(m, dt);
      else if (m.kind === 'board') stepBoarder(m, dt);
      else if (m.kind === 'wait') {
        m.phase += dt / (clips[m.clip] ?? clips.stand);
        const s = m.stop;
        if (s.tram && m.patience < 0.8 && s.since > 0.4 + 1.6 * m.patience) {
          let door = 0, d = Infinity;
          for (let k = 0; k < DOORS.length; k++) { doorAt(s.tram.pose, k, 1.75, D); const l = Math.hypot(D.x - m.x, D.z - m.z); if (l < d) { d = l; door = k; } }
          if (d < 11) { m.kind = 'board'; m.trip = s.tram.trip; m.door = door; m.inside = false; m.to = s; s.here--; m.stop = null; }
        }
      }
    }
    around();
    // A tram's side sweeps out in a bend: whoever stands there gives way to it, step by step, and is never inside it.
    if (boxes.length) for (const m of people) if (m.x !== undefined && m.kind !== 'board' && m.kind !== 'off') {
      for (const b of boxes) {
        const dx = m.x - b.x, dz = m.z - b.z;
        if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
        const a = dx * b.fx + dz * b.fz, off = dz * b.fx - dx * b.fz, deep = 1.5 - Math.abs(off);
        if (deep <= 0 || Math.abs(a) > b.half + 0.3) continue;
        const go = Math.min(deep, 3 * dt) * (off < 0 ? -1 : 1);
        m.x -= b.fz * go; m.z += b.fx * go;
        if (m.kind === 'ped') { m.ax = (m.ax ?? 0) - b.fz * go; m.az = (m.az ?? 0) + b.fx * go; }
        break;
      }
    }
    for (let i = people.length - 1; i >= 0; i--) {
      const m = people[i];
      if (m.kind === 'gone' || (m.x !== undefined && Math.hypot(m.x - centre.x, m.z - centre.z) > R + 40)) { drop(m); people.splice(i, 1); }
    }
  }

  let filled = false;                              // the square has its people
  function populate(first) {
    const busy = busyness(hour(), Math.hypot(centre.x, centre.z)), k = small ? 0.5 : 1;
    const roads = carEdges.reduce((n, e) => n + e.len * BUSY[e.cls], 0), walks = walkSides.reduce((n, w) => n + w.e.len, 0);
    count.cars = Math.round(Math.min(95, roads / 95) * k * Math.min(1, busy * 1.2));
    count.walkers = Math.round(Math.min(360, walks / 26) * k * busy);
    for (let i = 0; i < (first ? 1200 : 6) && cars.length < count.cars; i++) newCar(first);
    let on = 0;
    for (const m of people) on += m.kind === 'ped';
    for (let i = 0; i < (first ? 1500 : 6) && on < count.walkers; i++) on += newWalker(first) ? 1 : 0;
    if (solid.ready && Math.hypot(centre.x - MIDDLE.x, centre.z - MIDDLE.z) < R) {
      const here = { roam: 0, talk: 0, tail: 0 }, most = crowdOf(busyness(hour(), 0), small ? 0.45 : 1);
      for (const m of people) if (m.kind in here) here[m.kind]++;
      const open = !filled || hidden(MIDDLE.x, MIDDLE.z, 170);              // nobody appears out of thin air
      if (open) { filled = true; for (const kind in here) for (let i = 0; i < 200 && here[kind] < most[kind]; i++) here[kind] += newOnSquare(kind); }
    } else filled = false;
    for (const s of stops) {
      const n = Math.round((2 + 9 * s.seed) * busy * (small ? 0.6 : 1));
      if (first || !s.filled) { s.filled = true; for (let i = 0; i < n * 2 && s.here < n; i++) newWaiting(s); }
      else if (s.here < n && !s.tram && rnd() < 0.05 && hidden(s.x, s.z, 90)) newWaiting(s);
    }
  }
  function tick(dt) {
    tramBoxes();
    if ((sinceDue += dt) > 0.12) { sinceDue = 0; tramTimes(); carTimes(); }
    stepCars(dt); stepPeople(dt);
  }
  return {
    cars, people, count,
    get parked() { return parked; }, get stops() { return stops; }, get graph() { return graph; }, get centre() { return centre; }, get carEdges() { return carEdges; }, get boxes() { return boxes; },
    // at: the point the visitor looks from or at; dt: seconds since the last step.
    step(at, dt) {
      const jumped = !centre || Math.hypot(at.x - centre.x, at.z - centre.z) > R * 1.2;
      if (jumped) { for (const m of [...cars, ...people]) drop(m); cars.length = people.length = 0; stops = []; }
      if (jumped || Math.hypot(at.x - centre.x, at.z - centre.z) > 60) {
        survey(at.x, at.z);
        about = things().filter(o => Math.hypot(o.x - at.x, o.z - at.z) < R + 70);
        if (jumped) { populate(true); tramBoxes(); tramTimes(); for (let i = 0; i < 60; i++) { carTimes(); stepCars(0.1); } }
      }
      tick(dt);
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        if (Math.hypot(c.x - centre.x, c.z - centre.z) > R + 60 || (c.slow > 45 && hidden(c.x, c.z, 200))) { drop(c); cars.splice(i, 1); }
      }
      populate(false);
    },
    // The houses are known now: the pavements' widths, the parked cars and those who wait are set by them.
    housed() {
      for (const e of graph.edges.values()) e.free = null;
      park(centre.x, centre.z);
      for (const m of people) if (m.kind === 'wait' && solid.over(m.x, m.z) > 1.5) m.kind = 'gone';
    },
    danger, openTo, tramDue, carDue,
  };
}
