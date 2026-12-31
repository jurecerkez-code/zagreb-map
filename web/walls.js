// The walls of the real look: plaster, stone and glass instead of a period's colour (web/real.js says what "real" is).
//
// The city model gives every building its footprint and its height and some of them a year; nobody has given us their
// windows. So a wall wears the bay its age built, modelled and baked in Blender (blender/facades.py): sixteen layers of
// colour, normal, depth and glass. The bay repeats a whole number of times along the wall and a whole number of floors up
// it, so no window is ever cut by a corner or an eave. A building whose year is unknown takes a type from its height
// and its place, and the card still says "year unknown": the facade is a type and never a claim (About says so).
//
// Pure: the table, its GLSL and the atlas loader; app.js FRAG calls realWall().
import { steady } from './net.js';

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
// (a public house: windows on the street, no shops), 4 a shed or a kiosk, 5 and 6 cloth and sheet metal over an open space (web/openings.js), 7 a hall (clad in sheet or panels, no flats), plus ten for each type a photograph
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
export function readLooks({ church = [], seen = [], copper = [], hall = [] }) {
  // hall: each building's number as its distance from the one before.
  let at = 0;
  const m = new Map(hall.map(d => [at += d, { kind: 7, paint: 0 }]));
  for (const g of church) m.set(g, { kind: 2, paint: 0 });
  for (const [g, hex, style, kind, storey = 0] of seen) m.set(g, { kind: kind + (style >= 0 ? 10 * (style + 1) : 0) + 100 * Math.round(storey * 2), paint: hex ? 1 + parseInt(hex, 16) : 0 });
  for (const g of copper) { const l = m.get(g) ?? { kind: 0, paint: 0 }; m.set(g, { ...l, kind: l.kind + COPPER }); }
  return m;
}

// A number from 0 to 1 out of two whole ones, the same to the last bit on every graphics card and here: what is drawn on a
// wall can be told without drawing it. The shaders' own older noise is not so (a sine of a large number is each card's own).
export function chance(a, b) {
  let h = Math.imul(a, 0x9E3779B1) ^ Math.imul(b, 0x85EBCA77);
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return h >>> 0;
}
export const share = (a, b) => (chance(a, b) >>> 8) / 16777216;
const CHANCE_GLSL = /* glsl */`
  uint chance(uint a, uint b) {
    uint h = (a * 0x9E3779B1u) ^ (b * 0x85EBCA77u);
    h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
    return h;
  }
  float share(uint a, uint b) { return float(chance(a, b) >> 8) / 16777216.0; }
`;
// The uses of it, by their second number.
export const DRAW = { style: 1, door: 2 };

// The board over a shop's window in its bay, of the three old types: left, foot, right, top as shares of the bay and of the
// ground floor (blender/facades.py). The newer ones and a house have none: what hangs there, hangs on the lintel.
export const BOARDS = [[0.100, 0.689, 0.900, 0.838], [0.075, 0.741, 0.925, 0.868], [0.084, 0.674, 0.916, 0.826]];
const LINTELS = { 3: [0.12, 0.835, 0.88, 0.965], 4: [0.06, 0.868, 0.94, 0.985], 5: [0.18, 0.80, 0.82, 0.93], 6: [0.06, 0.868, 0.94, 0.985] };
// How the shader (realWall) shares out a wall `len` metres long and `top` high: which type it wears, how many bays, how wide
// they are, how high the ground floor is, which bay is the door (-1: none), where a shop's name goes in a bay, and the kind.
export function baysOf({ len, top, style, look = 0, gid }) {
  const l = look % COPPER, storey = Math.floor(l / 100) * 0.5, type = l % 100, kind = type % 10, st = type > 9.5 ? Math.floor(type / 10) - 1 : style;
  const S = STYLES[st], k = storey > 0 ? Math.min(1.9, Math.max(0.72, storey / S.floor)) : 1;
  const n = Math.max(1, Math.floor(len / (S.bay * k) + 0.5)), low = Math.min(S.ground * k, top), g = Math.floor((top - low) / (S.floor * k) + 0.4) < 1 ? top : low;
  return { st, kind, n, wide: len / n, g, door: kind !== 3 && len > 7 ? Math.floor(share(gid, DRAW.door) * n) : kind === 3 ? Math.floor(n / 2) : -1, board: BOARDS[st] ?? LINTELS[st] };
}

