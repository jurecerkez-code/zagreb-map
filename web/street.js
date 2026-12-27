// The life in the streets of the real look: people on the pavements, at the stops and in the trams, cars driving and
// cars parked. Nobody publishes where people walk or cars drive, so all of it is a simulation on the mapped ways
// (OpenStreetMap), and the page says so; only the trams are the real ones.
//
// Everything lives in a window round the eye. The ways in it are cut at their junctions into edges; a driver or a
// walker follows a path of three edges (behind, under, ahead) at its own distance from the middle line, and the corner
// between two of them is where the two offset lines really meet, so a right turn is short and a left one long. Cars
// keep to the right, follow each other by the intelligent driver model, let one arm of a crossing go at a time, and
// stop for people and trams; people stay out of the houses (a picture of the roofs from above says where those are),
// wait at the stops and get in when their tram stands there.
import { makeWires } from './wires.js';
import { loadPeople, makeCrowd, dress, gripOf, CLIPS } from './people.js';
import { loadCars, makeFleet, paintOf, LAMPS, BRAKE } from './cars.js';
import { indexWays } from './carpet.js';
import { MOVER_LAYER } from './real.js';
import { MIDDLE, OBSTACLES, somewhere, aim, knot, crowdOf } from './square.js';

const CARS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const WALKS = new Set(['footway', 'pedestrian', 'path', 'steps']);
const SPEED = { primary: 13.5, secondary: 12.5, tertiary: 11, residential: 8, unclassified: 9, living_street: 4 };
const BUSY = { primary: 3.2, secondary: 2.6, tertiary: 1.7, residential: 0.7, unclassified: 0.6, living_street: 0.4 };
const PARKED = new Set(['tertiary', 'residential', 'living_street', 'unclassified']);
export const SOLID_LAYER = 7;
const R = 300, CELL = 200, TAU = Math.PI * 2;
export const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123; return x - Math.floor(x); };

// ---------- the ways as edges between junctions ----------
// known: edges of the window before, by id, kept as they are so that whoever is on them stays on them.
export function streetGraph(ways, pts, cells, x, z, r, known = new Map()) {
  const near = new Set();
  for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) {
    for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const i of cells.get(a * 4096 + b) ?? []) near.add(i);
  }
  const at = k => `${Math.round(pts[2 * k] * 4)},${Math.round(pts[2 * k + 1] * 4)}`;
  const arms = new Map(), rails = [];
  for (const i of near) {
    const w = ways[i], car = CARS.has(w.cls);
    if (w.cls === 'tram') { for (let k = w.o; k < w.o + w.c - 1; k++) rails.push([pts[2 * k], pts[2 * k + 1], pts[2 * k + 2], pts[2 * k + 3]]); continue; }
    if (!car && !WALKS.has(w.cls)) { near.delete(i); continue; }
    for (let k = w.o; k < w.o + w.c; k++) arms.set(at(k), (arms.get(at(k)) ?? 0) + (k === w.o || k === w.o + w.c - 1 ? 1 : 2));
  }
  const edges = new Map(), nodes = new Map();
  const node = (key, half) => { let n = nodes.get(key); if (!n) nodes.set(key, n = { key, arms: [], roads: 0, half: 0, hold: null, queue: 0 }); n.half = Math.max(n.half, half); return n; };
  for (const i of near) {
    const w = ways[i];
    if (w.cls === 'tram') continue;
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
        const car = CARS.has(w.cls);
        e = { id, seed: hash(i, start), cls: w.cls, car, half: car ? w.w / 2 : Math.max(w.w, 1.8) / 2, xs, zs, cum, len: cum[n - 1], a: at(start), b: at(k), oneway: 0, park: 0, free: null };
      }
      if (e.len < 0.3) continue;
      edges.set(id, e);
      for (const [key, dir] of [[e.a, 1], [e.b, -1]]) { const n = node(key, e.car ? e.half : 0); n.arms.push({ e, dir }); if (e.car) n.roads++; }
    }
  }
  for (const e of edges.values()) if (e.car && !known.has(e.id)) lanes(e, edges, rails);
  return { edges, nodes, rails };
}

