// The life in the streets of the real look, drawn: people on the pavements, at the stops and in the trams, cars driving and
// cars parked. Who is where and what they do is a simulation of its own (web/traffic.js); here are the bodies, the houses
// that stand in their way (a picture of the roofs from above says where those are), the wires and the trams' passengers.
import { makeWires } from './wires.js';
import { loadPeople, makeCrowd, dress, gripOf, CLIPS } from './people.js';
import { loadCars, makeFleet, paintOf, LAMPS, BRAKE } from './cars.js';
import { indexWays } from './carpet.js';
import { makeLife, onRoad, hash, R } from './traffic.js';
import { PLAN, RAIL, ROOM, SECTION_MESH } from './tram-plan.js';
import { MOVER_LAYER } from './real.js';

export const SOLID_LAYER = 7;
// ---------- where the houses stand: the city's roofs from straight above, read back once a window ----------
// how(): what the city looked like then, to be asked for with the picture.
function makeSolid({ THREE, renderer, scene, before, after, surfaceAt, how = () => '', size = 768 }) {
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
  const heightAt = (x, z) => {
    const i = Math.floor((x - at.x + at.r) / (2 * at.r) * size), j = Math.floor((at.z + at.r - z) / (2 * at.r) * size);
    if (i < 0 || j < 0 || i >= size || j >= size) return -Infinity;
    const k = (j * size + i) * 4, d = (grid[k] * 256 + grid[k + 1]) / 65535;
    return d > 0.9995 ? -Infinity : TOP - d * FAR;
  };
  return {
    get ready() { return !!grid; }, get how() { return at?.how; }, get taken() { return at; },
    // How high a house at (x, z) reaches, as y; -Infinity where there is none and outside the picture.
    top: heightAt,
    async look(x, z, r) {
      if (busy) return false;
      busy = true;
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0; cam.far = FAR;
      cam.position.set(x, TOP, z); cam.up.set(0, 0, -1); cam.lookAt(x, 0, z);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), tone = renderer.toneMapping;
      renderer.getClearColor(clear);
      const now = how();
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
      grid = px; at = { x, z, r, how: now };
      return true;
    },
    // Metres of house over the ground at (x, z); 0 on the open street or outside the picture.
    over(x, z) {
      const y = grid ? heightAt(x, z) : -Infinity;
      return y > -Infinity ? Math.max(0, y - surfaceAt(x, z)) : 0;
    },
  };
}

// ---------- the seats of a TMK 2200, as web/tram-plan.js lays them out for blender/tmk2200.py and for the people here ----------
// s: the section; x forward and y left of its middle; h: the way one faces, turned from forward to the right, in radians.
const turn = deg => -deg * Math.PI / 180;
export const SEATS = SECTION_MESH.flatMap((m, s) => PLAN[m].seats.map(([x, y, deg]) => ({ s, x, y, h: turn(deg) })));
// Who sits by a wall keeps clear of it: elbows and feet are wider than the seat's shell. A seat over the wheels has its
// back to the wall, and one sits in it as it is.
export const sitsAt = s => (Math.abs(Math.sin(s.h)) > 0.5 ? s.y : s.y - Math.sign(s.y) * (Math.abs(s.y) > 0.75 ? 0.05 : 0.02));
const STANDS = SECTION_MESH.flatMap((m, s) => PLAN[m].stands.map(([x, y, deg]) => ({ s, x, y, h: turn(deg) })));
// The straps hang from the two rails over the aisle's sides, but where a pole meets the rail (blender/tmk_inside.py interior).
export const STRAPS = SECTION_MESH.map(m => [-1, 1].map(side => {
  const [a, b] = ROOM[m], l = [];
  for (let x = a + 0.62; x < b - 0.4; x += RAIL.step) if (!PLAN[m].poles.some(p => Math.abs(p[0] - x) < 0.09 && Math.abs(p[1] - side * RAIL.y) < 0.13)) l.push(x);
  return l;
}));
// The driver's seat: in the front section, at the middle of the desk, higher than the passengers'.
export const DRIVER = { s: 0, x: 1.60, y: 0, h: 0, top: 0.985 };
// Who drives, by their names in blender/people.py, all in one dark blue.
const DRIVERS = ['m5', 'f5', 'm2', 'f1'], UNIFORM = [40, 45, 58];
// Where someone stands to hold the strap nearest (x, y) of section s, turned to that side's windows but for `turn`;
// grip: gripOf the body, at its size.
export function atStrap({ s, x, y }, turn, grip, size = 1) {
  const side = y >= 0 ? 1 : -1, sx = STRAPS[s][side > 0 ? 1 : 0].reduce((b, q) => (Math.abs(q - x) < Math.abs(b - x) ? q : b)), h = -side * Math.PI / 2 + turn;
  const g = grip.map(v => v * size);
  return { s, x: sx - g[2] * Math.cos(h) - g[0] * Math.sin(h), y: side * RAIL.y + g[2] * Math.sin(h) - g[0] * Math.cos(h), h };
}
export const SEAT_TOP = 0.86, FLOOR = 0.35;

