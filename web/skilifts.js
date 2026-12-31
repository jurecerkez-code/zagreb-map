// The lifts of Sljeme's pistes: the new chairlift beside the Red Run and the two drag lifts. Where they run, where their
// towers stand and how long they are comes from web/data/ropeway.json (pipeline/s34_ropeway.py). The chairlift for four
// took the old three-seater's line; it was built and tested by the end of 2026 and opens with its licence. Its towers are
// drawn where the old ones were mapped. How high they are and how the chairs look is typical, not surveyed.
//
// roped() is pure and tested: where the rope hangs. makeSkiLifts() draws. They run while it snows, else they stand still.
import { STILL_LAYER } from './real.js';
import { builder, paintOf, geometryOf } from './furniture.js';
import { wirePaint } from './wires.js';

// gauge: metres between the rope up and the rope down; high: of a tower at least; clear: of the rope over the ground;
// apart: metres from one seat to the next; speed: metres a second; end: metres of a station's frame along the line.
export const KINDS = {
  chair_lift: { gauge: 5.2, high: 8.5, clear: 6.5, apart: 16.6, speed: 2.3, end: 13, since: 2026 },
  't-bar': { gauge: 2.4, high: 6.2, clear: 4.6, apart: 13, speed: 2.4, end: 5, since: 0 },
};
const SAG = 1 / 9000, STEP = 2;                                                  // a span's sag over its length squared; metres

// The way of one lift over the ground: { length, at(s) → [x, y, z, fx, fz], posts: [s, y …] }. Towers grow until the rope clears the
// ground under it everywhere.
export function roped(lift, ground) {
  const kind = KINDS[lift.kind], [a, b] = [lift.line[0], lift.line.at(-1)], length = Math.hypot(b[0] - a[0], b[1] - a[1]), fx = (b[0] - a[0]) / length, fz = (b[1] - a[1]) / length;
  const g = s => ground(a[0] + fx * s, a[1] + fz * s), posts = [0, ...lift.towers.filter(s => s > kind.end + 6 && s < length - kind.end - 6), length];
  const y = posts.map((s, i) => g(s) + (i && i < posts.length - 1 ? kind.high : 0.55 * kind.high));
  const hang = s => {
    let i = 1;
    while (i < posts.length - 1 && posts[i] < s) i++;
    const l = posts[i] - posts[i - 1], t = Math.max(0, Math.min(1, (s - posts[i - 1]) / l));
    return [y[i - 1] + (y[i] - y[i - 1]) * t - 4 * SAG * l * l * t * (1 - t), i, t];
  };
  for (let round = 0; round < 40; round++) {
    let fine = true;
    for (let s = kind.end + 4; s < length - kind.end - 4; s += STEP) {
      const [h, i, t] = hang(s), need = Math.min(kind.clear, 0.55 * kind.high + 0.12 * Math.min(s, length - s)) - (h - g(s));
      if (need < 0.02) continue;
      fine = false;
      if (i - 1 > 0) y[i - 1] += need * (1 - t) * 1.1;
      if (i < posts.length - 1) y[i] += need * t * 1.1;
    }
    if (fine) break;
  }
  return { kind, length, posts, y, fx, fz, at: s => [a[0] + fx * s, hang(Math.max(0, Math.min(length, s)))[0], a[1] + fz * s, fx, fz] };
}

