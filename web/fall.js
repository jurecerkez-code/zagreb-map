// How a building comes to its place in the growth film. One whose year the records know falls out of the sky in that year,
// lands hard and settles. Nearly all the others have no year, and thousands of them in the air at once were a cloud of
// rubble over the city: they grow out of the ground, quietly, when web/growth.js lets them. So does each piece of the city
// that arrives while the map loads. app.js's vertex shader, web/dust.js and the modelled churches share it. Without that
// file, and in the colour look's own film, those without a year come at the very end, in one wave from the middle.
export const LANDS = 0.70;         // the share of its time a building is in the air; the rest it settles
export const FALL_S = 1.15;        // one building, seconds
export const RISE_S = 1.5;         // one building growing out of the ground, seconds
export const WAVE_S = 4.6;         // the last wave, seconds
const SPEED = 900, LAST = 2.5, LOOSE = 0.5;   // the wave: metres a second, the furthest wait and how far one strays from it
const g = n => n.toFixed(4);

// The film's clock: its share, and the year it shows. pipeline/s36_growth.py has the same list. From 1850 to 1991 it runs
// for three fifths of the film; in its last twentieth the year stands, and today's own land comes back.
export const PACE = [[0, 1200], [0.09, 1600], [0.15, 1750], [0.25, 1850], [0.44, 1914], [0.57, 1945], [0.84, 1991], [0.95, 2026], [1, 2026]];
export function paceYear(t, end = 2026) {
  t = Math.min(1, Math.max(0, t));
  const i = Math.max(1, PACE.findIndex(p => t <= p[0])), [a, from] = PACE[i - 1], [b, to] = PACE[i];
  return Math.min(end, from + (t - a) / (b - a) * (to - from));
}
// The share at which it comes to a year; within the last year it runs on at the same pace.
export function paceTime(year) {
  let i = 1;
  while (i < PACE.length - 2 && year > PACE[i][1]) i++;
  const [a, from] = PACE[i - 1], [b, to] = PACE[i];
  return Math.min(1, Math.max(0, a + (year - from) / (to - from) * (b - a)));
}
// How far a building is on its way (0 let go, 1 at rest) at the film's share t, when it touches the ground at `lands`:
// just as the clock comes to its year. falls: how many falls the film is long.
export const onItsWay = (t, lands, falls) => LANDS + (t - lands) * falls;

export const FALL_GLSL = /* glsl */`
  uniform vec3 uLast;             // the last wave: where it starts (x, z), and 1 while it runs
  float seedOf(float gid) { return fract(sin(gid * 12.9898) * 43758.5453); }
  // s: 0 let go, 1 at rest. x: metres above its place; y: its height as a share of itself, short for a moment as it lands.
  vec2 falling(float s, float seed) {
    float u = s / ${g(LANDS)};
    if (u < 1.0) return vec2((250.0 + 190.0 * seed) * (1.0 - u * (0.3 + 0.7 * u)), 1.0);
    float b = clamp((s - ${g(LANDS)}) / ${g(1 - LANDS)}, 0.0, 1.0);
    return vec2(0.0, 1.0 - 0.13 * sin(b * 9.4248) * (1.0 - b) * (1.0 - b));
  }
  // Out of the ground, s: 0 to 1. Its height as a share of itself: quick at first, and to rest without a bounce.
  float risen(float s) { float q = 1.0 - clamp(s, 0.0, 1.0); return 1.0 - q * q * q; }
  // How far a building at p is on its way in the last wave (shown: uShowUnknown, 0 to 1 while it runs).
  float waved(vec2 p, float seed, float shown) {
    return (shown * ${g(WAVE_S)} - min(length(p - uLast.xy) / ${g(SPEED)}, ${g(LAST)}) - seed * ${g(LOOSE)}) / ${g(RISE_S)};
  }
`;

// The same in numbers, for the tests and for whoever waits for a landing.
export function falling(s, seed) {
  const u = s / LANDS;
  if (u < 1) return [(250 + 190 * seed) * (1 - u * (0.3 + 0.7 * u)), 1];
  const b = Math.min(1, (s - LANDS) / (1 - LANDS));
  return [0, 1 - 0.13 * Math.sin(b * 9.4248) * (1 - b) ** 2];
}
export const risen = s => 1 - (1 - Math.min(1, Math.max(0, s))) ** 3;
export const waved = (away, seed, shown) => (shown * WAVE_S - Math.min(away / SPEED, LAST) - seed * LOOSE) / RISE_S;

