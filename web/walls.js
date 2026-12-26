// The walls of the real look: plaster, stone and glass instead of a period's colour (web/real.js says what "real" is).
//
// The city model gives every building its footprint and its height and some of them a year; nobody has given us their
// windows. So a wall wears the bay its age built, modelled and baked in Blender (blender/facades.py): sixteen layers of
// colour, normal, depth and glass. The bay repeats a whole number of times along the wall and a whole number of floors up
// it, so no window is ever cut by a corner or an eave. A building whose year is unknown takes a type from its height
// and its place, and the card still says "year unknown": the facade is a type and never a claim (About says so).
//
// Pure: the table, its GLSL and the atlas loader; app.js FRAG calls realWall().

// blender/facades.py LAYERS, in its order.
export const LAYER = { histTri: 0, histArc: 1, histShop: 2, histDoor: 3, secession: 4, secBalcony: 5, secShop: 6,
  interwar: 7, interwarShop: 8, slab: 9, slabLoggia: 10, slabGround: 11, modern: 12, curtain: 13, modernGround: 14, house: 15 };
export const LAYERS = 16;

// One row per type: the bay's width and the floor's height it was modelled at, its ground floor, the two layers its upper
// floors draw from and how often the second one is taken, the ground floor's layer and its entrance.
export const STYLES = [
  { key: 'historic', until: 1895, bay: 3.3, floor: 4.3, ground: 4.7, a: LAYER.histTri, b: LAYER.histArc, share: 0.35, shop: LAYER.histShop, door: LAYER.histDoor },
  { key: 'secession', until: 1919, bay: 3.5, floor: 3.95, ground: 4.5, a: LAYER.secession, b: LAYER.secBalcony, share: 0.22, shop: LAYER.secShop, door: LAYER.histDoor },
  { key: 'interwar', until: 1948, bay: 3.6, floor: 3.15, ground: 3.7, a: LAYER.interwar, b: LAYER.interwar, share: 0, shop: LAYER.interwarShop, door: LAYER.interwarShop },
  { key: 'slab', until: 1990, bay: 3.4, floor: 2.85, ground: 3.2, a: LAYER.slab, b: LAYER.slabLoggia, share: 0.42, shop: LAYER.slabGround, door: LAYER.slabGround },
  { key: 'modern', until: Infinity, bay: 3.0, floor: 3.25, ground: 4.0, a: LAYER.modern, b: LAYER.curtain, share: 0.3, shop: LAYER.modernGround, door: LAYER.modernGround },
  { key: 'house', until: 0, bay: 3.6, floor: 2.95, ground: 2.95, a: LAYER.house, b: LAYER.house, share: 0, shop: LAYER.house, door: LAYER.house },
  { key: 'glass', until: 0, bay: 3.0, floor: 3.25, ground: 4.0, a: LAYER.curtain, b: LAYER.curtain, share: 0, shop: LAYER.modernGround, door: LAYER.modernGround },
];
export const HOUSE = 5, GLASS = 6;
// Below this wall height a building is a house whatever its year: two storeys and an eave.
export const HOUSE_TOP = 8.2;
export const CENTRE_R = 1900;       // metres from Ban Jelacic Square within which an undated mid-rise reads as the old town
export const CORE_R = 1150;         // and within which even a tall one does: the squares' five storeys stand 30 m high

// The type of a wall `top` metres high, `r` metres from the centre, dated `year` (0 when unknown); `seed` 0 to 1 is
// the building's own. The shader's styleOf is this, line for line.
export function styleOf({ year = 0, top = 12, r = 0, seed = 0 } = {}) {
  if (top < HOUSE_TOP && r >= CORE_R && !(year > 0 && year < 1919 && r < CENTRE_R)) return HOUSE;
  if (year > 0) return STYLES.findIndex(s => year < s.until);
  if (r < CENTRE_R && top < (r < CORE_R ? 34 : 25)) return seed < 0.45 ? 0 : seed < 0.75 ? 1 : 2;
  return top < 13 && seed < 0.4 ? 2 : 3;
}

// Plaster as Zagreb paints it, in sRGB: five per type, picked by the building's own seed.
export const PLASTER = [
  ['#e3cf9e', '#d9b98c', '#e8e0cc', '#cfc6b4', '#d8b7a0'],
  ['#e6ddc6', '#cdd2c2', '#dcc8a2', '#e9e6dc', '#c9bda9'],
  ['#d9d2c3', '#c7c0b2', '#e2dac6', '#cbbfa5', '#b9b7ae'],
  ['#d8d6cf', '#c9c7c0', '#e0dccf', '#cfd3d3', '#d6cbb6'],
  ['#ecebe7', '#d5d4d0', '#c2beb6', '#e4ddd0', '#a9a6a1'],
  ['#efeade', '#ead9ae', '#e6cdb0', '#dfe2d3', '#f2f0ea'],
  ['#9fb0b8', '#8797a0', '#aeb3b5', '#6f8792', '#b9c2c4'],
];

