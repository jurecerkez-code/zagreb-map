// Zagreb Cathedral in the real look, modelled in Blender (blender/cathedral.py) on the city model's own plan and heights,
// its west front to the photographs on its cards: the church as it stood until the earthquake of March 2020, both spires
// whole. The light mesh (220 KB) comes with the city; the one with every crocket (1 MB) only once someone comes near.
// The city model's own blank block steps aside for it, and stays what a click finds.
import { steady } from './net.js';
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';
import { falling, onItsWay, paceTime } from './fall.js';
import { parseMeshes } from './trg.js';
import { gunzip } from './gz.js';

// The front's middle, between the spires; the foot the city's model gives the building, metres above the sea; the way it
// faces (x, z); the middle of its own plan as the attributes have it, by which app.js finds its number.
export const CATHEDRAL = { x: 169.671, z: -160.041, up: 32.1, front: [-0.96330, -0.26841], centre: [204.4, -152.6], tall: 60, middle: [30, 45, 8], near: 430 };
const UNIT = 0.004, TOWER = 11.05, DEEP = 6.15, DIAL = 64.78, REACH = 1.50;     // as blender/cathedral.py has them

// The hands' angles from twelve, clockwise, for an hour of the day (13.5: half past one).
export const hands = hours => [(hours % 12) / 12 * 2 * Math.PI, (hours % 1) * 2 * Math.PI];

// How a modelled building stands in the growth film: metres still to fall, its height as a share of itself; null before
// its year. film: app.js uFilm, which has the clock while the film in the real look is on.
export function standing({ year, uYear, uRise, playing, film = null }) {
  const reel = film?.x > 0.5, turn = reel ? onItsWay(film.y, paceTime(year), film.z) : (uYear - year + 1) / uRise;
  if (turn <= 0.003) return null;
  if (!(reel || playing) || turn >= 1) return [0, 1];
  const [up, tall] = falling(turn, 0.4);
  return reel ? [up * film.w, tall * Math.min(1, turn / 0.14)] : [up, tall];
}