const mid = e => pointOn(e, 1, e.len / 2, 0, {});
// A street's lanes. Two carriageways of one street are mapped as two ways side by side: the other one lies on a
// driver's left, which says which way each runs. Parked cars take one side of the quieter streets.
export function lanes(e, edges, rails) {
  const m = mid(e), fx = Math.cos(m.heading), fz = Math.sin(m.heading);
  if (['primary', 'secondary', 'tertiary'].includes(e.cls) && e.len > 12) {
    for (const o of edges.values()) {
      if (o === e || !o.car || o.cls !== e.cls || o.len < 12) continue;
      const p = nearestOn(o, m.x, m.z);
      if (!p || p.off < 6 || p.off > 32 || Math.abs(Math.cos(p.heading - m.heading)) < 0.97) continue;
      const side = (p.x - m.x) * -fz + (p.z - m.z) * fx;      // to the right of the way's own direction: positive
      if (Math.abs(side) > 0.9 * p.off) { e.oneway = side < 0 ? 1 : -1; break; }
    }
  }
  const nearRail = rails.some(r => { const p = near2(r, m.x, m.z); return p < e.half + 1.4; });
  if (PARKED.has(e.cls) && e.half >= 2.7 && !nearRail && e.len > 26) e.park = e.seed < 0.5 ? 1 : -1;
  e.rail = nearRail;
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

// ---------- driving ----------
// The intelligent driver model: what a driver with speed v and wish v0 does behind something `gap` metres ahead at speed u.
export function idm(v, v0, gap, u, { a = 1.5, b = 2.0, T = 1.25, s0 = 1.6 } = {}) {
  const want = s0 + Math.max(0, v * T + v * (v - u) / (2 * Math.sqrt(a * b)));
  const free = 1 - Math.pow(v / Math.max(0.1, v0), 4);
  return Math.max(-7, a * (free - (gap < 1e8 ? (want / Math.max(0.3, gap)) ** 2 : 0)));
}

// ---------- where the houses stand: the city's roofs from straight above, read back once a window ----------
function makeSolid({ THREE, renderer, scene, before, after, surfaceAt, size = 768 }) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  const out = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const cam = new THREE.OrthographicCamera(), flat = new THREE.Scene(), eye = new THREE.Camera(), clear = new THREE.Color();
  cam.layers.set(SOLID_LAYER);
  const FAR = 1600, TOP = 1300;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: rt.depthTexture } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D d; void main() { float v = texture2D(d, u).r * 65535.0; gl_FragColor = vec4(floor(v / 256.0) / 255.0, mod(floor(v), 256.0) / 255.0, 0.0, 1.0); }' }));
  quad.frustumCulled = false;
  flat.add(quad);
  let at = null, grid = null, busy = false;
  return {
    get ready() { return !!grid; },
    async look(x, z, r) {
      if (busy) return false;
      busy = true;
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0; cam.far = FAR;
      cam.position.set(x, TOP, z); cam.up.set(0, 0, -1); cam.lookAt(x, 0, z);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), tone = renderer.toneMapping;
      renderer.getClearColor(clear);
      before();
      try {
        renderer.setRenderTarget(rt); renderer.clear(true, true, false); renderer.render(scene, cam);
      } finally { after(); }
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(out); renderer.render(flat, eye);
      renderer.toneMapping = tone;
      renderer.setRenderTarget(old); renderer.setClearColor(clear, alpha);
      const px = new Uint8Array(size * size * 4);
      try { await renderer.readRenderTargetPixelsAsync(out, 0, 0, size, size, px); } finally { busy = false; }
      grid = px; at = { x, z, r };
      return true;
    },
    // Metres of house over the ground at (x, z); 0 on the open street or outside the picture.
    over(x, z) {
      if (!grid) return 0;
      const i = Math.floor((x - at.x + at.r) / (2 * at.r) * size), j = Math.floor((at.z + at.r - z) / (2 * at.r) * size);
      if (i < 0 || j < 0 || i >= size || j >= size) return 0;
      const k = (j * size + i) * 4, d = (grid[k] * 256 + grid[k + 1]) / 65535;
      return d > 0.9995 ? 0 : Math.max(0, TOP - d * FAR - surfaceAt(x, z));
    },
  };
}

// ---------- the seats of a TMK 2200, as blender/tmk2200.py builds them ----------
// [section, forward, left, faces]: a pair of seats each.
const PAIRS = [
  [0, -2.75, 0.70, 1], [0, -1.95, 0.70, 1], [0, -0.55, 0.70, -1], [0, 0.35, 0.70, 1], [0, -2.75, -0.70, 1], [0, -1.95, -0.70, 1], [0, -0.75, -0.70, 1],
  ...[1, 3].flatMap(s => [[s, -2.3, 0.70, 1], [s, -1.5, 0.70, 1], [s, 1.5, 0.70, -1], [s, 2.3, 0.70, -1], [s, -0.38, -0.70, 1], [s, 0.42, -0.70, -1]]),
  [2, -0.95, 0.70, 1], [2, 0.95, 0.70, -1], [2, -0.95, -0.70, 1], [2, 0.95, -0.70, -1],
  [4, -1.5, 0.70, 1], [4, -0.7, 0.70, 1], [4, 0.1, 0.70, 1], [4, 0.9, 0.70, 1], [4, -1.5, -0.70, 1], [4, -0.7, -0.70, 1], [4, 0.1, -0.70, 1], [4, 0.9, -0.70, 1]];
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
export const SEATS = PAIRS.flatMap(([s, x, y, f]) => [-0.222, 0.222].map(dy => ({ s, x, y: y + dy, f })));
const STANDS = [[0, 1.35, 0.42, -0.4], [0, 1.15, -0.62, 1.9], [0, -1.25, 0.05, 3.0], [1, 0.05, 0.35, 1.2], [1, 1.05, -0.35, -2.0], [1, -1.0, 0.05, 0.3], [2, 0.0, 0.25, 1.7], [3, 0.0, 0.4, 0.8], [3, -1.05, -0.05, 2.6],
  [4, 2.0, 0.1, 0.6], [4, 1.75, -0.55, 1.4]].map(([s, x, y, h]) => ({ s, x, y, h }));
// The straps hang from the two rails over the aisle's sides, as blender/tmk2200.py interior() hangs them.
const RAIL_Y = 0.56, SECTION = [[-3.45, 0.98], [-3.15, 3.15], [-1.8, 1.8], [-3.15, 3.15], [-2.23, 3.45]];
export const STRAPS = SECTION.map(([a, b]) => { const l = []; for (let x = a + 0.62; x < b - 0.4; x += 0.78) l.push(x); return l; });
// Where someone stands to hold the strap nearest (x, y) of section s, turned to that side's windows but for `turn`;
// grip: gripOf the body, at its size.
export function atStrap({ s, x, y }, turn, grip, size = 1) {
  const sx = STRAPS[s].reduce((b, q) => (Math.abs(q - x) < Math.abs(b - x) ? q : b)), side = y >= 0 ? 1 : -1, h = -side * Math.PI / 2 + turn;
  const g = grip.map(v => v * size);
  return { s, x: sx - g[2] * Math.cos(h) - g[0] * Math.sin(h), y: side * RAIL_Y + g[2] * Math.sin(h) - g[0] * Math.cos(h), h };
}
export const SEAT_TOP = 0.86, FLOOR = 0.35;

// How busy the streets are, by Zagreb's clock and how far from the main square.
export function busyness(hour, away) {
  const h = [0.16, 0.10, 0.07, 0.06, 0.10, 0.30, 0.65, 0.95, 1, 0.9, 0.9, 0.95, 1, 1, 1, 1, 1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.26];
  const a = h[Math.floor(hour) % 24], b = h[(Math.floor(hour) + 1) % 24];
  return (a + (b - a) * (hour % 1)) * Math.max(0.22, 1 - Math.max(0, away - 900) / 4200);
}

