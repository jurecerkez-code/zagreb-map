// The street under the real look (web/real.js): asphalt, granite kerbs, pavements, tram rails, zebras and dashes, sharp
// to the centimetre round the eye.
//
// The map's own streets are ribbons, one per way (web/roads-layer.js), and where two ways cross each paints its pavement
// over the other's asphalt. Here the ways near the eye are drawn from above into one texture as distances instead of
// colours: every segment writes how far inside its asphalt a point is, and the blend keeps the largest. The union of
// the streets comes out with clean corners at every junction, and because a distance interpolates where a colour blurs,
// a 10 cm texel still gives a hard edge a hand's width from the camera. The ground's own shader reads it (STREET_GLSL),
// so there is no second surface to fight with the terrain.
//
// Everything in it is mapped (OpenStreetMap): the widths by class, the rails, and a zebra where a footway crosses a
// carriageway. The dashes are the one convention: a centre line on the roads wide enough to have one.
import { steady } from './net.js';

const CARS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const LINED = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const WALKS = new Set(['footway', 'pedestrian', 'cycleway', 'path', 'steps']);
export const GAUGE = 1.0;         // Zagreb's trams run on metre gauge
export const RANGE = { road: 4, walk: 12, rail: 2, paint: 1 };   // metres one channel spans
export const CELL = 200;
const FLOATS = 8;
const KIND = { road: 0, walk: 1, rail: 2, dash: 3, zebra: 4 };
const LAWN = 0.25, WOODS = 0.12, SAND = 0.38;  // the paint channel's value on a lawn, in a wood and on sand: any paint is over it
const DRIVE = 3;                  // metres: a way in to a yard or a garage lies level with the pavement it crosses, with no kerbs of its own

// The mapped ways and tracks newer than they are ([x, z, …] each), as one set of ways and points.
export function withRails({ ways, points }, tracks) {
  if (!tracks.length) return { ways, points };
  const all = new Float32Array(points.length + tracks.reduce((n, t) => n + t.length, 0)), more = [];
  all.set(points);
  let o = points.length;
  for (const t of tracks) {
    all.set(t, o);
    more.push({ o: o / 2, c: t.length / 2, w: 7, cls: 'tram' });
    o += t.length;
  }
  return { ways: ways.concat(more), points: all };
}

// The ways in a coarse grid, by the cells their boxes touch.
export function indexWays(ways, pts) {
  const cells = new Map();
  ways.forEach((w, i) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = w.o; k < w.o + w.c; k++) {
      const x = pts[2 * k], z = pts[2 * k + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) {
      for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
        const key = a * 4096 + b;
        const list = cells.get(key);
        if (list) list.push(i); else cells.set(key, [i]);
      }
    }
  });
  return cells;
}

// Where two segments cross: [t on the first, x, z], or null. A footway that only touches the road's centre line counts.
export function crossing(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : [t, ax + rx * t, az + rz * t];
}

// Everything to draw in the window of half-width R round (x, z): FLOATS numbers a piece, [ax, az, bx, bz, half width,
// kind, metres along the way at a, 0].
export function streetPieces(ways, pts, cells, x, z, R, { paint = true } = {}) {
  const out = [], seen = new Set(), near = [];
  for (let a = Math.floor((x - R) / CELL); a <= Math.floor((x + R) / CELL); a++) {
    for (let b = Math.floor((z - R) / CELL); b <= Math.floor((z + R) / CELL); b++) {
      for (const i of cells.get(a * 4096 + b) ?? []) if (!seen.has(i)) { seen.add(i); near.push(ways[i]); }
    }
  }
  const inside = (ax, az, bx, bz, m) => Math.max(ax, bx) > x - R - m && Math.min(ax, bx) < x + R + m && Math.max(az, bz) > z - R - m && Math.min(az, bz) < z + R + m;
  // How many arms of carriageway meet at a point: three or more make a junction, and no dash runs through one.
  const arms = new Map(), at = k => `${Math.round(pts[2 * k] * 4)},${Math.round(pts[2 * k + 1] * 4)}`;
  if (paint) {
    for (const w of near) {
      if (!CARS.has(w.cls)) continue;
      for (let k = w.o; k < w.o + w.c; k++) {
        const key = at(k), e = arms.get(key) ?? { n: 0, half: 0 };
        e.n += k === w.o || k === w.o + w.c - 1 ? 1 : 2;
        e.half = Math.max(e.half, w.w / 2);
        arms.set(key, e);
      }
    }
  }
  const roads = [], walks = [];
  for (const w of near) {
    const kind = w.cls === 'tram' ? KIND.rail : WALKS.has(w.cls) || w.cls === 'service' ? KIND.walk : KIND.road;
    const half = kind === KIND.walk ? Math.max(w.w, w.cls === 'service' ? DRIVE : 1.6) / 2 : w.w / 2, lined = paint && LINED.has(w.cls) && w.w >= 7;
    let s = 0;
    const cuts = [];                                   // where along the way its junctions are, and how wide
    if (lined) {
      let l = 0;
      for (let k = w.o; k < w.o + w.c; k++) {
        if (k > w.o) l += Math.hypot(pts[2 * k] - pts[2 * k - 2], pts[2 * k + 1] - pts[2 * k - 1]);
        const e = arms.get(at(k));
        if (e?.n >= 3) cuts.push([l - e.half - 7, l + e.half + 7]);
      }
    }
    for (let k = w.o; k < w.o + w.c - 1; k++) {
      const ax = pts[2 * k], az = pts[2 * k + 1], bx = pts[2 * k + 2], bz = pts[2 * k + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 0.01 && inside(ax, az, bx, bz, half + 6)) {
        out.push(ax, az, bx, bz, half, kind, s, 0);
        if (kind === KIND.road) roads.push([ax, az, bx, bz, half, len]);
        else if (kind === KIND.walk && w.cls === 'footway') walks.push([ax, az, bx, bz]);
        if (lined) {
          let from = 0;                                // the stretches of this segment between its junctions
          const free = [];
          for (const [c0, c1] of cuts) {
            if (c0 - s > from) free.push([from, Math.min(len, c0 - s)]);
            from = Math.max(from, c1 - s);
          }
          if (from < len) free.push([from, len]);
          for (const [f0, f1] of free) {
            if (f1 - f0 < 0.5) continue;
            const p = f0 / len, q = f1 / len;
            out.push(ax + (bx - ax) * p, az + (bz - az) * p, ax + (bx - ax) * q, az + (bz - az) * q, 0.08, KIND.dash, s + f0, 0);
          }
        }
      }
      s += len;
    }
  }
  if (paint) {
    const done = [];
    for (const [ax, az, bx, bz] of walks) {
      for (const [cx, cz, dx, dz, half, len] of roads) {
        const hit = crossing(cx, cz, dx, dz, ax, az, bx, bz);
        if (!hit || done.some(d => (d[0] - hit[1]) ** 2 + (d[1] - hit[2]) ** 2 < 36)) continue;
        const ux = (dx - cx) / len, uz = (dz - cz) / len, wl = Math.hypot(bx - ax, bz - az);
        if (Math.abs((bx - ax) * ux + (bz - az) * uz) > 0.7 * wl) continue;   // it runs along the road, not over it
        done.push([hit[1], hit[2]]);
        out.push(hit[1] - ux * 1.75, hit[2] - uz * 1.75, hit[1] + ux * 1.75, hit[2] + uz * 1.75, half - 0.25, KIND.zebra, 0, 0);
      }
    }
  }
  return new Float32Array(out);
}

