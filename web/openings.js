// What stands over the street and does not stop it: passages through houses, and roofs with no walls.
//
// The city's model knows a building as a footprint and a height, so a passage to a courtyard was a blank wall with a road
// running into it, and a cafe's awning a brick hut in the middle of the square. pipeline/s21_streets.py says which is
// which (streets.json); this cuts the one open and takes the walls off the other. Pure arrays, in the tile's decimetres:
// web/worker.js calls it for each building, node --test imports it.

// What a surface is, in the attribute that carries a wall's half-signed length (web/worker.js wallLength): no wall is
// three kilometres long. app.js FRAG reads the same numbers in metres.
export const POST = 30500, PORTAL = 30800, INSIDE = 32000;       // a post, the stone round an opening; INSIDE less the decimetres to the nearest mouth, 999 at most
export const AWNING = 5, CANOPY = 6;             // float 10's KIND (web/walls.js): cloth, or sheet metal
const NOTCH_MIN = 14, SIDE = 3, LINTEL = 4;      // decimetres: the narrowest opening, what stays of a wall beside it and above

// streets.json as this file and the worker want it.
export function readStreets(doc) {
  const arches = new Map();
  for (const [gid, w, h, old, shut, ...at] of doc?.arches ?? []) {
    if (!arches.has(gid)) arches.set(gid, []);
    arches.get(gid).push({ w: w * 10, h: h * 10, old: !!old, shut: !!shut, at });
  }
  return { open: new Map(Object.entries(doc?.open ?? {}).map(([gid, [cloth, hex]]) => [+gid, { cloth: !!cloth, paint: hex ? 1 + parseInt(hex, 16) : 0 }])),
    gone: new Set(doc?.gone ?? []), arches };
}

// Surfaces that come on top of what the tile holds; the worker joins them to it at the end.
export class Extra {
  constructor() { this.pos = []; this.wall = []; this.idx = []; this.bld = []; this.tables = []; }
  get n() { return this.wall.length; }
  point(b, x, y, z, wall) { this.pos.push(Math.round(x), Math.round(y), Math.round(z)); this.wall.push(wall); this.bld.push(b); return this.n - 1; }
  // Four corners in order round; turned so that the front faces the way (nx, ny, nz) points.
  face(b, corners, [nx, ny, nz], walls = 0) {
    const [p, q, r] = corners, u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]);
    const facing = (u[1] * w[2] - u[2] * w[1]) * nx + (u[2] * w[0] - u[0] * w[2]) * ny + (u[0] * w[1] - u[1] * w[0]) * nz >= 0;
    const at = corners.map((c, k) => this.point(b, ...c, Array.isArray(walls) ? walls[k] : walls));
    for (let k = 1; k < at.length - 1; k++) this.idx.push(at[0], at[facing ? k : k + 1], at[facing ? k + 1 : k]);
  }
}

// The openings a wall from a to c (its top at `eave`) has: [from, to] along it. `mouths`: {x, z, dx, dz (the way in), w, h}.
// Those a pillar's width apart become one, and of two that stay apart the wider one is cut: a wall has one opening.
export function notchOf(ax, az, cx, cz, eave, mouths) {
  const L = Math.hypot(cx - ax, cz - az);
  if (L < NOTCH_MIN + 2 * SIDE) return null;
  const ux = (cx - ax) / L, uz = (cz - az) / L, found = [];
  for (const m of mouths) {
    const s = (m.x - ax) * ux + (m.z - az) * uz, off = Math.abs((m.x - ax) * uz - (m.z - az) * ux);
    if (off > 5 || s < 0 || s > L) continue;
    const half = m.w / 2 / Math.max(0.55, Math.abs(ux * m.dz - uz * m.dx));
    const s0 = Math.max(SIDE, s - half), s1 = Math.min(L - SIDE, s + half), h = Math.min(m.h, eave - LINTEL);
    if (s1 - s0 >= NOTCH_MIN && h >= 20) found.push({ s0, s1, h, old: m.old, of: [m] });
  }
  if (!found.length) return null;
  found.sort((p, q) => p.s0 - q.s0);
  const joined = [found[0]];
  for (const n of found.slice(1)) {
    const last = joined[joined.length - 1];
    if (n.s0 - last.s1 < 25) { last.s1 = Math.max(last.s1, n.s1); last.h = Math.min(last.h, n.h); last.old &&= n.old; last.of.push(...n.of); } else joined.push(n);
  }
  const cut = joined.reduce((best, n) => (n.s1 - n.s0 > best.s1 - best.s0 ? n : best));
  return { ...cut, L, ux, uz };
}