const VERT = /* glsl */`
  in vec4 aDir;
  in float aKind;
  out vec3 vN, vW, vL, vM;
  out float vSky;
  flat out float vKind;
  void main() {
    vKind = aKind; vSky = aDir.w; vL = position; vM = aDir.xyz;
    vN = mat3(modelMatrix) * aDir.xyz;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform vec2 uHands;
  uniform float uSnow, uWet, uNight, uPillar, uSkyT;
  #ifdef MARK
    // St Mark's (web/marko.js): where the square meets its walls, and the way its lamps shine.
    uniform sampler2D uTiles;
    const float SQUARE = 3.6, LAMPED = 40.0;
    const vec3 FLOOD = vec3(0.80, -0.30, 0.10);
  #else
    const float SQUARE = 0.0, LAMPED = 60.0;
    const vec3 FLOOD = vec3(-0.80, -0.30, 0.10);
  #endif
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW, vL, vM;
  in float vSky;
  flat in float vKind;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float line(float x, float w) { float f = fwidth(x); return (1.0 - smoothstep(w, w + f * 1.5, 0.5 - abs(fract(x) - 0.5))) * (1.0 - smoothstep(0.25, 0.7, f)); }
  float hand(vec2 p, float a, float l, float w) { vec2 d = vec2(sin(a), cos(a)); float t = dot(p, d); return step(-0.18, t) * step(t, l) * (1.0 - smoothstep(w * (1.15 - 0.7 * t / l), w * (1.15 - 0.7 * t / l) + 0.02, abs(p.x * d.y - p.y * d.x))); }
  // What is carved into the column (kinds 9 and 10): how proud the stone stands, 0 to 1.
  float cell(vec2 q) { return 1.0 - smoothstep(0.0, 1.0, length(q)); }
  float diaper(vec2 p) {
    float a = p.x * 12.0 + p.y / 0.34, b = p.x * 12.0 - p.y / 0.34, edge = max(abs(fract(a + 0.5) - 0.5), abs(fract(b + 0.5) - 0.5));
    vec2 q = vec2(fract(a) + fract(b) - 1.0, fract(a) - fract(b)) * vec2(0.093, 0.17);
    float lily = max(cell(q / vec2(0.022, 0.085)), max(cell((vec2(abs(q.x), q.y) - vec2(0.036, 0.012)) / vec2(0.026, 0.040)), cell((q + vec2(0.0, 0.030)) / vec2(0.050, 0.014))));
    float berry = max(cell((vec2(abs(q.x), q.y) - vec2(0.020, -0.062)) / 0.018), cell((q - vec2(0.0, 0.105)) / 0.016));
    return max(smoothstep(0.05, 0.25, max(lily, berry)), smoothstep(0.445, 0.485, edge) * 0.7);
  }
  float panel(vec2 p) {
    float edge = smoothstep(0.172, 0.178, abs(p.x)) + smoothstep(0.405, 0.412, abs(p.y));
    vec2 q = vec2(p.x, mod(p.y + 0.135, 0.27) - 0.135);
    float r = length(q), a = atan(q.y, q.x), ro = 0.5 + 0.5 * cos(r * 165.0 - 0.6 * cos(8.0 * a));
    float scroll = 0.5 + 0.5 * sin(34.0 * abs(q.x) + 9.0 * sin(46.0 * q.y)) * cos(40.0 * q.y);
    return clamp(edge, 0.0, 1.0) + (1.0 - clamp(edge, 0.0, 1.0)) * 0.85 * (r < 0.098 ? smoothstep(0.25, 0.7, ro) : smoothstep(0.35, 0.65, scroll));
  }
  float carving(vec2 p) { return vKind < 9.5 ? diaper(p) : panel(p); }
  void main() {
    vec3 n = normalize(vN), m = normalize(vM), eye = vW - cameraPosition, dir = normalize(eye), c;
    float d = length(eye), near = 1.0 - smoothstep(30.0, 160.0, d), gloss = 0.0, tight = 40.0, metal = 0.0, shine = 0.0;
    float open = mix(0.22 + vSky * vSky * 0.50 + vSky * 0.28, 1.0, 0.25 * uPillar), along = abs(m.x) > abs(m.z) ? vL.z : vL.x;
    if (vKind < 0.5 || (vKind > 6.5 && vKind < 7.5)) {
      // Limestone, honey where the sun has had it and grey where the rain runs: in courses on the walls, whole on the carving.
      float run = n2(vec2(along * 1.9, vL.y * 0.16)), big = n2(vec2(along * 0.21 + 7.0, vL.y * 0.13));
      c = mix(vec3(0.580, 0.512, 0.378), vec3(0.640, 0.588, 0.470), big);
      if (vKind < 0.5) {
        float course = vL.y / 0.46, brick = along / 1.05 + 0.5 * mod(floor(course), 2.0) + 0.23 * h2(vec2(floor(course), 5.0));
        float lot = h2(vec2(floor(brick), floor(course)) + 11.0), flatWall = step(abs(m.y), 0.5);
        c *= mix(1.0, 0.86 + 0.24 * lot, flatWall * (0.35 + 0.65 * (1.0 - smoothstep(160.0, 700.0, d))));
        c = mix(c, c * vec3(1.05, 0.98, 0.86), flatWall * step(0.72, fract(lot * 7.3)));
        c *= 1.0 - 0.26 * flatWall * near * max(line(course, 0.022), line(brick, 0.012));
      } else c = mix(c, vec3(0.655, 0.615, 0.525), 0.5);
      c *= 1.0 - 0.20 * smoothstep(0.45, 0.95, run) * (1.0 - 0.6 * near);
      c = mix(c, vec3(0.200, 0.190, 0.165), 0.50 * smoothstep(0.62, 0.20, vSky) + 0.16 * smoothstep(0.3, 0.9, m.y) * n2(vL.xz * 1.3));
      c *= 0.93 + 0.14 * n2(vL.xy * 9.0 + vL.zz * 7.0) * near;
      c *= 1.0 - 0.32 * smoothstep(1.5, -3.5, vL.y - SQUARE + 2.2 * n2(vec2(along * 0.6, 2.0))) * step(vKind, 6.5);       // splashed from the square
      #ifdef MARK
      // The portal is of a browner stone than the walls, darkest where no rain has washed it.
      c *= mix(vec3(1.0), mix(vec3(0.80, 0.60, 0.36), vec3(0.54, 0.37, 0.20), smoothstep(2.95, 1.45, vL.x) * (0.55 + 0.45 * n2(vL.zy * 2.1))),
        step(1.0, vL.x) * step(vL.x, 3.12) * step(abs(vL.z), 2.52) * step(vL.y, 10.9) * step(2.3, vL.y));
      #endif
      c *= 1.0 - 0.25 * uWet * (0.5 + 0.5 * run);
    } else if (vKind < 1.5) {
      // Copper long gone green (the City's orthophoto shows it), in sheets with standing seams, streaked by the rain.
      float up = vL.y / max(length(m.xz), 0.2), sheet = along / 0.62, lot = h2(vec2(floor(sheet), floor(up / 1.9 + 0.5 * mod(floor(sheet), 2.0))));
      c = mix(vec3(0.200, 0.262, 0.212), vec3(0.290, 0.345, 0.280), n2(vec2(along * 1.4, up * 0.16)));
      c = mix(c, vec3(0.150, 0.150, 0.118), 0.55 * smoothstep(0.55, 0.95, n2(vL.xz * 0.23 + 5.0))) * mix(1.0, 0.90 + 0.20 * lot, near);
      c *= 1.0 - 0.40 * near * max(line(sheet, 0.05), 0.5 * line(up / 1.9 + 0.5 * mod(floor(sheet), 2.0), 0.012));
      c *= 1.0 - 0.25 * uWet; gloss = 0.08 + 0.25 * uWet; tight = 26.0;
    } else if (vKind < 2.5) {
      // Leaded glass from outside: near black, each pane set a little askew, so it takes the sky in scales.
      vec2 q = vec2(along, vL.y) / vec2(0.24, 0.31);
      float skew = h2(floor(q) + 3.0) - 0.5;
      n = normalize(n + near * 0.10 * vec3(skew, h2(floor(q) + 9.0) - 0.5, skew));
      c = mix(vec3(0.018, 0.022, 0.030), vec3(0.055, 0.045, 0.040), h2(floor(q * 0.25)) * 0.6);
      float lead = max(line(q.x, 0.06), line(q.y, 0.05)) * near;
      c = mix(c, vec3(0.030), lead);
      gloss = 0.55 * (1.0 - 0.8 * lead); tight = 90.0;
      shine = uNight * 0.05;
    } else if (vKind < 3.5) {
      float s = fract(vL.y / 0.42), f = fwidth(vL.y / 0.42);
      c = mix(mix(vec3(0.030, 0.028, 0.025), vec3(0.150, 0.138, 0.118), smoothstep(0.35, 0.75, s)), vec3(0.075, 0.070, 0.062), smoothstep(0.25, 0.7, f));
    } else if (vKind < 4.5) {
      c = vec3(0.560, 0.320, 0.045); metal = 1.0;                                       // gilding, lit below
    } else if (vKind < 5.5) {
      #ifdef MARK
      // The dial: black figures on white in a red frame, and the time.
      float side = abs(m.x) > abs(m.z) ? (vL.z + 16.4) * -sign(m.x) : (vL.x + 21.1) * sign(m.z);
      vec2 p = vec2(side, vL.y - 32.15) / 0.90;
      float r = length(p), a = atan(p.x, p.y) / 6.2831853 * 12.0, f = fwidth(r) + 0.004;
      float ink = smoothstep(0.58 - f, 0.58, r) * (1.0 - smoothstep(0.80, 0.80 + f, r)) * (1.0 - smoothstep(0.15 - f, 0.15 + 2.0 * f, abs(fract(a + 0.5) - 0.5)));
      ink = max(ink, 1.0 - smoothstep(0.02, 0.02 + f, abs(r - 0.88)));
      ink = max(ink, max(hand(p, uHands.x, 0.50, 0.070), hand(p, uHands.y, 0.78, 0.050)));
      vec2 q = abs(p);
      float frame = smoothstep(0.90, 0.90 + f, r), star = 1.0 - smoothstep(0.10, 0.10 + f, abs(q.x - 0.80) + abs(q.y - 0.80));
      c = mix(mix(vec3(0.640, 0.630, 0.600), vec3(0.020), ink), mix(vec3(0.360, 0.055, 0.035), vec3(0.600), max(star, step(0.95, max(q.x, q.y)))), frame);
      gloss = 0.08; tight = 50.0;
      #else
      // The dial: gilt figures on black, and the time.
      float side = abs(m.x) > abs(m.z) ? (vL.z - sign(vL.z) * ${TOWER.toFixed(2)}) * -sign(m.x) : (vL.x + ${DEEP.toFixed(2)}) * sign(m.z);
      vec2 p = vec2(side, vL.y - ${DIAL.toFixed(2)}) / ${REACH.toFixed(2)};
      float r = length(p), a = atan(p.x, p.y) / 6.2831853 * 12.0, f = fwidth(r) + 0.004;
      float gold = smoothstep(0.62 - f, 0.62, r) * (1.0 - smoothstep(0.88, 0.88 + f, r)) * (1.0 - smoothstep(0.17 - f, 0.17 + 2.0 * f, abs(fract(a + 0.5) - 0.5)));
      gold = max(gold, 1.0 - smoothstep(0.02, 0.02 + f, abs(r - 0.94)));
      gold = max(gold, (1.0 - smoothstep(0.015, 0.015 + f, abs(r - 0.52))) * 0.8);
      gold = max(gold, (1.0 - smoothstep(0.025, 0.025 + f, abs(r - 0.20 - 0.13 * cos(6.0 * a * 0.5235988)))) * 0.7);
      gold = max(gold, max(hand(p, uHands.x, 0.52, 0.055), hand(p, uHands.y, 0.80, 0.040)));
      c = mix(vec3(0.022, 0.020, 0.019), vec3(0.620, 0.430, 0.140), gold);
      gloss = 0.10 + 0.35 * gold; metal = gold; tight = 50.0;
      #endif
    } else if (vKind > 7.5 && vKind < 10.5) {
      // The column's marble, white where the rain washes it and grey under every ledge; its carving stands out by its own shade.
      float run = n2(vec2(atan(vL.z, vL.x) * 5.0, vL.y * 0.35)), proud = 1.0;
      c = mix(vec3(0.600, 0.585, 0.540), vec3(0.690, 0.680, 0.645), n2(vL.xy * 1.7 + vL.z));
      if (vKind > 8.5) {
        // The relief is measured a few millimetres to the side and above, so its light is smooth; far away only its mean shade stays.
        vec3 side = normalize(vec3(-m.z, 0.0, m.x));
        float turn = vKind < 9.5 ? 0.4421 : 1.0;                                       // metres round the shaft, in turns
        vec2 at = vKind < 9.5 ? vec2(atan(vL.z, vL.x) / 6.2831853, vL.y - 6.42) : vec2(dot(vL.xz, side.xz), vL.y - 4.95);
        float foot = max(length(dFdx(vL)), length(dFdy(vL))), e = max(0.004, foot * 0.7), fine_ = 1.0 - smoothstep(0.008, 0.035, foot);
        float right = carving(at + vec2(e * turn, 0.0)), up = carving(at + vec2(0.0, e)), left = carving(at - vec2(e * turn, 0.0)), down = carving(at - vec2(0.0, e));
        proud = (right + up + left + down) * 0.25;
        n = normalize(n - fine_ * 0.0045 / e * ((right - left) * side + vec3(0.0, up - down, 0.0)));
        c *= mix(0.86, mix(0.66, 1.05, smoothstep(0.0, 1.0, proud)), fine_);
      }
      c *= 1.0 - 0.22 * smoothstep(0.5, 0.95, run) * smoothstep(0.95, 0.55, vSky);
      c = mix(c, vec3(0.200, 0.195, 0.172), 0.50 * smoothstep(0.48, 0.12, vSky));
      c = mix(c, c * vec3(1.0, 0.93, 0.78), 0.55 * smoothstep(1.4, 0.4, vL.y));            // the lime of the water
      c *= 1.0 - 0.22 * uWet;
      gloss = 0.05 + 0.20 * uWet; tight = 30.0;
    } else if (vKind > 10.5 && vKind < 11.5) {
      #ifdef MARK
      // Copper gone nearly black, green only where the rain runs off it.
      c = mix(vec3(0.026, 0.034, 0.027), vec3(0.085, 0.125, 0.092), smoothstep(0.45, 0.9, 0.6 * n2(vec2(atan(vL.z + 16.4, vL.x + 21.1) * 9.0, vL.y * 0.5)) + 0.4 * n2(vL.xy * 3.0 + vL.z)));
      c *= 1.0 - 0.35 * near * line(atan(vL.z + 16.4, vL.x + 21.1) * 5.093, 0.04);        // the seams of its sheets
      #else
      c = mix(vec3(0.030, 0.060, 0.052), vec3(0.130, 0.225, 0.190), smoothstep(0.25, 0.8, n2(vL.xy * 17.0 + vL.z * 13.0))) * (0.6 + 0.6 * vSky);
      #endif
      gloss = 0.18; tight = 24.0;
    } else if (vKind > 11.5 && vKind < 12.5) {
      // The basin: shallow, green, stirred where the jets fall in.
      vec2 q = vL.xz * 5.0 + vec2(uSkyT * 0.7, -uSkyT * 0.5);
      vec2 w = vec2(n2(q) - 0.5, n2(q + 19.0) - 0.5) + 0.7 * vec2(n2(q * 2.7 - uSkyT) - 0.5, n2(q * 2.7 + 7.0 + uSkyT) - 0.5);
      n = normalize(vec3(w.x * 0.16, 1.0, w.y * 0.16));
      c = mix(vec3(0.060, 0.100, 0.085), vec3(0.130, 0.170, 0.140), n2(vL.xz * 1.3));
      gloss = 0.75; tight = 220.0;
    } else if (vKind > 12.5 && vKind < 13.5) {
      // Setts round the steps, laid in rings, and their kerb.
      float a = atan(vL.z, vL.x), oct = cos(mod(a + 0.3926991, 0.7853982) - 0.3926991) * length(vL.xz), kerb = step(8.01, oct);
      vec2 q = mix(vec2(a / 6.2831853 * 376.0, oct / 0.115), vec2(a / 6.2831853 * 168.0, 0.5), kerb);
      q.x += 0.5 * mod(floor(q.y), 2.0);
      float lot = h2(floor(q));
      vec2 e = 0.5 - abs(fract(q) - 0.5);
      float joint = 1.0 - smoothstep(0.04, 0.16, min(e.x, e.y));
      c = mix(vec3(0.115, 0.118, 0.122), vec3(0.215, 0.210, 0.200), lot) * (0.9 + 0.2 * n2(vL.xz * 23.0));
      c = mix(c, vec3(0.055, 0.052, 0.047), joint * near);
      n = normalize(n + near * 0.22 * vec3(lot - 0.5, 0.0, h2(floor(q) + 5.0) - 0.5));
      c *= 1.0 - 0.35 * uWet; gloss = 0.04 + 0.35 * uWet; tight = 30.0;
    #ifdef MARK
    } else if (vKind > 13.5 && vKind < 14.5) {
      // White plaster: brushed, a little warm, greyer under every ledge and where the rain runs.
      float run = n2(vec2(along * 1.7, vL.y * 0.14)), big = n2(vec2(along * 0.33 + 3.0, vL.y * 0.27));
      c = mix(vec3(0.720, 0.700, 0.645), vec3(0.775, 0.765, 0.730), big);
      c *= 0.97 + 0.06 * n2(vec2(along, vL.y) * 7.0) * near;
      c *= 1.0 - 0.10 * smoothstep(0.55, 0.95, run);
      c = mix(c, vec3(0.330, 0.310, 0.270), 0.42 * smoothstep(0.55, 0.15, vSky));
      n = normalize(n + 0.035 * near * vec3(n2(vL.xy * 11.0 + vL.z * 9.0) - 0.5, n2(vL.yz * 13.0 + vL.x) - 0.5, n2(vL.zx * 12.0) - 0.5));
      c *= 1.0 - 0.18 * uWet;
    } else if (vKind > 14.5) {
      // Glazed tiles: the painted slope (15), the plain ones by the height of their eaves, a ridge's own gold row (19).
      float slope = max(length(m.xz), 0.2), foot = vKind < 16.5 ? 16.1 : vKind < 17.5 ? 11.3 : 10.3;
      vec2 across = normalize(vec2(m.z, -m.x) + 1e-5);
      float way = dot(vL.xz, across), up = (vL.y - foot) / slope;
      if (vKind < 15.5) { way = -vL.z + 12.6; up = (vL.y - 12.4) / slope; }
      vec2 at = vKind < 15.5 ? vec2(way / 24.7, 0.5 + 0.5 * clamp(up / 15.7, 0.002, 0.998)) : vec2(way / 24.7, 0.5 * clamp(up / 15.7, 0.002, 0.998));
      vec2 dx = vec2(dFdx(way) / 24.7, dFdx(up) / 31.4), dy = vec2(dFdy(way) / 24.7, dFdy(up) / 31.4);
      c = vKind < 18.5 ? textureGrad(uTiles, at, dx, dy).rgb : vec3(0.560, 0.330, 0.060) * (0.7 + 0.5 * step(0.5, fract((vL.x + vL.z) / 0.35)));
      // Each tile a scale of its own: a shadow under its edge, a tilt of its own to the sky.
      vec2 q = vec2(way / 0.145, up / 0.157); q.x += 0.5 * mod(floor(q.y), 2.0);
      vec2 e = fract(q) - 0.5;
      float fine_ = 1.0 - smoothstep(0.25, 0.8, max(fwidth(q.x), fwidth(q.y))), lot = h2(floor(q));
      c *= 1.0 - fine_ * 0.45 * smoothstep(0.10, 0.30, 0.38 * (4.0 * e.x * e.x) - e.y - 0.32 + 0.20) * step(e.y, 0.0);
      c *= mix(1.0, 0.86 + 0.28 * lot, fine_);
      n = normalize(n + fine_ * 0.10 * vec3(lot - 0.5, h2(floor(q) + 7.0) - 0.5, h2(floor(q) + 13.0) - 0.5));
      c = mix(c, c * 0.72, 0.5 * smoothstep(0.55, 0.15, vSky));
      gloss = 0.16 + 0.20 * uWet; tight = 60.0;
    #endif
    } else if (vKind > 13.5) {
      c = vec3(0.70, 0.76, 0.80) * (0.75 + 0.5 * n2(vec2(length(vL.xz) * 22.0 - uSkyT * 9.0, vL.y * 9.0)));
      gloss = 0.35; tight = 60.0;
    } else {
      vec2 q = vec2(along / 0.62, vL.y / 0.86);
      c = vec3(0.060, 0.040, 0.026) * (0.75 + 0.5 * n2(vec2(along * 14.0, vL.y * 1.2)));
      c *= 1.0 - 0.45 * near * max(line(q.x, 0.07), line(q.y, 0.05));
      gloss = 0.10; tight = 30.0;
    }
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.30, 0.75, n.y) * smoothstep(0.2, 0.6, vSky) * (0.55 + 0.4 * n2(vL.xz * 1.9)));
    float vis = mapShadow(vW, n).x;
    vec3 lit = c * realLight(n, vis, open);
    // After dark the front and the spires stand in floodlight from the square: warm, from below, spent towards the top.
    vec3 lamp = vec3(1.0, 0.74, 0.44) * uNight * (0.10 + 0.30 * max(0.0, dot(SQUARE > 1.0 ? m : n, normalize(FLOOD)))) * (0.45 + 0.55 * open)
      * (0.35 + 0.65 * smoothstep(0.0, 45.0, vL.y + SQUARE * 5.0)) * (1.0 - 0.45 * smoothstep(LAMPED, 105.0, vL.y)) * (vL.x > -16.0 || SQUARE > 1.0 ? 1.0 : 0.35);
    if (uPillar > 0.5) lamp = vec3(1.0, 0.80, 0.54) * uNight * (0.16 + 0.34 * clamp(0.55 - 0.75 * n.y, 0.0, 1.0)) * (0.4 + 0.6 * open) * (1.0 - 0.35 * smoothstep(6.0, 15.0, vL.y));
    lit += c * lamp * 0.95;
    lit += c * shine;
    if (metal > 0.9) {
      // Gold leaf has no colour of its own but what it mirrors: the sky above, the bright square below, and itself in the folds.
      vec3 F = vec3(1.0, 0.70, 0.20), sum = vec3(0.0), leafN = normalize(n + 0.10 * near * (vec3(n2(vL.xy * 31.0 + vL.z * 17.0), n2(vL.yz * 29.0 + 5.0), n2(vL.zx * 33.0 + 9.0)) - 0.5));
      for (int i = 0; i < 3; i++) {
        vec3 q = reflect(dir, normalize(leafN + 0.16 * (i == 0 ? vec3(0.0) : i == 1 ? vec3(0.7, 0.5, -0.5) : vec3(-0.6, -0.5, 0.6))));
        vec3 land = (uGrdE * 0.9 + uSunE * 0.10) * 0.30, over = skyLin(vec3(q.x, max(q.y, 0.02), q.z));
        sum += mix(land, over, smoothstep(-0.12, 0.12, q.y)) / 3.0;
      }
      float free = smoothstep(0.12, 0.80, vSky);
      vec3 h = normalize(uSun - dir);
      float hot = pow(max(dot(leafN, h), 0.0), 38.0) * 1.5 + pow(max(dot(leafN, h), 0.0), 9.0) * 0.26 + max(dot(leafN, uSun), 0.0) * 0.10;
      vec3 fold = F * F * 0.30 * (uGrdE + uSunE * 0.12);
      lit = F * mix(fold, sum, free) * (0.45 + 0.55 * free) + F * uSunE * hot * vis * (0.35 + 0.65 * free) + F * lamp * 0.9;
    } else {
      vec3 r = reflect(dir, n);
      float graze = pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 5.0);
      vec3 sky = r.y > 0.0 ? skyLin(r) : mix(skyLin(vec3(r.x, 0.0, r.z)), uGrdE * 0.35, min(1.0, -r.y * 4.0));
      sky *= mix(vec3(1.0), vec3(1.25, 0.80, 0.22), metal * (1.0 - graze));                 // gilding colours what it mirrors
      lit = mix(lit, sky * open, gloss * mix(0.22 + 0.78 * graze, 0.55 + 0.45 * graze, metal));
      lit += uSunE * pow(max(dot(r, uSun), 0.0), tight) * vis * gloss * mix(vec3(0.8), vec3(1.90, 1.25, 0.38), metal);
    }
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The file's pieces as one geometry.
export function joined(pieces, unit = UNIT) {
  const nv = pieces.reduce((n, p) => n + p.pos.length / 4, 0), ni = pieces.reduce((n, p) => n + p.idx.length, 0);
  const xyz = new Float32Array(3 * nv), kind = new Uint8Array(nv), dir = new Int8Array(4 * nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const p of pieces) {
    const n = p.pos.length / 4;
    for (let k = 0; k < n; k++) { for (let a = 0; a < 3; a++) xyz[3 * (v + k) + a] = p.pos[4 * k + a] * unit; kind[v + k] = p.pos[4 * k + 3]; }
    dir.set(p.dir, 4 * v);
    for (let k = 0; k < p.idx.length; k++) idx[i + k] = p.idx[k] + v;
    v += n; i += p.idx.length;
  }
  return { xyz, kind, dir, idx };
}

// The stone, glass and gilding, for the cathedral and for the column before it (web/maria.js: pillar).
export function stoneMaterial(THREE, uniforms, pillar = false) {
  const own = { ...uniforms, uHands: { value: new THREE.Vector2() }, uPillar: { value: pillar ? 1 : 0 } };
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: own, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
}
export async function loadStone(THREE, material, url, unit = UNIT) {
  const res = await steady(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const { xyz, kind, dir, idx } = joined(parseMeshes(await gunzip(await res.arrayBuffer())), unit), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return new THREE.Mesh(g, material);
}

// A church that stands in place of the city model's blank block: its light mesh, and the full one for whoever comes near.
// at: where it stands (as CATHEDRAL); slot: which of uGone's places tells the walls that its block is to go.
export async function makeChurch({ THREE, uniforms, material, year, at, name, slot, invalidate = () => {}, base = 'models/' }) {
  const own = material.uniforms;
  const load = async file => {
    const mesh = await loadStone(THREE, material, `${base}${file}.bin.gz`);
    mesh.name = file;
    group.add(mesh);
    return mesh;
  };
  const group = new THREE.Group(), middle = new THREE.Vector3(at.x + at.middle[0], at.middle[1], at.z + at.middle[2]);
  group.name = name;
  group.position.set(at.x, 0, at.z);
  group.rotation.y = Math.atan2(-at.front[1], at.front[0]);
  const far = await load(name);
  far.layers.enable(STILL_LAYER);                          // the light one casts the shadows of both (web/real.js)
  let close = null, asked = false;
  return {
    group,
    // Once a drawn frame. gid: the city model's own block, which goes while this one stands; hours: the time of day there.
    step(camera, gid, hours, fine = true) {
      const u = uniforms, s = u.uReal.value === 1 && gid >= 0 ? standing({ year: year(), uYear: u.uYear.value, uRise: u.uRise.value, playing: u.uPlaying.value > 0.5, film: u.uFilm.value }) : null;
      group.visible = !!s;
      u.uGone.value[slot] = u.uReal.value === 1 ? gid : -1;
      if (!s) return;
      group.position.y = at.up * u.uRelief.value + s[0];
      group.scale.y = s[1];
      own.uHands.value.fromArray(hands(hours));
      const by = fine && camera.position.distanceTo(middle) < at.near;
      if (by && !asked) { asked = true; load(`${name}-near`).then(m => { close = m; invalidate(); }).catch(() => {}); }
      if (close) close.visible = by;
      if (by && close) far.layers.disable(0); else far.layers.enable(0);
    },
    get on() { return group.visible; },
    get near() { return !!close?.visible; },
  };
}

export const makeCathedral = o => makeChurch({ ...o, material: stoneMaterial(o.THREE, o.uniforms), at: CATHEDRAL, name: 'cathedral', slot: 'y' });