// What the map knows of a building's look beyond its year (pipeline/s19_wall_kinds.py), written among its attributes
// (float 3 is the gid, web/worker.js): KIND 0 a house, 1 plain stone, 2 a church, 3 a palace
// (a public house: windows on the street, no shops), 4 a shed or a kiosk, plus ten for each type a photograph
// shows (10 is STYLES[0]), plus a hundred for each half metre a storey is known to stand high, plus COPPER for a roof
// the photograph shows green; PAINT the plaster's own colour from that photograph, as 1 + 0xrrggbb, or 0.
export const KIND_FLOAT = 10, PAINT_FLOAT = 11, COPPER = 10000;
export function markLooks(attr, nB, looks, floats = 12) {
  let n = 0;
  for (let b = 0; b < nB; b++) {
    const l = looks.get(attr[b * floats + 3]);
    if (!l) continue;
    attr[b * floats + KIND_FLOAT] = l.kind; attr[b * floats + PAINT_FLOAT] = l.paint; n++;
  }
  return n;
}
// Where OpenStreetMap counted a building's floors, its height over that count is its storey, and the wall gets as many
// rows of windows as the house has. floorsOf(gid): { height, floors } or null.
export const STOREY = [2.4, 7.5];
export function markStoreys(attr, nB, floorsOf, floats = 12) {
  let n = 0;
  for (let b = 0; b < nB; b++) {
    const k = b * floats + KIND_FLOAT;
    if (attr[k] % COPPER >= 100) continue;                            // a photograph said it better
    const f = floorsOf(attr[b * floats + 3]), h = f && f.floors > 0 ? f.height / f.floors : 0;
    if (h >= STOREY[0] && h <= STOREY[1]) { attr[k] += 100 * Math.round(h * 2); n++; }
  }
  return n;
}
// The file as a map from a building to its two floats.
export function readLooks({ church = [], seen = [], copper = [] }) {
  const m = new Map(church.map(g => [g, { kind: 2, paint: 0 }]));
  for (const [g, hex, style, kind, storey = 0] of seen) m.set(g, { kind: kind + (style >= 0 ? 10 * (style + 1) : 0) + 100 * Math.round(storey * 2), paint: hex ? 1 + parseInt(hex, 16) : 0 });
  for (const g of copper) { const l = m.get(g) ?? { kind: 0, paint: 0 }; m.set(g, { ...l, kind: l.kind + COPPER }); }
  return m;
}

const f = n => (Number.isFinite(n) ? n : 1e9).toFixed(4);
const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const vec = a => `vec3(${a.map(f).join(', ')})`;

export const STYLE_GLSL = /* glsl */`
  float styleOf(float year, float top, float r, float seed) {
    if (top < ${f(HOUSE_TOP)} && r >= ${f(CORE_R)} && !(year > 0.0 && year < 1919.0 && r < ${f(CENTRE_R)})) return ${f(HOUSE)};
    if (year > 0.0) return year < 1895.0 ? 0.0 : year < 1919.0 ? 1.0 : year < 1948.0 ? 2.0 : year < 1990.0 ? 3.0 : 4.0;
    if (r < ${f(CENTRE_R)} && top < (r < ${f(CORE_R)} ? 34.0 : 25.0)) return seed < 0.45 ? 0.0 : seed < 0.75 ? 1.0 : 2.0;
    return top < 13.0 && seed < 0.4 ? 2.0 : 3.0;
  }
`;

