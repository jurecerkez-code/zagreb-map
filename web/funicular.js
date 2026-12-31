// The funicular under Lotrščak: its two mapped tracks (OpenStreetMap, scripts/build_funicular.py) on one straight ramp from
// Tomićeva to the Strossmayer promenade, and the two blue cars that hang on one rope, so that one comes as the other goes.
// Sixty-four seconds from end to end, every ten minutes, and at once for whoever gets on (web/lifts.js). The ramp's two
// ends stand on the ground the map has there. The cars are modelled here, stepped like the hill they climb.
import { builder, paintOf, geometryOf } from './furniture.js';
import { STILL_LAYER } from './real.js';

export const TRIP = 64, EVERY = 600, FLOOR = 0.62, BAY = 1.75;                    // seconds; metres from the rail to the floor; a compartment's length
const EASE = 5, REST = 3.4, WIDE = 1.08;                                          // seconds to get going; metres from the track's end to a car's middle at rest
const BLUE = [0.010, 0.070, 0.300], PALE = [0.62, 0.64, 0.66], IRON = [0.035, 0.037, 0.040], STEEL = [0.40, 0.42, 0.43], WALL = [0.34, 0.325, 0.29], INSIDE = [0.42, 0.41, 0.37], WOOD = [0.27, 0.135, 0.062], PANE = [0.8, 0.8, 0.8], RAIL = [0.70, 0.42, 0.02];

// How far a car has come t seconds after it set off, 0 to 1: it gets going, runs, and slows down.
export function run(t) {
  const v = 1 / (TRIP - EASE);
  if (t <= 0) return 0;
  if (t >= TRIP) return 1;
  return t < EASE ? v * t * t / (2 * EASE) : t > TRIP - EASE ? 1 - v * (TRIP - t) ** 2 / (2 * EASE) : v * (t - EASE / 2);
}
// The two tracks laid straight between their ends, `ground` telling how high those are: { length, grade, at(track, metres) }.
export function rampOf(tracks, ground) {
  const [lo, hi] = [0, -1].map(k => Math.max(...tracks.map(t => ground(t.at(k)[0], t.at(k)[2]))));
  const ways = tracks.map(t => { const a = t[0], b = t.at(-1), l = Math.hypot(b[0] - a[0], b[2] - a[2]); return { a, l, f: [(b[0] - a[0]) / l, (b[2] - a[2]) / l] }; });
  const length = Math.min(...ways.map(w => w.l)), grade = (hi - lo) / length;
  return { length, grade, lo, at: (k, s) => { const { a, f, l } = ways[k], q = s / length * l; return { x: a[0] + f[0] * q, y: lo + grade * s, z: a[2] + f[1] * q, fx: f[0], fz: f[1] }; } };
}

