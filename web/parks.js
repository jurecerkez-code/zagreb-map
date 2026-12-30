// What stands in the parks of the centre and the city's model has only as a box: King Tomislav before the station, the
// music pavilion and the three fountains on Zrinjevac (blender/parks.py) and the bronze model of the city by Kaptol (pipeline/s26_model.py,
// its low stone base and the curved wall behind it built here). The real look only; the map by year keeps its small figures.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { cast, pieceOf, parseMeshes } from './trg.js';

// Where they stand (x east, z south, metres), the way they face, and from which year; OpenStreetMap and the city's model.
export const KING = { x: 111.7, z: 828.05, front: [-0.02, 1], from: 1947, id: 'way/580200893' };
export const PAVILION = { x: 81.1, z: 299.4, front: [0.15, 0.99], from: 1891 };
export const MODEL = { x: 111.44, z: -34.35, half: [1.82, 1.75], tall: 0.44, near: 70, id: 'way/1063022539' };
// The Mushroom and the Twins, which lie the same way: their middles, the circles nobody walks into, and their years.
const twin = (x, z) => ({ x, z, from: 1894, r: 8.9, rounds: [-4.64, 0, 4.64].map(d => ({ x: x + 0.129 * d, z: z + 0.992 * d, r: 4.6 })) });
export const FOUNTAINS = [twin(110.0, 347.9), twin(65.8, 354.4), { x: 53.3, z: 250.0, from: 1893, r: 4.2, rounds: [{ x: 53.3, z: 250.0, r: 4.2 }] }];
const SPRINGS = ['way/587744876', 'way/587744877'];
const SCALE = 500, TALLER = 1.15, MIDDLE = [-50, 130];     // pipeline/s26_model.py: its scale and the middle of its window
const GRANITE = 2, CAST = 14, WALL = 15;                    // kinds (web/trg.js)
// The wall round the model, along the lawn's edge (OpenStreetMap's park), and how high and thick it is.
export const BENCH = [[106.6, -40.7], [109.1, -40.55], [111.5, -40.3], [113.1, -40.1], [115.0, -39.2], [116.6, -37.7], [117.5, -35.8], [117.8, -33.6], [118.4, -30.4]], HIGH = 0.48, THICK = 0.42;

// The city model's boxes these stand in for: every one with its middle within a step of theirs.
export function boxesUnder(attrs, count, stride) {
  const out = [];
  for (let g = 0; g < count; g++) {
    const x = attrs.getFloat32(g * stride + 12, true), z = attrs.getFloat32(g * stride + 16, true), dm = attrs.getUint16(g * stride, true);
    for (const [at, most] of [[KING, 160], [PAVILION, 160]]) if (Math.hypot(x - at.x, z - at.z) < 1.5 && dm < most) out.push(g);
  }
  return out;
}

// Quads in the files' own format: rows of four corners [x, y, z] and one normal each.
export function quads(list, kind, unit = 1000) {
  const pos = new Int16Array(16 * list.length), dir = new Int8Array(16 * list.length), idx = new Uint16Array(6 * list.length);
  list.forEach(({ at, n }, i) => {
    at.forEach((p, k) => {
      const o = 16 * i + 4 * k;
      for (let j = 0; j < 3; j++) { pos[o + j] = Math.round(p[j] * unit); dir[o + j] = Math.round(n[j] * 127); }
      pos[o + 3] = kind; dir[o + 3] = 127;
    });
    idx.set([0, 1, 2, 0, 2, 3].map(k => 4 * i + k), 6 * i);
  });
  return { pos, dir, idx };
}
export function block([a, b], y0, y1) {
  const c = [[-a, -b], [a, -b], [a, b], [-a, b]], out = [{ at: c.map(([x, z]) => [x, y1, z]), n: [0, 1, 0] }];
  c.forEach(([x, z], i) => {
    const [u, w] = c[(i + 1) % 4], l = Math.hypot(u - x, w - z);
    out.push({ at: [[x, y0, z], [u, y0, w], [u, y1, w], [x, y1, z]], n: [(w - z) / l, 0, -(u - x) / l] });
  });
  return out;
}
// The wall: a band along a line, its foot on the ground and its top level from corner to corner.
export function wall(line, high, thick, ground, [ox, oz]) {
  const side = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (b[1] - a[1]) / l * thick / 2, nz = -(b[0] - a[0]) / l * thick / 2;
    return [[p[0] + nx - ox, p[1] + nz - oz], [p[0] - nx - ox, p[1] - nz - oz], ground(p[0], p[1])];
  });
  const out = [];
  for (let i = 0; i + 1 < side.length; i++) {
    const [a, b, g] = side[i], [c, d, h] = side[i + 1];
    const face = (p, q, s) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); out.push({ at: [[p[0], g - 0.4, p[1]], [q[0], h - 0.4, q[1]], [q[0], h + high, q[1]], [p[0], g + high, p[1]]], n: [s * (q[1] - p[1]) / l, 0, -s * (q[0] - p[0]) / l] }); };
    face(a, c, 1); face(b, d, -1);
    out.push({ at: [[a[0], g + high, a[1]], [c[0], h + high, c[1]], [d[0], h + high, d[1]], [b[0], g + high, b[1]]], n: [0, 1, 0] });
  }
  for (const [[a, b, g], s] of [[side[0], 1], [side.at(-1), -1]]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    out.push({ at: [[a[0], g - 0.4, a[1]], [b[0], g - 0.4, b[1]], [b[0], g + high, b[1]], [a[0], g + high, a[1]]], n: [s * (b[1] - a[1]) / l, 0, -s * (b[0] - a[0]) / l] });
  }
  return out;
}