export const carpetUniforms = THREE => ({ uCar: { value: null }, uCarAt: { value: new THREE.Vector3(0, 0, 1) }, uCarOn: { value: 0 }, uSt: { value: null }, uStOn: { value: 0 } });

// Whether a fragment of the map's own ribbons lies under the carpet, and must give way to it.
export const UNDER_CARPET_GLSL = /* glsl */`
  float turfHere = 0.0;   // how much of this point the city maps as grass, for the real look (app.js main)
  uniform vec3 uCarAt;      // the window's centre x, z and its half-width
  uniform float uCarOn;
  bool underCarpet(vec2 p) { vec2 e = abs(p - uCarAt.xy); return uCarOn > 0.5 && max(e.x, e.y) < uCarAt.z * 0.985; }
`;

// Within this many metres of Ban Jelacic Square the pavements are granite; further out Zagreb walks on asphalt between
// granite kerbs. The square's own slabs: metres, and the angle they are laid at.
export const GRANITE_R = 420, SLAB = [1.05, 0.62];
// The square itself is ruled off by bands of dark granite, a row of slabs wide, which the City's photograph shows: where two
// of them cross, the way they run, how far apart they are, and how far they reach from that crossing, along and across.
export const BANDS = { at: [28.63, 10.14], along: [0.980, 0.198], apart: [12.3, 15.6], from: [-101, -40], to: [58, 8] };
// St Mark's Square is laid in setts from wall to wall, its carriageway too: the photograph on the church's card shows
// them. The church's own frame (web/marko.js): its portal, the way its nave runs, and the square's sides from there.
const SETTS = { x: -278, z: -357.3, along: [0.9927, 0.1211], from: [-25, -39], to: [31, 47] };

