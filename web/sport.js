// The pitches, courts and running tracks of the city (pipeline/s29_sport.py), each where OpenStreetMap has it, as long and
// as wide as it is, in the colour the City's photograph shows, with the lines the game's own rules ask for; and what stands
// on them once somebody comes near: goals, baskets, nets. The real look only. No three.js here apart from what comes in.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { FAR_GROUND_GLSL } from './ortho-clipmap.js';
import { MEADOW_GLSL } from './fall.js';

export const PLAIN = 0, FOOTBALL = 1, BASKETBALL = 2, HANDBALL = 3, TENNIS = 4, VOLLEYBALL = 5, TRACK = 6;
const NEAR = 450, MOST = 260;                  // metres to the goals that are drawn, and how many of each

// Rows of the file: [kind, x dm, z dm, angle mrad, length dm, width dm, r, g, b, lanes].
export const readRows = doc => doc.rows.map(([kind, x, z, a, l, w, r, g, b, lanes]) => ({ kind, x: x / 10, z: z / 10, c: Math.cos(a / 1000), s: Math.sin(a / 1000), l: l / 10, w: w / 10, rgb: [r, g, b], lanes }));

// How the tennis courts lie on their ground: a court wants some 36 x 17 m, so a long ground has several side by side.
// { n: how many, turned: they lie across the long side }.
export function courtsOn(l, w) {
  const across = Math.max(1, Math.round(l / 17)), along = Math.max(1, Math.round(w / 17));
  const off = (n, side, run) => Math.abs(run - 35) / 35 + Math.abs(side / n - 17) / 17;
  return off(across, l, w) < off(along, w, l) ? { n: across, turned: true } : { n: along, turned: false };
}

// Where goals, baskets and nets stand on one ground, in the map's frame: [what, x, z, facing x, facing z, width].
export function furnishings(p) {
  const at = (u, v) => [p.x + p.c * u - p.s * v, p.z + p.s * u + p.c * v], out = [];
  if (p.kind === FOOTBALL || p.kind === HANDBALL) {
    const wide = p.kind === HANDBALL || p.l < 50 ? 3 : p.l < 80 ? 5 : 7.32;
    for (const e of [-1, 1]) out.push(['goal', ...at(e * (p.l / 2 - (p.kind === HANDBALL ? p.l / 42 : 0.35)), 0), -e * p.c, -e * p.s, wide]);
  } else if (p.kind === BASKETBALL) {
    const l = Math.min(28, p.l * 0.93);
    for (const e of p.l < 18 ? [1] : [-1, 1]) out.push(['basket', ...at(e * (l / 2 + 0.3), 0), -e * p.c, -e * p.s, 1.8]);
  } else if (p.kind === TENNIS) {
    const { n, turned } = courtsOn(p.l, p.w), step = (turned ? p.l : p.w) / n;
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) * step - (turned ? p.l : p.w) / 2;
      out.push(['net', ...(turned ? at(o, 0) : at(0, o)), turned ? -p.s : p.c, turned ? p.c : p.s, 12.8]);
    }
  } else if (p.kind === VOLLEYBALL) out.push(['net', ...at(0, 0), p.c, p.s, 9.5]);
  return out;
}

// Whether a point lies on one of the grounds (no tree grows there), by a coarse grid. grow: metres round them.
export function groundsAt(rows, grow = 2) {
  const cells = new Map(), key = (i, j) => i * 100003 + j;
  for (const p of rows) {
    const r = Math.hypot(p.l, p.w) / 2 + grow;
    for (let i = Math.floor((p.x - r) / 64); i <= Math.floor((p.x + r) / 64); i++) for (let j = Math.floor((p.z - r) / 64); j <= Math.floor((p.z + r) / 64); j++) {
      const k = key(i, j);
      if (cells.has(k)) cells.get(k).push(p); else cells.set(k, [p]);
    }
  }
  return (x, z) => (cells.get(key(Math.floor(x / 64), Math.floor(z / 64))) ?? []).some(p => {
    const dx = x - p.x, dz = z - p.z;
    return Math.abs(dx * p.c + dz * p.s) < p.l / 2 + grow && Math.abs(dz * p.c - dx * p.s) < p.w / 2 + grow;
  });
}