export async function makeParks({ THREE, uniforms, surfaceAt, yearMax, invalidate = () => {}, small = null, base = 'models/' }) {
  const res = await steady(`${base}parks.bin.gz`);
  if (!res.ok) throw new Error(`parks.bin.gz: ${res.status}`);
  const [king, pavilion, twins, mushroom] = parseMeshes(await gunzip(await res.arrayBuffer()));
  const material = cast({ THREE, uniforms }), group = new THREE.Group();
  group.name = 'parks';
  const make = (m, at, name, unit) => {
    const mesh = pieceOf(THREE, m, material, unit);
    mesh.name = name;
    if (at.front) mesh.rotation.y = Math.atan2(-at.front[1], at.front[0]);
    mesh.position.set(at.x, 0, at.z);
    group.add(mesh);
    return mesh;
  };
  const rider = make(king, KING, 'tomislav'), music = make(pavilion, PAVILION, 'pavilion');
  const pools = FOUNTAINS.map((at, i) => make(i < 2 ? twins : mushroom, at, i < 2 ? 'blizanci' : 'gljiva'));
  const low = make(quads([...block(MODEL.half, -0.5, MODEL.tall - 0.05)], GRANITE), MODEL, 'maketa-base');
  const plate = make(quads([...block([1.765, 1.705], MODEL.tall - 0.06, MODEL.tall)], CAST), MODEL, 'maketa-plate');
  let bench = null, city = [], asked = false, laid = NaN;
  const spots = [[KING, rider], [PAVILION, music], [MODEL, low], [MODEL, plate], ...FOUNTAINS.map((at, i) => [at, pools[i]])];
  // Everything stands on the ground as the hills are drawn; the wall is laid anew with them.
  function lay() {
    const relief = uniforms.uRelief.value, g = surfaceAt(MODEL.x, MODEL.z) + surfaceAt(KING.x, KING.z);
    if (Math.abs(g + relief - laid) < 0.004) return;
    laid = g + relief;
    for (const [at, mesh] of spots) {
      let y = Infinity;
      for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) y = Math.min(y, surfaceAt(at.x + dx, at.z + dz));
      mesh.position.y = at === MODEL ? surfaceAt(at.x, at.z) : y;
    }
    for (const m of city) m.position.y = low.position.y + MODEL.tall;
    if (bench) { group.remove(bench); bench.geometry.dispose(); }
    const y = surfaceAt(MODEL.x, MODEL.z);
    bench = make(quads(wall(BENCH, HIGH, THICK, (x, z) => surfaceAt(x, z) - y, [MODEL.x, MODEL.z]), WALL), MODEL, 'maketa-bench');
    bench.position.y = y;
    bench.layers.mask = low.layers.mask;
  }
  // The bronze city, once somebody comes near: its hills are the map's own, as steep as its houses are tall.
  async function loadCity() {
    const parts = parseMeshes(await small());
    const relief = uniforms.uRelief.value || 1, up = (x, z) => surfaceAt(MIDDLE[0] + x * SCALE, MIDDLE[1] + z * SCALE) / relief;
    let least = Infinity;
    for (let x = -1.76; x <= 1.76; x += 0.16) for (let z = -1.7; z <= 1.7; z += 0.17) least = Math.min(least, up(x, z));
    for (const m of parts) {
      const mesh = make(m, MODEL, 'maketa', 10000), p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.004 + Math.max(0, up(p.getX(i), p.getZ(i)) - least) * TALLER / SCALE);
      mesh.geometry.computeBoundingSphere();
      mesh.position.y = low.position.y + MODEL.tall;
      mesh.layers.mask = 1;                                // drawn, no shadow of its own: its houses are centimetres high
      city.push(mesh);
    }
    invalidate();
  }
  const from = (camera, at) => camera.position.distanceTo(new THREE.Vector3(at.x, surfaceAt(at.x, at.z), at.z));
  return {
    group, stands: [KING.id, MODEL.id, ...SPRINGS],
    // Once a drawn frame. boxes: the numbers of the city model's boxes under them, which go while these stand.
    step(camera, boxes = []) {
      const y = uniforms.uYear.value, on = uniforms.uReal.value === 1;
      group.visible = on;
      uniforms.uGoneToo.value.fromArray([0, 1, 2].map(i => on && boxes[i] !== undefined ? boxes[i] : -1));
      if (!on) return;
      lay();
      rider.visible = y >= KING.from && from(camera, KING) < 2600;
      music.visible = y >= PAVILION.from && from(camera, PAVILION) < 1600;
      FOUNTAINS.forEach((at, i) => { pools[i].visible = y >= at.from && from(camera, at) < 1400; });
      // The model has no year on record, so like a house without one it is there today.
      const d = from(camera, MODEL), here = y >= yearMax && d < 500;
      low.visible = plate.visible = bench.visible = here;
      if (here && d < MODEL.near && !asked && small) { asked = true; loadCity().catch(e => { console.warn('The bronze model did not load.', e); }); }
      for (const m of city) m.visible = here && d < MODEL.near * 1.3;
    },
    get on() { return group.visible; },
  };
}