const ZINC = [0.30, 0.31, 0.315], DARK = [0.045, 0.047, 0.050], RUBBER = [0.02, 0.02, 0.021], CEMENT = [0.36, 0.355, 0.34], PAD = [0.055, 0.060, 0.068], TILES = [0.24, 0.072, 0.045], WOOD = [0.16, 0.10, 0.058];
// A tower is one metre high and stretched; its head stands on it, x along the line, 0 where the ropes run.
const MODELS = {
  shaft(b) { b.turned(0, 0, 0, [[0.42, 0], [0.30, 1]], ZINC, 2, 12); b.bar([0.44, 0, 0.16], [0.34, 1, 0.16], 0.016, ZINC, 2, 4); b.bar([0.44, 0, -0.16], [0.34, 1, -0.16], 0.016, ZINC, 2, 4); },
  foot(b) { b.box([0, -0.4, 0], [1.7, 1.2, 1.7], CEMENT, 0, 'xXYzZ'); },
  head(b, R) {
    b.box([0, -0.62, 0], [0.34, 0.34, 2 * R + 0.5], ZINC, 2);
    for (const s of [-1, 1]) {
      b.box([0, -0.42, s * R], [2.7, 0.12, 0.05], ZINC, 2);
      for (let k = 0; k < 6; k++) b.bar([(k - 2.5) * 0.48, -0.22, s * R - 0.05], [(k - 2.5) * 0.48, -0.22, s * R + 0.05], 0.19, RUBBER, 2, 8);
      if (R < 2) continue;
      b.box([0, -0.72, s * (R - 0.6)], [3.4, 0.04, 0.45], DARK, 2);
      for (const y of [-0.2, 0.3]) b.bar([-1.7, y, s * (R - 0.84)], [1.7, y, s * (R - 0.84)], 0.018, ZINC, 2, 4);
      for (const x of [-1.7, 0, 1.7]) b.bar([x, -0.72, s * (R - 0.84)], [x, 0.3, s * (R - 0.84)], 0.018, ZINC, 2, 4);
    }
  },
  // Four seats side by side under a bow, hung from the rope 0: backs to where they come from, a bar that comes down before them.
  chair(b) {
    b.box([0, 0.0, 0], [0.34, 0.12, 0.10], DARK, 2);
    b.bar([0, 0, 0.02], [0, -0.55, 0.16], 0.032, ZINC, 2, 6); b.bar([0, -0.55, 0.16], [0, -1.35, 0], 0.032, ZINC, 2, 6);
    b.bar([0, -1.35, -1.02], [0, -1.35, 1.02], 0.030, ZINC, 2, 6);
    for (const s of [-1, 1]) { b.bar([0, -1.35, s * 1.02], [-0.22, -2.45, s * 1.10], 0.028, ZINC, 2, 6); b.bar([-0.22, -2.45, s * 1.10], [0.30, -2.62, s * 1.10], 0.026, ZINC, 2, 6); }
    for (let k = 0; k < 4; k++) { const z = (k - 1.5) * 0.53; b.box([0.06, -2.58, z], [0.46, 0.07, 0.49], PAD, 2); b.box([-0.21, -2.28, z], [0.07, 0.52, 0.49], PAD, 2); }
    b.bar([0.36, -2.15, -1.02], [0.36, -2.15, 1.02], 0.022, ZINC, 2, 6);
    for (const s of [-1, 1]) b.bar([-0.10, -1.75, s * 1.05], [0.36, -2.15, s * 1.02], 0.018, ZINC, 2, 4);
    b.bar([0.52, -3.05, -0.8], [0.52, -3.05, 0.8], 0.018, ZINC, 2, 4); for (const s of [-0.5, 0.5]) b.bar([0.36, -2.15, s], [0.52, -3.05, s], 0.015, ZINC, 2, 4);
  },
  // A drum with its cord, and the bar two people lean on, drawn up as it goes down again.
  't-bar'(b) {
    b.box([0, -0.02, 0], [0.24, 0.10, 0.08], DARK, 2); b.bar([0, 0, 0], [0, -0.45, 0], 0.02, ZINC, 2, 5);
    b.bar([0, -0.55, -0.09], [0, -0.55, 0.09], 0.17, DARK, 2, 10);
    b.bar([0, -0.7, 0], [0, -1.9, 0], 0.016, WOOD, 1, 5); b.bar([0, -1.9, -0.62], [0, -1.9, 0.62], 0.028, WOOD, 1, 6);
  },
  // A station of the chairlift: x along the line towards the other end, 0 at the wheel's middle, y from the ground.
  terminal(b, R, y) {
    b.turned(0, y - 0.14, 0, [[R - 0.05, 0], [R, 0.05], [R, 0.18], [R - 0.05, 0.23]], ZINC, 2, 26);
    for (let k = 0; k < 6; k++) { const t = k * Math.PI / 6; b.bar([-R * Math.cos(t), y, -R * Math.sin(t)], [R * Math.cos(t), y, R * Math.sin(t)], 0.05, ZINC, 2, 4); }
    b.box([4.0, y + 1.0, 0], [12.5, 1.15, 2.3], [0.62, 0.63, 0.63], 2);                      // the machine's housing along the middle
    b.box([4.0, y + 1.66, 0], [12.9, 0.18, 2.8], DARK, 2);
    for (const x of [0.2, 8.6]) { b.box([x, y / 2, 0], [0.85, y + 0.9, 0.85], ZINC, 2); b.box([x, 0.1, 0], [2.0, 0.9, 2.0], CEMENT, 0, 'xXYzZ'); }
    for (const s of [-1, 1]) b.box([7.0, y - 0.32, s * R], [6.5, 0.14, 0.10], ZINC, 2);
    b.box([-1.2, 0.02, 0], [9.5, 0.10, 2 * R + 3.2], CEMENT, 0, 'xXYzZ');
  },
  // One of a drag lift: a frame on two legs with the wheel lying in it.
  drag(b, R, y) {
    b.turned(0, y - 0.05, 0, [[R - 0.04, 0], [R, 0.04], [R, 0.12], [R - 0.04, 0.16]], ZINC, 2, 20);
    b.box([0, y + 0.42, 0], [0.9, 0.5, 0.9], DARK, 2);
    b.box([1.4, y + 0.24, 0], [3.8, 0.24, 0.30], ZINC, 2);
    for (const s of [-1, 1]) b.bar([2.8, 0, s * 1.5], [2.8, y + 0.2, 0], 0.12, ZINC, 2, 8);
    b.bar([-1.7, 0, 0], [-0.4, y + 0.2, 0], 0.12, ZINC, 2, 8);
  },
  // The lift people's hut: 4 x 3 m of dark boards under red tiles.
  hut(b) {
    b.box([0, 1.15, 0], [3.8, 2.3, 2.8], WOOD, 1, 'xXzZ');
    b.box([1.91, 1.45, 0], [0.03, 0.9, 1.7], [0.03, 0.036, 0.042], 2, 'X'); b.box([0.2, 1.05, 1.41], [0.95, 2.0, 0.03], [0.09, 0.055, 0.03], 1, 'Z');
    for (const s of [-1, 1]) b.quad([[-2.3, 2.15, s * 1.85], [2.3, 2.15, s * 1.85], [2.3, 3.25, 0], [-2.3, 3.25, 0]], [0, 0.86, s * 0.5], TILES, 0);
    for (const e of [-1, 1]) b.quad([[e * 1.9, 2.3, -1.4], [e * 1.9, 2.3, 1.4], [e * 1.9, 3.12, 0], [e * 1.9, 3.12, 0]], [e, 0, 0], WOOD, 1);
  },
};
// The huts at the chairlift's foot as the City's photograph of 2022 has them, and the engine house at its top: [x, z, turn].
const HUTS = [[-2710.5, -10284.6, 0.83], [-2720.8, -10271.3, 0.83], [-2699.2, -10272.9, 0.55], [-2186.5, -9723.5, 0.83]];
const FAR = 2600;