// How an opening's head runs, from one side (0) to the other (1): [share of the width, height]. Old houses have an arch.
export function headOf({ s0, s1, h, old }) {
  const rise = Math.min(0.28 * (s1 - s0), h - 19, 10);
  return !old || rise < 2 ? [[0, h], [0.5, h], [1, h]]
    : [[0, h - rise], [0.13, h - 0.48 * rise], [0.3, h - 0.12 * rise], [0.5, h], [0.7, h - 0.12 * rise], [0.87, h - 0.48 * rise], [1, h - rise]];
}

// The wall round its opening. Every triangle ends in one of the wall's own upper corners: the shader takes the wall's
// length and height from a triangle's last vertex.
export function cutWall(extra, b, ax, az, cx, cz, eave, notch) {
  const { L, ux, uz, s0, s1 } = notch, whole = Math.min(32000 - 1600, Math.max(1, Math.round(L)));
  const at = (s, y) => extra.point(b, ax + ux * s, y, az + uz * s, Math.round(2 * s / L * whole - whole) || 1);
  const a0 = at(0, 0), c0 = at(L, 0), c1 = at(L, eave), a1 = at(0, eave), n0 = at(s0, 0), n1 = at(s1, 0);
  const head = headOf(notch).map(([t, y]) => at(s0 + (s1 - s0) * t, y)), mid = head.length >> 1;
  const tri = (...v) => extra.idx.push(...v);
  tri(a0, n0, a1); tri(n0, head[0], a1);
  for (let k = 0; k < mid; k++) tri(head[k], head[k + 1], a1);
  tri(head[mid], c1, a1);
  for (let k = mid; k < head.length - 1; k++) tri(head[k], head[k + 1], c1);
  tri(head[head.length - 1], n1, c1); tri(n1, c0, c1);
  // The stone round it: a flat band before the wall, its edge towards the opening, and a keystone's hint of a cornice.
  const line = [[s0, 0], ...headOf(notch).map(([t, y]) => [s0 + (s1 - s0) * t, y]), [s1, 0]], wide = notch.old ? 3.5 : 2, m = (s0 + s1) / 2;
  const side = Math.min(wide, s0 - 0.5, L - s1 - 0.5), up = Math.min(wide, eave - notch.h - 0.5), out = [-(uz), ux], front = notch.old ? 1 : 0.6;
  if (side < 0.8 || up < 0.8) return;
  const outer = line.map(([s, y], k) => (k === 0 ? [s - side, 0] : k === line.length - 1 ? [s + side, 0] : [s + (s < m ? -side : s > m ? side : 0) * (y < notch.h - 1 || k === 1 || k === line.length - 2 ? 1 : 0.6), y + up]));
  const put = ([s, y], f) => [ax + ux * s + out[0] * f, y, az + uz * s + out[1] * f];
  for (let k = 0; k < line.length - 1; k++) {
    extra.face(b, [put(line[k], front), put(line[k + 1], front), put(outer[k + 1], front), put(outer[k], front)], [out[0], 0, out[1]], PORTAL);
    const [p, q] = [outer[k], outer[k + 1]], [u, v] = [line[k], line[k + 1]], n = [(p[0] + q[0]) / 2 < m ? -1 : 1, 0.2];
    extra.face(b, [put(p, 0), put(q, 0), put(q, front), put(p, front)], [ux * n[0], k && k < line.length - 2 ? 2 : 0, uz * n[0]], PORTAL);
    extra.face(b, [put(u, -2), put(v, -2), put(v, front), put(u, front)], [-ux * n[0], k && k < line.length - 2 ? -2 : 0, -uz * n[0]], PORTAL);
  }
}

