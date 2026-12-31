// The cable car up Sljeme: two ropes over its mapped line, a tower wherever one stands, eighty-four cabins that go round as
// the real ones do, six metres a second on the rope and at a walk through the stations. Line, towers and heights come from
// pipeline/s34_ropeway.py; the cabins are modelled here after the ten-seat OMEGA IV the line runs, black and orange.
//
// courseOf() is pure and tested: where a cabin is so many seconds into its round. makeRopeway() draws. The stations are
// buildings (web/stations.js).
import { STILL_LAYER } from './real.js';
import { builder, paintOf, geometryOf } from './furniture.js';
import { wirePaint } from './wires.js';

export const GAUGE = 6.1;                                                        // metres between the rope up and the rope down
const R = GAUGE / 2, ROUND = Math.PI * R, SLOWING = 1.0;                         // metres a second, a second
const NEAR = 150, MOST = 12;                                                     // metres to which a cabin is drawn whole; how many
const mod = (a, n) => ((a % n) + n) % n;

// The way a cabin goes. at(u): its place u metres round the loop, up on the right, down on the left; u(t): how far round it
// is t seconds after it left the lowest point, `time` for the whole round; seconds(u): the other way about.
export function courseOf(data) {
  const line = data.line, cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = cum.at(-1), sup = data.supports;
  const raw = s => {
    s = Math.max(0, Math.min(L, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
  };
  const hang = s => {
    s = Math.max(0, Math.min(L, s));
    let i = 1;
    while (i < sup.length - 1 && sup[i][0] < s) i++;
    const [a, ya] = sup[i - 1], [b, yb] = sup[i], l = Math.max(1e-6, b - a), t = Math.max(0, Math.min(1, (s - a) / l));
    return ya + (yb - ya) * t - 4 * data.sag * l * l * t * (1 - t);
  };
  // Every metre once: corners rounded, the rope bent over a tower's rollers and not broken there.
  const n = Math.ceil(L) + 1, way = new Float64Array(n * 5), RUN = [-9, -6, -3, 0, 3, 6, 9];
  for (let k = 0; k < n; k++) {
    const s = Math.min(k, L), w = Math.min(1, s / 9, (L - s) / 9), a = raw(s - 14), b = raw(s + 14), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let x = 0, z = 0;
    for (const d of RUN) { const p = raw(s + d * w); x += p[0] / RUN.length; z += p[1] / RUN.length; }
    way.set([x, (hang(s - 3) + hang(s) + hang(s + 3)) / 3, z, (b[0] - a[0]) / l, (b[1] - a[1]) / l], 5 * k);
  }
  const on = (s, out) => {
    const k = Math.min(n - 2, Math.max(0, Math.floor(s))), t = Math.max(0, Math.min(1, s - k));
    for (let i = 0; i < 5; i++) out[i] = way[5 * k + i] * (1 - t) + way[5 * k + 5 + i] * t;
    return out;
  };
  const round = 2 * (L + ROUND), q = new Float64Array(5);
  // Its place { x, y, z } on the rope, where it heads (fx, fz), metres along the line and which way it goes there: 1 up, -1 down.
  function at(u, p = {}) {
    u = mod(u, round);
    const up = u < L, over = !up && u < L + ROUND, down = !up && !over && u < 2 * L + ROUND;
    const s = up ? u : over ? L : down ? 2 * L + ROUND - u : 0;
    const [x, y, z, fx, fz] = on(s, q), a = over ? (u - L) / R : down ? Math.PI : up ? 0 : Math.PI + (u - 2 * L - ROUND) / R, c = Math.cos(a), i = Math.sin(a);
    p.x = x + R * (fx * i - fz * c); p.y = y; p.z = z + R * (fz * i + fx * c);
    p.fx = fx * c + fz * i; p.fz = fz * c - fx * i;
    p.s = s; p.way = c >= 0 ? 1 : -1;
    return p;
  }
  // How fast it goes there: at a walk where people get on, and it slows for that and picks up again.
  const slow = data.stations.map((h, i, all) => (i === 0 ? [-9, h.from + 9, 0.32] : i === all.length - 1 ? [h.to - 9, L + 9, 0.32] : h.name ? [(h.from + h.to) / 2 - 13, (h.from + h.to) / 2 + 13, 0.45] : [(h.from + h.to) / 2 - 11, (h.from + h.to) / 2 + 11, 1.6]));
  const speed = s => slow.reduce((v, [a, b, w]) => Math.min(v, Math.sqrt(w * w + 2 * SLOWING * Math.max(0, a - s, s - b))), data.speed);
  const STEP = 0.5, cells = Math.ceil(round / STEP), sec = new Float64Array(cells + 1);
  for (let k = 0; k < cells; k++) { const u = (k + 0.5) * STEP; sec[k + 1] = sec[k] + STEP / speed(u < L ? u : u < L + ROUND ? L : u < 2 * L + ROUND ? 2 * L + ROUND - u : 0); }
  const time = sec[cells];
  const seconds = u => { const v = mod(u, round) / round * cells, k = Math.min(cells - 1, Math.floor(v)); return sec[k] + (sec[k + 1] - sec[k]) * (v - k); };
  const u = t => {
    t = mod(t, time);
    let lo = 0, hi = cells;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sec[m] <= t) lo = m; else hi = m; }
    return (lo + (t - sec[lo]) / (sec[hi] - sec[lo])) / cells * round;
  };
  // The stop after s, going `way`: its station, and how many seconds until its middle.
  function next(uNow) {
    const v = mod(uNow, round), stops = data.stations.filter(h => h.name), n_ = stops.length;
    const marks = [...stops.map((h, i) => [h, i === n_ - 1 ? L + ROUND / 2 : i ? (h.from + h.to) / 2 : 0]), ...stops.slice(1, -1).map(h => [h, 2 * L + ROUND - (h.from + h.to) / 2]), [stops[0], round - ROUND / 2]].filter(m => m[1] > 0).sort((a, b) => a[1] - b[1]);
    const [h, where] = marks.find(m => m[1] > v + 0.5) ?? marks[0];
    return { station: h, sec: mod(seconds(where) - seconds(v), time), along: where };
  }
  return { length: L, round, time, at, on: s => on(s, []), u, seconds, speed, next };
}