// Needs REAL_GLSL (web/real.js), uSun and uNight.
export const WALLS_GLSL = /* glsl */`
  uniform highp sampler2DArray uFacC, uFacN;   // colour + tint; normal x, normal up, depth, glass
  uniform sampler2D uSign;                     // the lettering over the shops: two columns of ten words
  uniform float uFacOn, uSkyT2;
  const vec4 STYLE_SIZE[7] = vec4[7](${STYLES.map(s => `vec4(${f(s.bay)}, ${f(s.floor)}, ${f(s.ground)}, ${f(s.share)})`).join(', ')});
  const ivec4 STYLE_LAYER[7] = ivec4[7](${STYLES.map(s => `ivec4(${s.a}, ${s.b}, ${s.shop}, ${s.door})`).join(', ')});
  const vec3 PLASTER[35] = vec3[35](${PLASTER.flat().map(h => vec(linear(h))).join(', ')});
  float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float h21(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

  // What a pane shows of the other side of the street: p, metres from this wall's own corner and foot; l, the mirrored
  // ray, z outward. Houses 14 m away with their own colour, height and rows of windows, the road under them, the sky over.
  vec3 acrossTheStreet(vec2 p, vec3 l, vec3 r, float gid, vec3 n, float blur) {
    float t = 14.0 / max(l.z, 0.05);
    vec2 h = p + l.xy * t;
    float id = floor(h.x / 17.0 + gid * 0.37), k = h21(vec2(id, 7.0)), roof = 11.0 + 9.0 * h21(vec2(id, 3.0));
    vec3 sky = skyLin(r);
    float cl = smoothstep(0.46, 0.80, wNoise(r.xz / (max(r.y, 0.0) + 0.16) * 1.9 + uSkyT2 * 0.01));
    sky = mix(sky, uSkyE * 1.05 + uSunE * 0.20 * (1.0 - uOver), max(cl * 0.75, uOver * 0.8));
    vec3 wall = PLASTER[int(k * 14.99)] * (uSkyE * 0.62 + uSunE * (0.06 + 0.60 * max(dot(-n, uSun), 0.0)));
    vec2 c = abs(fract(vec2(h.x / 3.1, h.y / 3.6)) - vec2(0.5, 0.52));
    float soft = 0.02 + blur * t / 14.0;
    wall *= mix(1.0, 0.24, (1.0 - smoothstep(0.17 - soft, 0.17 + soft, c.x)) * (1.0 - smoothstep(0.28 - soft, 0.28 + soft, c.y)));
    vec3 road = uSkyE * 0.10 + uSunE * 0.03;
    vec3 o = mix(road, wall, smoothstep(-0.6, 0.6, h.y));
    return mix(o, sky, max(smoothstep(roof - 0.4, roof + 0.4, h.y), smoothstep(90.0, 160.0, t)));
  }
  const vec3 GOODS[10] = vec3[10](vec3(0.62, 0.58, 0.50), vec3(0.055, 0.050, 0.050), vec3(0.32, 0.17, 0.08), vec3(0.42, 0.40, 0.37), vec3(0.24, 0.035, 0.035),
    vec3(0.045, 0.075, 0.16), vec3(0.50, 0.36, 0.17), vec3(0.075, 0.12, 0.075), vec3(0.70, 0.69, 0.66), vec3(0.16, 0.15, 0.15));
  // What a shop shows, by the trade on its board (WORDS): 0 tables, 1 clothes on busts, 2 books, pictures and boxes,
  // 3 bottles, 4 small things on a plinth, 5 plants. q: metres in the window; the answer's alpha: is anything there.
  const int WARES[20] = int[20](0, 1, 1, 2, 5, 1, 0, 4, 2, 2, 1, 0, 2, 4, 4, 4, 2, 2, 3, 2);
  vec4 display(vec2 q, vec2 size, float seed, int wares) {
    float s = h11(seed * 37.0 + 3.0);
    vec3 cloth = mix(vec3(0.50, 0.47, 0.41), vec3(0.085, 0.080, 0.080), step(0.55, s));
    if (wares == 0) {                                          // a table by the window, its lamp over it
      float w = 1.25, id = floor(q.x / w), x = q.x - (id + 0.5) * w;
      if (abs(x) < 0.33 && abs(q.y - 0.74) < 0.018) return vec4(0.20, 0.12, 0.06, 1.0);
      if (abs(x) < 0.02 && q.y < 0.74) return vec4(0.03, 0.03, 0.03, 1.0);
      if (abs(abs(x) - 0.47) < 0.03 && q.y < 0.92 || abs(abs(x) - 0.38) < 0.11 && abs(q.y - 0.46) < 0.02) return vec4(0.13, 0.075, 0.04, 1.0);
      if (abs(abs(x) - 0.15) < 0.035 && q.y > 0.75 && q.y < 0.81) return vec4(0.8, 0.8, 0.78, 1.0);
      if (length(vec2(x, max(q.y - 1.95, 0.0))) < 0.15 && q.y > 1.93) return vec4(3.2, 2.2, 1.1, 1.0);
      return vec4(0.0);
    }
    if (wares == 1) {                                          // a coat or a dress on a bust
      float w = 0.92, id = floor(q.x / w), r = h21(vec2(id, seed * 63.0)), x = abs(q.x - (id + 0.5 + 0.16 * (r - 0.5)) * w), y = q.y - 0.30;
      if (q.y < 0.16) return vec4(cloth, 1.0);
      float hem = r < 0.5 ? 0.22 : 0.44, h = y < hem ? -1.0 : y < 0.86 ? mix(0.12 + 0.12 * r, 0.115, smoothstep(hem, 0.86, y)) : y < 1.24 ? mix(0.115, 0.20, smoothstep(0.86, 1.16, y)) - 0.14 * smoothstep(1.17, 1.24, y) : y < 1.34 ? 0.045 : -1.0;
      if (x < h) return vec4((y > 1.24 ? vec3(0.62, 0.58, 0.52) : GOODS[int(h11(id * 3.7 + seed * 50.0) * 9.99)]) * (0.62 + 0.38 * sqrt(max(0.0, 1.0 - x * x / (h * h)))) * (y < 0.86 ? 0.88 + 0.12 * sin(x * 95.0 + r * 9.0) : 1.0), 1.0);
      return x < 0.014 && y < hem ? vec4(0.10, 0.10, 0.10, 1.0) : vec4(0.0);
    }
    if (wares == 2) {                                          // tiers of upright covers
      if (q.y < 0.50) return vec4(cloth, 1.0);
      float tier = floor((q.y - 0.50) / 0.42), w = 0.24 + 0.09 * h11(tier + seed * 9.0), id = floor(q.x / w), y = q.y - 0.50 - tier * 0.42, x = abs(q.x / w - id - 0.5) * w;
      if (tier > 2.0) return vec4(0.0);
      float r = h21(vec2(id + tier * 17.0, seed * 63.0)), r2 = h11(r * 91.0);
      if (y < 0.022) return vec4(cloth * 0.7, 1.0);
      if (r < 0.10 || x > w * (0.30 + 0.12 * r2) || y > 0.20 + 0.15 * r2) return vec4(0.0);
      vec3 c = GOODS[int(h11(r * 53.0) * 9.99)] * 1.15;
      return vec4(y > 0.12 && y < 0.17 && x < w * 0.22 ? mix(c, vec3(0.75, 0.72, 0.65), 0.8) : c, 1.0);
    }
    if (wares == 3) {                                          // two shelves of bottles
      if (q.y < 0.55) return vec4(cloth, 1.0);
      float tier = floor((q.y - 0.55) / 0.52), id = floor(q.x / 0.135), y = q.y - 0.55 - tier * 0.52, x = abs(q.x - (id + 0.5) * 0.135), r = h21(vec2(id + tier * 31.0, seed * 63.0));
      if (tier > 1.0) return vec4(0.0);
      if (y < 0.02) return vec4(0.16, 0.10, 0.05, 1.0);
      float h = mix(0.038, 0.014, smoothstep(0.19, 0.245, y));
      if (r < 0.12 || y > 0.33 || x > h) return vec4(0.0);
      vec3 c = r < 0.5 ? vec3(0.018, 0.035, 0.016) : r < 0.8 ? vec3(0.055, 0.010, 0.014) : vec3(0.34, 0.31, 0.16);
      return vec4((y > 0.07 && y < 0.155 ? vec3(0.66, 0.62, 0.52) : c) * (0.7 + 0.5 * step(x, 0.012)), 1.0);
    }
    if (wares == 4) {                                          // a plinth in cloth, small things under a lamp
      float step_ = floor(q.x / 0.42), top = 0.74 + 0.20 * floor(h11(step_ + seed * 21.0) * 3.0) * 0.5;
      if (q.y < top) return vec4(cloth * (q.y > top - 0.03 ? 1.25 : 0.9), 1.0);
      float x = abs(fract(q.x / 0.14) - 0.5) * 0.14, y = q.y - top, r = h21(vec2(floor(q.x / 0.14), seed * 63.0));
      if (r < 0.25 || length(vec2(x, y - 0.03) / vec2(0.05, 0.035 + 0.07 * r)) > 1.0) return vec4(0.0);
      return vec4(mix(GOODS[int(r * 9.99)], vec3(0.75, 0.62, 0.34), step(0.7, r)) * (0.7 + 0.8 * step(x, 0.012)), 1.0);
    }
    float w = 0.36, id = floor(q.x / w), r = h21(vec2(id, seed * 63.0)), x = q.x - (id + 0.5) * w, up = 0.30 + 0.45 * floor(r * 2.99) * 0.5;       // pots on steps
    if (q.y < up) return vec4(cloth * 0.6, 1.0);
    if (q.y < up + 0.20 && abs(x) < 0.07 + 0.12 * (q.y - up)) return vec4(mix(vec3(0.30, 0.12, 0.06), vec3(0.5), step(0.6, r)), 1.0);
    vec2 g = vec2(x, q.y - up - 0.38 - 0.12 * r);
    float leafy = h21(floor(q / 0.035) + seed);
    if (length(g / vec2(0.19, 0.22 + 0.14 * r)) > 0.72 + 0.42 * leafy) return vec4(0.0);
    vec3 flower = r < 0.35 ? vec3(0.60, 0.05, 0.10) : r < 0.6 ? vec3(0.75, 0.70, 0.62) : r < 0.8 ? vec3(0.70, 0.42, 0.04) : vec3(0.42, 0.12, 0.40);
    return vec4(leafy > 0.80 ? flower : mix(vec3(0.030, 0.075, 0.022), vec3(0.085, 0.16, 0.045), leafy), 1.0);
  }

  // The room behind a pane, by the ray through it: o, metres from the bay's left foot; size, the bay; l, the ray in the
  // wall's own axes, z into the house. A box with a floor, a ceiling, shelves in a shop and furniture upstairs, lit by
  // the window it is seen through and by its own lamps. seed, rnd: the room's own.
  vec3 roomBehind(vec2 o, vec2 size, vec3 l, float seed, float rnd, bool shop, int wares) {
    float deep = shop ? 5.2 : 3.9;
    vec3 inv = 1.0 / (abs(l) + 1e-4);
    float tx = (l.x > 0.0 ? size.x - o.x : o.x) * inv.x, ty = (l.y > 0.0 ? size.y - o.y : o.y) * inv.y, tz = deep * inv.z;
    float t = min(min(tx, ty), tz);
    vec3 p = vec3(o, 0.0) + l * t;
    vec3 lamp = mix(vec3(1.0, 0.74, 0.46), vec3(0.92, 0.95, 1.0), step(shop ? 0.45 : 0.86, rnd));
    float on = uNight > 0.5 ? step(shop ? 0.30 : 0.60, seed) : shop ? 0.75 : step(0.84, seed) * 0.5;
    vec3 day = (uSkyE * 0.26 + uSunE * 0.012) * exp(-p.z * (shop ? 0.75 : 0.60)), c;
    float power = (uNight > 0.5 ? 1.05 : 0.17) * on;
    if (t == tz) {                                             // the back wall
      c = mix(vec3(0.72, 0.68, 0.60), vec3(0.58, 0.62, 0.62), rnd);
      if (shop) {
        vec2 g = vec2(p.x / 0.27, p.y / 0.40), id = floor(g), f = fract(g);
        float w = h21(id + seed * 91.0), tall = 0.45 + 0.4 * h21(id.yx + seed * 17.0);
        vec3 goods = GOODS[int(h11(w * 51.0 + floor(p.x / 1.1) * 7.0) * 9.99)] * (0.6 + 0.5 * h11(w * 77.0));
        c = p.y > 2.3 ? c : mix(vec3(0.16, 0.12, 0.09), goods, step(0.10, f.x) * step(f.x, 0.90) * step(0.09, f.y) * step(f.y, tall));
      } else {
        c *= 1.0 - 0.55 * step(p.y, 0.95) * step(0.25, h21(vec2(floor(p.x / 1.1), seed * 40.0)));     // what stands along it
        c = mix(c, vec3(0.30, 0.22, 0.16), step(abs(p.x - size.x * (0.3 + 0.4 * rnd)), 0.32) * step(abs(p.y - 1.75), 0.24));
      }
    } else if (t == ty) c = l.y > 0.0 ? vec3(0.84) : mix(vec3(0.42, 0.29, 0.18), vec3(0.50, 0.49, 0.47), step(0.5, rnd)) * (0.85 + 0.15 * step(0.06, fract(p.x / 0.14)));
    else c = mix(vec3(0.76, 0.72, 0.64), vec3(0.62, 0.66, 0.66), rnd) * 0.92;
    vec3 lit = c * (day + lamp * power * (0.35 + 0.65 * smoothstep(0.0, size.y, p.y)) * (shop ? 1.0 : 0.8));
    if (t == ty && l.y > 0.0) {                                // the lamps themselves
      vec2 g = shop ? fract(p.xz / vec2(1.1, 1.3)) - 0.5 : (p.xz - vec2(size.x * 0.5, 1.9)) * 0.9;
      lit += lamp * on * (uNight > 0.5 ? 3.5 : 1.6) * smoothstep(shop ? 0.13 : 0.24, shop ? 0.06 : 0.12, length(g));
    }
    if (shop) {                                                // the display, a hand behind the glass
      float td = (wares == 0 ? 1.0 : 0.45) * inv.z;
      if (td < t) {
        vec4 w = display(o + l.xy * td, size, seed, wares);
        lit = mix(lit, w.rgb * (uSkyE * 0.55 + lamp * power * 1.2), w.a);
      }
    }
    return lit;
  }

  // One point of a wall. along, len: metres from the wall's left end and its length; rel, top: metres above the
  // building's foot and the wall's height; n: outward; v: from the eye to the point; vis: the sun that arrives.
  // foot: where the street meets the wall at this point, metres from the building's own ground.
  // look: KIND and PAINT, above.
  vec3 realWall(float along, float len, float rel, float foot, float top, float gid, float style, vec2 look, vec3 n, vec3 v, float vis, vec2 px) {
    look.x = mod(look.x, ${f(COPPER)});
    float storey = floor(look.x / 100.0) * 0.5, type = mod(look.x, 100.0), kind = mod(type, 10.0);
    bool palace = kind > 2.5 && kind < 3.5, shed = kind > 3.5;
    if (kind > 2.5) kind = 0.0;
    int st = type > 9.5 ? int(type / 10.0) - 1 : int(style + 0.5);
    float seed = h11(gid + 17.0), seed2 = h11(gid * 1.37 + 91.0);
    vec4 S = STYLE_SIZE[st];
    if (storey > 0.0) S.xyz *= clamp(storey / S.y, 0.72, 1.9);
    ivec4 L = STYLE_LAYER[st];
    vec3 plaster = PLASTER[st * 5 + int(seed * 4.999)] * (0.86 + 0.20 * seed2);
    if (look.y > 0.5) {                                      // the colour its photograph shows
      float c = look.y - 1.0;
      plaster = pow(vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0, vec3(2.2));
      plaster = mix(vec3(dot(plaster, vec3(0.3, 0.6, 0.1))), plaster, 0.72) * 0.86;   // off a photograph taken in the sun
    }
    float d = length(v);
    // Whole bays, whole floors: the ground floor keeps its own height and the rest is shared out.
    float nB = max(1.0, floor(len / S.x + 0.5)), bw = len / nB;
    float g = min(S.z, top);
    float nF = max(0.0, floor((top - g) / S.y + 0.4));
    if (nF < 0.5) g = top;
    float fh = nF > 0.5 ? (top - g) / nF : 1.0;
    bool ground = rel < g;
    // The ground floor stands on the street, not on the building's one height: it grows downhill and shrinks uphill, as
    // shops on a slope do; past what a storey can take a stone foot carries it.
    float base = clamp(foot, -1.7, max(0.0, min(1.3, g - 2.3)));
    vec2 q = vec2(along / bw, ground ? (rel - base) / (g - base) : (rel - g) / fh);
    vec2 cell = vec2(floor(clamp(q.x, 0.0, nB - 0.001)), ground ? -1.0 : floor(q.y));
    vec2 uv = vec2(q.x - cell.x, ground ? q.y : q.y - cell.y);
    float bayRand = h21(cell + gid * 0.731), colRand = h21(vec2(cell.x, gid * 0.417));
    // The second layer comes in whole columns: balconies stand above one another, as the plan does.
    int layer = colRand < S.w ? L.y : L.x;
    if (st == 4) layer = seed2 < 0.42 ? L.y : L.x;           // a curtain wall is the whole house or none of it
    if (ground) {
      // A palace is entered in the middle of a wall or two, a house wherever its passage falls.
      float door = palace ? floor(nB * 0.5) : floor(seed2 * nB);
      bool opens = !palace || h11(floor(len * 10.0 + 0.5) * 0.731 + mod(gid, 997.0)) < 0.45;
      layer = abs(cell.x - door) < 0.5 && len > 7.0 && opens ? L.w : palace ? L.x : L.z;
    }
    // A return or a garden wall is plaster and nothing else; so is a foot the slope has laid bare, in stone.
    bool bare = rel < base, blank = len < 1.7 || top < 2.2 || bare || kind > 0.5 || shed;
    vec2 gx = vec2(px.x / bw, 0.0), gy = vec2(0.0, px.y / (ground ? g : fh));
    vec3 col = plaster;
    vec4 N = vec4(0.5, 0.5, 0.6667, 0.0);
    int wares = 2;
    if (bare) col = vec3(0.30, 0.28, 0.25) * (0.8 + 0.2 * step(0.08, fract(rel / 0.42)) * h21(floor(vec2(along / 0.9 + 0.5 * floor(rel / 0.42), rel / 0.42))) );
    if (uFacOn > 0.5 && !blank) {
      vec4 C = textureGrad(uFacC, vec3(uv, float(layer)), gx, gy);
      N = textureGrad(uFacN, vec3(uv, float(layer)), gx, gy);
      vec3 own = C.rgb;
      // A shop is two bays wide or three, one colour, with its trade lettered over one of them: a type, as the facade is.
      if (ground && st < 3) {
        vec4 board = st == 0 ? vec4(0.100, 0.689, 0.900, 0.838) : st == 1 ? vec4(0.075, 0.741, 0.925, 0.868) : vec4(0.084, 0.674, 0.916, 0.826);
        // A front is often several short walls in a row: the wall's own length tells one from the next.
        float own1 = h11(floor(len * 10.0 + 0.5) * 0.731 + mod(gid, 997.0)), from = floor(own1 * 7.0);
        float shop = floor((cell.x + from) / 2.0) + floor(own1 * 500.0), sr = h21(vec2(shop, gid * 0.913)), sq = h21(vec2(shop + 31.0, gid * 0.377));
        wares = WARES[int(sq * 19.99)];
        vec3 paint = sr < 0.22 ? vec3(0.030, 0.034, 0.040) : sr < 0.40 ? vec3(0.022, 0.060, 0.045) : sr < 0.55 ? vec3(0.17, 0.022, 0.024) : sr < 0.70 ? vec3(0.030, 0.050, 0.115)
          : sr < 0.86 ? vec3(0.62, 0.58, 0.50) : vec3(0.23, 0.13, 0.06);
        vec2 b = (uv - board.xy) / (board.zw - board.xy);
        if (layer == L.z && b.x > 0.0 && b.x < 1.0 && b.y > 0.0 && b.y < 1.0) {
          own = paint * (0.9 + 0.1 * b.y);
          vec2 w = vec2((b.x - 0.5) * 1.28 + 0.5, (b.y - 0.5) * 1.55 + 0.5);
          if ((nB < 1.5 ? own1 < 0.6 : mod(cell.x + from, 2.0) < 0.5) && sq > 0.12 && w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) {
            float word = floor(sq * 19.99);
            vec2 a = vec2((floor(word / 10.0) + w.x) * 0.5, (mod(word, 10.0) + w.y) * 0.1), k = vec2(0.5, 0.1) * vec2(1.28, 1.55) / (board.zw - board.xy);
            own = mix(own, sr < 0.70 ? mix(vec3(0.80, 0.76, 0.68), vec3(0.66, 0.44, 0.13), step(0.6, sq)) : vec3(0.05, 0.04, 0.04),
              textureGrad(uSign, a, vec2(gx.x * k.x, 0.0), vec2(0.0, gy.y * k.y)).r);
          }
        } else if (C.a < 0.2 && layer == L.z && uv.y < board.y + 0.01 && uv.x > board.x - 0.02 && uv.x < board.z + 0.02) own = mix(own, paint * 1.15 + 0.01, 0.8);
      }
      col = mix(own, C.rgb * plaster, C.a);
      if (palace && ground) col *= mix(1.0, 0.80 - 0.32 * (1.0 - smoothstep(20.0, 70.0, d)) * step(fract(rel / 0.46), 0.07), C.a);   // laid in courses
    }
    float arch = 0.0;
    if (kind > 1.5) {
      // A church: smooth plaster, a stone plinth, and one row of tall round-headed windows in stone frames.
      col = look.y > 0.5 ? plaster : mix(plaster, vec3(0.76, 0.72, 0.62), 0.55);
      float nC = max(1.0, floor(len / 4.6 + 0.5)), w = len / nC, low = min(3.0, top * 0.32), high = clamp(top - low - 2.2, 1.6, 4.8);
      vec2 a = vec2((fract(along / w) - 0.5) * w, rel - low);
      float r = 0.62, e = a.y > high - r ? length(a - vec2(0.0, high - r)) - r : max(abs(a.x) - r, -a.y);
      float soft = max(px.x, px.y) * 0.7;
      if (len > 3.4 && top > 5.0) {
        col = mix(col, vec3(0.70, 0.67, 0.60), 1.0 - smoothstep(0.20 - soft, 0.20 + soft, e));
        arch = 1.0 - smoothstep(-soft, soft, e);
        float lead = max(step(0.94, abs(fract(a.x / 0.31) - 0.5) * 2.0), step(0.94, abs(fract(a.y / 0.42) - 0.5) * 2.0));
        col = mix(col, vec3(0.05), arch * lead);
        arch *= 1.0 - lead * (1.0 - smoothstep(0.004, 0.02, soft));
      }
      col = mix(col, vec3(0.46, 0.43, 0.38), step(rel - foot, 0.8));
    } else if (kind > 0.5) {
      float row = floor(rel / 0.55), joint = max(step(fract(rel / 0.55), 0.03), step(fract(along / 1.1 + 0.5 * mod(row, 2.0)), 0.016));
      col = (look.y > 0.5 ? plaster : vec3(0.56, 0.54, 0.50)) * (0.92 + 0.12 * h21(vec2(row, floor(along / 1.1 + 0.5 * mod(row, 2.0))) + gid)) * (1.0 - 0.45 * joint * (1.0 - smoothstep(25.0, 60.0, d)));
    } else if (shed && len > 1.4 && top > 1.9 && top < 5.5 && !bare) {
      // A kiosk in the centre: a dark foot, a counter's window with its bars or a rolled-down shutter, a board on top.
      // Further out the same small box is a garage, with its door in the longer wall.
      float up = rel - foot, own1 = h11(floor(len * 10.0) * 0.731 + mod(gid, 997.0)), soft = max(px.x, px.y);
      if (length((cameraPosition + v).xz) < ${f(CENTRE_R)}) {
        float pick = h11(gid + 17.0);
        vec3 tin = pick < 0.35 ? vec3(0.030, 0.075, 0.055) : pick < 0.6 ? vec3(0.055, 0.060, 0.068) : pick < 0.8 ? vec3(0.030, 0.055, 0.130) : vec3(0.30, 0.29, 0.26);
        float bays = max(1.0, floor(len / 1.25 + 0.5)), post = abs(fract(along / len * bays) - 0.5) * len / bays, edge = len / bays * 0.5 - post, board = min(top - 0.18, max(2.25, top - 0.75));
        float win = step(0.95, up) * step(up, board - 0.10) * smoothstep(0.045 - soft, 0.045 + soft, edge);
        float roll = step(own1, 0.42);
        col = tin * (0.86 + 0.14 * step(0.02, abs(fract(along / 0.42) - 0.5)));
        col = mix(col, vec3(0.36, 0.37, 0.38) * (0.72 + 0.28 * abs(fract(up / 0.085) - 0.5) * 2.0), win * roll);
        col = mix(col, mix(tin * 1.5 + 0.02, vec3(0.62, 0.60, 0.54), step(0.6, pick)), step(board, up));
        col = mix(col, vec3(0.75), step(board, up) * step(up, board + 0.05));
        N.w = win * (1.0 - roll);
      } else if (len > 2.9 && own1 < 0.55) {
        float at = abs(along - len * 0.5), wide = min(1.25, len * 0.5 - 0.35), door = smoothstep(wide + soft, wide - soft, at) * smoothstep(2.15 + soft, 2.15 - soft, up);
        vec3 leaf = own1 < 0.18 ? vec3(0.62, 0.61, 0.58) : own1 < 0.38 ? vec3(0.19, 0.10, 0.05) : vec3(0.26, 0.28, 0.29);
        col = mix(col, leaf * (0.80 + 0.20 * smoothstep(0.02, 0.05, abs(fract(up / 0.43) - 0.5))), door);
      }
    }
    float near = 1.0 - smoothstep(260.0, 520.0, d);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), n));
    vec2 nt = (N.xy - 0.5) * 2.0 * near;
    vec3 nn = normalize(right * nt.x + vec3(0.0, 1.0, 0.0) * nt.y + n * sqrt(max(0.02, 1.0 - dot(nt, nt))));
    float glass = kind > 1.5 ? arch : N.w;
    // The reveal's own shadow: three steps towards the sun through the baked depth.
    float self = 1.0;
    if (near > 0.02 && !blank && vis > 0.01 && uFacOn > 0.5) {
      vec3 l = vec3(dot(uSun, right), uSun.y, dot(uSun, n));
      if (l.z > 0.03) {
        float h0 = N.z * 0.75;
        for (int i = 1; i <= 3; i++) {
          float t = float(i * i) * 0.055;
          vec2 at = uv + l.xy * t / vec2(bw, ground ? g : fh);
          float h = textureGrad(uFacN, vec3(clamp(at, 0.002, 0.998), float(layer)), gx, gy).z * 0.75;
          self = min(self, 1.0 - smoothstep(0.015, 0.07, h - (h0 + l.z * t)));
        }
      }
      self = mix(1.0, self, near);
    }
    // The eave's shade, the cornice under it on the two old types, the splashed foot, and streaks of weather.
    float t = top - rel;
    float ao = mix(0.62, 1.0, smoothstep(0.0, 1.1, t)) * mix(0.70, 1.0, smoothstep(0.0, 1.6, abs(rel - foot)));
    if (st < 2 && kind < 0.5 && t < 0.62 && top > 7.0) {
      col = mix(plaster, vec3(0.80, 0.78, 0.73), 0.7) * (0.80 + 0.20 * step(0.17, fract(t * 3.4)));
      glass = 0.0; ao = mix(0.75, 1.0, t / 0.62);
    }
    float grime = h21(floor(vec2(along * 1.7, 3.0))) * 0.5 + 0.5 * h21(floor(vec2(along * 5.0, rel * 0.6)));
    col *= 1.0 - 0.10 * near * grime * smoothstep(0.0, top, t + 1.0) * (1.0 - glass);
    col *= mix(1.0, 0.90 + 0.13 * wNoise(vec2(along + gid, rel) / 2.7) + 0.07 * wNoise(vec2(along - gid, rel * 0.35) * 2.3), near * (1.0 - glass));
    // Close to, plaster is not paint: a trowel's grain, hairline stains, and the zinc pipe that brings the roof's rain down.
    float hand = (1.0 - smoothstep(9.0, 38.0, d)) * (1.0 - glass);
    if (hand > 0.0) {
      vec2 m = vec2(along + gid * 0.17, rel);
      float g1 = wNoise(m * 21.0), g2 = wNoise(m * 57.0), g3 = wNoise(m * vec2(3.1, 0.7));
      col *= 1.0 + hand * (0.16 * (g1 - 0.5) + 0.14 * (g2 - 0.5) - 0.16 * smoothstep(0.62, 0.95, g3));
      nn = normalize(nn + hand * 0.10 * (right * (g2 - 0.5) + vec3(0.0, g1 - 0.5, 0.0)));
    }
    if (kind < 0.5 && len > 6.0 && top > 5.0 && !bare) {
      float at = along - 0.24, half_ = 0.055 + px.x * 0.3;
      if (abs(at) < half_ && rel - foot > 0.05) {
        float c = clamp(at / 0.055, -1.0, 1.0);
        col = vec3(0.33, 0.35, 0.36) * (0.9 + 0.1 * step(0.05, fract(rel / 1.9)));
        nn = normalize(right * c + n * sqrt(max(0.05, 1.0 - c * c)));
        glass = 0.0;
      } else if (abs(at) < 0.15) ao *= mix(0.80, 1.0, smoothstep(0.055, 0.15, abs(at)));
    }
    vec3 lit = col * realLight(nn, vis * self, ao);
    // Glass: the room behind it, the street and the sky in it by the angle, and its lamps after dark.
    if (glass > 0.01) {
      vec3 dir = v / max(d, 1e-3);
      float fine = 1.0 - smoothstep(70.0, 170.0, d);
      vec3 pane = normalize(n + right * (h21(cell * 2.3 + gid) - 0.5) * 0.030 + vec3(0.0, (h21(cell * 3.1 + gid) - 0.5) * 0.022, 0.0));
      vec3 r = reflect(dir, pane);
      float cosT = clamp(-dot(dir, pane), 0.0, 1.0), fres = 0.085 + 0.90 * pow(1.0 - cosT, 4.6);
      vec3 env = acrossTheStreet(vec2(along, rel - foot), vec3(dot(r, right), r.y, dot(r, n)), r, gid, n, 0.02 + (px.x + px.y) * 0.4);
      // Upstairs: net curtains in half the windows, drapes or a roller blind in others, a bare pane in the rest.
      float hang = 0.0;
      vec3 cloth = vec3(0.0);
      if (!ground && kind < 0.5) {
        float side = abs(uv.x - 0.5);
        cloth = vec3(0.80, 0.79, 0.75) * (uSkyE * 0.34 + uSunE * 0.10 * vis) * (1.0 + 0.10 * fine * sin(along * 58.0 + 3.0 * sin(along * 7.0)));
        if (bayRand < 0.46) hang = 0.80 - 0.45 * smoothstep(0.10, 0.02, abs(side - 0.06 * colRand));
        else if (bayRand < 0.58) { hang = smoothstep(0.10 + 0.10 * colRand, 0.13 + 0.10 * colRand, side); cloth *= mix(vec3(0.75, 0.52, 0.36), vec3(0.45, 0.50, 0.55), step(0.5, colRand)); }
        else if (bayRand < 0.76) { hang = smoothstep(0.0, 0.01, uv.y - 0.40 - 0.42 * colRand); cloth *= 0.72 + 0.28 * fine * step(0.16, fract(rel / 0.055)); }
        cloth *= mix(1.0, 0.5, uNight);
        if (uNight > 0.5 && bayRand < 0.46) cloth += vec3(0.42, 0.27, 0.13) * step(0.60, colRand);
      }
      vec3 room = kind > 1.5 ? vec3(0.03, 0.035, 0.05) + vec3(0.25, 0.14, 0.05) * uNight : vec3(ground ? 0.055 : 0.035) * (uSkyE + 0.2)
        + (uNight > 0.5 ? vec3(0.9, 0.62, 0.34) * step(ground ? 0.38 : 0.62, colRand) * 0.45 : vec3(0.0));
      if (fine > 0.0 && kind < 0.5) {
        vec3 in_ = vec3(dot(dir, right), dir.y, max(-dot(dir, n), 0.03));
        vec2 size = vec2(bw, ground ? g - base : fh);
        room = mix(room, roomBehind(uv * size, size, in_, colRand, bayRand, ground && st != 3 && st != 5, wares), fine);
      }
      room = mix(room, cloth, hang);
      if (st == 6) { vec3 t = plaster / max(dot(plaster, vec3(0.33)), 0.05); env *= mix(vec3(1.0), t, 0.6); fres = max(fres, 0.42); }
      float sunny = pow(max(dot(r, uSun), 0.0), 420.0) * vis;
      lit = mix(lit, mix(room * 0.88, env, fres) + uSunE * sunny * 5.0, glass);
    }
    return lit;
  }

  // A roof: its photographed mean colour where the city has one, with its own courses near the eye.
  vec3 realRoof(vec3 base, bool photo, vec3 p, vec3 n, float gid, float look, float d, float vis, vec2 px) {
    float pitched = 1.0 - smoothstep(0.93, 0.985, n.y);
    vec3 clay = mix(vec3(0.36, 0.135, 0.075), vec3(0.47, 0.20, 0.115), h11(gid + 5.0));
    vec3 felt = vec3(0.23, 0.225, 0.215) * (0.75 + 0.5 * h11(gid + 9.0));
    // The photograph's mean holds a roof's shade and its moss with its clay: give the clay its colour back.
    float lum = dot(base, vec3(0.3, 0.6, 0.1));
    vec3 own = max(vec3(0.0), mix(vec3(lum), base * vec3(1.06, 0.97, 0.90), 1.0 + 0.9 * smoothstep(1.05, 1.5, base.r / max(base.b, 0.01))));
    vec3 c = photo ? own : mix(felt, clay, pitched);
    float near = 1.0 - smoothstep(60.0, 260.0, d);
    if (look >= ${f(COPPER)}) {
      // Copper gone green, in sheets with standing seams that run down the slope, streaked by the rain.
      vec2 down = n.xz / max(length(n.xz), 1e-3);
      float across = dot(p.xz, vec2(-down.y, down.x)), seam = abs(fract(across / 0.6) - 0.5);
      c = mix(vec3(0.22, 0.32, 0.235), vec3(0.35, 0.455, 0.345), wNoise(vec2(across * 1.7, p.y * 0.25)));
      c *= mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 0.06, 0.5 - seam), near * pitched);
    } else if (near > 0.0) {
      vec2 down = n.xz / max(length(n.xz), 1e-3);
      float row = dot(p.xz, down) / max(n.y, 0.3) / 0.34, colm = dot(p.xz, vec2(-down.y, down.x)) / 0.22;
      float tile = h21(vec2(floor(colm + 0.5 * mod(floor(row), 2.0)), floor(row)));
      c *= mix(1.0, (0.80 + 0.34 * tile) * (0.72 + 0.28 * smoothstep(0.0, 0.25, fract(row))), near * pitched);
      c *= mix(1.0, 0.80 + 0.26 * wNoise(p.xz / 1.9) + 0.14 * wNoise(p.xz * 2.3), near * (1.0 - pitched));
    }
    return c * realLight(n, vis, 1.0);
  }
`;