// Needs REAL_GLSL, WEATHER_GLSL (wNoise, wHash, drift, uWet, uSnow), MEADOW_GLSL (web/fall.js) and UNDER_CARPET_GLSL.
// uSt: the baked materials (pipeline/s20_street_materials.py): four layers of colour with roughness in alpha (granite,
// asphalt, grass, dirt) and four of relief.
export const STREET_GLSL = /* glsl */`
  uniform sampler2D uCar;
  uniform highp sampler2DArray uSt;
  uniform float uStOn;
  struct Stuff { vec3 c; vec2 g; float rough; };          // colour, slope, roughness
  vec3 stLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
  // A material at p, metres; how, 0 to 1, turns and shifts it, so that no two slabs are cut from the same place.
  Stuff stuffAt(vec2 p, float span, int layer, float how, vec2 dx, vec2 dy) {
    float q = floor(how * 4.0);
    vec2 r = q < 0.5 ? vec2(1.0, 0.0) : q < 1.5 ? vec2(0.0, 1.0) : q < 2.5 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0);
    mat2 R = mat2(r.x, r.y, -r.y, r.x);
    vec2 uv = R * p / span + fract(how * vec2(37.31, 91.73)), gx = R * dx / span, gy = R * dy / span;
    vec4 a = textureGrad(uSt, vec3(uv, float(layer)), gx, gy), b = textureGrad(uSt, vec3(uv, float(layer + 4)), gx, gy);
    return Stuff(stLin(a.rgb), (b.rg * 2.0 - 1.0) * R, a.a);
  }
  vec3 dirtAt(vec2 p, float span) { return texture(uSt, vec3(p / span, 3.0)).rgb; }
  float lawnIn(float a) { return smoothstep(${(LAWN * 0.25).toFixed(3)}, ${(LAWN * 0.75).toFixed(3)}, a) * (1.0 - smoothstep(${(LAWN * 1.2).toFixed(3)}, ${(LAWN * 1.4).toFixed(3)}, a)); }
  float sandIn(float a) { return smoothstep(${(SAND - 0.05).toFixed(3)}, ${(SAND - 0.02).toFixed(3)}, a) * (1.0 - smoothstep(${(SAND + 0.02).toFixed(3)}, ${(SAND + 0.05).toFixed(3)}, a)); }
  // A beach's shingle, a racecourse's sand: pale, raked or trodden in long soft waves, and its grains near the eye.
  Stuff sandAt(vec2 p, float d) {
    float close_ = 1.0 - smoothstep(6.0, 26.0, d), grain = wHash(floor(p * 70.0)), clump = wNoise(p * 13.0), wave = wNoise(p / vec2(2.3, 1.7)), wide = wNoise(p / 17.0);
    vec3 c = vec3(0.330, 0.292, 0.246) * mix(0.84, 1.12, 0.5 * wide + 0.3 * wave + 0.2 * clump);
    c *= mix(1.0, (0.72 + 0.56 * grain) * (0.92 + 0.16 * clump), close_);
    return Stuff(c, (vec2(wHash(floor(p * 70.0) + 5.0), wHash(floor(p * 70.0) + 9.0)) - 0.5) * 0.24 * close_ + (vec2(wave, wNoise(p / vec2(1.7, 2.3) + 9.0)) - 0.5) * 0.10 * (1.0 - smoothstep(30.0, 120.0, d)), 0.95);
  }
  // A town's lawn near the eye: blades, clumps, and the paler patches where people cut across.
  Stuff lawn(vec2 p, vec3 far, float d) {
    vec2 dx = dFdx(p), dy = dFdy(p);
    Stuff s = stuffAt(p, 1.6, 2, 0.0, dx, dy);
    float keep = 1.0 - smoothstep(18.0, 90.0, d);
    s.c = mix(far, mix(vec3(dot(s.c, vec3(0.3, 0.6, 0.1))), s.c, 0.72) * mix(vec3(1.0), far / max(dot(far, vec3(0.33)), 0.01), 0.35), keep);
    s.g *= keep;
    return s;
  }
  // Setts in rows, no two alike: worn round and polished on top, sand and dirt between. m: metres in the square's frame.
  Stuff setts(vec2 m, vec3 dirt, float d) {
    const vec2 A = vec2(${SETTS.along.join(', ')});
    float row = floor(m.y / 0.155), long_ = 0.185 + 0.05 * wHash(vec2(row, 2.0));
    vec2 q = vec2(m.x / long_ + 7.0 * wHash(vec2(row, 5.0)) + 0.16 * sin(m.x * 2.3 + row), m.y / 0.155), f = fract(q) - 0.5, id = vec2(floor(q.x), row);
    float own = wHash(id), soft = max(fwidth(m.x), fwidth(m.y)) / 0.155, seen = 1.0 - smoothstep(0.28, 0.72, soft);
    vec2 e = abs(f) * vec2(long_, 0.155), room = vec2(long_, 0.155) * 0.5 - 0.006 - 0.008 * wHash(id + 3.0) - e;
    float joint = 1.0 - smoothstep(0.0, 0.012 + soft * 0.04, min(room.x, room.y));
    vec3 stone = mix(vec3(0.100, 0.088, 0.070), vec3(0.190, 0.170, 0.136), own) * mix(vec3(1.0), vec3(1.10, 0.98, 0.84), step(0.72, fract(own * 7.0)));
    vec3 c = mix(vec3(0.126, 0.112, 0.090), mix(stone, vec3(0.055, 0.048, 0.038), joint * 0.85), seen);
    c *= (0.80 + 0.42 * dirt.r) * mix(1.0, mix(0.74, 1.24, wNoise(m / vec2(0.62, 0.31))), 1.0 - smoothstep(0.7, 2.2, soft)) * mix(0.88, 1.12, wNoise(m / 2.7));      // laid and mended by the barrow
    vec2 g = (f * abs(f) * 1.9 + (vec2(wHash(id + 11.0), wHash(id + 23.0)) - 0.5) * 0.22) * seen * (1.0 - joint) * (1.0 - smoothstep(12.0, 60.0, d));
    return Stuff(c, g.x * A + g.y * vec2(A.y, -A.x), mix(0.62, 0.92, joint * seen));
  }
  // A town's grass: worn and dry in patches, never one green.
  vec3 turfAt(vec2 p) {
    float worn = 0.45 * wNoise(p / 23.0) + 0.35 * wNoise(p / 5.3 + 3.0) + 0.20 * wNoise(p / 1.1);
    return mix(vec3(0.044, 0.064, 0.020), vec3(0.098, 0.099, 0.046), smoothstep(0.25, 0.80, worn)) * 0.95;
  }
  // Under the trees of a wood: leaves lying as they fell, earth where the slope has shed them, ivy over both in patches.
  Stuff underTrees(vec2 p, float d) {
    float big = wNoise(p / 6.3 + 11.0), mid = wNoise(p / 1.9 + 5.0), near = 1.0 - smoothstep(9.0, 34.0, d);
    float ivy = smoothstep(0.42, 0.66, 0.50 * big + 0.25 * mid + 0.25 * wNoise(p / 0.7)), bare = smoothstep(0.60, 0.80, wNoise(p / 4.1 + 31.0));
    vec3 leaves = mix(vec3(0.070, 0.052, 0.034), vec3(0.102, 0.080, 0.054), mid);
    vec2 g = vec2(0.0);
    if (near > 0.0) {
      // Two layers of them, a hand wide, each its own way round and its own brown.
      for (int k = 0; k < 2; k++) {
        vec2 q = p * (k == 0 ? 9.0 : 12.5) + float(k) * 7.3, i = floor(q), e = fract(q) - 0.5;
        float own = wHash(i + float(k) * 19.0), a = own * 6.2832, w = 0.5 * abs(dot(e, vec2(-sin(a), cos(a)))) + 0.28 * length(e);
        float leaf = (1.0 - smoothstep(0.16, 0.20, w)) * near;
        leaves = mix(leaves * mix(1.0, 0.86, near), mix(vec3(0.082, 0.052, 0.028), vec3(0.176, 0.130, 0.080), fract(own * 7.0)), leaf);
        g += vec2(cos(a), sin(a)) * (own - 0.5) * 0.5 * leaf;
      }
    }
    vec3 c = mix(leaves, vec3(0.052, 0.044, 0.034) * (0.8 + 0.4 * mid), bare * 0.7);
    float tuft = wNoise(p * 17.0) * near + 0.5 * (1.0 - near);
    c = mix(c, vec3(0.022, 0.041, 0.014) * (0.55 + 1.0 * tuft), ivy * mix(0.75, 0.95, uLeafy));
    g = mix(g, vec2(tuft - wNoise(p * 17.0 + vec2(0.35, 0.0)), tuft - wNoise(p * 17.0 + vec2(0.0, 0.35))) * near, ivy);
    return Stuff(mix(c, c * vec3(0.62, 0.92, 0.55) + vec3(0.0, 0.010, 0.0), uLeafy * 0.55), g, 0.96);
  }
  // The street at p over the bare ground c, lit. eye: from the camera to p.
  vec3 realStreet(vec3 c, vec3 p, vec3 n, float vis, vec3 eye) {
    float d = length(eye);
    vec3 dir = eye / max(d, 1e-3);
    vec2 uv = (p.xz - uCarAt.xy) / uCarAt.z * 0.5 + 0.5, dx = dFdx(p.xz), dy = dFdy(p.xz);
    vec4 T = texture(uCar, uv);
    float road = (T.r - 0.5) * ${RANGE.road.toFixed(1)}, walk = (T.g - 0.5) * ${RANGE.walk.toFixed(1)};
    float track = (1.0 - T.b) * ${RANGE.rail.toFixed(1)}, paint = (T.a - 0.5) * ${RANGE.paint.toFixed(1)};
    float fR = clamp(fwidth(road), 0.004, 0.5), fW = clamp(fwidth(walk), 0.004, 0.5), fT = clamp(fwidth(track), 0.003, 1.0), fP = clamp(fwidth(paint), 0.004, 0.5);
    float mid = 1.0 - smoothstep(40.0, 260.0, d), near = 1.0 - smoothstep(25.0, 90.0, d);
    // A lawn drawn to its own outline: grass whatever the 16 m mask says, up to its edge.
    // The polygons are drawn without a soft edge: four looks half a texel out round their steps off.
    vec2 step_ = 0.9 / vec2(textureSize(uCar, 0));
    float plot = lawnIn(T.a) * 0.2;
    float sands = sandIn(T.a) * 0.2;
    for (int i = 0; i < 4; i++) { float a = texture(uCar, uv + step_ * vec2(i < 2 ? 1.0 : -1.0, i % 2 < 1 ? 1.0 : -1.0)).a; plot += lawnIn(a) * 0.2; sands += sandIn(a) * 0.2; }
    sands = smoothstep(0.3, 0.7, sands) * (1.0 - smoothstep(-0.8, -0.3, road));
    plot = smoothstep(0.3, 0.7, plot);
    c = mix(c, turfAt(p.xz), plot * (1.0 - turfHere));
    // A wood's floor: last autumn's leaves, bare earth where the slope sheds them, ivy in patches (pipeline/s27_squares.py).
    float under = smoothstep(${(WOODS * 0.35).toFixed(3)}, ${(WOODS * 0.75).toFixed(3)}, T.a) * (1.0 - smoothstep(${(WOODS * 1.25).toFixed(3)}, ${(WOODS * 1.6).toFixed(3)}, T.a));
    float green = max(max(max(max(turfHere, plot), under), sands), smoothstep(0.0, 0.05, c.g - max(c.r, c.b)));
    float blot = wNoise(p.xz / 3.1), wide = wNoise(p.xz / 14.0);
    float out_ = length(p.xz);
    // Bare town ground beside a pavement is paved too, up to the walls; grass stays grass.
    walk += mix(5.0, 13.0, 1.0 - smoothstep(1500.0, 2600.0, out_)) * (1.0 - green);
    float onRoad = smoothstep(-fR, fR, road), onWalk = smoothstep(-fW, fW, walk);
    vec3 dirt = mix(vec3(0.5, 0.0, 0.0), dirtAt(p.xz + 3.0 * vec2(blot, wide), 9.0), mid);
    float grime = dirt.r * 0.6 + 0.4 * dirtAt(p.zx * vec2(-1.0, 1.0), 31.0).r;            // two sizes of stain, never in step
    // The bare ground.
    Stuff s = Stuff(c, vec2(0.0), 0.95);
    if (onWalk < 0.99 && uStOn > 0.5) s = lawn(p.xz, c * mix(1.0, mix(0.86, 1.12, wNoise(p.xz / 9.0) * 0.6 + blot * 0.4), mid), d);
    if (under > 0.0 && onWalk < 0.99) { Stuff u = underTrees(p.xz, d); s = Stuff(mix(s.c, u.c, under), mix(s.g, u.g, under), mix(s.rough, u.rough, under)); }
    if (sands > 0.0) { Stuff u = sandAt(p.xz, d); s = Stuff(mix(s.c, u.c, sands), mix(s.g, u.g, sands), mix(s.rough, u.rough, sands)); }
    vec2 onMark = p.xz - vec2(${SETTS.x.toFixed(1)}, ${SETTS.z.toFixed(1)});
    onMark = vec2(dot(onMark, vec2(${SETTS.along.join(', ')})), dot(onMark, vec2(${SETTS.along[1]}, ${-SETTS.along[0]})));
    bool cobbled = all(greaterThan(onMark, vec2(${SETTS.from.map(v => v.toFixed(1)).join(', ')}))) && all(lessThan(onMark, vec2(${SETTS.to.map(v => v.toFixed(1)).join(', ')})));
    Stuff sett = s;
    if (cobbled) sett = setts(onMark, dirt, d);
    // The pavement.
    float granite = 1.0 - smoothstep(${(GRANITE_R - 30).toFixed(1)}, ${(GRANITE_R + 30).toFixed(1)}, out_ + 60.0 * (wide - 0.5));
    granite *= 1.0 - step(abs(p.z + 130.5 - 0.152 * (p.x + 237.0)), 7.5) * step(abs(p.x + 212.0), 62.0);          // the Strossmayer promenade is asphalt
    float sandy = step(abs(p.x - mix(78.0, 110.0, clamp((p.z - 180.0) / 280.0, 0.0, 1.0))), 43.0) * step(196.0, p.z) * step(p.z, 846.0) + step(length(p.xz - vec2(-63.5, -230.5)), 8.5), close_ = 1.0 - smoothstep(5.0, 26.0, d);
    if (onWalk > 0.01) {
      Stuff w = Stuff(vec3(0.205, 0.202, 0.196) * mix(0.90, 1.10, wide), vec2(0.0), 0.88);
      if (cobbled) w = sett;
      else if (sandy > 0.5) {
        // The walks of the parks from Zrinjevac to the station: rolled gravel (and Zagorka's terrace), pale in the City's photograph, darker where it is trodden.
        float grain = wHash(floor(p.xz * 95.0)), clump = wNoise(p.xz * 21.0);
        w = Stuff(vec3(0.300, 0.272, 0.232) * mix(0.86, 1.12, wide * 0.5 + blot * 0.5), (vec2(wHash(floor(p.xz * 95.0) + 5.0), wHash(floor(p.xz * 95.0) + 9.0)) - 0.5) * 0.22 * close_, 0.95);
        w.c *= mix(1.0, (0.70 + 0.60 * grain) * (0.90 + 0.20 * clump), close_);
      } else if (granite > 0.5) {
        vec2 along = vec2(0.940, 0.342), size = vec2(${SLAB.map(v => v.toFixed(2)).join(', ')});
        vec2 ruled = p.xz - vec2(${BANDS.at.join(', ')});
        ruled = vec2(dot(ruled, vec2(${BANDS.along.join(', ')})), dot(ruled, vec2(${-BANDS.along[1]}, ${BANDS.along[0].toFixed(3)})));
        bool inBands = all(greaterThan(ruled, vec2(${BANDS.from.map(v => v.toFixed(1)).join(', ')}))) && all(lessThan(ruled, vec2(${BANDS.to.map(v => v.toFixed(1)).join(', ')})));
        if (inBands) { along = vec2(${BANDS.along.join(', ')}); size = vec2(${(BANDS.apart[0] / 12).toFixed(3)}, ${(BANDS.apart[1] / 26).toFixed(3)}); }
        vec2 sl = (inBands ? ruled + 0.5 * size : vec2(dot(p.xz, along), dot(p.xz, vec2(-along.y, along.x)))) / size;
        vec2 off = abs(ruled - round(ruled / vec2(${BANDS.apart.join(', ')})) * vec2(${BANDS.apart.join(', ')}));       // from the nearest bands' middles
        if (!inBands) sl.x += 0.5 * mod(floor(sl.y), 2.0) + 0.21 * wHash(vec2(floor(sl.y), 3.0));
        else if (off.x > 0.5 * size.x && off.y > 0.5 * size.y) sl.x += 0.5 * mod(floor(sl.y), 2.0);
        vec2 id = floor(sl), f = fract(sl), side = step(0.5, f), e = (0.5 - abs(f - 0.5)) * size, w2 = max(vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))), 1e-4);
        if (inBands) e.x = min(e.x, abs(off.x - 0.5 * size.x));
        float own = wHash(id), gap = min(e.x, e.y), soft = max(w2.x, w2.y);
        vec3 stone = vec3(0.238, 0.215, 0.198);                                            // as light as the City's photograph has them
        w = Stuff(stone * mix(0.95, 1.05, wide), vec2(0.0), 0.60);
        if (uStOn > 0.5 && near > 0.0) {
          Stuff m = stuffAt(p.xz, 1.25, 0, own, dx, dy);
          w.c = mix(w.c, w.c * mix(vec3(1.0), m.c / vec3(0.382, 0.346, 0.302), 0.62), near);
          w.g = m.g * near * 0.5;
          w.rough = mix(w.rough, m.rough, near);
        }
        if (inBands) {
          vec2 inOne = 1.0 - smoothstep(0.5 * size - 0.6 * soft - 0.003, 0.5 * size + 0.6 * soft + 0.003, off);
          w.c *= mix(vec3(1.04), vec3(0.50, 0.51, 0.53), max(inOne.x, inOne.y));
        }
        // Each slab its own shade, a few of them newer; a slab rocks a little in its bed, and the joint is a dark thread.
        w.c *= mix(1.0, 0.93 + 0.13 * own + 0.10 * step(0.94, wHash(id + 7.0)), 1.0 - smoothstep(0.15, 0.5, soft));
        w.g += (vec2(wHash(id + 11.0), wHash(id + 23.0)) - 0.5) * 0.014 * mid;
        float joint = 1.0 - smoothstep(0.0035, 0.0065 + soft * 0.9, gap), thin = min(1.0, 0.011 / max(soft, 0.011));
        w.c *= 1.0 - 0.66 * joint * thin;
        w.g += (e.x < e.y ? along * (1.0 - 2.0 * side.x) : vec2(-along.y, along.x) * (1.0 - 2.0 * side.y)) * -0.45 * (1.0 - smoothstep(0.006, 0.014 + soft, gap)) * thin * near;
      } else if (uStOn > 0.5) {
        Stuff m = stuffAt(p.xz, 1.15, 1, 0.13, dx, dy);
        w.c = mix(w.c, m.c * 1.75, near);
        w.g = m.g * near * 0.7; w.rough = mix(w.rough, m.rough, near);
        // Trenches dug and closed again, each with its own asphalt.
        float pat = wHash(floor(p.xz / vec2(5.0, 9.0) + 40.0)), mend = step(0.72, pat) * step(0.35, fract(p.x / 5.0)) * step(0.5, fract(p.z / 9.0));
        w.c *= mix(1.0, 0.70 + 0.5 * pat, mend * mid) * (1.0 - 0.45 * dirt.g * near);
      }
      w.c *= mix(1.0, 0.76 + 0.44 * grime, 0.8);
      w.c = mix(w.c, vec3(0.055, 0.052, 0.050), dirt.b * 0.65 * near);                   // chewing gum, trodden black
      s = Stuff(mix(s.c, w.c, onWalk), mix(s.g, w.g, onWalk), mix(s.rough, w.rough, onWalk));
    }
    // Asphalt: patches of different years, lanes the tyres have polished, cracks sealed with tar.
    if (onRoad > 0.01) {
      float pat = wHash(floor(p.xz / vec2(7.0, 11.0))), mend = step(0.80, pat) * step(0.25, fract(p.x / 7.0)) * step(0.4, fract(p.z / 11.0));
      Stuff w = Stuff(vec3(0.112, 0.110, 0.108) * mix(0.86, 1.16, wide), vec2(0.0), 0.86);
      if (uStOn > 0.5) {
        Stuff m = stuffAt(p.xz, 1.6, 1, 0.61, dx, dy);
        w.c = mix(w.c, m.c * mix(0.86, 1.16, wide), near);
        w.g = m.g * near; w.rough = mix(w.rough, m.rough, near);
      }
      float wheel = exp(-pow((road - 1.05) / 0.32, 2.0)) + exp(-pow((road - 2.55) / 0.32, 2.0));
      w.c *= mix(1.0, 0.74, mend * mid) * (1.0 - 0.13 * wheel * mid) * mix(1.0, 0.80 + 0.40 * grime, 0.8);
      w.rough -= 0.10 * wheel;
      w.c = mix(w.c, vec3(0.030), dirt.g * 0.75 * mid * (1.0 - mend));
      w.c *= mix(0.62, 1.0, smoothstep(0.0, 0.34, road));                                // dust and shade in the gutter
      // Iron covers over the sewers: one in some squares of the grid, where the carriageway is.
      vec2 cell = floor(p.xz / 23.0), hub = (cell + 0.2 + 0.6 * vec2(wHash(cell + 3.0), wHash(cell + 5.0))) * 23.0, q = p.xz - hub;
      float r = length(q);
      if (r < 0.42 && road > 0.75 && track > 1.3 && wHash(cell) > 0.35) {
        float lid = 1.0 - smoothstep(0.30, 0.312, r), knob = smoothstep(0.012, 0.022, length(mod(q, 0.075) - 0.0375)), ring = smoothstep(0.012, 0.004, abs(r - 0.318));
        w.c = mix(mix(w.c * 0.72, vec3(0.085, 0.080, 0.076) * (0.70 + 0.5 * grime), lid) * mix(1.0, 0.78 + 0.22 * knob, lid * near), vec3(0.012), ring);
        w.rough = mix(w.rough, 0.45, lid);
      }
      if (cobbled) w = Stuff(sett.c * (0.90 - 0.10 * wheel * mid), sett.g, sett.rough);
      s = Stuff(mix(s.c, w.c, onRoad), mix(s.g, w.g, onRoad), mix(s.rough, w.rough, onRoad));
    }
    // Paint, worn by the wheels down to the stones.
    float white = smoothstep(-fP, fP, paint) * onRoad * smoothstep(0.9, 1.3, track) * (0.70 + 0.30 * smoothstep(0.25, 0.55, blot)) * (1.0 - 0.55 * smoothstep(0.50, 0.72, grime));
    s.c = mix(s.c, vec3(0.60, 0.59, 0.55) * (0.82 + 0.18 * grime), white * (1.0 - 0.5 * near * smoothstep(0.10, 0.02, s.c.r)));
    float wild = meadowAt(p.xz);                          // the film: a country road where the town has not come yet
    s.c = mix(s.c, trodden(s.c), max(onRoad, onWalk));
    if (wild > 0.0) s = Stuff(mix(s.c, vec3(0.200, 0.160, 0.112) * (0.80 + 0.45 * grime), wild * max(onRoad, onWalk)), s.g, mix(s.rough, 0.96, wild));
    // The kerb: a hand of granite, a rounded edge towards the road and a joint every metre and a bit.
    float kerb = smoothstep(-0.24 - fR, -0.24 + fR, road) * (1.0 - onRoad) * onWalk * (1.0 - wild);
    if (kerb > 0.0) {
      vec3 g = uStOn > 0.5 ? stuffAt(p.xz, 1.6, 0, 0.4, dx, dy).c * 1.12 : vec3(0.40, 0.395, 0.38);
      s.c = mix(s.c, mix(vec3(0.40, 0.395, 0.38), g, near) * mix(0.70, 1.0, smoothstep(-0.005, -0.05, road)) * (0.82 + 0.3 * grime), kerb);
      s.rough = mix(s.rough, 0.6, kerb);
    }
    // The track: concrete between and beside the rails, a flangeway, and steel polished by the wheels.
    float bed = smoothstep(0.98 + fT, 0.98 - fT, track) * step(wild, 0.5);
    if (bed > 0.0) {
      Stuff m = Stuff(vec3(0.10), vec2(0.0), 0.9);
      if (uStOn > 0.5) m = stuffAt(p.xz, 2.1, 1, 0.87, dx, dy);
      vec3 slabT = mix(vec3(0.180, 0.176, 0.168), vec3(0.118, 0.115, 0.108) + m.c * 0.62, near) * mix(0.70, 1.22, grime) * mix(1.0, 0.72, exp(-pow((track - 0.62) / 0.16, 2.0)));
      s = Stuff(mix(s.c, slabT, bed * 0.92), mix(s.g, m.g * 0.6 * near, bed), mix(s.rough, 0.82, bed));
    }
    float r = abs(track - ${(GAUGE / 2).toFixed(2)});
    float rail = smoothstep(0.036 + fT * 0.7, 0.036 - fT * 0.7, r) * min(1.0, 0.072 / (fT * 1.1));
    float groove = smoothstep(0.036 + fT, 0.036, ${(GAUGE / 2).toFixed(2)} - track - 0.036 - 0.018) * smoothstep(0.0, 0.02, ${(GAUGE / 2).toFixed(2)} - track) * min(1.0, 0.05 / fT);
    s.c = mix(s.c, vec3(0.02), groove * bed * 0.9);
    float paved = max(max(onRoad, onWalk), bed);
    float snow = 0.0;
    if (uSnow > 0.0) {
      // Snow lies on the pavements, goes to slush under the wheels, and never stays on a rail.
      snow = uSnow * mix(0.55, 0.96, drift(p.xz)) * mix(1.0, 0.30 + 0.35 * smoothstep(0.45, 0.65, blot), onRoad) * mix(1.0, 0.35, bed) * (1.0 - rail);
      s.c = mix(s.c, mix(vec3(0.84, 0.87, 0.92), vec3(0.50, 0.50, 0.50), onRoad * 0.6), snow);
      s.g *= 1.0 - snow; s.rough = mix(s.rough, 0.9, snow);
    }
    float wet = uWet * (1.0 - snow);
    s.c *= 1.0 - 0.58 * wet * max(paved, 0.75);
    vec3 nn = normalize(n + vec3(s.g.x, 0.0, s.g.y) * (1.0 - 0.6 * wet));
    vec3 lit = s.c * realLight(nn, vis, mix(1.0, 0.86, onRoad * (1.0 - smoothstep(0.0, 0.5, road))));
    // What the ground mirrors: over the houses the sky, under them their walls. Dry stone does it only at a grazing angle,
    // blurred by its roughness; water does it well, a puddle more than a damp crown.
    float graze = pow(1.0 - clamp(-dot(dir, nn), 0.0, 1.0), 4.0);
    vec2 ripple = (vec2(wNoise(p.xz * 3.1), wNoise(p.zx * 3.7 + 9.0)) - 0.5) * 0.10;
    vec3 m = reflect(dir, normalize(vec3(ripple.x, 1.0, ripple.y)));
    m.y = abs(m.y);
    vec3 mir = mix(houseLight() * (0.6 + 0.4 * vis), skyLin(m), smoothstep(0.02, 0.10 + 0.55 * (1.0 - skyOpen), m.y + 0.35 * skyOpen * skyOpen));
    float puddle = smoothstep(0.52, 0.70, wide * 0.6 + blot * 0.4) * paved;
    float dry = 0.5 * graze * (1.0 - s.rough) * paved * (1.0 - snow);
    lit = mix(lit, mix(houseLight(), uHor, 0.35 + 0.65 * skyOpen), dry * (1.0 - wet));
    lit = mix(lit, mir * (0.35 + 0.65 * vis * (1.0 - uOver) + 0.4 * uOver), wet * max(paved, 0.4) * mix(0.03 + 0.26 * graze, 0.10 + 0.74 * graze, puddle));
    vec3 h = normalize(uSun - dir);
    float tight = mix(14.0, 60.0, 1.0 - s.rough);
    lit += uSunE * pow(max(dot(h, nn), 0.0), tight) * vis * (0.02 + 0.5 * graze) * (1.0 - s.rough) * paved * (1.0 - wet);
    lit += uSunE * pow(max(dot(m, uSun), 0.0), 90.0) * vis * 1.2 * wet * paved;
    vec3 steel = vec3(0.30, 0.31, 0.32) * realLight(n, vis, 1.0) * 0.55 + mir * (0.16 + 0.42 * graze) * (0.45 + 0.55 * vis) + uSunE * pow(max(dot(m, uSun), 0.0), 90.0) * vis * 1.5;
    return mix(lit, steel, rail * step(0.001, bed));
  }
`;