// ---------- the models ----------
// A cabin's own frame, metres: x the way it goes, y up, z to its right, which is away from the towers; 0 where it grips the
// rope. The body is 2.24 m long, 2 m wide and 2.1 m high, its floor HANG under the rope.
const ZINC = [0.185, 0.192, 0.195], STEEL = [0.34, 0.35, 0.355], BLACK = [0.014, 0.015, 0.017], ORANGE = [0.80, 0.150, 0.006], RUBBER = [0.020, 0.020, 0.021], INSIDE = [0.265, 0.262, 0.255], SEAT = [0.070, 0.069, 0.067], PANE = [0.80, 0.81, 0.80], CEMENT = [0.36, 0.355, 0.335];
const LONG = 1.12, WIDE = 1.0, CORNER = 0.40;
// From the floor up: half its length, half its width, height, and what stands between this row and the next one.
const ROWS = [[0.80, 0.70, 0.00, 'skirt'], [1.03, 0.92, 0.10, 'skirt'], [1.10, 0.98, 0.34, 'band'], [LONG, WIDE, 0.60, 'window'], [LONG, WIDE, 1.20, 'window'], [1.085, 0.965, 1.76, 'head'], [0.985, 0.87, 1.93, 'head'], [0.79, 0.68, 2.04, 'head'], [0.42, 0.34, 2.10, 'head'], [0.001, 0.001, 2.115, '']];
// Once round the body: [x, z, normal x, normal z, what the piece from here to the next is in the windows' rows].
function outline(fine) {
  const out = [], turn = fine ? 5 : 1, a = LONG - CORNER, b = WIDE - CORNER, door = 0.43, post = 0.045;
  const corner = (x, z, from) => { for (let k = 0; k <= turn; k++) { const t = (from - k / turn / 2) * Math.PI, c = Math.cos(t), s = Math.sin(t); out.push([x + CORNER * c, z + CORNER * s, c, s, fine && k === 2 ? 'post' : 'glass']); } };
  const side = s => { if (fine) for (const [x, k] of [[-door - post, 'post'], [-door, 'glass'], [-post / 2, 'post'], [post / 2, 'glass'], [door, 'post'], [door + post, 'glass']]) out.push([x * s, WIDE * s, 0, s, k]); };      // its two door leaves
  corner(-a, b, 1); side(1); corner(a, b, 0.5); corner(a, -b, 0); side(-1); corner(-a, -b, -0.5);
  return out;
}
function patch(b, p, n, c, w) {
  for (const k of [0, 1, 2, 0, 2, 3]) { const l = Math.hypot(...n[k]) || 1; b.pos.push(...p[k]); b.nor.push(...n[k].map(v => v / l)); b.col.push(...c); b.what.push(w); b.uv.push(0, 0); }
}
// The body's skin; paint(kind of row, kind of piece) says [colour, what it is] or nothing. in_: how much smaller, for the lining.
function skin(b, foot, fine, paint, in_ = 0) {
  const ring = outline(fine), kx = 1 - in_ / LONG, kz = 1 - in_ / WIDE, dir = in_ ? -1 : 1;
  for (let j = 0; j + 1 < ROWS.length; j++) {
    const lean = i => { const [a0, , y0] = ROWS[Math.max(0, i - 1)], [a1, , y1] = ROWS[Math.min(ROWS.length - 1, i + 1)]; return [(y1 - y0) / Math.hypot(a1 - a0, y1 - y0), (a0 - a1) / Math.hypot(a1 - a0, y1 - y0)]; };
    const lo = lean(j), hi = lean(j + 1), [a0, b0, y0, what] = ROWS[j], [a1, b1, y1] = ROWS[j + 1];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], how = paint(what, p[4]);
      if (!how) continue;
      const at = (r, a, w, y) => [r[0] * a / LONG * kx, foot + in_ * 0.4 + y * (1 - in_ * 0.5), r[1] * w / WIDE * kz], nor = (r, [h, v]) => [r[2] * h * dir, v * dir, r[3] * h * dir];
      patch(b, [at(p, a0, b0, y0), at(q, a0, b0, y0), at(q, a1, b1, y1), at(p, a1, b1, y1)], [nor(p, lo), nor(q, lo), nor(q, hi), nor(p, hi)], ...how);
    }
  }
}
// The windows' foot and head as thick as the wall is: a ledge from the skin to its lining, row j.
function ledge(b, foot, j, in_) {
  const ring = outline(true), [a, w, y] = ROWS[j], kx = 1 - in_ / LONG, kz = 1 - in_ / WIDE, at = (r, x, z, up) => [r[0] * a / LONG * x, foot + up, r[1] * w / WIDE * z];
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; b.quad([at(p, 1, 1, y), at(q, 1, 1, y), at(q, kx, kz, in_ * 0.4 + y * (1 - in_ * 0.5)), at(p, kx, kz, in_ * 0.4 + y * (1 - in_ * 0.5))], [0, j < 5 ? 1 : -1, 0], BLACK, 16); }
}
function hanger(b, foot, seg) {
  const top = foot + 2.09, way = [[0, 0.02, 0.05], [0, -0.30, 0.30], [0, top + 0.42, 0.30], [0, top + 0.10, 0.10], [0, top, 0]];
  for (let k = 0; k + 1 < way.length; k++) b.bar(way[k], way[k + 1], 0.055, ZINC, 2, seg);
  b.box([0, 0.02, 0.02], [0.42, 0.15, 0.16], RUBBER, 2);
}
const cabin = {
  whole(b, foot) {
    skin(b, foot, true, (row, piece) => (row === 'window' ? (piece === 'post' ? [BLACK, 2] : null) : row === 'band' ? [ORANGE, 2] : [BLACK, 2]));
    skin(b, foot, true, (row, piece) => (row === 'window' && piece === 'glass' ? null : [row === 'window' ? BLACK : INSIDE, 16]), 0.035);
    ledge(b, foot, 3, 0.035); ledge(b, foot, 5, 0.035);
    hanger(b, foot, 8);
    const y = foot + 0.075;
    b.quad([[-0.98, y, 0.86], [0.98, y, 0.86], [0.98, y, -0.86], [-0.98, y, -0.86]], [0, 1, 0], [0.085, 0.087, 0.090], 16);
    for (const e of [-1, 1]) for (let k = -2; k <= 2; k++) {                    // five fold-down seats at either end
      const w = 0.30, z = k * 0.325, far = Math.abs(k) === 2 ? 0.10 : 0;          // the outer two stand in the corners' round
      b.box([e * (0.80 - far), foot + 0.475, z], [0.36, 0.05, w], SEAT, 16);
      b.box([e * (0.985 - far), foot + 0.725, z], [0.045, 0.45, w], SEAT, 16);
      b.box([e * (0.985 - far), foot + 0.90, z], [0.048, 0.022, w], ORANGE, 16);
    }
    for (const z of [-0.60, 0.60]) b.bar([-0.7, foot + 1.86, z], [0.7, foot + 1.86, z], 0.014, STEEL, 16, 6);
    b.box([0, foot + 2.005, 0], [0.70, 0.012, 0.10], [0.9, 0.9, 0.88], 6, 'y');    // the light in its ceiling
    for (const s of [-1, 1]) b.box([0, foot + 0.16, s * 1.03], [0.90, 0.10, 0.10], ZINC, 2);     // a rack for skis, a step for feet
  },
  glass(b, foot) { skin(b, foot, true, (row, piece) => (row === 'window' && piece === 'glass' ? [PANE, 4] : null)); },
  far(b, foot) { skin(b, foot, false, row => (row === 'window' ? [[0.030, 0.034, 0.038], 2] : row === 'band' ? [ORANGE, 2] : [BLACK, 2])); hanger(b, foot, 4); },
};
// A tower's shaft, one metre high and a metre and a bit across: stretched to its height where it stands.
function shaft(b) {
  b.turned(0, 0, 0, [[0.60, 0], [0.385, 1]], ZINC, 2, 14);
  for (const z of [-0.20, 0.20]) b.bar([0.62, 0, z], [0.42, 1, z], 0.022, ZINC, 2, 4);
}
const foot = b => { b.box([0, -0.75, 0], [2.6, 2.3, 2.6], CEMENT, 0, 'xXYzZ'); b.turned(0, 0.40, 0, [[0.86, 0], [0.86, 0.06]], ZINC, 2, 14); };
// Its head: x along the line, 0 where the ropes run. Rollers under each rope, a gangway beside them, a frame to lift the rope by.
function head(b) {
  const disc = (x, y, z, r, c) => { for (const e of [-1, 1]) for (let k = 0; k < 10; k += 2) { const p = t => [x + r * Math.cos(t), y + r * Math.sin(t), z + 0.05 * e], a = 2 * Math.PI / 10; b.quad([p(k * a), p((k + 1) * a), p((k + 2) * a), [x, y, z + 0.05 * e]], [0, 0, e], c, 2); } };
  b.box([0, -1.02, 0], [0.50, 0.52, 1.9], ZINC, 2);
  for (const s of [-1, 1]) {
    const z = s * R;
    b.box([0, -0.98, s * (R + 0.95) / 2 + s * 0.45], [0.36, 0.36, R - 0.2], ZINC, 2);
    b.box([0, -0.62, z - s * 0.20], [0.24, 0.55, 0.12], ZINC, 2);
    b.box([0, -0.47, z - s * 0.12], [2.6, 0.12, 0.05], ZINC, 2);
    for (const e of [-1, 1]) b.box([e * 1.30, -0.36, z - s * 0.12], [1.5, 0.10, 0.05], ZINC, 2);
    for (let k = 0; k < 8; k++) { const x = (k - 3.5) * 0.58; b.bar([x, -0.245, z - 0.05], [x, -0.245, z + 0.05], 0.21, RUBBER, 2, 10); disc(x, -0.245, z, 0.17, ZINC); }
    const g = z - s * 0.86;                                                      // the gangway, on the tower's side of the rollers
    b.box([0, -0.86, g], [5.2, 0.04, 0.55], [0.26, 0.27, 0.28], 2);
    for (const e of [-0.27, 0.27]) for (const y of [-0.36, 0.14]) if (e * s < 0) b.bar([-2.6, y, g + e], [2.6, y, g + e], 0.020, ZINC, 2, 4);
    for (let k = -2; k <= 2; k++) b.bar([k * 1.3, -0.86, g - s * 0.27], [k * 1.3, 0.14, g - s * 0.27], 0.020, ZINC, 2, 4);
    b.bar([0, -0.8, s * 0.62], [0, 1.55, s * 0.62], 0.075, ZINC, 2, 6);
  }
  b.box([0, 1.60, 0], [0.20, 0.20, GAUGE + 0.9], ZINC, 2);
  for (const s of [-1, 1]) b.bar([0, 1.5, s * 0.62], [0, 1.60, s * R], 0.03, ZINC, 2, 4);
}