export async function makeStreet({ THREE, renderer, scene, uniforms, surfaceAt, ways, pts, rules = null, trams, before, after, how, small = false, models = 'models/', hour = () => 15, raised = () => 0, things, guests = [] }) {
  const winter = uniforms.uSnow?.value > 0;      // it snows as the street opens: coats and scarves, not T-shirts
  const [folk, garage] = await Promise.all([loadPeople(models, winter), loadCars(models)]);
  const wear = (seed, who) => dress(seed, folk.people[who].old, winter);
  const crowd = makeCrowd({ THREE, uniforms, data: folk, caps: small ? [10, 60, 260] : [20, 120, 520], cast: 130, layer: MOVER_LAYER });
  const fleet = makeFleet({ THREE, uniforms, data: garage, caps: small ? [7, 30, 240] : [12, 60, 440], cast: 170, layer: MOVER_LAYER });
  const group = new THREE.Group();
  group.name = 'street';
  const wires = makeWires({ THREE, uniforms });
  group.add(crowd.group, fleet.group, wires.group);
  const solid = makeSolid({ THREE, renderer, scene, before, after, surfaceAt, how });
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

  let solidAt = null, eye = null, last = 0;
  const seen = new THREE.Frustum(), mat = new THREE.Matrix4(), ball = new THREE.Sphere();
  // Whether nobody would see somebody appear at (x, z): further off than `far`, or out of the picture.
  const hidden = (x, z, far) => { const d = Math.hypot(x - eye.position.x, z - eye.position.z); ball.center.set(x, surfaceAt(x, z) + 1, z); ball.radius = 3; return d > far || !seen.intersectsSphere(ball); };
  const life = makeLife({ ways, pts, cells: indexWays(ways, pts), rules, solid, surfaceAt, garage: garage.cars, folk: folk.people.length,
    stride: crowd.strideOf, clips: Object.fromEntries(Object.entries(CLIPS).map(([k, c]) => [k, c.s])), dress: wear, paintOf, trams, hidden, things, hour, small });
  const { cars, people } = life;

  // ---- the wires over the tracks, once the houses they are tied to are known
  function hang() {
    wires.build(life.graph.rails, { over: (x, z) => solid.over(x, z), ground: surfaceAt, clear: (x, z) => !onRoad(life.graph, x, z, -0.25) });
  }

  // Who stands where no street leads, on a floor of its own (web/sljeme.js): the same people all day.
  const still = guests.map((g, i) => { const who = (i * 7 + 3) % folk.people.length; return { ...g, who, look: wear(900 + i * 13, who), at: i * 0.37 }; });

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
    for (const [all, drives] of [[cars, true], [life.parked, false]]) {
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
      m.y = surfaceAt(m.x, m.z) + raised(m.x, m.z);
      const d = Math.hypot(m.x - ex, m.y - ey, m.z - ez);
      if (d * zoom > 420 || !see(m, d < 40 ? 6 : 1.2)) continue;
      folkIn.push([d, m]);
    }
    for (const g of still) {
      const d = Math.hypot(g.x - ex, g.z - ez);
      if (d > 300 || uniforms.uYear.value < g.since) continue;
      g.y = surfaceAt(...g.foot) + g.up; g.phase = g.at + performance.now() / 1000 / CLIPS[g.clip].s;
      if (d * zoom < 300 && see(g, 1.2)) folkIn.push([d, g]);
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
    const drives = Math.max(0, folk.people.findIndex(p => p.name === DRIVERS[Math.floor(hash(trip, 7) * DRIVERS.length)]));
    c = [{ seat: -1, s: DRIVER, who: drives, clip: 'sit', phase: hash(trip, 9), look: { ...wear(trip * 41, drives), top: UNIFORM, leg: UNIFORM } }];
    SEATS.forEach((s, i) => { if (hash(trip, i + 10) < full) { const who = Math.floor(hash(trip, i + 90) * folk.people.length); c.push({ seat: i, s, who, clip: hash(trip, i + 170) < 0.42 ? 'sitPhone' : 'sit', phase: hash(trip, i + 250), look: wear(trip * 31 + i, who) }); } });
    const taken = new Set();
    STANDS.forEach((s, i) => {
      if (hash(trip, i + 330) >= full * 0.9) return;
      const who = Math.floor(hash(trip, i + 360) * folk.people.length), look = wear(trip * 37 + i, who), holds = hash(trip, i + 390) < 0.7;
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
        if (own && riding.free.includes(r.seat)) continue;
        const f = e.pose.sections[r.s.s], h = Math.hypot(f.fx, f.fz) || 1, rx = -f.fz / h, rz = f.fx / h, up = r.seat >= 0 ? SEAT_TOP : r.s.top ?? FLOOR;
        const left = r.seat >= 0 ? sitsAt(r.s) : r.s.y, x = f.x + f.fx * r.s.x - rx * left, z = f.z + f.fz * r.s.x - rz * left, y = f.y + f.fy * r.s.x + up, d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
        if (own && d < (r.seat >= 0 || r.s === DRIVER ? 0.55 : 1.7)) continue;      // nobody stands in the visitor's face
        ball.center.set(x, y + 0.5, z); ball.radius = 1;
        if (!seen.intersectsSphere(ball)) continue;
        const head = Math.atan2(f.fz, f.fx);
        out.push([d, { who: r.who, look: r.look, clip: r.clip, phase: r.phase + now / CLIPS[r.clip].s, x, y, z, heading: head + r.s.h, aboard: true }]);
      }
    }
    return out;
  }

  let looking = false, city = '', since = 0, pictures = 0;             // what the city looks like (how), and since when
  return {
    group, crowd, fleet, cars, people, solid, wires, life,
    get pictures() { return pictures; },                  // how many times the houses have been looked at from above
    get parked() { return life.parked; }, get stops() { return life.stops; }, get graph() { return life.graph; }, want: life.count,
    // at: the point the visitor looks from or at; riding: { trip, free: the seats left empty for the view } inside a tram.
    step(now, camera, at, { shown = true, riding = null } = {}) {
      group.visible = shown;
      if (!shown) return;
      eye = camera;
      wires.view(camera, renderer.domElement.height);
      camera.updateMatrixWorld();
      seen.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const dt = last ? Math.min(0.12, Math.max(0, (now - last) / 1000)) : 0.016;
      last = now;
      life.step(at, dt);
      const is = how?.() ?? '';
      if (is !== city) { city = is; since = now; }
      // The picture of the houses is taken anew further on, and when others stand there: a year chosen, a period alone.
      if (!looking && (!solidAt || Math.hypot(at.x - solidAt.x, at.z - solidAt.z) > 70 || solid.how !== city && now - since > 700)) {
        looking = true;
        const a = { x: at.x, z: at.z };
        solid.look(a.x, a.z, R).then(() => { solidAt = a; looking = false; pictures++; life.housed(); hang(); }, () => { looking = false; });
      }
      draw(camera, riding);
    },
    get busy() { return group.visible && (crowd.levels.some(l => l.n) || fleet.levels.some(l => l.n)); },
  };
}