// How many larger grounds each one lies on: a basketball court marked out on a handball ground is drawn over it.
export function layersOf(rows) {
  const near = [...rows.keys()].sort((a, b) => rows[a].x - rows[b].x), out = new Uint8Array(rows.length), area = p => p.l * p.w;
  near.forEach((a, i) => {
    for (let j = i + 1; j < near.length && rows[near[j]].x - rows[a].x < 130; j++) {
      const p = rows[a], q = rows[near[j]], [low, high, up] = area(p) >= area(q) ? [p, q, near[j]] : [q, p, a];
      const dx = high.x - low.x, dz = high.z - low.z;
      if (Math.abs(dx * low.c + dz * low.s) < low.l / 2 && Math.abs(dz * low.c - dx * low.s) < low.w / 2) out[up]++;
    }
  });
  return out;
}

// One mesh of them all: a net of points over each, close enough to follow the ground (heights come in lay()).
export function gridOf(rows, step = 14) {
  const pos = [], uv = [], size = [], tint = [], idx = [];
  const layer = layersOf(rows);
  for (const [n, p] of rows.entries()) {
    const courts = p.kind === TENNIS ? courtsOn(p.l, p.w) : null, extra = courts ? Math.min(7, courts.n) + (courts.turned ? 8 : 0) : p.lanes;
    const nu = Math.max(1, Math.ceil(p.l / step)), nv = Math.max(1, Math.ceil(p.w / step)), o = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = (i / nu - 0.5) * p.l, v = (j / nv - 0.5) * p.w;
      pos.push(p.x + p.c * u - p.s * v, 0, p.z + p.s * u + p.c * v);
      uv.push(u, v);
      size.push(p.l, p.w, p.kind + extra / 16);   // extra: a track's lanes, or how the tennis courts lie
      tint.push(...p.rgb, Math.min(5, layer[n]) * 51);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
  }
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), size: new Float32Array(size), tint: new Uint8Array(tint), idx: new Uint32Array(idx) };
}