// The baked materials as one texture array: the sheet's four squares of colour, roughness in their alpha, then its four
// of relief.
export async function loadStreet(THREE, base, uniforms, { size = 512, anisotropy = 8 } = {}) {
  const side = size * 2;
  const pixels = async name => {
    const res = await steady(`${base}${name}`);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(side, side) : Object.assign(document.createElement('canvas'), { width: side, height: side });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, side, side);
    bmp.close?.();
    return g.getImageData(0, 0, side, side).data;
  };
  const [col, rel] = await Promise.all(['street-colour.webp', 'street-relief.webp'].map(pixels));
  const a = new Uint8Array(size * size * 4 * 8);
  for (let l = 0, o = 0; l < 8; l++) {
    const from = l < 4 ? col : rel, cx = (l % 2) * size, cy = ((l % 4) >> 1) * size;
    for (let y = 0; y < size; y++) for (let x = 0, i = ((cy + y) * side + cx) * 4; x < size; x++, i += 4, o += 4) {
      a[o] = from[i]; a[o + 1] = from[i + 1]; a[o + 2] = from[i + 2]; a[o + 3] = l < 4 ? rel[i + 2] : 255;
    }
  }
  const t = new THREE.DataArrayTexture(a, size, size, 8);   // #24: read as numbers, decoded in the shader (stLin)
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  uniforms.uSt.value = t;
  uniforms.uStOn.value = 1;
}