function carOf(b, step, glass) {
  const quad = (x0, x1, y0, y1, z) => b.quad(z > 0 ? [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]] : [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]], [0, 0, Math.sign(z)], PANE, 4);
  const L = 1.5 * BAY;
  if (glass) {
    for (const c of [-1, 0, 1]) for (const z of [-WIDE, WIDE]) quad((c - 0.5) * BAY + 0.05, (c + 0.5) * BAY - 0.05, c * step + 0.92, c * step + 2.0, z);
    for (const e of [-1, 1]) b.quad([[e * L, e * step + 0.92, 1], [e * L, e * step + 0.92, -1], [e * L, e * step + 2.0, -1], [e * L, e * step + 2.0, 1]], [e, 0, 0], PANE, 4);
    return;
  }
  for (const c of [-1, 0, 1]) {
    const y = c * step, x = c * BAY;
    b.box([x, y - 0.05, 0], [BAY, 0.10, 2 * WIDE - 0.02], [0.10, 0.10, 0.105], 16, 'Yy');
    b.box([x, y + 2.27, 0], [BAY + 0.02, 0.10, 2 * WIDE + 0.06], PALE, 0);
    b.box([x, y + 2.20, 0], [BAY - 0.04, 0.02, 2 * WIDE - 0.10], [0.55, 0.55, 0.53], 16, 'y');
    b.box([x, y + 2.18, 0], [0.9, 0.012, 0.16], [0.9, 0.9, 0.86], 6, 'y');
    for (const s of [-1, 1]) {
      b.box([x, y + 0.42, s * WIDE], [BAY, 1.0, 0.045], BLUE, 2, s > 0 ? 'Z' : 'z'); b.box([x, y + 0.42, s * (WIDE - 0.02)], [BAY, 1.0, 0.02], INSIDE, 16, s > 0 ? 'z' : 'Z');
      b.box([x, y + 0.90, s * WIDE], [BAY, 0.05, 0.07], PALE, 2); b.box([x, y + 2.11, s * WIDE], [BAY, 0.24, 0.05], BLUE, 2);
      for (const e of [-0.5, 0, 0.5]) b.box([x + e * (BAY - 0.04), y + 1.45, s * WIDE], [e ? 0.07 : 0.05, 1.12, 0.055], e ? BLUE : IRON, 2);
      b.box([x + 0.05, y + 0.44, s * (WIDE - 0.24)], [0.95, 0.05, 0.40], WOOD, 1); b.box([x + 0.05, y + 0.21, s * (WIDE - 0.24)], [0.85, 0.42, 0.05], IRON, 16);
      b.bar([x - 0.62, y, s * 0.42], [x - 0.62, y + 2.18, s * 0.42], 0.018, RAIL, 2, 6);
    }
    if (c < 1) b.box([x + BAY / 2, y + step / 2, 0], [0.03, step, 2 * WIDE - 0.06], INSIDE, 16, 'xX');
    if (c < 1) b.box([x + BAY / 2, y + 2.27 + step / 2, 0], [0.04, step, 2 * WIDE + 0.02], BLUE, 2, 'xX');
  }
  for (const e of [-1, 1]) {
    const y = e * step;
    b.box([e * L, y + 0.42, 0], [0.05, 1.0, 2 * WIDE], BLUE, 2, 'xX'); b.box([e * L, y + 0.90, 0], [0.07, 0.05, 2 * WIDE], PALE, 2); b.box([e * L, y + 2.11, 0], [0.05, 0.24, 2 * WIDE], BLUE, 2);
    for (const s of [-1, 0, 1]) b.box([e * L, y + 1.45, s * (WIDE - 0.03)], [0.055, 1.12, 0.06], s ? BLUE : IRON, 2);
    for (const s of [-0.62, 0.62]) b.box([e * (L + 0.02), y + 0.22, s], [0.03, 0.14, 0.24], [0.9, 0.88, 0.8], 13);
  }
  // Under it a frame as steep as the track, on two axles.
  for (const s of [-0.5, 0.5]) { b.bar([-L, -step * 1.5 - 0.34, s], [L, step * 1.5 - 0.34, s], 0.085, IRON, 2, 6); for (const c of [-1, 1]) b.bar([c * 1.7, c * 1.7 * step / BAY - 0.36, s * 1.0], [c * 1.7, c * 1.7 * step / BAY - 0.36, s * 1.16], 0.24, IRON, 2, 12); }
  for (const s of [-1, 1]) b.bar([-L, -step - 0.16, s * 0.98], [L, step - 0.16, s * 0.98], 0.05, IRON, 2, 5);
}
// The ramp: masonry from the ground up, on it two decks, sleepers, rails and between them the rope.
export function rampInto(b, ramp, ground) {
  const n = 30, edge = (s, k, off) => { const p = ramp.at(k, s); return [p.x - p.fz * off, p.y, p.z + p.fx * off]; };
  // Which of the two lies to the right of the way up: the wall stands outside of both.
  const p0 = ramp.at(0, 0), p1 = ramp.at(1, 0), right = (p1.x - p0.x) * -p0.fz + (p1.z - p0.z) * p0.fx > 0 ? 1 : 0, sides = [[1 - right, -1.45], [right, 1.45]];
  for (let i = 0; i < n; i++) {
    const a = ramp.length * i / n, c = ramp.length * (i + 1) / n, [l0, r0] = sides.map(([k, o]) => edge(a, k, o)), [l1, r1] = sides.map(([k, o]) => edge(c, k, o)), f = ramp.at(0, a);
    b.quad([l0, r0, r1, l1].map(p => [p[0], p[1] - 0.16, p[2]]), [-f.fx * 0.38, 0.92, -f.fz * 0.38], WALL, 0);
    for (const [p, q, s] of [[l0, l1, -1], [r0, r1, 1]]) {
      const foot = v => [v[0], Math.min(v[1] - 0.2, ground(v[0], v[2]) - 0.6), v[2]], top = v => [v[0], v[1] + 0.10, v[2]];
      b.quad([foot(p), foot(q), top(q), top(p)], [-f.fz * s, 0, f.fx * s], WALL, 0);
      b.bar([p[0], p[1] + 0.95, p[2]], [q[0], q[1] + 0.95, q[2]], 0.022, IRON, 2, 4);
      b.bar(top(p), [p[0], p[1] + 0.95, p[2]], 0.018, IRON, 2, 4);
    }
  }
  for (const k of [0, 1]) {
    for (let s = 0.4; s < ramp.length; s += 0.85) b.bar(edge(s, k, -0.85), edge(s, k, 0.85), 0.065, [0.12, 0.10, 0.085], 0, 4);
    for (const o of [-0.5, 0.5]) { const lift = p => [p[0], p[1] + 0.13, p[2]]; b.bar(lift(edge(0, k, o)), lift(edge(ramp.length, k, o)), 0.042, STEEL, 2, 5); }
    const lift = p => [p[0], p[1] + 0.12, p[2]];
    b.bar(lift(edge(0, k, 0)), lift(edge(ramp.length, k, 0)), 0.016, IRON, 2, 4);
  }
}