// The passage behind its openings: two walls and a vault from mouth to mouth, or into the dark (`shut`: a gate, a garage).
// frames: [[P, Q], …], the two sides at every bend, P always on the same hand.
export function tunnel(extra, b, frames, head, shut) {
  const along = [0];
  for (let i = 1; i < frames.length; i++) {
    const m = f => [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2], p = m(frames[i - 1]), q = m(frames[i]);
    along.push(along[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const all = along[along.length - 1], deep = s => INSIDE - Math.min(999, Math.round(shut ? s : Math.min(s, all - s)));
  const spot = ([p, q], [t, y]) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t];
  const ring = [[0, 0], ...head, [1, 0]];
  for (let i = 0; i < frames.length - 1; i++) {
    // In two lengths, so that a straight passage is darkest in its middle.
    for (const [from, to] of [[0, 0.5], [0.5, 1]]) {
      const mix = t => [0, 1].map(k => [0, 1].map(c => frames[i][k][c] + (frames[i + 1][k][c] - frames[i][k][c]) * t));
      const f = mix(from), g = mix(to), wf = deep(along[i] + (along[i + 1] - along[i]) * from), wg = deep(along[i] + (along[i + 1] - along[i]) * to);
      const x = (f[0][0] + f[1][0] + g[0][0] + g[1][0]) / 4, z = (f[0][1] + f[1][1] + g[0][1] + g[1][1]) / 4;
      for (let k = 0; k < ring.length - 1; k++) {
        const c = [spot(f, ring[k]), spot(g, ring[k]), spot(g, ring[k + 1]), spot(f, ring[k + 1])];
        const m = [0, 1, 2].map(j => (c[0][j] + c[1][j] + c[2][j] + c[3][j]) / 4);
        extra.face(b, c, [x - m[0], ring[k][1] && ring[k + 1][1] ? head[0][1] * 0.6 - m[1] : 0, z - m[2]], [wf, wg, wg, wf]);
      }
    }
  }
  if (shut) {
    const f = frames[frames.length - 1], g = frames[0], c = ring.map(r => spot(f, r));
    extra.face(b, c, [g[0][0] + g[1][0] - f[0][0] - f[1][0], 0, g[0][1] + g[1][1] - f[0][1] - f[1][1]], deep(all));
  }
}

// The two frames of a mouth or a bend, as [P, Q] with P on the left of the way (dx, dz).
const sides = (x, z, dx, dz, half) => [[x + dz * half, z - dx * half], [x - dz * half, z + dx * half]];
export function leftFirst([p, q], dx, dz) {
  return (p[0] - q[0]) * dz - (p[1] - q[1]) * dx >= 0 ? [p, q] : [q, p];
}

// A building's arches as the tile sees them (decimetres from its origin): their mouths, to be looked for along its walls.
export function mouthsOf(arches, [ox, oz]) {
  return arches.map(arch => {
    const p = [];
    for (let i = 0; i < arch.at.length; i += 2) p.push([(arch.at[i] - ox) * 10, (arch.at[i + 1] - oz) * 10]);
    const way = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const n = p.length, [ax, az] = way(p[0], p[1]), [bx, bz] = way(p[n - 1], p[n - 2]);
    const mouth = (q, dx, dz) => ({ x: q[0], z: q[1], dx, dz, w: arch.w, h: arch.h, old: arch.old, frame: null, head: null });
    return { ...arch, p, first: mouth(p[0], ax, az), last: arch.shut ? null : mouth(p[n - 1], bx, bz) };
  });
}
// Once the walls are cut: what lies between. A passage that found only one of its walls ends in the dark.
export function passages(extra, b, arches) {
  const done = new Set();
  for (const a of arches) {
    const from = a.first.frame ? a.first : a.last?.frame ? a.last : null;
    if (!from || done.has(from.frame)) continue;               // gates that became one opening share what is behind it
    done.add(from.frame);
    const other = from === a.first ? a.last : a.first, through = !!(a.last && other?.frame);
    const p = from === a.first ? a.p : [...a.p].reverse(), frames = [leftFirst(from.frame, from.dx, from.dz)];
    const half = Math.hypot(from.frame[0][0] - from.frame[1][0], from.frame[0][1] - from.frame[1][1]) / 2;
    for (let i = 1; i < p.length - 1; i++) {
      const dx = p[i + 1][0] - p[i - 1][0], dz = p[i + 1][1] - p[i - 1][1], l = Math.hypot(dx, dz) || 1;
      frames.push(sides(p[i][0], p[i][1], dx / l, dz / l, a.w / 2));
    }
    if (through) frames.push(leftFirst(other.frame, -other.dx, -other.dz));
    else {
      const e = p[p.length - 1], l = Math.hypot(e[0] - p[0][0], e[1] - p[0][1]), m = [(from.frame[0][0] + from.frame[1][0]) / 2, (from.frame[0][1] + from.frame[1][1]) / 2];
      const deep = Math.min(l, 70);
      frames.push(p.length > 2 ? sides(e[0], e[1], -a.last?.dx || from.dx, -a.last?.dz || from.dz, half) : sides(m[0] + from.dx * deep, m[1] + from.dz * deep, from.dx, from.dz, half));
    }
    const h = through ? Math.min(from.head.h, other.head.h) : from.head.h, wide = Math.min(from.head.s1 - from.head.s0, other?.head ? other.head.s1 - other.head.s0 : Infinity);
    tunnel(extra, b, frames, headOf({ s0: 0, s1: wide, h, old: from.head.old && (!through || other.head.old) }), !through);
    if (through) done.add(other.frame);
  }
}

// Where tables stand under a cloth: rows along its longest side, [x, z, turn] each, in the ring's own units (decimetres).
export function tablesUnder(ring, apart = 21, inset = 9) {
  let best = 0, ux = 1, uz = 0, cx = 0, cz = 0;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az);
    cx += ax / ring.length; cz += az / ring.length;
    if (L > best) { best = L; ux = (bx - ax) / L; uz = (bz - az) / L; }
  });
  const along = ring.map(([x, z]) => (x - cx) * ux + (z - cz) * uz), over = ring.map(([x, z]) => (z - cz) * ux - (x - cx) * uz), out = [];
  const spread = all => { const a = Math.min(...all) + inset, b = Math.max(...all) - inset, n = Math.floor((b - a) / apart); return b < a ? [] : Array.from({ length: n + 1 }, (_, k) => a + (b - a - n * apart) / 2 + k * apart); };
  const inside = (x, z) => {
    let yes = false;
    ring.forEach(([ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) yes = !yes; });
    return yes;
  };
  for (const s of spread(along)) for (const t of spread(over)) {
    const x = cx + ux * s - uz * t, z = cz + uz * s + ux * t;
    if (inside(x, z)) out.push([x, z, Math.atan2(uz, ux)]);
  }
  return out;
}

