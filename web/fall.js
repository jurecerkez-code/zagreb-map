// How a building comes to its place: it falls out of the sky, lands hard and settles. In the growth film each one falls
// in its year. The buildings whose year nobody knows do not: they are three in four, and forty thousand of them in the air
// at once were a cloud of rubble over the finished city. At the film's end they grow out of the ground, in one quiet wave
// from the middle of the view; so does each piece of the city that arrives while the map loads. app.js's vertex shader and
// web/dust.js share it.
export const LANDS = 0.70;         // the share of its time a building is in the air; the rest it settles
export const FALL_S = 1.15;        // one building, seconds
export const RISE_S = 1.5;         // one building growing out of the ground, seconds
export const WAVE_S = 4.6;         // the last wave, seconds
const SPEED = 900, LAST = 2.5, LOOSE = 0.5;   // the wave: metres a second, the furthest wait and how far one strays from it
const g = n => n.toFixed(4);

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

// The land the city had not reached yet: in the film the ground is meadow until the first dated building near it lands,
// and today's streets across it are the dirt of a country road; the last wave paves the rest. A drawing, not a survey.
export const TOWN = { n: 320, cell: 24, near: 44 };          // the map of it: cells a side, metres a cell, how far a building paves
// The first year each cell of the map has a building near, as a byte: 0 is `from`, 250 is `to`, 255 never. rows: [x, z, year].
export function townMap(rows, from, to) {
  const { n, cell, near } = TOWN, out = new Uint8Array(n * n).fill(255), r = Math.ceil(near / cell);
  for (const [x, z, year] of rows) {
    const i = x / cell + n / 2 - 0.5, j = z / cell + n / 2 - 0.5, v = Math.round((year - from) / (to - from) * 250);
    for (let b = Math.max(0, Math.round(j) - r); b <= Math.min(n - 1, Math.round(j) + r); b++) for (let a = Math.max(0, Math.round(i) - r); a <= Math.min(n - 1, Math.round(i) + r); a++) {
      if (Math.hypot(a - i, b - j) * cell <= near && v < out[b * n + a]) out[b * n + a] = v;
    }
  }
  return out;
}
export const MEADOW_GLSL = /* glsl */`
  uniform sampler2D uTownMap;
  uniform vec4 uTown;             // 1 while the film holds the meadows, the map's year at 0 and at 250, the film's year
  uniform float uShowUnknown;
  ${FALL_GLSL}
  float meadowNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 4375.85);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  // 1 on open land, 0 in the town.
  float meadowAt(vec2 p) {
    if (uTown.x < 0.5) return 0.0;
    vec2 q = p + (vec2(meadowNoise(p / 26.0), meadowNoise(p.yx / 26.0 + 9.0)) - 0.5) * 46.0 + (vec2(meadowNoise(p / 7.0), meadowNoise(p.yx / 7.0 + 3.0)) - 0.5) * 9.0;
    float built = texture(uTownMap, q / ${g(TOWN.n * TOWN.cell)} + 0.5).r * 255.0;
    float open_ = smoothstep(0.0, 7.0, built - (uTown.w - uTown.y) / (uTown.z - uTown.y) * 250.0);
    if (uLast.z > 0.5) open_ *= 1.0 - smoothstep(-0.2, 0.7, waved(p, 0.5, uShowUnknown));
    return open_;
  }
  // The ground of the town itself, before it was asphalt: trodden earth and river cobbles.
  vec3 trodden(vec3 c) { return c * mix(vec3(1.0), vec3(0.64, 0.555, 0.45), uTown.x * (1.0 - smoothstep(1870.0, 1955.0, uTown.w))); }
  // Fields and pasture: each parcel its own green or stubble, with a balk between them.
  vec3 fieldAt(vec2 p, vec3 turf) {
    vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * p / vec2(46.0, 118.0);
    float k = fract(sin(dot(floor(q), vec2(41.3, 289.1))) * 9371.7);
    vec3 c = turf * mix(0.80, 1.35, k);
    c = mix(c, vec3(0.150, 0.125, 0.060), step(0.76, k) * 0.75);
    vec2 e = min(fract(q), 1.0 - fract(q)) * vec2(46.0, 118.0);
    return c * mix(0.62, 1.0, smoothstep(0.4, 2.6, min(e.x, e.y)));
  }
`;