const f = n => (Number.isFinite(n) ? n : 1e9).toFixed(4);
const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const vec = a => `vec3(${a.map(f).join(', ')})`;

export const STYLE_GLSL = /* glsl */`
  ${CHANCE_GLSL}
  float styleOf(float year, float top, float r, float seed) {
    if (top < ${f(HOUSE_TOP)} && r >= ${f(CORE_R)} && !(year > 0.0 && year < 1919.0 && r < ${f(CENTRE_R)})) return ${f(HOUSE)};
    if (year > 0.0) return year < 1895.0 ? 0.0 : year < 1919.0 ? 1.0 : year < 1948.0 ? 2.0 : year < 1990.0 ? 3.0 : 4.0;
    if (r < ${f(CENTRE_R)} && top < (r < ${f(CORE_R)} ? 34.0 : 25.0)) return seed < 0.45 ? 0.0 : seed < 0.75 ? 1.0 : 2.0;
    return top < 13.0 && seed < 0.4 ? 2.0 : 3.0;
  }
`;

// The rooms behind the shop windows, those of blender/shops.py in its order, and how often each is drawn where nobody
// knows who is there. Where the map does know (web/signs.js), the room is that trade's.
export const SHOPS = ['cafe', 'bakery', 'boutique', 'shoes', 'books', 'gifts', 'jewels', 'wine', 'florist', 'gallery'];
const ROOMS = [0, 2, 2, 4, 8, 9, 1, 3, 4, 5, 0, 0, 9, 6, 2, 1, 5, 3, 7, 4];
// Whose shop is in a bay, for the shader: a small table of the ones near the eye. A key is made of the building, the
// wall's length in decimetres and the bay; three bytes of it say which it is, the fourth byte is the room, plus one.
export const SHOP_TABLE = [64, 16];
export const shopKey = (gid, dm, bay) => chance(gid, dm * 64 + bay);
export function putShop(table, key, room) {
  const n = SHOP_TABLE[0] * SHOP_TABLE[1];
  for (let j = 0; j < 4; j++) {
    const o = ((key + j) & (n - 1)) * 4;
    if (table[o + 3]) continue;
    table.set([key >>> 24, (key >>> 16) & 255, (key >>> 8) & 255, room + 1], o);
    return true;
  }
  return false;
}