// A roof with no walls: `skin` its triangles as corners [x, y, z] facing up, `rings` its outline, `eave(ax, az, cx, cz)` how high it
// ends over an edge. Its underside, a valance or a fascia round it, and posts at its corners.
export function openRoof(extra, b, skin, rings, eave, cloth) {
  for (let i = 0; i < skin.length; i += 3) extra.face(b, [skin[i], skin[i + 2], skin[i + 1]].map(([x, y, z]) => [x, y - 1, z]), [0, -1, 0]);
  const hem = cloth ? 3 : 4, thick = cloth ? 0.35 : 0.9, apart = cloth ? 45 : 60;
  for (const ring of rings) {
    const n = ring.length, posts = [];
    let cx = 0, cz = 0;
    for (const [x, z] of ring) { cx += x / n; cz += z / n; }
    for (let i = 0; i < n; i++) {
      const [ax, az] = ring[i], [qx, qz] = ring[(i + 1) % n], L = Math.hypot(qx - ax, qz - az);
      if (L < 1) continue;
      const y = eave(ax, az, qx, qz), nx = -(qz - az) / L, nz = (qx - ax) / L;
      const c = [[ax, y, az], [qx, y, qz], [qx, y - hem, qz], [ax, y - hem, az]];
      extra.face(b, c, [nx, 0, nz]); extra.face(b, c, [-nx, 0, -nz]);
      const steps = Math.max(1, Math.round(L / apart));
      for (let k = 0; k < steps; k++) posts.push([ax + (qx - ax) * k / steps, az + (qz - az) * k / steps, y]);
    }
    if (cloth) for (const [x, z, turn] of tablesUnder(ring)) extra.tables.push(x, z, turn);
    const stood = [];
    for (const [x, z, y] of posts) {
      const l = Math.hypot(cx - x, cz - z) || 1, px = x + (cx - x) / l * 3, pz = z + (cz - z) / l * 3;
      if (stood.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 14)) continue;
      stood.push([px, pz]);
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const e = [px + (dx - dz) * thick, pz + (dz + dx) * thick], f = [px + (dx + dz) * thick, pz + (dz - dx) * thick];
        extra.face(b, [[e[0], 0, e[1]], [f[0], 0, f[1]], [f[0], y - 1, f[1]], [e[0], y - 1, e[1]]], [dx, 0, dz], POST);
      }
    }
  }
}