export function makeSkiLifts({ THREE, uniforms, lifts, surfaceAt }) {
  const group = new THREE.Group(), paint = paintOf(THREE, uniforms, true), own = { uPx: { value: 1000 } }, meshes = {};
  group.name = 'skilifts';
  const mesh = (name, fill, cap) => {
    const b = builder();
    fill(b);
    const m = new THREE.InstancedMesh(geometryOf(THREE, b), paint, cap);
    m.geometry.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(2 * cap).fill(0.37), 2));
    m.name = `skilifts-${name}`; m.frustumCulled = false; m.count = 0; m.layers.enable(STILL_LAYER);
    group.add(m);
    return (meshes[name] = m);
  };
  const lift = () => uniforms.uRelief?.value ?? 1, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(0, 0, 1), P = new THREE.Vector3(), S = new THREE.Vector3();
  const put = (m, x, y, z, turn, sx = 1, sy = 1, lean = 0) => {
    Q.setFromAxisAngle(UP, turn);
    if (lean) Q.multiply(tilt.setFromAxisAngle(SIDE, lean));
    m.setMatrixAt(m.count++, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sx)));
  };
  const seats = l => Math.floor(l / KINDS.chair_lift.apart), span = l => Math.hypot(l.line.at(-1)[0] - l.line[0][0], l.line.at(-1)[1] - l.line[0][1]);
  const posts = lifts.reduce((n, l) => n + l.towers.length, 0), RC = KINDS.chair_lift.gauge / 2, RT = KINDS['t-bar'].gauge / 2;
  mesh('shafts', MODELS.shaft, posts); mesh('feet', MODELS.foot, posts);
  mesh('heads', b => MODELS.head(b, RC), posts); mesh('arms', b => MODELS.head(b, RT), posts);
  mesh('terminals', b => MODELS.terminal(b, RC, 0.55 * KINDS.chair_lift.high), 2); mesh('drags', b => MODELS.drag(b, RT, 0.55 * KINDS['t-bar'].high), 4); mesh('huts', MODELS.hut, HUTS.length + 4);
  mesh('chair_lift', MODELS.chair, lifts.filter(l => l.kind === 'chair_lift').reduce((n, l) => n + 2 * seats(span(l)) + 4, 0));
  mesh('t-bar', MODELS['t-bar'], lifts.filter(l => l.kind === 't-bar').reduce((n, l) => n + 2 * Math.ceil(span(l) / KINDS['t-bar'].apart) + 4, 0));

  const PIECE = 9, pieces = lifts.reduce((n, l) => n + 2 * Math.ceil(span(l) / PIECE), 0), wire = new THREE.InstancedBufferGeometry(), a4 = new THREE.InstancedBufferAttribute(new Float32Array(4 * pieces), 4), b3 = new THREE.InstancedBufferAttribute(new Float32Array(3 * pieces), 3);
  wire.setAttribute('aFrom', a4); wire.setAttribute('aTo', b3); wire.setDrawRange(0, 6); wire.instanceCount = pieces;
  const rope = new THREE.Mesh(wire, wirePaint(THREE, uniforms, own, [1200, 2600]));
  rope.name = 'skilifts-rope'; rope.frustumCulled = false; rope.renderOrder = 3;
  group.add(rope);

  let ways = [], relief = null, year = null, clock = 0, last = null, hung = null;
  // A place u metres round a lift's loop: up on the right, down on the left.
  const loop = (w, u) => {
    const R = w.kind.gauge / 2, turn = Math.PI * R, round = 2 * (w.length + turn), v = ((u % round) + round) % round;
    const up = v < w.length, over = !up && v < w.length + turn, down = !up && !over && v < 2 * w.length + turn;
    const s = up ? v : over ? w.length : down ? 2 * w.length + turn - v : 0, t = up ? 0 : over ? (v - w.length) / R : down ? Math.PI : Math.PI + (v - 2 * w.length - turn) / R;
    const [x, y, z] = w.at(s), c = Math.cos(t), i = Math.sin(t);
    return [x + R * (w.fx * i - w.fz * c), y, z + R * (w.fz * i + w.fx * c), w.fx * c - w.fz * i, w.fz * c + w.fx * i, round];
  };
  function stand() {
    for (const m of Object.values(meshes)) m.count = 0;
    ways = lifts.filter(l => KINDS[l.kind].since <= year).map(l => ({ ...roped(l, surfaceAt), of: l.kind }));
    let n = 0;
    for (const w of ways) {
      const turn = -Math.atan2(w.fz, w.fx), big = w.of === 'chair_lift';
      w.posts.forEach((s, i) => {
        const [x, y, z] = w.at(s), g = surfaceAt(x, z);
        if (!i || i === w.posts.length - 1) { put(meshes[big ? 'terminals' : 'drags'], x, y - 0.55 * w.kind.high, z, i ? turn + Math.PI : turn); return; }
        put(meshes.shafts, x, g, z, turn, big ? 1 : 0.62, y - g - 0.6); put(meshes.feet, x, g, z, turn, big ? 1 : 0.7, 1);
        const lean = Math.atan2(w.at(s + 5)[1] - w.at(s - 5)[1], 10);
        put(meshes[big ? 'heads' : 'arms'], x, y, z, turn, 1, 1, lean);
      });
      if (!big) for (const s of [2, w.length - 2]) { const [x, , z] = w.at(s), hx = x - w.fz * 5.5, hz = z + w.fx * 5.5; put(meshes.huts, hx, surfaceAt(hx, hz) - 0.15, hz, turn + Math.PI / 2, 0.8); }
      for (const side of [-1, 1]) for (let k = 0, many = Math.ceil(w.length / PIECE); k < many; k++, n++) {
        const R = side * w.kind.gauge / 2, [p, q] = [w.at(k / many * w.length), w.at((k + 1) / many * w.length)];
        a4.setXYZW(n, p[0] - w.fz * R, p[1], p[2] + w.fx * R, 0.018); b3.setXYZ(n, q[0] - w.fz * R, q[1], q[2] + w.fx * R);
      }
    }
    if (ways.some(w => w.of === 'chair_lift')) for (const [x, z, t] of HUTS) put(meshes.huts, x, surfaceAt(x, z) - 0.1, z, t);
    wire.instanceCount = n;
    a4.needsUpdate = b3.needsUpdate = true;
    for (const m of Object.values(meshes)) m.instanceMatrix.needsUpdate = true;
    hung = null;
  }
  return {
    group,
    get ways() { return ways; },
    get running() { return last !== null; },
    // t: seconds; snowing: whether they run.
    step(t, camera, height, snowing) {
      const mid = lifts[0].line[0], eye = camera.position, far = Math.hypot(eye.x - mid[0] - 300, eye.y - 900 * lift(), eye.z - mid[1] - 300), now = Math.floor(uniforms.uYear.value);
      group.visible = far < FAR && now >= 1980;
      if (!group.visible) { last = null; return; }
      if (relief !== lift() || (year >= KINDS.chair_lift.since) !== (now >= KINDS.chair_lift.since)) { relief = lift(); year = now; stand(); }
      own.uPx.value = height / 2 / Math.tan(camera.fov * Math.PI / 360);
      if (snowing) { clock += last === null ? 0 : Math.min(1, t - last); last = t; } else last = null;
      if (hung === clock) return;
      hung = clock;
      meshes.chair_lift.count = meshes['t-bar'].count = 0;
      for (const w of ways) {
        const m = meshes[w.of], round = loop(w, 0)[5], many = Math.min(m.instanceMatrix.count - m.count, Math.floor(round / w.kind.apart));
        for (let k = 0; k < many; k++) { const [x, y, z, fx, fz] = loop(w, clock * w.kind.speed + k / many * round); put(m, x, y, z, -Math.atan2(fz, fx)); }
        m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
// Where no tree stands: under the ropes, and round the stations.
export const underLift = lifts => (x, z) => lifts.some(l => {
  const [a, b] = [l.line[0], l.line.at(-1)], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(-0.02, Math.min(1.02, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < (l.kind === 'chair_lift' ? 7 : 5) + (t < 0.02 || t > 0.98 ? 5 : 0);
});