// Needs REAL_GLSL (web/real.js), uSun and uNight.
export const WALLS_GLSL = /* glsl */`
  uniform highp sampler2DArray uFacC, uFacN, uShop;   // colour + tint; normal x, normal up, depth, glass; the shops' rooms
  uniform sampler2D uShopAt;                   // whose shop is where, near the eye (putShop)
  ${CHANCE_GLSL}
  // The room of the shop that is known to be in this bay, or -1.
  int shopAt(uint gid, uint dm, uint bay) {
    uint key = chance(gid, dm * 64u + bay);
    ivec3 is = ivec3(key >> 24, (key >> 16) & 255u, (key >> 8) & 255u);
    for (uint j = 0u; j < 4u; j++) {
      uint o = (key + j) & ${SHOP_TABLE[0] * SHOP_TABLE[1] - 1}u;
      ivec4 t = ivec4(texelFetch(uShopAt, ivec2(o % ${SHOP_TABLE[0]}u, o / ${SHOP_TABLE[0]}u), 0) * 255.0 + 0.5);
      if (t.w == 0) return -1;
      if (t.xyz == is) return t.w - 1;
    }
    return -1;
  }
  uniform float uFacOn, uSkyT2;
  const vec4 STYLE_SIZE[7] = vec4[7](${STYLES.map(s => `vec4(${f(s.bay)}, ${f(s.floor)}, ${f(s.ground)}, ${f(s.share)})`).join(', ')});
  const ivec4 STYLE_LAYER[7] = ivec4[7](${STYLES.map(s => `ivec4(${s.a}, ${s.b}, ${s.shop}, ${s.door})`).join(', ')});
  // What shopfronts are painted: iron greys and near blacks, bottle green, navy, oxblood, bronze, oak, cream.
  const vec3 SHOPFRONT[12] = vec3[12](vec3(0.030, 0.032, 0.035), vec3(0.062, 0.064, 0.066), vec3(0.018, 0.017, 0.016), vec3(0.020, 0.045, 0.032), vec3(0.018, 0.028, 0.055), vec3(0.082, 0.017, 0.015),
    vec3(0.075, 0.055, 0.036), vec3(0.200, 0.112, 0.055), vec3(0.150, 0.150, 0.148), vec3(0.540, 0.500, 0.420), vec3(0.620, 0.610, 0.580), vec3(0.036, 0.034, 0.032));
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
  // A shop's room, path-traced in Blender (blender/shops.py): one picture of the walls and what stands against them, one of
  // the furniture and the people, one of the window's display, each taken by the same camera SHOP_EYE before the glass.
  // The eye's own ray runs through the box and reads each picture where it lands, so the three slide past one another.
  // o: metres from the bay's left foot; size: the bay; l: the ray, z into the house; px: metres a pixel covers there.
  const vec3 SHOP_BOX = vec3(3.4, 3.6, 5.2);
  const float SHOP_EYE = 4.2;
  const int ROOMS[20] = int[20](${ROOMS.join(', ')});
  vec4 shopSeen(vec3 p, int layer, bool flip, vec2 px) {
    float k = SHOP_EYE / (SHOP_EYE + p.z);
    vec2 uv = 0.5 + (p.xy / SHOP_BOX.xy - 0.5) * k;
    if (flip) uv.x = 1.0 - uv.x;
    vec2 g = px / SHOP_BOX.xy * k * (1.0 + p.z * 0.15);
    return textureGrad(uShop, vec3(uv, float(layer)), vec2(g.x, 0.0), vec2(0.0, g.y));
  }
  // second: this bay is the shop's other window, seen the other way round and dressed with its neighbour trade's goods.
  vec3 shopBehind(vec2 o, vec2 size, vec3 l, int room, bool second, float seed, vec2 px) {
    vec3 k = vec3(SHOP_BOX.x / size.x, SHOP_BOX.y / clamp(size.y * 0.80, 3.1, 4.1), SHOP_BOX.x / size.x);
    vec3 q = vec3(o, 0.0) * k, r = l * k;
    q.y = clamp(q.y - 0.42, 0.0, SHOP_BOX.y - 0.02);        // a shop's window has its own floor, a step over the pavement
    vec3 inv = 1.0 / (abs(r) + 1e-4);
    float t = min(min((r.x > 0.0 ? SHOP_BOX.x - q.x : q.x) * inv.x, (r.y > 0.0 ? SHOP_BOX.y - q.y : q.y) * inv.y), SHOP_BOX.z * inv.z);
    bool flip = second, dark = uNight > 0.5;
    px *= k.xy;
    // By day a shop is dimmer than its street and its window is lit from both sides; by night it is what lights the pavement.
    float lamps = dark ? mix(0.10, 1.10, step(0.30, seed)) : 0.40 + 0.20 * uOver;
    vec3 day = uSkyE * (0.20 + 0.55 * skyOpen);
    vec3 p = q + r * t;
    vec3 c = shopSeen(p, room * 3, flip, px).rgb * (lamps + day * 0.30 * exp(-p.z * 0.45));
    for (int i = 1; i <= 2; i++) {
      float z = i == 1 ? 2.3 : 0.55, tz = z * inv.z;
      if (tz > t) continue;
      vec4 w = shopSeen(q + r * tz, (i == 2 && second && room < 6 ? room ^ 1 : room) * 3 + i, flip, px);
      c = mix(c, w.rgb * (lamps + day * (i == 1 ? 0.16 : 0.60)), smoothstep(0.08, 0.92, w.a));
    }
    return c;
  }

  // Any other room behind a pane: a box with a floor, a ceiling and furniture, lit by the window it is seen through and by
  // its own lamp. seed, rnd: the room's own.
  vec3 roomBehind(vec2 o, vec2 size, vec3 l, float seed, float rnd) {
    vec3 inv = 1.0 / (abs(l) + 1e-4);
    float tx = (l.x > 0.0 ? size.x - o.x : o.x) * inv.x, ty = (l.y > 0.0 ? size.y - o.y : o.y) * inv.y, tz = 3.9 * inv.z;
    float t = min(min(tx, ty), tz);
    vec3 p = vec3(o, 0.0) + l * t;
    vec3 lamp = mix(vec3(1.0, 0.74, 0.46), vec3(0.92, 0.95, 1.0), step(0.86, rnd));
    float on = uNight > 0.5 ? step(0.60, seed) : step(0.84, seed) * 0.5;
    vec3 day = (uSkyE * 0.26 + uSunE * 0.012) * exp(-p.z * 0.60), c;
    float power = (uNight > 0.5 ? 1.05 : 0.17) * on;
    if (t == tz) {                                             // the back wall
      c = mix(vec3(0.72, 0.68, 0.60), vec3(0.58, 0.62, 0.62), rnd);
      c *= 1.0 - 0.55 * step(p.y, 0.95) * step(0.25, h21(vec2(floor(p.x / 1.1), seed * 40.0)));     // what stands along it
      c = mix(c, vec3(0.30, 0.22, 0.16), step(abs(p.x - size.x * (0.3 + 0.4 * rnd)), 0.32) * step(abs(p.y - 1.75), 0.24));
    } else if (t == ty) c = l.y > 0.0 ? vec3(0.84) : mix(vec3(0.42, 0.29, 0.18), vec3(0.50, 0.49, 0.47), step(0.5, rnd)) * (0.85 + 0.15 * step(0.06, fract(p.x / 0.14)));
    else c = mix(vec3(0.76, 0.72, 0.64), vec3(0.62, 0.66, 0.66), rnd) * 0.92;
    vec3 lit = c * (day + lamp * power * (0.35 + 0.65 * smoothstep(0.0, size.y, p.y)) * 0.8);
    if (t == ty && l.y > 0.0) lit += lamp * on * (uNight > 0.5 ? 3.5 : 1.6) * smoothstep(0.24, 0.12, length((p.xz - vec2(size.x * 0.5, 1.9)) * 0.9));
    return lit;
  }

  // Where the eye's ray meets the baked relief of a bay, near the eye: a window stands a hand and a half inside its wall,
  // and from the pavement one sees its reveal. l: the ray in the wall's axes, z into the house.
  vec2 sunk(vec2 uv, vec2 size, vec3 l, float layer, vec2 gx, vec2 gy, float how) {
    vec2 slope = l.xy / max(l.z, 0.22) / size * 0.75 * how;
    float r = 1.0, r0 = 1.0;
    for (int i = 0; i < 12; i++) {
      r = 1.0 - float(i + 1) / 12.0;
      float h = textureGrad(uFacN, vec3(clamp(uv + slope * (0.6667 - r), 0.002, 0.998), layer), gx, gy).z;
      if (h >= r) {                                          // between the last two steps: halve, and halve again
        for (int k = 0; k < 4; k++) {
          float m = 0.5 * (r + r0);
          if (textureGrad(uFacN, vec3(clamp(uv + slope * (0.6667 - m), 0.002, 0.998), layer), gx, gy).z >= m) r = m; else r0 = m;
        }
        break;
      }
      r0 = r;
    }
    return clamp(uv + slope * (0.6667 - r), 0.002, 0.998);
  }

  // One point of a wall. along, len: metres from the wall's left end and its length; rel, top: metres above the
  // building's foot and the wall's height; n: outward; v: from the eye to the point; vis: the sun that arrives.
  // foot: where the street meets the wall at this point, metres from the building's own ground.
  // look: KIND and PAINT, above.
  vec3 realWall(float along, float len, float rel, float foot, float top, float gid, float style, vec2 look, vec3 n, vec3 v, float vis, vec2 px) {
    look.x = mod(look.x, ${f(COPPER)});
    float storey = floor(look.x / 100.0) * 0.5, type = mod(look.x, 100.0), kind = mod(type, 10.0);
    bool palace = kind > 2.5 && kind < 3.5, shed = kind > 3.5 && kind < 4.5, hall = kind > 6.5;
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
      float door = palace ? floor(nB * 0.5) : floor(share(uint(gid + 0.5), ${DRAW.door}u) * nB);
      bool opens = !palace || h11(floor(len * 10.0 + 0.5) * 0.731 + mod(gid, 997.0)) < 0.45;
      layer = abs(cell.x - door) < 0.5 && len > 7.0 && opens ? L.w : palace ? L.x : L.z;
    }
    // A return or a garden wall is plaster and nothing else; so is a foot the slope has laid bare, in stone.
    bool bare = rel < base, blank = len < 1.7 || top < 2.2 || bare || kind > 0.5 || shed || hall;
    vec2 gx = vec2(px.x / bw, 0.0), gy = vec2(0.0, px.y / (ground ? g : fh));
    vec3 col = plaster;
    vec4 N = vec4(0.5, 0.5, 0.6667, 0.0);
    int room_ = ROOMS[int(seed2 * 19.99)];
    bool second = mod(cell.x, 2.0) > 0.5;
    float lime = 1.0;                                        // how much of this point is plaster or stone, and not paint, wood or iron
    vec3 dir = v / max(d, 1e-3), right = normalize(cross(vec3(0.0, 1.0, 0.0), n));
    if (bare) col = vec3(0.30, 0.28, 0.25) * (0.8 + 0.2 * step(0.08, fract(rel / 0.42)) * h21(floor(vec2(along / 0.9 + 0.5 * floor(rel / 0.42), rel / 0.42))) );
    if (uFacOn > 0.5 && !blank) {
      if (d < 46.0) uv = sunk(uv, vec2(bw, ground ? g - base : fh), vec3(dot(dir, right), dir.y, -dot(dir, n)), float(layer), gx, gy, 1.0 - smoothstep(26.0, 46.0, d));
      vec4 C;
      // Past half a kilometre a window is a pixel or two: one plain look at the right size does what eight sharp ones did.
      if (d < 480.0) { C = textureGrad(uFacC, vec3(uv, float(layer)), gx, gy); N = textureGrad(uFacN, vec3(uv, float(layer)), gx, gy); }
      else {
        float lod = 0.5 * log2(max(gx.x * gy.y, 1e-9)) + log2(float(textureSize(uFacC, 0).x));
        C = textureLod(uFacC, vec3(uv, float(layer)), lod); N = textureLod(uFacN, vec3(uv, float(layer)), lod);
      }
      vec3 own = C.rgb;
      // A shop is two bays wide or three, one colour, with a bare board over it: a type, as the facade is. The names on them
      // are real ones and hang there on their own (web/signs.js).
      int known_ = ground && d < 60.0 ? shopAt(uint(gid + 0.5), uint(len * 10.0 + 0.5), uint(cell.x)) : -1;
      if (ground && st < 3) {
        const vec4 BOARDS[3] = vec4[3](${BOARDS.map(b => `vec4(${b.map(f).join(', ')})`).join(', ')});
        vec4 board = BOARDS[st];
        // A front is often several short walls in a row: the wall's own length tells one from the next.
        float own1 = h11(floor(len * 10.0 + 0.5) * 0.731 + mod(gid, 997.0)), from = floor(own1 * 7.0);
        float shop = floor((cell.x + from) / 2.0) + floor(own1 * 500.0), sr = h21(vec2(shop, gid * 0.913)), sq = h21(vec2(shop + 31.0, gid * 0.377));
        room_ = ROOMS[int(sq * 19.99)];
        second = mod(cell.x + from, 2.0) > 0.5;
        vec3 paint = SHOPFRONT[int(sr * 11.99)];
        vec2 b = (uv - board.xy) / (board.zw - board.xy);
        if (layer == L.z && b.x > 0.0 && b.x < 1.0 && b.y > 0.0 && b.y < 1.0) {
          own = paint * (0.9 + 0.1 * b.y);
        } else if (C.a < 0.2 && layer == L.z && uv.y < board.y + 0.01 && uv.x > board.x - 0.02 && uv.x < board.z + 0.02) own = mix(own, paint * 1.15 + 0.01, 0.8);
      }
      if (known_ >= 0) room_ = known_;
      col = mix(own, C.rgb * plaster, C.a);
      lime = C.a;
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
    if (hall && !bare && len > 1.7) {
      // A hall: a concrete foot, sheet or panels in one colour, a ribbon of glass under the eaves of some, gates along the
      // longer walls. Which has which is typical: the map knows that it is a hall, not what it is clad in.
      float up = rel - foot, soft = max(px.x, px.y), bays = max(1.0, floor(len / 6.0 + 0.5)), bay = len / bays, m = (fract(along / bay) - 0.5) * bay, pick = h11(gid + 5.0);
      if (look.y < 0.5) col = pick < 0.34 ? vec3(0.62, 0.63, 0.63) : pick < 0.52 ? vec3(0.44, 0.46, 0.48) : pick < 0.66 ? vec3(0.58, 0.55, 0.48) : pick < 0.78 ? vec3(0.27, 0.34, 0.42) : pick < 0.90 ? vec3(0.50, 0.47, 0.43) : vec3(0.20, 0.21, 0.23);
      float close_ = 1.0 - smoothstep(0.05, 0.16, soft);
      col *= mix(0.94, 0.86 + 0.16 * smoothstep(0.15, 0.55, abs(fract(along / 0.32) - 0.5)), close_);
      col *= 1.0 - 0.22 * (1.0 - smoothstep(0.035, 0.035 + soft, abs(m) > bay * 0.25 ? bay * 0.5 - abs(m) : abs(m))) * (1.0 - smoothstep(0.1, 0.4, soft));
      col = mix(col, vec3(0.38, 0.37, 0.35), (1.0 - smoothstep(0.7 - soft, 0.7 + soft, up)));
      col = mix(col, col * 0.55, (1.0 - smoothstep(0.42 - soft, 0.42 + soft, top - rel)));                            // the flashing along the eaves
      float high = seed2 < 0.62 ? min(1.5, top * 0.16) : min(3.4, top * 0.34), low = top - 1.1 - high;
      float band = top > 5.0 && len > 9.0 ? smoothstep(low - soft, low + soft, rel) * (1.0 - smoothstep(low + high - soft, low + high + soft, rel)) : 0.0;
      float bar = (1.0 - smoothstep(0.05, 0.05 + soft, abs(fract(along / 1.5) - 0.5) * 1.5)) * (1.0 - smoothstep(0.12, 0.5, soft));
      arch = band * (1.0 - bar);
      col = mix(col, vec3(0.13, 0.14, 0.15), band * bar);
      float own = h21(vec2(floor(along / bay), floor(len * 10.0) + mod(gid, 997.0)));
      float gate = len > 14.0 && own < 0.26 ? (1.0 - smoothstep(2.0 - soft, 2.0 + soft, abs(m))) * (1.0 - smoothstep(min(4.2, top * 0.6) - soft, min(4.2, top * 0.6) + soft, up)) : 0.0;
      float door = len > 14.0 && own > 0.86 ? (1.0 - smoothstep(1.0 - soft, 1.0 + soft, abs(m))) * (1.0 - smoothstep(2.3 - soft, 2.3 + soft, up)) : 0.0;
      col = mix(col, mix(vec3(0.55, 0.56, 0.56), vec3(0.17, 0.24, 0.34), step(0.13, own)) * mix(0.92, 0.80 + 0.20 * smoothstep(0.02, 0.05, abs(fract(up / 0.55) - 0.5)), close_), gate);
      col = mix(col, vec3(0.10, 0.11, 0.12), door);
      kind = 2.0;                                            // from here on its glass is one large pane, as a church's
    }
    float near = 1.0 - smoothstep(260.0, 520.0, d);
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
    // A gable (no length, web/worker.js) ends at the slope of its roof and not at one height: it has no cornice, only plaster.
    float t = len > 0.05 ? top - rel : 9.0;
    float ao = mix(0.62, 1.0, smoothstep(0.0, 1.1, t)) * mix(0.70, 1.0, smoothstep(0.0, 1.6, abs(rel - foot)));
    if (st < 2 && kind < 0.5 && t < 0.62 && top > 7.0) {
      col = mix(plaster, vec3(0.80, 0.78, 0.73), 0.7) * (0.80 + 0.20 * step(0.17, fract(t * 3.4)));
      glass = 0.0; ao = mix(0.75, 1.0, t / 0.62);
    }
    if (near > 0.0) {
      float grime = h21(floor(vec2(along * 1.7, 3.0))) * 0.5 + 0.5 * h21(floor(vec2(along * 5.0, rel * 0.6)));
      col *= 1.0 - 0.10 * near * grime * smoothstep(0.0, top, t + 1.0) * (1.0 - glass);
      col *= mix(1.0, 0.90 + 0.13 * wNoise(vec2(along + gid, rel) / 2.7) + 0.07 * wNoise(vec2(along - gid, rel * 0.35) * 2.3), near * (1.0 - glass));
    }
    // Close to, plaster is not paint: a trowel's grain, hairline stains, and the zinc pipe that brings the roof's rain down.
    float hand = (1.0 - smoothstep(9.0, 38.0, d)) * (1.0 - glass) * lime;
    if (hand > 0.0) {
      vec2 m = vec2(along + gid * 0.17, rel);
      float g1 = wNoise(m * 21.0), g2 = wNoise(m * 57.0), g3 = wNoise(m * vec2(3.1, 0.7));
      col *= 1.0 + hand * (0.05 * (g1 - 0.5) + 0.06 * (g2 - 0.5) - 0.13 * smoothstep(0.62, 0.95, g3));
      nn = normalize(nn + hand * 0.07 * (right * (g2 - 0.5) + vec3(0.0, g1 - 0.5, 0.0)));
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
    if (lime < 0.99 && glass < 0.99) {                       // oil paint and lacquer have a skin that takes the sky
      vec3 r = reflect(dir, nn);
      float f = 0.03 + 0.34 * pow(1.0 - clamp(-dot(dir, nn), 0.0, 1.0), 4.0);
      lit = mix(lit, mix(houseLight(), skyLin(vec3(r.x, abs(r.y), r.z)), smoothstep(-0.05, 0.45, r.y) * skyOpen), f * (1.0 - lime) * near * 0.8);
      lit += uSunE * pow(max(dot(r, uSun), 0.0), 60.0) * vis * self * 0.16 * (1.0 - lime);
    }
    // Glass: the room behind it, the street and the sky in it by the angle, and its lamps after dark.
    if (glass > 0.01) {
      float fine = 1.0 - smoothstep(70.0, 170.0, d);
      vec3 pane = normalize(n + right * (h21(cell * 2.3 + gid) - 0.5) * 0.030 + vec3(0.0, (h21(cell * 3.1 + gid) - 0.5) * 0.022, 0.0));
      vec3 r = reflect(dir, pane);
      float cosT = clamp(-dot(dir, pane), 0.0, 1.0), fres = 0.085 + 0.90 * pow(1.0 - cosT, 4.6);
      float afar = smoothstep(620.0, 860.0, d);                // there the panes hold the street's mean and the sky
      vec3 env = mix(uSkyE * 0.13 + uSunE * 0.05 * max(dot(-n, uSun), 0.0), skyLin(r), smoothstep(-0.05, 0.75, r.y));
      if (afar < 1.0) env = mix(acrossTheStreet(vec2(along, rel - foot), vec3(dot(r, right), r.y, dot(r, n)), r, gid, n, 0.02 + (px.x + px.y) * 0.4), env, afar);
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
        room = mix(room, ground && !palace && st != 3 && st != 5 ? shopBehind(uv * size, size, in_, room_, second, colRand, px) : roomBehind(uv * size, size, in_, colRand, bayRand), fine);
      }
      room = mix(room, cloth, hang);
      if (st == 6) { vec3 t = plaster / max(dot(plaster, vec3(0.33)), 0.05); env *= mix(vec3(1.0), t, 0.6); fres = max(fres, 0.42); }
      float sunny = pow(max(dot(r, uSun), 0.0), 420.0) * vis;
      lit = mix(lit, mix(room * 0.88, env, fres) + uSunE * sunny * 5.0, glass);
    }
    return lit;
  }

  // A roof: its photographed mean colour where the city has one, or the photograph itself (seen, in alpha how much of it),
  // with its own courses near the eye.
  vec3 realRoof(vec3 base, bool photo, vec4 seen, vec3 p, vec3 n, float gid, float look, float d, float vis, vec2 px) {
    float pitched = 1.0 - smoothstep(0.93, 0.985, n.y);
    vec3 clay = mix(vec3(0.36, 0.135, 0.075), vec3(0.47, 0.20, 0.115), h11(gid + 5.0));
    vec3 felt = vec3(0.23, 0.225, 0.215) * (0.75 + 0.5 * h11(gid + 9.0));
    // The photograph's mean holds a roof's shade and its moss with its clay: give the clay its colour back.
    float lum = dot(base, vec3(0.3, 0.6, 0.1));
    vec3 own = max(vec3(0.0), mix(vec3(lum), base * vec3(1.06, 0.97, 0.90), 1.0 + 0.9 * smoothstep(1.05, 1.5, base.r / max(base.b, 0.01))));
    // Until the roofs' colours are in, a roof drawn flat from afar is most likely clay as well.
    vec3 c = photo ? own : mix(felt, clay, max(pitched, uFoto > 0.5 ? 0.0 : step(h11(gid + 3.0), 0.8)));
    c = mix(c, seen.rgb, seen.a);
    float near = 1.0 - smoothstep(60.0, 260.0, d);
    // Which way the slope runs, in steps: the normal comes from differences between pixels, and half a kilometre from the
    // origin its last digits would shake every course of tiles by half a tile.
    float turn = floor(atan(n.z, n.x) * 81.4873 + 0.5) / 81.4873, steep = max(0.3, floor(n.y * 64.0 + 0.5) / 64.0);
    vec2 down = vec2(cos(turn), sin(turn));
    if (look >= ${f(COPPER)}) {
      // Copper gone green, in sheets with standing seams that run down the slope, streaked by the rain.
      float across = dot(p.xz, vec2(-down.y, down.x)), seam = abs(fract(across / 0.6) - 0.5);
      c = mix(mix(vec3(0.22, 0.32, 0.235), vec3(0.35, 0.455, 0.345), wNoise(vec2(across * 1.7, p.y * 0.25))), seen.rgb, seen.a);
      c *= mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 0.06, 0.5 - seam), near * pitched);
    } else if (near > 0.0) {
      float row = dot(p.xz, down) / steep / 0.34, colm = dot(p.xz, vec2(-down.y, down.x)) / 0.22;
      float tile = h21(vec2(floor(colm + 0.5 * mod(floor(row), 2.0)), floor(row)));
      c *= mix(1.0, (0.80 + 0.34 * tile) * (0.72 + 0.28 * smoothstep(0.0, 0.25, fract(row))), near * pitched);
      c *= mix(1.0, 0.80 + 0.26 * wNoise(p.xz / 1.9) + 0.14 * wNoise(p.xz * 2.3), near * (1.0 - pitched));
    }
    return c * realLight(n, vis, 1.0);
  }
`;