// How they look (app.js FRAG, the real look). at: vWall.x and vWallS, metres; look: KIND and PAINT; p: in the world; rel: above
// the building's foot; n: towards the eye. Uses web/real.js realLight and web/walls.js h11, h21, wNoise.
export const OPEN_GLSL = /* glsl */`
  vec3 paintOf(float paint, vec3 none) {
    float c = paint - 1.0;
    return paint > 0.5 ? pow(vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0, vec3(2.2)) : none;
  }
  bool openKind(vec2 at, float look) { return at.x > 3040.0 || abs(mod(mod(look, 100.0), 10.0) - 5.5) < 1.0; }
  vec3 realOpen(vec2 at, vec2 look, vec3 p, float rel, vec3 n, float gid, float vis, float d) {
    float grain = wNoise(p.xz * 1.7 + p.y * 1.3), light = max(uNight, 0.0);
    if (at.x > 3090.0) {
      // Inside a passage: old plaster, dirty to the hip, the daylight gone a few steps in; a lamp in the middle at night.
      float deep = max(3200.0 - at.y, 0.0), day = 0.07 + 0.80 * exp(-deep / 1.7);
      vec3 c = mix(vec3(0.50, 0.47, 0.41), vec3(0.42, 0.37, 0.29), h11(gid + 4.0)) * (0.78 + 0.34 * grain);
      if (n.y > -0.3) c *= mix(0.62, 1.0, smoothstep(0.2, 1.5, rel + 0.4 * grain));
      return c * (realLight(n, vis, day) + vec3(1.0, 0.72, 0.42) * light * 0.10 * (1.0 - exp(-deep / 2.5)));
    }
    if (at.x > 3070.0) {                                                                  // the stone of a gateway
      float course = abs(fract((rel + 0.17) / 0.42) - 0.5);
      return vec3(0.47, 0.45, 0.405) * (0.84 + 0.22 * grain) * (1.0 - 0.32 * smoothstep(0.465, 0.49, course) * (1.0 - smoothstep(30.0, 90.0, d))) * mix(0.72, 1.0, smoothstep(0.0, 0.8, rel)) * realLight(n, vis, 0.85);
    }
    bool cloth = mod(mod(look.x, 100.0), 10.0) < 5.5;
    if (at.x > 3040.0) return vec3(0.20, 0.20, 0.205) * realLight(n, vis, 0.7);          // a post
    vec3 own = paintOf(look.y, cloth ? vec3(0.62, 0.56, 0.45) : vec3(0.42));
    float lum = dot(own, vec3(0.3, 0.6, 0.1)), under = step(n.y, -0.3);
    float near = 1.0 - smoothstep(40.0, 140.0, d);
    if (cloth) {
      // The photograph is hazy and a hand's width a pixel: what it saw as greyish is canvas in the sun.
      float top = max(own.r, max(own.g, own.b)), strong = smoothstep(0.35, 0.62, 1.0 - min(own.r, min(own.g, own.b)) / max(top, 0.02));
      vec3 c = mix(vec3(1.0, 0.965, 0.89), mix(vec3(lum), own, 1.5) / max(lum, 0.02), strong) * clamp(lum * 2.1, 0.34, 0.66);
      c = max(c, vec3(0.04)) * (0.92 + 0.12 * grain);
      vec2 weave = abs(fract(p.xz / 1.5) - 0.5);
      c *= 1.0 - 0.16 * near * smoothstep(0.482, 0.496, max(weave.x, weave.y));             // its seams
      vec3 lit = c * realLight(n, vis * (1.0 - under), under > 0.5 ? 0.5 : 0.95);
      return lit + c * uSunE * under * 0.13 + c * vec3(1.0, 0.70, 0.40) * light * under * 0.45;   // the sun through it; strings of bulbs
    }
    if (under > 0.5) {
      vec2 panel = abs(fract(p.xz / vec2(1.2, 6.0)) - 0.5), lamp = abs(fract(p.xz / vec2(4.8, 6.0)) - 0.5) * vec2(4.8, 6.0);
      vec3 c = vec3(0.60, 0.60, 0.58) * (1.0 - 0.18 * near * smoothstep(0.47, 0.49, max(panel.x, panel.y)));
      float on = (1.0 - smoothstep(0.16, 0.20, lamp.x)) * (1.0 - smoothstep(0.62, 0.66, lamp.y));
      return c * (realLight(n, 0.0, 0.42) + vec3(1.0, 0.95, 0.86) * light * 0.35) + vec3(1.0, 0.96, 0.88) * on * mix(0.06, 2.2, light);
    }
    if (n.y > 0.4) {
      float rib = abs(fract(dot(p.xz, vec2(0.8, 0.6)) / 0.33) - 0.5);
      return clamp(own * 1.25, 0.10, 0.62) * (0.86 + 0.18 * grain) * (1.0 - 0.14 * near * smoothstep(0.40, 0.48, rib)) * realLight(n, vis, 1.0);
    }
    return vec3(0.58, 0.58, 0.565) * (0.94 + 0.08 * grain) * realLight(n, vis, 0.95);     // the fascia
  }
`;