export function makeFunicular({ THREE, uniforms, data, surfaceAt, since = 1890 }) {
  const group = new THREE.Group(), flat = paintOf(THREE, uniforms, false), paint = paintOf(THREE, uniforms, true), panes = paintOf(THREE, uniforms, true, true);
  group.name = 'funicular';
  let ramp = null, relief = null, way = null, cars = null, glass = null, slot = null, going = null, bottom = 0, clock = 0;     // bottom: which car stands there
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  function build() {
    for (const mesh of [way, cars, glass]) if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
    ramp = rampOf(data.tracks, surfaceAt);
    const b = builder();
    rampInto(b, ramp, surfaceAt);
    way = new THREE.Mesh(geometryOf(THREE, b), flat); way.name = 'funicular-way'; way.layers.enable(STILL_LAYER);
    const many = (clear, material) => {
      const c = builder();
      carOf(c, ramp.grade * BAY, clear);
      const mesh = new THREE.InstancedMesh(geometryOf(THREE, c), material, 2);
      mesh.geometry.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(4).fill(0.4), 2)); mesh.frustumCulled = false; mesh.name = clear ? 'funicular-panes' : 'funicular-cars';
      return mesh;
    };
    cars = many(false, paint); glass = many(true, panes); glass.renderOrder = 39;
    group.add(way, cars, glass);
  }
  // How far up car k is, 0 to 1, and how fast it goes, metres a second.
  const far = k => { const t = going ? run(clock - going.at) : 0, up_ = k === bottom ? t : 1 - t; return up_; };
  const speed = () => (going ? Math.abs(run(clock - going.at + 0.05) - run(clock - going.at - 0.05)) * 10 * (ramp.length - 2 * REST) * Math.hypot(1, ramp.grade) : 0);
  const place = k => ramp.at(k, REST + far(k) * (ramp.length - 2 * REST));
  const land = () => { if (going) { going.done = true; going = null; bottom = 1 - bottom; } };
  return {
    group,
    get rise() { return ramp ? ramp.grade * BAY : 0.7; },            // from one compartment's floor to the next one's
    step(t, camera) {
      group.visible = uniforms.uYear.value >= since && Math.hypot(camera.position.x + 318, camera.position.z + 127) < 2600;
      clock = t;
      if (going && t - going.at >= TRIP) land();
      const now = Math.floor(t / EVERY);
      if (slot !== null && now !== slot && !going) going = { at: t, done: false };
      slot = now;
      if (!group.visible) return;
      if (relief !== (uniforms.uRelief?.value ?? 1)) { relief = uniforms.uRelief?.value ?? 1; build(); }
      for (const k of [0, 1]) { const c = place(k); q.setFromAxisAngle(up, -Math.atan2(c.fz, c.fx)); m.compose(p.set(c.x, c.y + FLOOR, c.z), q, one); cars.setMatrixAt(k, m); glass.setMatrixAt(k, m); }
      cars.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true;
    },
    // Someone gets on at the bottom, or at the top: that car's run, four seconds for the doors.
    call(top) {
      land();
      const r = { at: clock + 4, done: false, car: top ? 1 - bottom : bottom, way: top ? -1 : 1 };
      going = r;
      return r;
    },
    jump(s) { if (going) going.at = clock - s; },                    // so many seconds into its run: for the pictures of the ride
    over: r => r.done, left: r => Math.max(0, r.at + TRIP - clock),
    pose(k) { const c = place(k); return { sections: [{ x: c.x, y: c.y + FLOOR, z: c.z, fx: c.fx, fy: 0, fz: c.fz }], s: far(k) * ramp.length, way: k === bottom ? 1 : -1, speed: speed() }; },
  };
}