const VERT = /* glsl */`
  precision highp float;
  in vec2 corner;
  in vec4 aSeg;
  in vec4 aHow;
  uniform vec3 uAt;
  out vec2 vP;
  flat out vec4 vSeg, vHow;
  void main() {
    vec2 a = aSeg.xy, b = aSeg.zw, t = normalize(b - a), n = vec2(-t.y, t.x);
    float pad = aHow.y < 0.5 ? aHow.x + 10.5 : aHow.y < 1.5 ? aHow.x + 6.5 : aHow.y < 2.5 ? 2.0 : aHow.y > 4.5 ? aHow.x + 2.5 : aHow.x + 0.6;
    float end = aHow.y > 1.5 && aHow.y < 2.5 ? 0.06 : aHow.y > 2.5 && aHow.y < 4.5 ? 0.6 : pad;
    vec2 p = mix(a - t * end, b + t * end, corner.x) + n * pad * (corner.y * 2.0 - 1.0);
    vP = p; vSeg = aSeg; vHow = aHow;
    gl_Position = vec4((p - uAt.xy) / uAt.z, 0.0, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  in vec2 vP;
  flat in vec4 vSeg, vHow;
  out vec4 o;
  void main() {
    vec2 ab = vSeg.zw - vSeg.xy;
    float len = length(ab);
    vec2 t = ab / len, r = vP - vSeg.xy;
    float s = dot(r, t), u = abs(r.x * t.y - r.y * t.x), half_ = vHow.x;
    float d = length(r - t * clamp(s, 0.0, len));
    o = vec4(0.0);
    if (vHow.y < 0.5) { o.r = 0.5 + (half_ - d) / ${RANGE.road.toFixed(1)}; o.g = 0.5 + (half_ + 3.6 - d) / ${RANGE.walk.toFixed(1)}; }
    else if (vHow.y < 1.5) o.g = 0.5 + (half_ - d) / ${RANGE.walk.toFixed(1)};
    else if (vHow.y < 2.5) o.b = 1.0 - u / ${RANGE.rail.toFixed(1)};
    else if (vHow.y < 3.5) {
      float w = mod(vHow.z + s, 6.0);
      o.a = 0.5 + min(half_ - u, min(1.5 - abs(w - 1.5), min(s, len - s) + 0.01)) / ${RANGE.paint.toFixed(1)};
    } else if (vHow.y < 4.5) {
      float side = r.x * t.y - r.y * t.x;
      float bar = 0.25 - abs(mod(side + 50.25, 1.0) - 0.5);
      o.a = 0.5 + min(bar, min(half_ - u, min(s, len - s))) / ${RANGE.paint.toFixed(1)};
    } else { o.r = 0.5 + (half_ - 0.4 - d) / ${RANGE.road.toFixed(1)}; }
  }
`;