export async function makeStreet({ THREE, renderer, scene, uniforms, surfaceAt, ways, pts, trams, before, after, small = false, models = 'models/', hour = () => 15 }) {
  const [folk, garage] = await Promise.all([loadPeople(models), loadCars(models)]);
  const crowd = makeCrowd({ THREE, uniforms, data: folk, caps: small ? [10, 60, 260] : [20, 120, 520], cast: 130, layer: MOVER_LAYER });
  const fleet = makeFleet({ THREE, uniforms, data: garage, caps: small ? [7, 30, 240] : [12, 60, 440], cast: 170, layer: MOVER_LAYER });
  const group = new THREE.Group();
  group.name = 'street';
  const wires = makeWires({ THREE, uniforms });
  group.add(crowd.group, fleet.group, wires.group);
  const cells = indexWays(ways, pts), solid = makeSolid({ THREE, renderer, scene, before, after, surfaceAt });
  // The dark under a car and round a pair of shoes: without it everything floats.
  const BLOBS = 700, blobGeo = new THREE.InstancedBufferGeometry();
  blobGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
  blobGeo.setIndex([0, 2, 1, 0, 3, 2]);
  const blobAt = new THREE.InstancedBufferAttribute(new Float32Array(BLOBS * 4), 4), blobHow = new THREE.InstancedBufferAttribute(new Float32Array(BLOBS * 4), 4);
  for (const [n, a] of [['aAt', blobAt], ['aHow', blobHow]]) { a.setUsage(THREE.DynamicDrawUsage); blobGeo.setAttribute(n, a); }
  const blobs = new THREE.Mesh(blobGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'attribute vec4 aAt, aHow; varying vec2 q; varying vec3 h; void main() { q = position.xz * (aHow.xy + 0.35); h = aHow.xyz; float c = cos(aAt.w), s = sin(aAt.w); vec3 p = aAt.xyz + vec3(c * q.x - s * q.y, 0.035 + aHow.w * q.x, s * q.x + c * q.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying vec2 q; varying vec3 h; void main() { vec2 e = abs(q) - h.xy + 0.30; float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0); gl_FragColor = vec4(0.0, 0.0, 0.0, h.z * smoothstep(0.62, -0.25, d)); }' }));
  blobs.frustumCulled = false; blobs.renderOrder = 2; blobs.name = 'contact';
  group.add(blobs);
  group.visible = false;      // until its first step
  scene.add(group);

  let graph = { edges: new Map(), nodes: new Map(), rails: [] }, centre = null, parked = [], stops = [], carEdges = [], walkEdges = [], solidAt = null;
  const cars = [], people = [];
  let seq = 1, rnd = Math.random;
  const pickBy = (list, w) => { let n = 0; for (const l of list) n += w(l); let r = rnd() * n; for (const l of list) if ((r -= w(l)) <= 0) return l; return list[list.length - 1]; };

  // ---- how wide the open pavement is beside each edge
  const STEP = 5;
  function freeOf(e) {
    if (e.free || !solid.ready) return e.free;
    const n = Math.ceil(e.len / STEP) + 1, f = [new Float32Array(n), new Float32Array(n)], p = {};
    for (let i = 0; i < n; i++) {
      for (const side of [0, 1]) {
        let o = e.car ? e.half + 0.3 : 0;
        const most = e.car ? e.half + 3.4 : e.half;
        for (; o < most; o += 0.3) { pointOn(e, 1, Math.min(e.len, i * STEP), side ? o : -o, p); if (solid.over(p.x, p.z) > 1.6) break; }
        f[side][i] = Math.max(e.car ? e.half + 0.25 : 0, Math.min(o, most) - 0.5);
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
    graph = streetGraph(ways, pts, cells, x, z, R + 120, graph.edges);
    centre = { x, z };
    carEdges = []; walkEdges = [];
    for (const e of graph.edges.values()) (e.car ? carEdges : walkEdges).push(e);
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
        const seed = e.seed * 9973 + i, c = look(seed), l = garage.cars[c.body].l;
        s += l / 2 + 0.55 + 0.7 * hash(seed, 7);
        if (s > e.len - 9) break;
        if (hash(seed, 6) < 0.80) {
          const dir = hash(seed, 8) < 0.88 ? e.park : -e.park, along = dir > 0 ? s : e.len - s, off = dir * e.park * (e.half - 0.98 + 0.10 * (hash(seed, 9) - 0.5));
          pointOn(e, dir, along - 1.3, off, p); pointOn(e, dir, along + 1.3, off, q);
          const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
          if (solid.over(mx, mz) < 1.5 && solid.over(p.x, p.z) < 1.5 && solid.over(q.x, q.z) < 1.5 && !graph.rails.some(r => near2(r, mx, mz) < 2.4)) {
            const y0 = surfaceAt(p.x, p.z), y1 = surfaceAt(q.x, q.z);
            parked.push({ ...c, x: mx, z: mz, y: (y0 + y1) / 2, heading: Math.atan2(q.z - p.z, q.x - p.x), pitch: (y1 - y0) / 2.6, run: hash(seed, 5) * 9, steer: (hash(seed, 10) - 0.5) * 0.3 });
          }
        }
        s += l / 2;
      }
    }
  }

  // ---- the wires over the tracks, once the houses they are tied to are known
  function hang() {
    const kerb = (x, z) => { for (const e of carEdges) if (Math.hypot(e.xs[0] - x, e.zs[0] - z) < e.len + 12 && nearestOn(e, x, z).off < e.half + 0.25) return false; return true; };
    wires.build(graph.rails, { over: (x, z) => solid.over(x, z), ground: surfaceAt, clear: kerb });
  }

  // ---- the stops in the window, each with its waiting people's places
  function findStops(x, z) {
    const net = trams?.()?.net, list = trams?.()?.list ?? [], found = new Map(stops.filter(s => Math.hypot(s.x - x, s.z - z) < R).map(s => [s.key, s]));
    for (const e of list) {
      for (let d = e.d, n = 0; n < 4; n++) {
        const next = net.nextStopAt(e.trip, d);
        if (!next || next.d > net.lengthOf(e.trip) - 1) break;
        d = next.d + 1;
        const p = net.pointAt(net.shapeOf(e.trip), next.d);
        if (Math.hypot(p.x - x, p.z - z) > R) continue;
        const key = `${next.name}|${Math.round(p.x / 25)},${Math.round(p.z / 25)}|${Math.round(p.heading / 1.2)}`;
        if (!found.has(key)) found.set(key, { key, name: next.name, x: p.x, z: p.z, heading: p.heading, seed: hash(p.x, p.z), here: 0 });
      }
    }
    stops = [...found.values()];
  }
  // A place to wait: beside the track the length of a tram ahead and behind, off the rails and out of the walls.
  function waitAt(s, k) {
    for (let t = 0; t < 6; t++) {
      const a = (hash(s.seed * 991 + k, t) - 0.5) * 24, off = 2.15 + 2.1 * hash(s.seed * 77 + k, t + 9) ** 1.5;
      const x = s.x + Math.cos(s.heading) * a - Math.sin(s.heading) * off, z = s.z + Math.sin(s.heading) * a + Math.cos(s.heading) * off;
      if (solid.over(x, z) < 1.5 && !graph.rails.some(r => near2(r, x, z) < 1.75) && !people.some(p => p.stop === s && Math.hypot(p.x - x, p.z - z) < 0.7)) return { x, z, face: s.heading - Math.PI / 2 + (hash(k, 3) - 0.5) * 1.9 };
    }
    return null;
  }

  // ---- paths
  const seg = (e, dir, off) => ({ e, dir, off, s0: 0, s1: e.len });
  function join(a, b) { const [p, q] = corner(a.e, a.dir, a.off, b.e, b.dir, b.off); a.s1 = a.e.len + p; b.s0 = q; }
  const endOf = p => graph.nodes.get(p.dir > 0 ? p.e.b : p.e.a);
  function onward(p, mover) {
    const n = endOf(p);
    if (!n) return null;
    const ped = mover.kind === 'ped', h = pointOn(p.e, p.dir, p.e.len, 0, A).heading;
    const list = n.arms.filter(a => (ped || a.e.car) && !(a.e === p.e) && (ped || !a.e.oneway || a.e.oneway === a.dir));
    if (!list.length) return seg(p.e, -p.dir, ped ? -p.off : laneOff(p.e, -p.dir, mover.r));
    const next = pickBy(list, a => {
      const t = Math.cos(pointOn(a.e, a.dir, 0, 0, B).heading - h);
      if (ped) return (a.e.car ? 1 : 1.6) * (t < -0.6 ? 0.1 : 1);
      const deadEnd = (graph.nodes.get(a.dir > 0 ? a.e.b : a.e.a)?.roads ?? 0) < 2;
      return (BUSY[a.e.cls] ?? 0.5) * (t > 0.8 ? 3 : t < -0.5 ? 0.03 : 0.8) * (deadEnd ? 0.04 : 1);
    });
    return seg(next.e, next.dir, ped ? pedOff(next.e, mover, Math.sign(p.off) || 1) : laneOff(next.e, next.dir, mover.r));
  }
  const pedOff = (e, m, side) => (e.car ? side * (e.half + 0.75 + m.r * 2.0) : (m.r * 2 - 1) * Math.max(0, e.half - 0.35));
  function lead(m) {                             // keep an edge ahead
    if (!m.path[2]) { m.path[2] = onward(m.path[1], m); if (m.path[2]) join(m.path[1], m.path[2]); }
  }
  function advance(m) {
    lead(m);
    if (m.path[2] && m.s > m.path[1].s1) {
      m.s = m.path[2].s0 + (m.s - m.path[1].s1);
      m.path = [m.path[1], m.path[2], null];
      lead(m);
    }
  }
  const P = {};
  function sample(m, s, out) {
    let p = m.path[1];
    if (s > p.s1 && m.path[2]) { s = m.path[2].s0 + s - p.s1; p = m.path[2]; }
    else if (s < p.s0 && m.path[0]) { s = m.path[0].s1 + s - p.s0; p = m.path[0]; }
    return pointOn(p.e, p.dir, s, m.kind === 'ped' ? walkOff(p.e, p.dir, s, p.off) + (m.beside ?? 0) : p.off, out);
  }
  function smooth(m, s, w, out) {
    let x = 0, z = 0;
    for (let i = -2; i <= 2; i++) { sample(m, s + i * w / 2, P); x += P.x; z += P.z; }
    out.x = x / 5; out.z = z / 5;
    return out;
  }
  function drop(m) { for (const n of m.holds ?? []) { n.hold?.cars.delete(m); if (n.hold && !n.hold.cars.size) n.hold = null; } if (m.stop) m.stop.here--; }

  // ---- newcomers
  const seen = new THREE.Frustum(), mat = new THREE.Matrix4(), ball = new THREE.Sphere();
  let eye = null;
  const hidden = (x, z, far) => { const d = Math.hypot(x - eye.position.x, z - eye.position.z); ball.center.set(x, surfaceAt(x, z) + 1, z); ball.radius = 3; return d > far || !seen.intersectsSphere(ball); };
  function newCar(first) {
    if (!carEdges.length) return false;
    const e = pickBy(carEdges, q => q.len * BUSY[q.cls]), dir = e.oneway || (rnd() < 0.5 ? 1 : -1), id = seq++, s = rnd() * e.len;
    pointOn(e, dir, s, 0, P);
    if (Math.hypot(P.x - centre.x, P.z - centre.z) > R || (!first && !hidden(P.x, P.z, 190))) return false;
    const r = rnd(), v0 = SPEED[e.cls] * (0.85 + 0.25 * rnd());
    const c = { kind: 'car', id, r, ...look(id * 1.618), path: [null, seg(e, dir, laneOff(e, dir, r)), null], s, v: first ? v0 * 0.7 : v0 * 0.6, wish: 0.86 + 0.24 * rnd(), run: rnd() * 5, steer: 0, pitch: 0, roll: 0, holds: new Set(), acc: 0, slow: 0 };
    c.len = garage.cars[c.body].l;
    if (cars.some(o => o.path[1].e === e && o.path[1].dir === dir && Math.abs(o.s - s) < (o.len + c.len) / 2 + 5)) return false;
    lead(c);
    cars.push(c);
    return true;
  }
  function newWalker(first) {
    const pool = [...walkEdges, ...carEdges];
    if (!pool.length) return false;
    const e = pickBy(pool, q => q.len * (q.cls === 'pedestrian' ? 6 : q.car ? 2.2 : q.cls === 'path' ? 0.4 : 1.3)), s = rnd() * e.len;
    pointOn(e, 1, s, 0, P);
    if (Math.hypot(P.x - centre.x, P.z - centre.z) > R * 0.8 || (!first && !hidden(P.x, P.z, 130))) return false;
    const pair = rnd() < 0.28 ? 2 : 1, dir = rnd() < 0.5 ? 1 : -1, side = rnd() < 0.5 ? 1 : -1, pace = 1.15 + 0.4 * rnd(), r = rnd();
    let boss = null;
    for (let i = 0; i < pair; i++) {
      const id = seq++, who = Math.floor(rnd() * folk.people.length), m = { kind: 'ped', id, who, look: dress(id, who), r, pace, path: [null, null, null], s, phase: rnd(), v: pace, beside: 0 };
      if (i) { m.boss = boss; m.beside = 0.68; m.path = boss.path; }
      else { m.path[1] = seg(e, dir, pedOff(e, m, side)); lead(m); boss = m; }
      people.push(m);
    }
    return true;
  }
  function newWaiting(s) {
    const id = seq++, w = waitAt(s, id % 9973);
    if (!w) return false;
    const who = Math.floor(rnd() * folk.people.length), r = rnd();
    s.here++;
    people.push({ kind: 'wait', id, who, look: dress(id, who), stop: s, x: w.x, z: w.z, heading: w.face, turn: w.face, clip: r < 0.34 ? 'phone' : r < 0.62 ? 'pockets' : 'stand', phase: rnd(), patience: rnd() });
    return true;
  }

  // ---- the main square (web/square.js)
  const openAt = (x, z) => solid.over(x, z) < 1.5 && !graph.rails.some(r => near2(r, x, z) < 1.9);
  function newOnSquare(kind) {
    if (kind === 'roam') {
      const at = somewhere(rnd), goal = somewhere(rnd);
      if (!at || !goal || !openAt(at.x, at.z)) return 0;
      const n = rnd() < 0.34 ? 2 : 1, pace = 1.0 + 0.45 * rnd();
      let boss = null;
      for (let i = 0; i < n; i++) {
        const id = seq++, who = Math.floor(rnd() * folk.people.length), m = { kind, id, who, look: dress(id, who), pace, v: pace, clip: 'walk', phase: rnd(), x: at.x + i * 0.4, z: at.z + i * 0.4, goal, heading: Math.atan2(goal.z - at.z, goal.x - at.x) };
        if (i) m.boss = boss; else boss = m;
        people.push(m);
      }
      return n;
    }
    const spots = knot(rnd, kind === 'tail', openAt);
    for (const s of spots) {
      const id = seq++, who = Math.floor(rnd() * folk.people.length), r = rnd();
      people.push({ kind, id, who, look: dress(id, who), x: s.x, z: s.z, heading: s.heading, clip: r < (kind === 'tail' ? 0.45 : 0.12) ? 'phone' : r < 0.6 ? 'pockets' : 'stand', phase: rnd() });
    }
    return spots.length;
  }
  function stepRoamer(m, dt, aside) {
    if (m.boss) {
      const b = m.boss;
      if (b.kind !== 'roam') { m.boss = null; return; }
      const gx = b.x - Math.sin(b.heading) * 0.66, gz = b.z + Math.cos(b.heading) * 0.66, dx = gx - m.x, dz = gz - m.z, way = Math.min(Math.hypot(dx, dz), 2.2 * dt), l = Math.hypot(dx, dz) || 1;
      m.x += dx / l * way; m.z += dz / l * way;
      m.heading = b.heading; m.v = b.v; m.clip = b.clip; m.phase += m.clip === 'walk' ? m.v * dt / crowd.strideOf(m.who) : dt / CLIPS.stand.s;
      return;
    }
    if (m.rest > 0) { m.rest -= dt; m.v = 0; } else {
      if (Math.hypot(m.goal.x - m.x, m.goal.z - m.z) < 1) { m.goal = somewhere(rnd) ?? m.goal; if (rnd() < 0.3) m.rest = 2 + 9 * rnd(); }
      aim(m.x, m.z, m.goal, aside);
      const nx = m.x + aside.x * 1.2, nz = m.z + aside.z * 1.2, shut = inTram(nx, nz, 0.9, 4), wall = !shut && solid.over(nx, nz) > 1.6;
      if (wall) m.goal = somewhere(rnd) ?? m.goal;
      m.v += ((shut || wall ? 0 : m.pace) - m.v) * Math.min(1, dt * 4);
      const h = Math.atan2(aside.z, aside.x), t = Math.atan2(Math.sin(h - m.heading), Math.cos(h - m.heading));
      m.heading += t * Math.min(1, dt * 3.5);
      m.x += Math.cos(m.heading) * m.v * dt; m.z += Math.sin(m.heading) * m.v * dt;
      for (const o of OBSTACLES) { const dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz); if (d < o.r) { m.x = o.x + dx / d * o.r; m.z = o.z + dz / d * o.r; } }
    }
    m.clip = m.v > 0.25 ? 'walk' : 'stand';
    m.phase += m.clip === 'walk' ? m.v * dt / crowd.strideOf(m.who) : dt / CLIPS.stand.s;
  }

  // ---- one step of everybody
  let boxes = [], doors = [], last = 0;
  function tramBoxes() {
    boxes = []; doors = [];
    const t = trams?.(), list = t?.list ?? [];
    for (const e of list) {
      if (!e.pose || Math.hypot(e.x - centre.x, e.z - centre.z) > R + 40) continue;
      for (const [i, f] of e.pose.sections.entries()) boxes.push({ x: f.x, z: f.z, fx: f.fx, fz: f.fz, half: [3.7, 3.5, 2.2, 3.5, 3.7][i] ?? 3.5, e, front: i === 0 });
    }
  }
  const inTram = (x, z, grow, soon = 0, heading = null) => tramAt(boxes, x, z, grow, soon, heading);

  function stepCars(dt) {
    const byLane = new Map(), key = p => p.e.id + (p.dir > 0 ? '+' : '-');
    for (const c of cars) { const k = key(c.path[1]); (byLane.get(k) ?? byLane.set(k, []).get(k)).push(c); }
    for (const l of byLane.values()) l.sort((a, b) => a.s - b.s);
    const road = new Map(), cell = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);
    for (const p of people) if (p.kind !== 'gone' && p.x !== undefined) { const k = cell(p.x, p.z); (road.get(k) ?? road.set(k, []).get(k)).push(p); }
    const Q = {};
    for (const c of cars) {
      const p = c.path[1], q = c.path[2], lane = byLane.get(key(p)), i = lane.indexOf(c);
      let v0 = (SPEED[p.e.cls] ?? 8) * c.wish, acc = 9;
      const behind = (gap, u) => { acc = Math.min(acc, idm(c.v, v0, gap, u)); };
      const o = lane[i + 1], left = p.s1 - c.s;
      if (o) behind(o.s - c.s - (o.len + c.len) / 2, o.v);
      else if (q) { const l = byLane.get(key(q))?.[0]; if (l && l !== c) behind(left + l.s - q.s0 - (l.len + c.len) / 2, l.v); }
      // The turn ahead is taken slowly, and a crossing one arm at a time.
      if (q) {
        const turn = Math.abs(Math.atan2(Math.sin(pointOn(q.e, q.dir, 0, 0, B).heading - pointOn(p.e, p.dir, p.e.len, 0, A).heading), Math.cos(B.heading - A.heading)));
        const vt = turn > 0.35 ? Math.max(3.2, 9.5 - 4.6 * turn) : 99;
        if (left < 40) v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 1.7 * Math.max(0, left - 4)));
        const n = endOf(p);
        if (n && n.roads >= 3 && left < 34) {
          const free = !n.hold || n.hold.from === p.e || n.hold.cars.has(c) || (turn < 0.4 && n.hold.straight && Math.cos(n.hold.heading - A.heading) < -0.8);
          if (free) { n.hold ??= { from: p.e, cars: new Set(), straight: turn < 0.4, heading: A.heading }; n.hold.cars.add(c); n.hold.straight &&= turn < 0.4; c.holds.add(n); }
          else behind(Math.max(0.1, left - n.half - 2.2 - c.len / 2), 0);
        }
      }
      for (const n of c.holds) if (n !== endOf(p) && c.s - p.s0 > c.len / 2 + n.half * 0.7) { n.hold?.cars.delete(c); if (n.hold && !n.hold.cars.size) n.hold = null; c.holds.delete(n); }
      // People and trams in the way.
      for (let d = c.len / 2 + 1; d < 24; d += 2.2) {
        sample(c, c.s + d, Q);
        let hit = null;
        for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) hit = (road.get(cell(Q.x + a * 4, Q.z + b * 4)) ?? []).find(m => Math.hypot(m.x - Q.x, m.z - Q.z) < 1.35);
        if (hit || inTram(Q.x, Q.z, 0.9, 2.5, c.heading ?? 0)) { behind(Math.max(0.1, d - c.len / 2 - 1.2), 0); break; }
      }
      acc = Math.min(acc, idm(c.v, v0, Infinity, 0));
      c.acc += (acc - c.acc) * Math.min(1, dt * 6);
      c.v = Math.max(0, c.v + acc * dt);
      if (c.v < 0.25 && acc < 0.05) c.v = 0;
      const ds = c.v * dt;
      c.s += ds; c.run += ds;
      c.slow = c.v < 0.3 ? c.slow + dt : 0;
      advance(c);
      if (!c.path[1]) continue;
      const base = garage.cars[c.body].axles, f = smooth(c, c.s + base[0], 4.4, {}), r = smooth(c, c.s + base[1], 4.4, {});
      const h = Math.atan2(f.z - r.z, f.x - r.x), ahead = smooth(c, c.s + base[0] + 1.6, 4.4, Q), wheel = Math.atan2(ahead.z - f.z, ahead.x - f.x) - h;
      const yf = surfaceAt(f.x, f.z), yr = surfaceAt(r.x, r.z), t = base[0] / (base[0] - base[1]);
      c.x = f.x + (r.x - f.x) * t; c.z = f.z + (r.z - f.z) * t; c.y = yf + (yr - yf) * t;
      const turnRate = c.heading === undefined ? 0 : Math.atan2(Math.sin(h - c.heading), Math.cos(h - c.heading)) / Math.max(dt, 1e-3);
      c.heading = h;
      c.steer += (Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(wheel), Math.cos(wheel)) * 1.4)) - c.steer) * Math.min(1, dt * 8);
      c.slope = (yf - yr) / (base[0] - base[1]);
      c.pitch = c.slope + Math.max(-0.02, Math.min(0.02, c.acc * 0.007));
      c.roll += (Math.max(-0.04, Math.min(0.04, turnRate * c.v * 0.006)) - c.roll) * Math.min(1, dt * 4);
    }
  }

  function stepPeople(dt) {
    const Q = {}, aside = {};
    for (const s of stops) {
      // The tram whose doors stand open here.
      s.tram = null;
      for (const b of boxes) if (b.front && b.fx * Math.cos(s.heading) + b.fz * Math.sin(s.heading) > 0.8 && Math.hypot(b.e.x - s.x, b.e.z - s.z) < 9 && (b.e.speed ?? 9) < 0.1) s.tram = b.e;
    }
    for (const m of people) {
      if (m.kind === 'ped') {
        if (m.boss) { if (m.boss.kind === 'ped') { m.path = m.boss.path; m.s = m.boss.s - 0.12; m.v = m.boss.v; } else m.boss = null; }
        else {
          sample(m, m.s + 1.3, Q);
          const wait = inTram(Q.x, Q.z, 1.1, 4) && !inTram(m.x ?? Q.x, m.z ?? Q.z, 0.5, 4);
          m.v += ((wait ? 0 : m.pace) - m.v) * Math.min(1, dt * 5);
          m.s += m.v * dt;
          advance(m);
        }
        smooth(m, m.s, 1.8, Q);
        if (boxes.length || m.ax || m.az) {
          stepAside(boxes, Q.x, Q.z, m.heading ?? 0, m.v, aside);
          const ex = aside.x - (m.ax ??= 0), ez = aside.z - (m.az ??= 0), far = Math.hypot(ex, ez), go = Math.min(1, 1.7 * dt / Math.max(far, 1e-6));
          m.ax += ex * go; m.az += ez * go;
          Q.x += m.ax; Q.z += m.az;
        }
        const dx = m.x === undefined ? 0 : Q.x - m.x, dz = m.x === undefined ? 0 : Q.z - m.z, way = Math.hypot(dx, dz);
        if (m.x === undefined) { smooth(m, m.s + 0.6, 1.8, P); m.heading = Math.atan2(P.z - Q.z, P.x - Q.x); }
        else if (way > 0.002) { const h = Math.atan2(dz, dx), t = Math.atan2(Math.sin(h - m.heading), Math.cos(h - m.heading)); m.heading += t * Math.min(1, dt * 6); }
        m.x = Q.x; m.z = Q.z;
        m.clip = m.v > 0.25 ? 'walk' : 'stand';
        m.phase += m.clip === 'walk' ? way / crowd.strideOf(m.who) : dt / CLIPS.stand.s;
      } else if (m.kind === 'roam') stepRoamer(m, dt, aside);
      else if (m.kind === 'talk' || m.kind === 'tail') m.phase += dt / CLIPS[m.clip].s;
      else if (m.kind === 'wait') {
        m.phase += dt / CLIPS[m.clip].s;
        if (m.stop.tram && m.patience < 0.8) { m.kind = 'board'; m.clip = 'walk'; m.stop.here--; m.to = m.stop; m.stop = null; }
      } else if (m.kind === 'board') {
        // To the nearest door's side of the track, and in.
        const h = m.to.heading, off = -(m.x - m.to.x) * Math.sin(h) + (m.z - m.to.z) * Math.cos(h), stepIn = 1.25 * dt;
        m.x += Math.sin(h) * stepIn; m.z -= Math.cos(h) * stepIn;
        m.heading += Math.atan2(Math.sin(h - Math.PI / 2 - m.heading), Math.cos(h - Math.PI / 2 - m.heading)) * Math.min(1, dt * 6);
        m.phase += stepIn / crowd.strideOf(m.who);
        if (off < 1.0) m.kind = 'gone';
      }
    }
    for (let i = people.length - 1; i >= 0; i--) {
      const m = people[i];
      if (m.kind === 'gone' || Math.hypot(m.x - centre.x, m.z - centre.z) > R + 40) { drop(m); people.splice(i, 1); }
    }
  }

  const want = { cars: 0, walkers: 0 };
  let filled = false;                              // the square has its people
  function populate(first) {
    const busy = busyness(hour(), Math.hypot(centre.x, centre.z)), k = small ? 0.5 : 1;
    const roads = carEdges.reduce((n, e) => n + e.len * BUSY[e.cls], 0), walks = walkEdges.reduce((n, e) => n + e.len, 0) + 2 * carEdges.reduce((n, e) => n + e.len, 0);
    want.cars = Math.round(Math.min(95, roads / 95) * k * Math.min(1, busy * 1.2));
    want.walkers = Math.round(Math.min(360, walks / 26) * k * busy);
    for (let i = 0; i < (first ? 900 : 6) && cars.length < want.cars; i++) newCar(first);
    let on = 0;
    for (const m of people) on += m.kind === 'ped';
    for (let i = 0; i < (first ? 1500 : 6) && on < want.walkers; i++) on += newWalker(first) ? 1 : 0;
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

  // ---- drawing
  function blob(i, x, y, z, h, a, b, k, slope = 0) {
    blobAt.array.set([x, y, z, h], i * 4); blobHow.array.set([a, b, k, slope], i * 4);
  }
  function draw(camera, riding) {
    const zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(Math.PI / 6), ex = camera.position.x, ey = camera.position.y, ez = camera.position.z;
    const night = uniforms.uNight.value > 0.5, over = uniforms.uOver?.value ?? 0;
    let n = 0;
    const list = [];
    const see = (o, r) => { ball.center.set(o.x, o.y + 0.9, o.z); ball.radius = r; return seen.intersectsSphere(ball); };
    fleet.begin(); crowd.begin();
    for (const [all, drives] of [[cars, true], [parked, false]]) {
      for (const c of all) {
        if (c.x === undefined) continue;
        const d = Math.hypot(c.x - ex, c.y - ey, c.z - ez);
        if (d * zoom > 520 || (d > 45 && !see(c, 3.2))) continue;
        list.push([d, c, drives]);
      }
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const [d, c, drives] of list) {
      const e = d * zoom;
      fleet.put(e < 14 ? 0 : e < 60 ? 1 : 2, c, drives ? LAMPS + (c.acc < -0.7 || (c.v < 0.2) ? BRAKE : 0) : 0, d < 110);
      if (n < BLOBS && e < 220) blob(n++, c.x, c.y, c.z, c.heading, c.len ? c.len / 2 - 0.1 : garage.cars[c.body].l / 2 - 0.1, garage.cars[c.body].w / 2 - 0.05, night ? 0.6 : 0.72, c.slope ?? c.pitch);
    }
    const folkIn = [];
    for (const m of people) {
      if (m.x === undefined) continue;
      m.y = surfaceAt(m.x, m.z);
      const d = Math.hypot(m.x - ex, m.y - ey, m.z - ez);
      if (d * zoom > 420 || !see(m, d < 40 ? 6 : 1.2)) continue;
      folkIn.push([d, m]);
    }
    for (const [d, r] of riders(camera, riding)) folkIn.push([d, r]);
    folkIn.sort((a, b) => a[0] - b[0]);
    for (const [d, m] of folkIn) {
      const e = d * zoom * (m.aboard ? 1.6 : 1);
      crowd.put(e < 8 ? 0 : e < 34 ? 1 : 2, m.who, m.clip, m.phase, m.x, m.y, m.z, m.heading, m.look, m.aboard ? 1 : 0, d < 70 && !m.aboard);
      if (!m.aboard && n < BLOBS && e < 90) blob(n++, m.x, m.y, m.z, m.heading, 0.10, 0.17, over || night ? 0.42 : 0.5);
    }
    fleet.end(); crowd.end();
    blobGeo.instanceCount = n; blobs.visible = n > 0;
    for (const a of [blobAt, blobHow]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }

  // Who sits and stands in the trams near the eye: the same people for as long as the tram runs.
  const cabins = new Map(), grips = [];
  function cabin(trip) {
    let c = cabins.get(trip);
    if (c) return c;
    const full = 0.34 + 0.34 * hash(trip, 1);
    c = [];
    SEATS.forEach((s, i) => { if (hash(trip, i + 10) < full) { const who = Math.floor(hash(trip, i + 90) * folk.people.length); c.push({ seat: i, s, who, clip: hash(trip, i + 170) < 0.42 ? 'sitPhone' : 'sit', phase: hash(trip, i + 250), look: dress(trip * 31 + i, who) }); } });
    const taken = new Set();
    STANDS.forEach((s, i) => {
      if (hash(trip, i + 330) >= full * 0.9) return;
      const who = Math.floor(hash(trip, i + 360) * folk.people.length), look = dress(trip * 37 + i, who), holds = hash(trip, i + 390) < 0.7;
      const at = holds ? atStrap(s, (hash(trip, i + 450) - 0.5) * 1.1, grips[who] ??= gripOf(folk.people[who].joints, folk.parents), look.size) : s;
      const key = `${at.s},${Math.round(at.x)},${at.y > 0}`;
      if (taken.has(key)) return;                             // two do not share a strap
      taken.add(key);
      c.push({ seat: -1, s: at, who, clip: holds ? 'rail' : 'phone', phase: hash(trip, i + 420), look });
    });
    cabins.set(trip, c);
    if (cabins.size > 40) cabins.delete(cabins.keys().next().value);
    return c;
  }
  function riders(camera, riding) {
    const out = [], t = trams?.(), now = performance.now() / 1000;
    for (const e of t?.list ?? []) {
      if (!e.pose) continue;
      const away = Math.hypot(e.x - camera.position.x, e.z - camera.position.z), own = riding && riding.trip === e.trip;
      if (away > 70) continue;
      for (const r of cabin(e.trip)) {
        if (own && r.seat >= 0 && r.seat === riding.seat) continue;
        const f = e.pose.sections[r.s.s], h = Math.hypot(f.fx, f.fz) || 1, rx = -f.fz / h, rz = f.fx / h, up = r.seat >= 0 ? SEAT_TOP : FLOOR;
        const x = f.x + f.fx * r.s.x - rx * r.s.y, z = f.z + f.fz * r.s.x - rz * r.s.y, y = f.y + f.fy * r.s.x + up, d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
        if (own && d < (r.seat >= 0 ? 0.55 : 1.7)) continue;      // nobody stands in the visitor's face
        ball.center.set(x, y + 0.5, z); ball.radius = 1;
        if (!seen.intersectsSphere(ball)) continue;
        const head = Math.atan2(f.fz, f.fx);
        out.push([d, { who: r.who, look: r.look, clip: r.clip, phase: r.phase + now / CLIPS[r.clip].s, x, y, z, heading: r.seat >= 0 ? (r.s.f > 0 ? head : head + Math.PI) : head + r.s.h, aboard: true }]);
      }
    }
    return out;
  }

  let looking = false;
  return {
    group, crowd, fleet, cars, people, solid, wires,
    get parked() { return parked; }, get stops() { return stops; }, get graph() { return graph; }, want,
    // at: the point the visitor looks from or at; riding: { trip, seat } inside a tram.
    step(now, camera, at, { shown = true, riding = null } = {}) {
      group.visible = shown;
      if (!shown) return;
      eye = camera;
      wires.view(camera, renderer.domElement.height);
      camera.updateMatrixWorld();
      seen.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const jumped = !centre || Math.hypot(at.x - centre.x, at.z - centre.z) > R * 1.2;
      if (jumped) { for (const m of [...cars, ...people]) drop(m); cars.length = people.length = 0; stops = []; }
      if (jumped || Math.hypot(at.x - centre.x, at.z - centre.z) > 60) {
        survey(at.x, at.z);
        if (jumped) { populate(true); tramBoxes(); for (let i = 0; i < 60; i++) stepCars(0.1); }
      }
      if (!looking && (!solidAt || Math.hypot(at.x - solidAt.x, at.z - solidAt.z) > 70)) {
        looking = true;
        const a = { x: at.x, z: at.z };
        solid.look(a.x, a.z, R).then(() => {
          solidAt = a; looking = false;
          for (const e of graph.edges.values()) e.free = null;
          park(centre.x, centre.z);
          hang();
          for (const m of people) if (m.kind === 'wait' && solid.over(m.x, m.z) > 1.5) m.kind = 'gone';
        }, () => { looking = false; });
      }
      const dt = last ? Math.min(0.12, Math.max(0, (now - last) / 1000)) : 0.016;
      last = now;
      tramBoxes();
      stepCars(dt); stepPeople(dt);
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        if (Math.hypot(c.x - centre.x, c.z - centre.z) > R + 60 || (c.slow > 45 && hidden(c.x, c.z, 200))) { drop(c); cars.splice(i, 1); }
      }
      populate(false);
      draw(camera, riding);
    },
    get busy() { return group.visible && (crowd.levels.some(l => l.n) || fleet.levels.some(l => l.n)); },
  };
}