export function makeRopeway({ THREE, uniforms, data, surfaceAt, small = false }) {
  const course = courseOf(data), group = new THREE.Group(), own = { uPx: { value: 1000 } }, N = data.cabins, FLOOR = -data.hang;
  group.name = 'ropeway';
  const paint = paintOf(THREE, uniforms, true), panes = paintOf(THREE, uniforms, true, true);
  const many = (name, cap, fill, material = paint) => {
    const b = builder();
    fill(b);
    const mesh = new THREE.InstancedMesh(geometryOf(THREE, b), material, cap);
    mesh.geometry.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(2 * cap).fill(0.37), 2));
    mesh.name = `ropeway-${name}`; mesh.frustumCulled = false; mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const whole = many('cabins', MOST, b => cabin.whole(b, FLOOR)), glass = many('panes', MOST, b => cabin.glass(b, FLOOR), panes), far = many('far', N, b => cabin.far(b, FLOOR));
  glass.renderOrder = 39;
  const posts = data.supports.filter(q => q[2]), frames = data.frames, places = posts.length + frames.length;
  const shafts = many('towers', places, shaft), heads = many('heads', places, head), feet = many('feet', places, foot);
  for (const mesh of [shafts, heads, feet]) mesh.layers.enable(STILL_LAYER);
  const m = new THREE.Matrix4(), turn = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), p = new THREE.Vector3();
  const lift = () => uniforms.uRelief?.value ?? 1;
  const tops = [];                                       // where each tower's head is, x, y, z
  // Towers, again whenever the hills are drawn higher or lower.
  function stand() {
    const k = lift(), all = [...posts.map(([s, , , down]) => [s, down, 1]), ...frames.map(s => [s, 0, 0.8])];
    all.forEach(([s, down, thick], i) => {
      const [x, y, z, fx, fz] = course.on(s), g = surfaceAt(x, z), top = y * k, a = course.on(Math.max(0, s - 6)), b = course.on(Math.min(course.length, s + 6));
      q.setFromAxisAngle(up, -Math.atan2(fz, fx));
      const wide = thick * (0.72 + Math.min(1, (top - g) / 44) * 0.75);
      shafts.setMatrixAt(i, m.compose(p.set(x, g + 0.4, z), q, size.set(wide, top - g - 0.4 + (down ? 0.8 : -0.8), wide)));
      feet.setMatrixAt(i, m.compose(p.set(x, g, z), q, size.set(wide, 1, wide)));
      tilt.setFromAxisAngle(side, Math.atan2((b[1] - a[1]) * k, 12));
      heads.setMatrixAt(i, m.compose(p.set(x, top, z), q.multiply(tilt), size.set(1, down ? -1 : 1, 1)));
      tops[i] = [x, top, z];
    });
    for (const mesh of [shafts, heads, feet]) { mesh.count = all.length; mesh.instanceMatrix.needsUpdate = true; }
    rope();
  }
  // The ropes: pieces of twelve metres, up, round the wheel, down and round again.
  const PIECE = 12, pieces = Math.ceil(course.round / PIECE), wire = new THREE.InstancedBufferGeometry(), from = new THREE.InstancedBufferAttribute(new Float32Array(4 * pieces), 4), to = new THREE.InstancedBufferAttribute(new Float32Array(3 * pieces), 3);
  wire.setAttribute('aFrom', from); wire.setAttribute('aTo', to); wire.setDrawRange(0, 6); wire.instanceCount = pieces;
  const cable = new THREE.Mesh(wire, wirePaint(THREE, uniforms, own, [2200, 5200]));
  cable.name = 'ropeway-rope'; cable.frustumCulled = false; cable.renderOrder = 3;
  group.add(cable);
  function rope() {
    const k = lift(), a = {}, b = {};
    for (let i = 0; i < pieces; i++) {
      course.at(i / pieces * course.round, a); course.at((i + 1) / pieces * course.round, b);
      from.setXYZW(i, a.x, a.y * k, a.z, 0.026); to.setXYZ(i, b.x, b.y * k, b.z);
    }
    from.needsUpdate = to.needsUpdate = true;
  }
  const poses = Array.from({ length: N }, () => ({})), near = [];
  let relief = null, clock = 0, ahead = 0;
  const put = (mesh, pose, sway) => {
    q.setFromAxisAngle(up, -Math.atan2(pose.fz, pose.fx));
    if (sway) q.multiply(tilt.setFromAxisAngle(p.set(1, 0, 0), sway));
    mesh.setMatrixAt(mesh.count++, m.compose(p.set(pose.x, pose.y, pose.z), q, one));
  };
  return {
    group, course, poses,
    get drawn() { return { whole: whole.count, far: far.count, towers: shafts.count }; },
    get clock() { return clock; },
    hurry(s) { ahead += s; },                            // a passenger who has no quarter of an hour: the whole rope runs ahead
    // How a cabin swings, radians: hardly at all, and not in a station.
    sway: (k, t = clock) => { const s = poses[k].s ?? 0, free = Math.min(1, course.speed(s) / data.speed); return free * free * (0.011 * Math.sin(t * 1.55 + k * 1.7) + 0.006 * Math.sin(t * 0.83 + k)); },
    // t: the city's clock in seconds, so that everyone sees the same cabins.
    step(t, camera, height) {
      group.visible = uniforms.uYear.value >= data.since;
      if (!group.visible) return;
      if (relief !== lift()) { relief = lift(); stand(); }
      clock = t += ahead;
      own.uPx.value = height / 2 / Math.tan(camera.fov * Math.PI / 360);
      const eye = camera.position;
      // The wheels on the towers and the blocks they stand on, while a head five metres wide covers more than a pixel and a half.
      heads.visible = feet.visible = tops.some(([x, y, z]) => Math.hypot(x - eye.x, y - eye.y, z - eye.z) < own.uPx.value * 5 / 1.5);
      near.length = 0;
      for (let k = 0; k < N; k++) {
        const pose = course.at(course.u(t + k * course.time / N), poses[k]);
        pose.y *= relief;
        const d = Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z);
        if (d < (small ? 0.6 : 1) * NEAR) near.push([d, k]);
      }
      near.sort((a, b) => a[0] - b[0]).splice(MOST);
      const close = new Set(near.map(v => v[1]));
      whole.count = glass.count = far.count = 0;
      for (let k = 0; k < N; k++) { const sway = this.sway(k, t); if (close.has(k)) { put(whole, poses[k], sway); put(glass, poses[k], sway); } else put(far, poses[k], sway); }
      for (const mesh of [whole, glass, far]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    },
    // A cabin as a passenger's eye needs it (web/passenger.js): one frame, on its floor.
    pose(k) { const c = poses[k]; return { sections: [{ x: c.x, y: c.y + FLOOR, z: c.z, fx: c.fx, fy: 0, fz: c.fz }], s: c.s, way: c.way }; },
    // The cabin people are getting into at the bottom (or, with `top`, at the top): the last that passed the start of the platform.
    boards(top = false) {
      const from = course.seconds(top ? course.length + ROUND * 0.75 : course.round - ROUND * 0.25);
      let best = 0, least = Infinity;
      for (let k = 0; k < N; k++) { const since = mod(clock + k * course.time / N - from, course.time); if (since < least) { least = since; best = k; } }
      return best;
    },
  };
}