export const wallUniforms = () => ({ uFacC: { value: null }, uFacN: { value: null }, uShop: { value: null }, uShopAt: { value: null }, uFacOn: { value: 0 }, uSkyT2: { value: 0 } });

// The three atlases (blender/facades.py) as two texture arrays: colour with the plaster's tint in alpha, and normal,
// depth and glass together. A small screen takes them at half size.
export async function loadFacades(THREE, base, uniforms, { size = 512, anisotropy = 4 } = {}) {
  const G = 4, side = size * G;
  const pixels = async name => {
    const res = await steady(`${base}${name}`);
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
  uniforms.uFacOn.value = 1;
}

// The shops' rooms (blender/shops.py): a row of the sheet is a room, its three squares the room, its middle and its window.
export async function loadShops(THREE, base, uniforms, { size = 512, anisotropy = 4 } = {}) {
  const w = size * 3, h = size * SHOPS.length;
  const pixels = async (name, cols) => {
    const res = await steady(`${base}${name}`);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size * cols, h) : Object.assign(document.createElement('canvas'), { width: size * cols, height: h });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, size * cols, h);
    bmp.close?.();
    return g.getImageData(0, 0, size * cols, h).data;
  };
  const [col, out] = await Promise.all([pixels('shops.webp', 3), pixels('shops-alpha.webp', 2)]);
  const a = new Uint8Array(size * size * 4 * SHOPS.length * 3);
  for (let r = 0, o = 0; r < SHOPS.length; r++) {
    for (let l = 0; l < 3; l++) for (let y = 0; y < size; y++) {        // the texture's first row is the floor
      const row = (r + 1) * size - 1 - y;
      let i = (row * w + l * size) * 4, k = (row * size * 2 + (l - 1) * size) * 4;
      for (let x = 0; x < size; x++, i += 4, k += 4, o += 4) { a[o] = col[i]; a[o + 1] = col[i + 1]; a[o + 2] = col[i + 2]; a[o + 3] = l ? out[k] : 255; }
    }
    if (r % 3 === 2) await new Promise(done => setTimeout(done));      // the page stays alive while the sheet is cut
  }
  const t = new THREE.DataArrayTexture(a, size, size, SHOPS.length * 3);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  uniforms.uShop.value = t;
}