// The paved squares, the town's lawns and its woods (pipeline/s27_squares.py squares.bin.gz) as polygons, and the sands (s38_green.py sands.bin.gz): { lawn, wood, sand, rings:
// [Float32Array of x, z in metres: the outline, then its holes], box }.
export function parseSquares(buf) {
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== 0x31525153) throw new Error('not the squares');       // 'SQR1'
  const r = v.getUint32(4, true), n = v.getUint32(8, true), o = 12 + Math.ceil(r / 4) * 4, out = [];
  if (buf.byteLength !== o + 4 * r + 8 * n) throw new Error(`the squares are ${buf.byteLength} bytes`);
  const kind = new Uint8Array(buf, 12, r), size = new Uint32Array(buf, o, r), dx = new Int32Array(buf, o + 4 * r, n), dz = new Int32Array(buf, o + 4 * r + 4 * n, n);
  let x = 0, z = 0;
  for (let i = 0, k = 0; i < r; i++) {
    const ring = new Float32Array(2 * size[i]), box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let j = 0; j < size[i]; j++, k++) {
      x += dx[k]; z += dz[k];
      const a = ring[2 * j] = x / 100, b = ring[2 * j + 1] = z / 100;
      if (a < box[0]) box[0] = a; if (b < box[1]) box[1] = b; if (a > box[2]) box[2] = a; if (b > box[3]) box[3] = b;
    }
    if (kind[i] === 2) out.at(-1).rings.push(ring); else out.push({ lawn: kind[i] === 1, wood: kind[i] === 3, sand: kind[i] === 4, rings: [ring], box });
  }
  return out;
}
// Those that reach into the window: triangles as corners [x, z, 1 for a lawn, 2 for a wood, 3 for sand], and the squares' outlines as street pieces.
// triangles(rings) cuts one up, once: corner numbers through all its rings.
export function areaPieces(areas, x, z, R, triangles) {
  const near = areas.filter(({ box: b }) => b[2] > x - R && b[0] < x + R && b[3] > z - R && b[1] < z + R), edges = [];
  let n = 0;
  for (const a of near) { a.idx ??= triangles(a.rings); n += a.idx.length; }
  const corners = new Float32Array(3 * n);
  let o = 0;
  for (const { rings, idx, lawn, wood, sand } of near) {
    const all = rings.length === 1 ? rings[0] : Float32Array.from(rings.flatMap(q => [...q]));
    for (const i of idx) { corners[o++] = all[2 * i]; corners[o++] = all[2 * i + 1]; corners[o++] = sand ? 3 : wood ? 2 : lawn ? 1 : 0; }
    if (lawn || wood || sand) continue;
    for (const q of rings) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) edges.push(q[j], q[j + 1], q[i], q[i + 1], 0, KIND.walk, 0, 0);
  }
  return { corners, edges };
}