const VERT = /* glsl */`
  in vec2 aUv;
  in vec3 aSize;
  in vec4 aTint;
  out vec2 vUv;
  out vec3 vW;
  flat out vec3 vSize;
  flat out vec3 vTint;
  void main() {
    vUv = aUv; vSize = aSize; vTint = pow(aTint.rgb, vec3(2.2));
    vec4 w = modelMatrix * vec4(position, 1.0);
    w.y += (0.05 + 0.0006 * distance(w.xyz, cameraPosition)) * (1.0 + 5.0 * aTint.a);        // over the ground's own triangles, the more the farther, and over the ground it is marked out on
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// The lines of every game, in metres from the middle of its ground: u along it, v across.
export const LINES_GLSL = /* glsl */`
  // A painted line w metres wide at distance d from its middle: its share of the pixel, whatever the pixel's size.
  float paint(float d, float w, float px) { return clamp((w + px) * 0.5 / px - abs(d) / px, 0.0, 1.0) * min(1.0, w / px); }
  float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
  float football(vec2 p, vec2 size, float px) {
    vec2 h = size * 0.5 - 0.35, q = abs(p);
    float k = size.x < 80.0 ? size.x / 105.0 : 1.0, w = 0.12, e = h.x - q.x, c = paint(box(p, h), w, px);
    c = max(c, paint(p.x, w, px) * step(q.y, h.y));
    c = max(c, max(paint(length(p) - 9.15 * k, w, px), clamp(1.0 - (length(p) - 0.15) / px, 0.0, 1.0) * min(1.0, 0.3 / px)));
    if (size.x < 50.0) return max(c, paint(length(vec2(e, max(q.y - 1.5, 0.0))) - 6.0 * size.x / 42.0, w, px));
    c = max(c, paint(box(vec2(e - 8.25 * k, p.y), vec2(8.25, 20.16) * k), w, px));
    c = max(c, paint(box(vec2(e - 2.75 * k, p.y), vec2(2.75, 9.16) * k), w, px));
    vec2 spot = vec2(e - 11.0 * k, p.y);
    c = max(c, clamp(1.0 - (length(spot) - 0.15) / px, 0.0, 1.0) * min(1.0, 0.3 / px));
    return max(c, paint(length(spot) - 9.15 * k, w, px) * step(16.5 * k, e));
  }
  float basketball(vec2 p, vec2 size, float px) {
    float lone = step(size.x, 18.0), w = 0.05;                     // a half court: one basket
    vec2 h = min(vec2(14.0, 7.5), size * 0.465), q = abs(p);
    float e = h.x - (lone > 0.5 ? p.x : q.x), k = h.y / 7.5, c = paint(box(p, h), w, px);
    if (lone < 0.5) c = max(c, max(paint(p.x, w, px) * step(q.y, h.y), paint(length(p) - 1.8 * k, w, px)));
    c = max(c, paint(box(vec2(e - 2.9 * k, p.y), vec2(2.9, 2.45) * k), w, px));
    c = max(c, paint(length(vec2(e - 5.8 * k, p.y)) - 1.8 * k, w, px));
    vec2 hoop = vec2(e - 1.575 * k, p.y);
    c = max(c, paint(length(hoop) - 6.75 * k, w, px) * step(2.99 * k, e) * step(0.0, e));
    return max(c, paint(q.y - 6.6 * k, w, px) * step(e, 2.99 * k) * step(0.0, e));
  }
  float handball(vec2 p, vec2 size, float px) {
    float k = size.x / 42.0, w = 0.06;
    vec2 h = vec2(20.0 * k, min(10.0 * k, size.y * 0.5 - 0.3)), q = abs(p);
    float e = h.x - q.x, r = length(vec2(e, max(q.y - 1.5 * k, 0.0))), in_ = step(q.y, h.y) * step(0.0, e), c = paint(box(p, h), w, px);
    c = max(c, paint(p.x, w, px) * step(q.y, h.y));
    c = max(c, paint(r - 6.0 * k, w, px) * in_);
    return max(c, paint(r - 9.0 * k, w, px) * in_ * mix(step(0.5, fract((atan(q.y, e) * 9.0) / 0.3)), 0.5, smoothstep(0.1, 0.4, px)));
  }
  float tennis(vec2 p, float w, float px) {                         // p.x along the court
    vec2 q = abs(p);
    float c = paint(box(p, vec2(11.885, 5.485)), w, px);
    c = max(c, paint(q.y - 4.115, w, px) * step(q.x, 11.885));
    c = max(c, paint(q.x - 6.40, w, px) * step(q.y, 4.115));
    return max(c, paint(p.y, w, px) * step(q.x, 6.40));
  }
  float volleyball(vec2 p, vec2 size, float px) {
    float k = min(1.0, min(size.x / 19.0, size.y / 9.6));
    vec2 h = vec2(9.0, 4.5) * k, q = abs(p);
    return max(paint(box(p, h), 0.05, px), max(paint(q.x - 3.0 * k, 0.05, px), paint(p.x, 0.05, px)) * step(q.y, h.y));
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  ${FAR_GROUND_GLSL}
  ${MEADOW_GLSL}
  ${LINES_GLSL}
  in vec2 vUv;
  in vec3 vW;
  flat in vec3 vSize, vTint;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    if (thenAt(vW.xz).y < 0.5) discard;         // the film: a pitch comes with the ground it lies on today
    vec3 eye = vW - cameraPosition, c = vTint;
    float d = length(eye), px = max(length(vec2(length(dFdx(vUv)), length(dFdy(vUv)))) * 0.75, 1e-3), kind = floor(vSize.z), lines = 0.0;
    vec2 size = vSize.xy, p = vUv;
    float grass = smoothstep(0.0, 0.012, c.g - max(c.r, c.b)), near = 1.0 - smoothstep(20.0, 160.0, d);
    vec3 line = vec3(0.80);
    if (kind > 0.5 && kind < 1.5) c = mix(c, c * vec3(1.15, 1.42, 1.0), grass);     // cared for, unlike the meadow beside it
    c = mix(c, c * vec3(0.64, 0.57, 0.60), smoothstep(0.06, 0.16, c.r - 1.35 * c.g));   // clay: under a full sun the picture's own red turns to salmon
    if (kind > 5.5) {
      float lanes = floor(fract(vSize.z) * 16.0 + 0.5), r = length(vec2(max(abs(p.x) - (size.x - size.y) * 0.5, 0.0), p.y)), t = (size.y * 0.5 - r) / 1.22;
      if (t < 0.0 || t > lanes) discard;
      float n = fract(t + 0.5) - 0.5;
      lines = paint(n * 1.22, 0.05, px);
      c *= 0.94 + 0.12 * n2(p * 0.7);
    } else if (kind > 4.5) lines = volleyball(p, size, px);
    else if (kind > 3.5) {
      float how = floor(fract(vSize.z) * 16.0 + 0.5), many = mod(how, 8.0);
      bool turned = how > 7.5;
      float run = turned ? size.x : size.y, wide = run / many, s = (turned ? p.x : p.y) + run * 0.5;
      lines = tennis(vec2(turned ? p.y : p.x, mod(s, wide) - wide * 0.5), 0.06, px);
      c *= 0.90 + 0.20 * n2(p * vec2(0.4, 2.2)) * near + 0.10 * (1.0 - near);
    } else if (kind > 2.5) lines = handball(p, size, px);
    else if (kind > 1.5) lines = basketball(p, size, px);
    else if (kind > 0.5) {
      lines = football(p, size, px);
      float stripe = size.x / 18.0;                                // mown to and fro, eighteen bands to a field
      if (size.x > 80.0) c *= 1.0 + 0.10 * grass * (step(0.5, fract(p.x / stripe / 2.0)) - 0.5);
      // Worn before the goals and in the middle.
      float worn = max(1.0 - length(vec2(size.x * 0.5 - abs(p.x) - 3.0, p.y * 0.6)) / 6.0, 0.6 - length(p) / 12.0);
      c = mix(c, vec3(0.16, 0.13, 0.085), grass * clamp(worn, 0.0, 1.0) * 0.45 * n2(p * 0.9));
    }
    // Blades close by, grains on a hard court.
    c *= mix(1.0, mix(0.86, 1.14, n2(p * 0.35) * 0.6 + n2(p * 1.7) * 0.4), near);
    c *= mix(1.0, mix(0.78, 1.22, h2(floor(p * mix(60.0, 26.0, grass)))), 1.0 - smoothstep(4.0, 26.0, d));
    c = mix(c, groundPhoto(c), 0.5 * grass);
    c *= 1.0 - 0.30 * uWet;
    c = mix(c, line * mix(1.0, 0.75, uWet), lines * 0.9);
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * mix(0.7, 0.97, n2(p * 0.2)));
    vec3 n = vec3(0.0, 1.0, 0.0);
    vec3 lit = c * realLight(n, mapShadow(vW, n).x, 1.0);
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// What stands on them, from boxes: [x0, y0, z0, x1, y1, z1, paint]. x runs away from the field, z along the goal line, which is
// one wide (each instance has its own); paint 0 white, 1 steel, 2 net, 3 orange.
const T = 0.06;
export const PARTS = {
  goal: { tall: 2.44, boxes: [[-T, 0, -0.5, T, 1, -0.5, 0], [-T, 0, 0.5, T, 1, 0.5, 0], [-T, 1, -0.5, T, 1, 0.5, 0], [1.6, 0, -0.5, 1.7, 0.06, 0.5, 1], [0, 0, -0.5, 1.6, 0.03, -0.5, 1], [0, 0, 0.5, 1.6, 0.03, 0.5, 1]],
    sheets: [[[0.05, 1, -0.5], [0.05, 1, 0.5], [1.65, 0, 0.5], [1.65, 0, -0.5]], [[0.05, 1, -0.5], [1.65, 0, -0.5], [0.05, 0, -0.5], [0.05, 0, -0.5]], [[0.05, 1, 0.5], [1.65, 0, 0.5], [0.05, 0, 0.5], [0.05, 0, 0.5]]] },
  basket: { tall: 3.95, boxes: [[1.2, 0, 0, 1.34, 0.86, 0, 1], [0, 0.80, 0, 1.3, 0.83, 0, 1], [-0.03, 0.73, -0.5, 0.03, 1, 0.5, 0], [-0.52, 0.772, -0.125, -0.02, 0.779, -0.115, 3], [-0.52, 0.772, 0.115, -0.02, 0.779, 0.125, 3], [-0.54, 0.772, -0.125, -0.49, 0.779, 0.125, 3]], sheets: [] },
  net: { tall: 1.0, boxes: [[-T, 0, -0.5, T, 1.07, -0.5, 1], [-T, 0, 0.5, T, 1.07, 0.5, 1], [-0.02, 0.93, -0.5, 0.02, 1.0, 0.5, 0]], sheets: [[[0, 0.95, -0.5], [0, 0.95, 0.5], [0, 0, 0.5], [0, 0, -0.5]]] },
};
// { pos, aux: normal x y z and paint } of one of them, for an instance that stretches z by its width and y by its height.
export function partMesh({ boxes, sheets }) {
  const pos = [], aux = [], idx = [];
  const quad = (a, b, c, d, n, paint) => { const o = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(...p); aux.push(...n, paint); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const [x0, y0, z0, x1, y1, z1, paint] of boxes) {
    // A bar given no thickness of its own is as thick as T: the shader widens it, since y and z are stretched.
    const upright = z0 === z1, flat_ = y0 === y1;
    const at = (x, y, z, k) => [x, y + (flat_ ? k[0] * 10 : 0), z + (upright ? k[1] * 10 : 0)];
    const p = (x, yk, zk) => at(x, yk > 0 ? y1 : y0, zk > 0 ? z1 : z0, [yk, zk]);
    quad(p(x0, -1, -1), p(x0, -1, 1), p(x0, 1, 1), p(x0, 1, -1), [-1, 0, 0], paint);
    quad(p(x1, -1, -1), p(x1, 1, -1), p(x1, 1, 1), p(x1, -1, 1), [1, 0, 0], paint);
    quad(p(x0, 1, -1), p(x0, 1, 1), p(x1, 1, 1), p(x1, 1, -1), [0, 1, 0], paint);
    quad(p(x0, -1, -1), p(x1, -1, -1), p(x1, 1, -1), p(x0, 1, -1), [0, 0, -1], paint);
    quad(p(x0, -1, 1), p(x0, 1, 1), p(x1, 1, 1), p(x1, -1, 1), [0, 0, 1], paint);
  }
  for (const [a, b, c, d] of sheets) quad(a, b, c, d, [0.7, 0.7, 0], 2);
  return { pos: new Float32Array(pos), aux: new Float32Array(aux), idx: new Uint16Array(idx) };
}
const PART_VERT = /* glsl */`
  in vec4 aAux;
  in vec4 aAt;                                 // x, y, z and the width
  in vec3 aWay;                                // facing x, z, and the height
  out vec3 vN, vW;
  out vec2 vNet;
  flat out float vPaint;
  void main() {
    vec3 p = position, over = vec3(0.0);
    // The bars without a thickness carry it as a tenfold step out of their place.
    if (abs(p.y) > 5.0) { over.y = sign(p.y) * ${T.toFixed(2)}; p.y -= sign(p.y) * 10.0; }
    if (abs(p.z) > 5.0) { over.z = sign(p.z) * ${T.toFixed(2)}; p.z -= sign(p.z) * 10.0; }
    p = p * vec3(1.0, aWay.z, aAt.w) + over;
    vec2 f = -aWay.xy;                                             // away from the field
    vN = vec3(f.x * aAux.x - f.y * aAux.z, aAux.y, f.y * aAux.x + f.x * aAux.z);
    vW = aAt.xyz + vec3(f.x * p.x - f.y * p.z, p.y, f.y * p.x + f.x * p.z);
    vPaint = aAux.w; vNet = vec2(p.z, length(p.xy));
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const PART_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in vec2 vNet;
  flat in float vPaint;
  out vec4 o;
  void main() {
    vec3 eye = vW - cameraPosition, n = normalize(vN);
    if (dot(n, eye) > 0.0) n = -n;
    float d = length(eye);
    vec3 c = vPaint < 0.5 ? vec3(0.80) : vPaint < 1.5 ? vec3(0.30, 0.31, 0.32) : vPaint < 2.5 ? vec3(0.62) : vec3(0.70, 0.16, 0.03);
    if (vPaint > 1.5 && vPaint < 2.5) {
      // The net: threads near by, a haze of a few of its points farther off.
      vec2 m = abs(fract(vNet / 0.12) - 0.5), w = fwidth(vNet / 0.12);
      float thread = max(step(0.46, m.x), step(0.46, m.y));
      if (max(w.x, w.y) < 0.35 ? thread < 0.5 : fract(dot(floor(gl_FragCoord.xy), vec2(0.754877, 0.569840))) > 0.16) discard;
    }
    o = vec4(aerial(c * realLight(n, mapShadow(vW, n).x, 1.0), eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function makeSport({ THREE, uniforms, surfaceAt, base = 'models/' }) {
  const res = await steady(`${base}sport.json.gz`);
  if (!res.ok) throw new Error(`sport.json.gz: ${res.status}`);
  const rows = readRows(JSON.parse(new TextDecoder().decode(await gunzip(await res.arrayBuffer()))));
  const group = new THREE.Group(), g = gridOf(rows), geo = new THREE.BufferGeometry();
  group.name = 'sport';
  geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  geo.setAttribute('aUv', new THREE.BufferAttribute(g.uv, 2));
  geo.setAttribute('aSize', new THREE.BufferAttribute(g.size, 3));
  geo.setAttribute('aTint', new THREE.BufferAttribute(g.tint, 4, true));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  const floor = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  floor.name = 'pitches';
  floor.frustumCulled = false;
  floor.renderOrder = 1.5;                                     // after the ground it lies on (web/app.js loadTerrain)
  group.add(floor);
  const standing = rows.flatMap(furnishings), material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: PART_VERT, fragmentShader: PART_FRAG, side: THREE.DoubleSide });
  const sets = Object.entries(PARTS).map(([what, part]) => {
    const m = partMesh(part), own = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(3 * MOST), 3);
    own.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    own.setAttribute('aAux', new THREE.BufferAttribute(m.aux, 4));
    own.setAttribute('aAt', at); own.setAttribute('aWay', way);
    own.setIndex(new THREE.BufferAttribute(m.idx, 1));
    own.instanceCount = 0;
    const mesh = new THREE.Mesh(own, material);
    mesh.name = what;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { what, tall: part.tall, own, at, way, mesh, all: standing.filter(s => s[0] === what) };
  });
  let laid = NaN, put = null;
  const some = rows.filter((_, i) => i % 97 === 0);
  return {
    group, rows, on: groundsAt(rows),
    step(camera) {
      const on = uniforms.uReal.value === 1;
      group.visible = on;
      if (!on) return;
      const now = some.reduce((s, p) => s + surfaceAt(p.x, p.z), uniforms.uRelief.value), eye = camera.position;
      const anew = !(Math.abs(now - laid) < 0.004);
      if (anew) {
        laid = now;
        for (let i = 0; i < g.pos.length; i += 3) g.pos[i + 1] = surfaceAt(g.pos[i], g.pos[i + 2]);
        geo.attributes.position.needsUpdate = true;
      }
      if (!anew && put && Math.hypot(eye.x - put.x, eye.y - put.y, eye.z - put.z) < 60) return;
      put = { x: eye.x, y: eye.y, z: eye.z };
      for (const s of sets) {
        const near = eye.y > NEAR * 2 || uniforms.uTown?.value.x > 0.5 ? [] : s.all.map(a => [Math.hypot(a[1] - eye.x, a[2] - eye.z, Math.max(0, eye.y - 300)), a]).filter(a => a[0] < NEAR).sort((a, b) => a[0] - b[0]).slice(0, MOST);
        near.forEach(([, [, x, z, fx, fz, wide]], i) => { s.at.array.set([x, surfaceAt(x, z), z, wide], 4 * i); s.way.array.set([fx, fz, s.what === 'goal' && wide < 6 ? 2 : s.what === 'net' && wide < 10 ? 2.4 : s.tall], 3 * i); });
        s.own.instanceCount = near.length;
        s.mesh.visible = near.length > 0;
        s.at.needsUpdate = s.way.needsUpdate = true;
      }
    },
  };
}