// The land the town had not reached yet (web/growth.js has when it did): the strips of the plain and the orchards of the
// hills, laid with photographs of those that are still there. Main roads run on from town to town. A drawing, not a survey.
export const LAND = { side: 512, cell: 64, repeats: 2304 };   // the map of it: cells a side, metres a cell; metres after which the picture repeats
export const MEADOW_GLSL = /* glsl */`
  uniform sampler2D uTownMap;     // the film's clock at which the ground turns to town (r), main roads run there (g), and it looks as today (b)
  uniform highp sampler2DArray uFields;   // the plain, the hills
  uniform vec4 uTown;             // 1 while the film holds the land, its clock in the map's steps, the year it shows, how far today's own land is back
  float meadowNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 4375.85);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  vec3 townFrom(vec2 p) { return textureLod(uTownMap, p / ${g(LAND.side * LAND.cell)} + 0.5, 0.0).rgb * 255.0; }
  // The ground at p on the film's clock: open land (1) or town (0); how far it is today's own, which it is once nearly all
  // of today's houses stand and its streets are paved; and how thickly it is built by then, from the first houses to that.
  vec3 thenAt(vec2 p) {
    if (uTown.x < 0.5) return vec3(0.0, 1.0, 1.0);
    vec3 from = townFrom(p + (vec2(meadowNoise(p / 90.0), meadowNoise(p.yx / 90.0 + 9.0)) - 0.5) * 80.0 + (vec2(meadowNoise(p / 21.0), meadowNoise(p.yx / 21.0 + 3.0)) - 0.5) * 26.0);
    float open_ = smoothstep(0.0, 9.0, from.r - uTown.y) * (1.0 - uTown.w);
    return vec3(open_, max(uTown.w, (1.0 - open_) * smoothstep(-8.0, 8.0, uTown.y - from.b) * smoothstep(1868.0, 1915.0, uTown.z)),
      clamp((uTown.y - from.r) / max(from.b - from.r, 6.0), 0.0, 1.0));
  }
  float meadowAt(vec2 p) { return thenAt(p).x; }
  // How far a main road is worn into the land here by then: it begins as a track in the grass.
  float mainAt(vec2 p) { return uTown.x < 0.5 || uTown.w > 0.5 ? 1.0 : smoothstep(0.0, 18.0, uTown.y - townFrom(p).g + 12.0 * (meadowNoise(p / 9.0) - 0.5)); }
  // The ground of the town itself, before it was asphalt: trodden earth and river cobbles.
  vec3 trodden(vec3 c) { return c * mix(vec3(1.0), vec3(0.64, 0.555, 0.45), uTown.x * (1.0 - smoothstep(1870.0, 1955.0, uTown.z))); }
  // Between the first houses there are gardens, then yards: earth in ever larger patches.
  vec3 yardAt(vec2 p, vec3 land, float built) {
    float n = 0.55 * meadowNoise(p / 34.0) + 0.3 * meadowNoise(p / 11.0 + 4.0) + 0.15 * meadowNoise(p / 3.7);
    return mix(land, vec3(0.262, 0.214, 0.153) * (0.78 + 0.44 * n), smoothstep(0.62, 0.38, n - 0.52 * built + 0.28));
  }
  // The land itself. Two layings of the picture, turned against each other, take turns: so its repeat never shows.
  vec3 landAt(vec2 p, float high, vec2 gx, vec2 gy) {
    const mat2 T = mat2(0.342, 0.940, -0.940, 0.342);
    const float R = ${g(1 / LAND.repeats)};
    float k = smoothstep(0.49, 0.51, 0.75 * meadowNoise(p / 760.0) + 0.25 * meadowNoise(p / 130.0 + 5.0));
    float hill = step(26.0, high + 26.0 * (meadowNoise(p / 420.0 + 2.0) - 0.5));
    vec3 a = k < 1.0 ? textureGrad(uFields, vec3(p * R, hill), gx * R, gy * R).rgb : vec3(0.0);
    vec3 b = k > 0.0 ? textureGrad(uFields, vec3(T * p * R + 0.37, hill), T * gx * R, T * gy * R).rgb : vec3(0.0);
    vec3 c = mix(a, b, k);
    // The picture has a pixel to a metre and a half: nearer than that its grass is drawn, or it would blur. And its woods
    // are flat: near by, where the trees themselves stand up, they are pasture.
    float close = smoothstep(2.6, 0.7, 0.6 * max(length(gx), length(gy)) + 0.4 * min(length(gx), length(gy))), near = 1.0 - smoothstep(700.0, 1700.0, distance(p, cameraPosition.xz));
    if (close + near > 0.0) {
      float tuft = mix(0.5, 0.40 * meadowNoise(p / 6.1) + 0.36 * meadowNoise(p / 1.9 + 3.0) + 0.24 * meadowNoise(p / 0.63 + 7.0), close);
      float flat_ = smoothstep(0.062, 0.022, dot(c, vec3(0.2126, 0.7152, 0.0722)));
      c = mix(c, mix(vec3(0.036, 0.056, 0.021), vec3(0.078, 0.102, 0.038), smoothstep(0.2, 0.8, 0.5 * tuft + 0.5 * meadowNoise(p / 27.0 + 1.0))), 0.88 * flat_ * max(near, close));
      c *= 1.0 + 0.7 * close * (tuft - 0.5);
    }
    return c;
  }
`;