export const wallUniforms = () => ({ uFacC: { value: null }, uFacN: { value: null }, uSign: { value: null }, uFacOn: { value: 0 }, uSkyT2: { value: 0 } });

// What the boards over the shops say: trades, never a firm, and never a claim that this one stands in this house.
export const WORDS = ['KAVA', 'MODA', 'SALON', 'KNJIGE', 'CVIJEĆE', 'ATELIER', 'PEKARA', 'OBUĆA', 'PAPIR', 'DAROVI', 'STUDIO', 'BISTRO', 'GALERIJA', 'NAKIT', 'OPTIKA', 'SATOVI', 'IGRAČKE', 'DOM', 'VINO', 'GLAZBA'];
function signs(THREE) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const faces = ['700 {}px Georgia, "Times New Roman", serif', '700 {}px Arial, sans-serif', '600 {}px "Trebuchet MS", Verdana, sans-serif', 'italic 700 {}px Georgia, serif'];
  WORDS.forEach((w, i) => {
    let size = 50;
    const face = n => faces[i % faces.length].replace('{}', n);
    do g.font = face(size); while (g.measureText(w).width > 440 && --size > 20);
    // the texture's first row is its foot: word 0 stands lowest
    g.fillText(w, Math.floor(i / 10) * 512 + 256, 640 - (i % 10) * 64 - 30);
  });
  const t = new THREE.CanvasTexture(c);   // #24: data texture, not display colour: the letters' coverage
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

