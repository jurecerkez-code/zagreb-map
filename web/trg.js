// Ban Jelačić Square as it stands: Fernkorn's ban on his dark pedestal, the Manduševac spring in its sunken octagon, and
// the relief of the two houses behind him (No. 6's oriel and gable, No. 7's turrets), which the city's model leaves out;
// all modelled in Blender (blender/trg.py) to the photographs on their cards. The real look only; the map by year
// keeps its small figures (web/monuments.js).
import { steady } from './net.js';
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';
import { gunzip } from './gz.js';

// Where they stand (x east, z south, metres) and the way both face: the square's own axis, south by a hair west.
export const BAN = { x: 7.7, z: -10.15, from: 1866, away: [1947, 1989] }, WELL = { x: 60.51, z: 14.06, from: 1986 };
export const FRONT = [-0.213, 0.977];
// The houses' own origin, on the seam between Nos. 6 and 7: x, z and the height the city's model gives their foot.
export const SEAM = { x: 23.9, z: -22.6, up: 24 };
// The paved square, metres in the map's frame: where people stroll and no lawn grows.
export const SQUARE = [[-66, -20], [-41, -27], [-27, -20.5], [-1, -14.5], [22.5, -13], [58.4, -5], [87, 1], [83.5, 38], [58, 27.5], [5, 14.5], [-52, 1], [-70, -7]];
export function onSquare(x, z, grow = 0) {
  let inside = false, near = Infinity;
  for (let i = 0, j = SQUARE.length - 1; i < SQUARE.length; j = i++) {
    const [ax, az] = SQUARE[i], [bx, bz] = SQUARE[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inside = !inside;
    const l = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
    near = Math.min(near, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
  }
  return grow >= 0 ? inside || near <= grow : inside && near >= -grow;
}
export const RIM = 7.1, DEEP = 0.92;                        // the pit's reach from its middle to a side, and its depth

// Inside the pit's octagon, `grow` metres wider all round.
export function inPit(x, z, grow = 0) {
  const dx = x - WELL.x, dz = z - WELL.z, a = Math.abs(dx * FRONT[0] + dz * FRONT[1]), b = Math.abs(dz * FRONT[0] - dx * FRONT[1]);
  return Math.max(a, b, (a + b) * Math.SQRT1_2) < RIM + grow;
}
// Whether a year has the ban on the square: the city took him away in 1947 and put him back in 1990.
export const banStands = y => y >= BAN.from && !(y >= BAN.away[0] && y <= BAN.away[1]);

// The ground opens over the pit (the terrain's shader, web/app.js). uPit: the middle x and z, and the reach, 0 when shut.
export const PIT_GLSL = /* glsl */`
  uniform vec3 uPit;
  bool overPit(vec2 p) {
    vec2 d = p - uPit.xy, a = abs(vec2(d.x * ${FRONT[0]} + d.y * ${FRONT[1]}, d.y * ${FRONT[0]} - d.x * ${FRONT[1]}));
    return uPit.z > 0.0 && max(max(a.x, a.y), (a.x + a.y) * 0.70710678) < uPit.z;
  }
`;

// The pieces of a file from blender/trg.py or blender/cathedral.py: { pos: Int16Array (x, y, z, kind), dir: Int8Array
// (normal, open sky), idx: Uint16Array }.
export function parseMeshes(buf) {
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== 0x31475254) throw new Error('not a square');       // 'TRG1'
  const n = v.getUint32(4, true), out = [];
  let o = 8 + 8 * n;
  for (let i = 0; i < n; i++) {
    const nv = v.getUint32(8 + 8 * i, true), ni = v.getUint32(12 + 8 * i, true);
    const pos = new Int16Array(buf.slice(o, o + 8 * nv)), dir = new Int8Array(buf.slice(o + 8 * nv, o + 12 * nv)), idx = new Uint16Array(buf.slice(o + 12 * nv, o + 12 * nv + 2 * ni));
    o += 12 * nv + Math.ceil(ni / 2) * 4;
    out.push({ pos, dir, idx });
  }
  if (o !== buf.byteLength) throw new Error(`the square is ${buf.byteLength} bytes, its head says ${o}`);
  return out;
}
// { ban, well, houses }, in millimetres.
export function parseTrg(buf) {
  const [ban, well, houses] = parseMeshes(buf);
  return { ban, well, houses };
}

const VERT = /* glsl */`
  uniform float uNow;
  in vec4 aDir;
  in float aKind;
  out vec3 vN, vW, vL;
  out float vSky;
  flat out float vKind, vShow;
  void main() {
    vKind = aKind; vSky = aDir.w; vL = position; vShow = 0.0;
    vec3 p = position;
    if (aKind > 27.5 && aKind < 29.5) {                                      // web/fountains.js: a basin's still dark water (28), and jets that rise and sink (29)
      vKind = aKind > 28.5 ? 5.0 : 3.0; vShow = 1.0; vSky = 1.0;
      if (aKind > 28.5) {
        vShow += aDir.w;
        float beat = 0.5 + 0.5 * sin(uNow * 0.55 - aDir.w * 12.566), all = 0.72 + 0.28 * sin(uNow * 0.17);
        if (p.y > 0.0) p.y *= (0.30 + 0.70 * beat * beat * (3.0 - 2.0 * beat)) * all;
        p.xz += 0.010 * sin(vec2(uNow * 15.0 + p.y * 9.0, uNow * 13.0 + p.y * 7.0));
      }
    } else if (aKind > 4.5 && aKind < 5.5) {                                       // the jet shakes, more the higher it is thrown
      float up = max(0.0, p.y + ${(DEEP - 0.265).toFixed(3)});
      if (length(p.xz) < 0.5 && p.y < 0.05) {                                 // the spring of Manduševac, down in its pit
        p.xz *= 1.0 + 0.22 * sin(uNow * 13.0 + up * 21.0 + atan(p.z, p.x) * 3.0);
        p.y += up * (0.10 * sin(uNow * 7.3) + 0.07 * sin(uNow * 17.1 + 2.0));
      } else p += normalize(aDir.xyz + 1e-4) * 0.012 * sin(uNow * 15.0 + p.y * 9.0 + p.x * 3.0 + p.z * 5.0);      // Zrinjevac's threads only ripple
    }
    vN = mat3(modelMatrix) * aDir.xyz;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet, uNow, uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vL;
  in float vSky;
  flat in float vKind, vShow;
  ${PIT_GLSL}
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float line(float x, float w) { float f = fwidth(x); return (1.0 - smoothstep(w, w + f * 1.5, 0.5 - abs(fract(x) - 0.5))) * (1.0 - smoothstep(0.25, 0.7, f)); }
  void main() {
    vec3 eye = vW - cameraPosition, n = dot(vN, vN) > 0.01 ? normalize(vN) : normalize(cross(dFdx(eye), dFdy(eye))), dir = normalize(eye), c;
    float d = length(eye), near = 1.0 - smoothstep(12.0, 60.0, d), gloss = 0.0, tight = 40.0, metal = 0.0;
    float open = vSky * vSky * 0.75 + vSky * 0.25;
    vec3 glow = vec3(0.0);
    if (vKind > 99.5) {
      // The windows of blender/landmarks.py: each by its own number curtained, dark or lit.
      float id = floor(vKind / 100.0), drawn = h2(vec2(id, 3.0));
      c = mix(vec3(0.014, 0.016, 0.018), vec3(0.230, 0.205, 0.165) * (0.75 + 0.35 * sin(dot(vL.xz, vec2(52.0, 47.0)))), step(0.58, drawn) * 0.8);
      gloss = 0.62; tight = 300.0;
      glow = vec3(1.0, 0.66, 0.34) * uNight * step(0.52, h2(vec2(id, 7.0))) * (0.35 + 0.65 * h2(vec2(id, 11.0))) * 0.85;
    } else if (vKind > 19.5) {
      // What the statues (blender/statues.py) are cut from besides bronze: pale stone, polished black, aluminium, red paint, rust, a hedge, pink stone.
      float stain = n2(vec2((vL.x + vL.z) * 2.6, vL.y * 0.7)) * 0.6 + n2(vec2((vL.x - vL.z) * 11.0, vL.y * 3.0)) * 0.4;
      if (vKind > 26.5) c = mix(vec3(0.022, 0.040, 0.012), vec3(0.075, 0.120, 0.034), h2(floor(vW.xz * 19.0)) * 0.5 + 0.5 * n2(vW.xz * 4.0));     // ivy round a basin
      else if (vKind < 20.5) { c = vec3(0.520, 0.490, 0.430) * (0.74 + 0.36 * stain) * mix(1.0, 0.94 + 0.12 * h2(floor((vL.xy + vL.zz * 1.7) * 90.0)), near); gloss = 0.02; }
      else if (vKind < 21.5) { c = vec3(0.020, 0.020, 0.022) * (0.8 + 0.4 * stain); gloss = 0.16; tight = 240.0; }
      else if (vKind < 22.5) { c = vec3(0.235, 0.238, 0.242) * (0.70 + 0.45 * stain); gloss = 0.22; tight = 22.0; metal = 1.0; }
      else if (vKind < 23.5) { c = vec3(0.480, 0.022, 0.018) * (0.88 + 0.16 * stain); gloss = 0.10; tight = 60.0; }
      else if (vKind < 24.5) { c = mix(vec3(0.060, 0.026, 0.016), vec3(0.150, 0.060, 0.030), stain); gloss = 0.03; }
      else if (vKind > 25.5) { c = vec3(0.400, 0.235, 0.190) * (0.70 + 0.42 * stain); gloss = 0.02; }
      else { c = mix(vec3(0.050, 0.022, 0.014), vec3(0.165, 0.085, 0.045), h2(floor(vL.xz * 22.0) + floor(vL.y * 22.0)) * 0.6 + 0.4 * n2(vL.xz * 5.0)) * (0.55 + 0.45 * smoothstep(-0.1, 0.5, vL.y)); }     // barberry
    } else if (vKind > 15.5) {
      // Their plaster, stone, tiles and slates.
      float along = vL.x * 0.9 + vL.z * 1.1, stain = n2(vec2(along * 1.3, vL.y * 0.22)) * 0.55 + n2(vec2(along * 4.7, vL.y * 0.8)) * 0.30 + n2(vL.xz * 0.35 + vL.y * 0.2) * 0.15;
      if (vKind < 18.5) {
        c = vKind < 16.5 ? vec3(0.640, 0.590, 0.495) : vKind < 17.5 ? vec3(0.600, 0.365, 0.292) : vec3(0.500, 0.425, 0.350);
        c *= (0.80 + 0.30 * stain) * mix(1.0, 0.95 + 0.10 * h2(floor((vL.xy + vL.zz * 1.7) * 60.0)), near) * mix(0.80, 1.0, smoothstep(-0.2, 1.6, vL.y));
        c *= 1.0 - 0.22 * uWet * (1.0 - smoothstep(0.5, 5.0, vL.y));
        gloss = 0.015;
      } else {
        // Laid in rows a hand high, each its own shade; from afar their mean.
        bool red = vKind < 19.5;
        float rows = vL.y / (red ? 0.155 : 0.17), nth = floor(rows), side = (abs(n.x) > abs(n.z) ? vL.z : vL.x) / (red ? 0.19 : 0.30) + 0.5 * mod(nth, 2.0);
        float fine = 1.0 - smoothstep(0.25, 0.8, max(fwidth(rows), fwidth(side)));
        c = red ? vec3(0.335, 0.098, 0.048) : vec3(0.118, 0.116, 0.108);
        c *= mix(1.0, 0.72 + 0.56 * h2(vec2(floor(side), nth)), fine) * (0.78 + 0.40 * stain);
        c *= 1.0 - 0.45 * fine * max(1.0 - smoothstep(0.0, 0.22, fract(rows)), (1.0 - smoothstep(0.0, 0.08, 0.5 - abs(fract(side) - 0.5))) * 0.6);
        gloss = red ? 0.03 : 0.07; tight = 24.0;
      }
    } else if (vKind > 5.5) {
      // The houses: plaster in the colours of web/models/wall-kinds.json, copper, zinc, gilding and panes.
      float stain = n2(vec2((vW.x + vW.z) * 1.7, vW.y * 0.35)) * 0.6 + n2(vec2((vW.x - vW.z) * 6.0, vW.y * 1.1)) * 0.4;
      if (vKind < 6.5) c = vec3(0.700, 0.505, 0.215) * (0.84 + 0.22 * stain);
      else if (vKind < 7.5) c = vec3(0.520, 0.435, 0.345) * (0.82 + 0.24 * stain);
      else if (vKind < 8.5) { c = mix(vec3(0.115, 0.205, 0.170), vec3(0.215, 0.330, 0.275), stain); gloss = 0.05; }
      else if (vKind < 9.5) { c = vec3(0.150, 0.158, 0.165) * (0.75 + 0.5 * stain); gloss = 0.10; tight = 24.0; }
      else if (vKind < 10.5) { c = vec3(0.560, 0.360, 0.100); gloss = 0.45; tight = 50.0; metal = 1.0; }
      else if (vKind > 14.5) {
        // Cut blocks of pale granite, four rows to a low wall, dark in the joints.
        vec2 t = normalize(vec2(-n.z, n.x) + 1e-5);
        float along = dot(vW.xz, t), row = vL.y / 0.12, block = along / 0.24 + 0.5 * mod(floor(row), 2.0);
        bool top = n.y > 0.6;
        c = vec3(0.300, 0.290, 0.275) * (0.80 + 0.30 * stain) * (top ? 1.0 : 0.80 + 0.40 * h2(vec2(floor(block), floor(row)))) * mix(1.0, 0.82 + 0.36 * h2(floor((vL.xz + vL.yy) * 170.0)), near);
        if (!top) c *= 1.0 - 0.55 * max(line(row, 0.05), line(block, 0.03));
        gloss = 0.03;
      }
      else if (vKind > 13.5) {
        // The city in bronze: brown where hands and rain keep it bare, green in its streets and yards.
        float old = n2(vL.xz * 9.0) * 0.6 + n2(vL.xz * 41.0) * 0.4;
        c = mix(vec3(0.062, 0.036, 0.025), vec3(0.150, 0.082, 0.050), old * (0.35 + 0.65 * vSky));
        c = mix(c, vec3(0.095, 0.150, 0.125), (1.0 - smoothstep(0.35, 0.85, vSky)) * 0.55 * smoothstep(0.3, 0.7, n2(vL.xz * 23.0 + 7.0)) + 0.25 * smoothstep(0.62, 0.8, old));
        gloss = 0.16 + 0.10 * old; tight = 16.0; metal = 0.6;
      }
      else if (vKind > 12.5) { c = vec3(0.600, 0.560, 0.470) * (0.86 + 0.16 * stain); gloss = 0.10; tight = 30.0; }
      else if (vKind > 11.5) {
        // Red granite, polished: blocks a good metre high, each its own shade, a dark joint, and grains to be seen close to.
        float along = abs(n.x) > 0.7 ? vW.z : vW.x, course = vL.y / 1.24 + 0.15, brick = along / 2.2 + 0.5 * mod(floor(course), 2.0);
        c = vec3(0.190, 0.082, 0.060) * (0.86 + 0.28 * h2(vec2(floor(brick), floor(course)) + 7.0)) * (0.90 + 0.2 * stain) * mix(1.0, 0.70 + 0.60 * h2(floor((vL.xy + vL.zz * 1.3) * 130.0)), near);
        if (abs(n.y) < 0.6) c *= 1.0 - 0.5 * max(line(course, 0.006), line(brick, 0.003));
        gloss = 0.09; tight = 260.0;
        n = normalize(n + 0.012 * (vec3(h2(vec2(floor(brick), floor(course)) + 1.0), h2(vec2(floor(brick), floor(course)) + 2.0), h2(vec2(floor(brick), floor(course)) + 3.0)) - 0.5));
      }
      else { c = vec3(0.020, 0.024, 0.028); gloss = 0.85; tight = 300.0; }
    } else if (vKind < 0.5) {
      // Bronze gone dark in the weather: green where the rain stands, rubbed to a shine where it runs.
      float run = n2(vec2(vW.x * 5.0 + vW.z * 5.0, vW.y * 1.3)), stand = smoothstep(0.15, 0.9, n.y) * smoothstep(0.35, 0.75, n2(vW.xz * 2.3 + vW.y));
      c = mix(vec3(0.046, 0.050, 0.044), vec3(0.086, 0.080, 0.064), run);
      c = mix(c, vec3(0.085, 0.118, 0.098), 0.45 * stand + 0.12 * smoothstep(0.55, 0.85, run));
      gloss = 0.13 + 0.12 * run; tight = 14.0; metal = 0.6;
    } else if (vKind < 1.5) {
      // The pedestal's dark stone in courses, each block its own shade.
      bool side = abs(n.y) < 0.6;
      float along = abs(n.x * ${FRONT[0]} + n.z * ${FRONT[1]}) > 0.7 ? vL.z : vL.x, course = vL.y / 0.66 + 0.12;
      float brick = along / 1.35 + 0.5 * mod(floor(course), 2.0);
      c = vec3(0.052, 0.051, 0.051) * (0.84 + 0.32 * h2(vec2(floor(brick), floor(course)) + 3.0)) * (0.80 + 0.4 * n2(vW.xz * 3.0 + vW.y * 4.0)) * (1.0 + 0.22 * near * (h2(floor((vL.xy + vL.zz) * 160.0)) - 0.5));
      if (side) c *= 1.0 - 0.55 * max(line(course, 0.012), line(brick, 0.006));
      c += vec3(0.020, 0.018, 0.014) * smoothstep(0.55, 0.9, n2(vec2(along * 2.0, vL.y * 0.5) + 5.0));
      gloss = 0.10; tight = 34.0;
    } else if (vKind < 2.5) {
      // Granite: speckled, laid in long blocks up the steps and in wedges round the basin, dark where the wind drops the spray.
      float r = length(vL.xz), a = atan(vL.z, vL.x);
      vec3 q = floor(vL * 150.0);
      c = vec3(0.345, 0.322, 0.297) * (0.80 + 0.36 * n2(vL.xz * 1.7 + 4.0)) * mix(1.0, 0.84 + 0.32 * h2(q.xy + q.zz * 1.7), near);
      if (vL.y < ${(-DEEP + 0.02).toFixed(2)}) c *= 1.0 - 0.5 * max(max(line(a / 0.2617994, 0.004 * 9.0 / max(r, 1.0)), line((r - 3.95) / 40.0 + 0.5 - 0.5, 0.0003)), line((r - 5.35) / 40.0, 0.0003));
      else if (r > 5.0) { float s = max(abs(vL.x), abs(vL.z)) > (abs(vL.x) + abs(vL.z)) * 0.70710678 ? (abs(vL.x) > abs(vL.z) ? vL.z : vL.x) : (vL.x * sign(vL.z) - vL.z * sign(vL.x)) * 0.7071; c *= 1.0 - 0.42 * line(s / 1.45 + 0.25, 0.006); }
      float splash = smoothstep(4.4, 2.9, r + 1.6 * n2(vL.xz * 1.3) - 0.5 * vL.x * 0.3) * step(r, 4.9);
      c *= 1.0 - 0.42 * max(splash, uWet);
      gloss = 0.03 + 0.10 * max(splash, uWet); tight = 60.0;
    } else if (vKind < 3.5) {
      // Shallow green water, its rings running out from the spring.
      float r = vShow > 0.5 ? 40.0 : length(vL.xz), t = uNow;
      vec2 out2 = vL.xz / max(r, 0.05);
      float ring = cos(r * 17.0 - t * 6.5) * exp(-r * 0.75) * 0.13;
      vec2 chop = (vec2(n2(vL.xz * 6.0 + vec2(t * 0.9, -t * 0.7)), n2(vL.zx * 6.0 + vec2(-t * 0.8, t * 0.6))) - 0.5) * 0.10;
      n = normalize(vec3(out2.x * ring + chop.x, 1.0, out2.y * ring + chop.y));
      float bright = pow(n2(vL.xz * 7.0 + vec2(t * 0.5, t * 0.3)) * n2(vL.zx * 9.0 - t * 0.4), 1.5);
      c = mix(vec3(0.135, 0.285, 0.250), vec3(0.260, 0.450, 0.400), bright + 0.5 * smoothstep(1.2, 0.35, r));
      c = mix(c, vec3(0.62, 0.70, 0.70), smoothstep(0.75, 0.3, r + 0.25 * n2(vL.xz * 9.0 - t)));
      if (vShow > 0.5) c *= vec3(0.42, 0.25, 0.20);
      gloss = 1.0; tight = 220.0;
    } else if (vKind < 4.5) {
      c = vec3(0.022, 0.052, 0.042) * (0.8 + 0.4 * n2(vW.xy * 9.0)); gloss = 0.16; tight = 40.0;
    } else {
      c = vec3(0.80, 0.85, 0.86) * (0.72 + 0.4 * n2(vL.xy * 22.0 + vec2(uNow * 5.0, -uNow * 9.0))); gloss = 0.1; tight = 20.0;
      // By night they are lit from below; the long ones before the library in colours that wander.
      glow = uNight * (vShow > 0.5 ? 0.34 * (0.55 + 0.45 * cos(6.2832 * (vShow * 1.5 - uNow * 0.03 + vec3(0.0, 0.33, 0.67)))) : vec3(0.30, 0.28, 0.23));
    }
    // The maps of sun and sky know the ground as closed: in the pit they are asked at its edge, and whether the sun gets down
    // there is told by where its way out crosses the edge.
    bool pit = uPit.z > 0.0 && vL.y < 0.02 && overPit(vW.xz);
    float vis = mapShadow(pit ? vW - vec3(0.0, vL.y - 0.05, 0.0) : vW, pit && n.y < 0.5 ? vec3(0.0, 1.0, 0.0) : n).x;
    if (pit) vis *= overPit(vW.xz + uSun.xz / max(uSun.y, 0.05) * -vL.y) ? 1.0 : 0.0;
    if (uSnow > 0.0 && (vKind < 2.5 || (vKind > 3.5 && vKind < 4.5) || vKind > 5.5)) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.35, 0.8, n.y) * smoothstep(0.2, 0.6, vSky) * (0.55 + 0.4 * n2(vW.xz * 1.9)));
    vec3 lit = c * realLight(n, vis, open);
    vec3 m = reflect(dir, n);
    float graze = pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 5.0);
    vec3 sky = m.y > 0.0 ? skyLin(m) : mix(skyLin(vec3(m.x, 0.0, m.z)), uGrdE * 0.35, min(1.0, -m.y * 4.0));
    float share = vKind > 2.5 && vKind < 3.5 ? 0.04 + 0.80 * graze : gloss * mix(0.25 + 0.75 * graze, 0.55 + 0.45 * graze, metal);
    lit = mix(lit, sky * open, share);
    lit += uSunE * pow(max(dot(m, uSun), 0.0), tight) * vis * (vKind > 2.5 && vKind < 3.5 ? 1.6 : gloss * 0.9);
    o = vec4(aerial(lit + glow, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The one material of blender/trg.py's files, for others who carry them (web/parks.js).
export const cast = ({ THREE, uniforms }) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
// unit: how many of the file's steps a metre has.
export function pieceOf(THREE, m, material, unit = 1000) {
  const n = m.pos.length / 4, g = new THREE.BufferGeometry(), xyz = new Float32Array(3 * n), kind = new Float32Array(n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) xyz[3 * i + k] = m.pos[4 * i + k] / unit; kind[i] = m.pos[4 * i + 3]; }
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setAttribute('aDir', new THREE.BufferAttribute(m.dir, 4, true));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.layers.enable(STILL_LAYER);                         // it casts a shadow (web/real.js)
  return mesh;
}

export async function makeTrg({ THREE, uniforms, surfaceAt, base = 'models/' }) {
  const res = await steady(`${base}trg.bin.gz`);
  if (!res.ok) throw new Error(`trg.bin.gz: ${res.status}`);
  const { ban, well, houses } = parseTrg(await gunzip(await res.arrayBuffer()));
  const material = cast({ THREE, uniforms });
  const group = new THREE.Group();
  group.name = 'trg';
  const make = (m, at, turned = true) => {
    const mesh = pieceOf(THREE, m, material);
    if (turned) mesh.rotation.y = Math.atan2(-FRONT[1], FRONT[0]);
    mesh.position.set(at.x, 0, at.z);
    group.add(mesh);
    return mesh;
  };
  const rider = make(ban, BAN), pool = make(well, WELL), flat = pool.geometry.attributes.position.array.slice();
  const relief = make(houses, SEAM, false);
  rider.name = 'ban'; pool.name = 'mandusevac'; relief.name = 'houses';
  // The square falls towards the east, so the pit's upper edge follows the pavement and its water stays level.
  let laid = NaN;
  function lay() {
    const g0 = surfaceAt(WELL.x, WELL.z), b0 = surfaceAt(BAN.x, BAN.z);
    if (Math.abs(g0 + b0 - laid) < 0.004) return;
    laid = g0 + b0;
    rider.position.y = Math.min(b0, surfaceAt(BAN.x + 3 * FRONT[0], BAN.z + 3 * FRONT[1]), surfaceAt(BAN.x - 3 * FRONT[0], BAN.z - 3 * FRONT[1]));
    pool.position.y = g0;
    const p = pool.geometry.attributes.position, a = p.array, c = FRONT[0], s = FRONT[1];
    for (let i = 0; i < a.length; i += 3) {
      const y = flat[i + 1], up = Math.max(0, Math.min(1, 1 + y / DEEP));
      a[i + 1] = up > 0 ? y + (surfaceAt(WELL.x + c * flat[i] - s * flat[i + 2], WELL.z + s * flat[i] + c * flat[i + 2]) - g0) * up : y;
    }
    p.needsUpdate = true;
  }
  const middle = new THREE.Vector3(34, 22, 2);
  return {
    group, stands: ['way/587745586', 'way/587745585'],   // the ids of web/monuments.js
    // Once a drawn frame. Tells the ground to open and the city's own box under the ban to go.
    step(camera, box = -1) {
      const y = uniforms.uYear.value, on = uniforms.uReal.value === 1 && camera.position.distanceTo(middle) < 2600;
      group.visible = on;
      rider.visible = banStands(y); pool.visible = y >= WELL.from;
      relief.visible = y >= 2000; relief.position.y = SEAM.up * uniforms.uRelief.value;      // photographed as they are now
      uniforms.uPit.value.set(WELL.x, WELL.z, on && pool.visible ? RIM : 0);
      uniforms.uGone.value.x = on ? box : -1;
      if (on) lay();
    },
    get on() { return group.visible; },
  };
}