// The texture's owner. update() draws the window again when the eye has left its middle or the view has changed size.
export function makeCarpet({ THREE, renderer, uniforms, ways, pts, size = 2048 }) {
  let cells = indexWays(ways, pts);
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, samples: 4,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  target.texture.anisotropy = 1;
  const scene = new THREE.Scene(), camera = new THREE.Camera(), at = { value: new THREE.Vector3() };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uAt: at }, vertexShader: VERT, fragmentShader: FRAG,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  // The squares: paved all over, as the pavements are, and soft along their outline (the pieces above, of no width). The
  // lawns: a mark in the paint's channel, below any paint (LAWN).
  let areas = null;
  const triangles = rings => {
    const flat = rings.map(q => Array.from({ length: q.length / 2 }, (_, i) => new THREE.Vector2(q[2 * i], q[2 * i + 1])));
    return THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1)).flat();
  };
  const ground = new THREE.BufferGeometry(), fill = new THREE.Mesh(ground, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uAt: at },
    vertexShader: 'precision highp float; in vec3 p; uniform vec3 uAt; flat out float vLawn; void main() { vLawn = p.z; gl_Position = vec4((p.xy - uAt.xy) / uAt.z, 0.0, 1.0); }',
    fragmentShader: `precision highp float; flat in float vLawn; out vec4 o; void main() { o = vLawn > 0.5 ? vec4(0.0, 0.0, 0.0, vLawn > 2.5 ? ${SAND.toFixed(2)} : vLawn > 1.5 ? ${WOODS.toFixed(2)} : ${LAWN.toFixed(2)}) : vec4(0.0, 0.62, 0.0, 0.0); }`,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  fill.frustumCulled = false; fill.visible = false;
  scene.add(fill);
  const last = { x: NaN, z: NaN, R: 0 }, clear = new THREE.Color();
  let buffer = null;
  function draw(x, z, R) {
    let data = streetPieces(ways, pts, cells, x, z, R, { paint: R < 420 });
    if (areas) {
      const { corners, edges } = areaPieces(areas, x, z, R, triangles), both = new Float32Array(data.length + edges.length);
      both.set(data); both.set(edges, data.length);
      data = both;
      ground.dispose();
      ground.setAttribute('p', new THREE.BufferAttribute(corners, 3));
      ground.setDrawRange(0, corners.length / 3);
      fill.visible = corners.length > 0;
    }
    const n = data.length / FLOATS;
    if (!buffer || buffer.count < n) {
      geometry.dispose();
      buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(Math.max(512, n * 1.5 | 0) * FLOATS), FLOATS);
      buffer.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aSeg', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
      geometry.setAttribute('aHow', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    }
    buffer.array.set(data);
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, data.length);
    buffer.needsUpdate = true;
    geometry.instanceCount = n;
    at.value.set(x, z, R);
    const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    if (n || fill.visible) renderer.render(scene, camera);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    uniforms.uCar.value = target.texture;
    uniforms.uCarAt.value.set(x, z, R);
    Object.assign(last, { x, z, R });
  }
  return {
    update(x, z, R) {
      const off = Math.max(Math.abs(x - last.x), Math.abs(z - last.z));
      if (!(off < last.R * 0.30) || R > last.R * 1.08 || R < last.R * 0.55) draw(x, z, R);
      uniforms.uCarOn.value = 1;
    },
    off() { uniforms.uCarOn.value = 0; },
    pave(list) { areas = list; last.x = NaN; },
    know(w, p) { ways = w; pts = p; cells = indexWays(w, p); },      // the streets beyond the opening view are in
    get state() { return { ...last, pieces: geometry.instanceCount }; },
    dispose() { target.dispose(); geometry.dispose(); material.dispose(); ground.dispose(); fill.material.dispose(); },
  };
}