// The three atlases (blender/facades.py) as two texture arrays: colour with the plaster's tint in alpha, and normal,
// depth and glass together. A small screen takes them at half size.
export async function loadFacades(THREE, base, uniforms, { size = 512, anisotropy = 4 } = {}) {
  const G = 4, side = size * G;
  const pixels = async name => {
    const res = await fetch(`${base}${name}`);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(side, side)
      : Object.assign(document.createElement('canvas'), { width: side, height: side });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, side, side);
    bmp.close?.();
    return g.getImageData(0, 0, side, side).data;
  };
  const [col, nor, mask] = await Promise.all(['facade-colour.webp', 'facade-normal.webp', 'facade-mask.webp'].map(pixels));
  const a = new Uint8Array(size * size * 4 * LAYERS), b = new Uint8Array(size * size * 4 * LAYERS);
  for (let l = 0; l < LAYERS; l++) {
    const cx = (l % G) * size, cy = Math.floor(l / G) * size;
    for (let y = 0; y < size; y++) {                          // the texture's first row is the bay's foot
      let i = ((cy + size - 1 - y) * side + cx) * 4, o = (l * size * size + y * size) * 4;
      for (let x = 0; x < size; x++, i += 4, o += 4) {
        a[o] = col[i]; a[o + 1] = col[i + 1]; a[o + 2] = col[i + 2]; a[o + 3] = mask[i];
        b[o] = nor[i]; b[o + 1] = nor[i + 1]; b[o + 2] = nor[i + 2]; b[o + 3] = mask[i + 1];
      }
    }
    if (l % 4 === 3) await new Promise(r => setTimeout(r));   // the page stays alive while the atlas is cut
  }
  const array = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, size, size, LAYERS);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };
  uniforms.uFacC.value = array(a, true);
  uniforms.uFacN.value = array(b, false);
  uniforms.uSign.value = signs(THREE);
  uniforms.uFacOn.value = 1;
}
