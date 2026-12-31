// What stands upright along the streets: the lamps, by day as by night, and on Ban Jelačić Square its white masts with
// their globes and flags and the clock at its west end. Where they stand and what each one is, web/lamps.js tells; how they
// are made is modelled here, the white cast iron to the photographs on the cards of the square's own monuments and
// houses, the clock to its shadow in the city's photograph. Which flags hang there changes with the day: these carry the
// city's own, as in the photograph.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';
import { builder, paintOf, geometryOf } from './furniture.js';
import { LAMP, MASTS, FLAGS, HUNG, CLOCK, TROUGHS, lampAt } from './lamps.js';
import { FRONT } from './trg.js';

const WHITE = [0.60, 0.60, 0.575], DARK = [0.022, 0.034, 0.028], STONE = [0.150, 0.142, 0.132], ZINC = [0.205, 0.210, 0.215], MILK = [1, 1, 1];
const SINCE = 1995, STEP = 15;                                                    // the year from which the streets are these; metres between two looks round
const FAR = [250, 170, 190, 200, 900, 900], MOST = [420, 160, 70, 90, MASTS.length, FLAGS.length];     // by kind (web/lamps.js LAMP): how far off, how many
const TOP = 10.7, LONG = 5.9, WIDE = 1.15;                                        // metres: a banner's upper edge, its length and width

// The cast iron all white posts share: a flared foot, a collar, a bulb. k: how much larger than the small lamp's.
const footOf = (y, k = 1) => [[0.165, 0], [0.175, 0.05], [0.150, 0.11], [0.108, 1.00], [0.108, 1.00], [0.135, 1.03], [0.138, 1.10], [0.088, 1.16], [0.084, 1.27], [0.106, 1.32], [0.104, 1.39], [0.062, 1.47]].map(([r, h]) => [r * k, y + h * k]);
const stone = b => {                                                             // the round seat of stone it all stands on, and the pier in its middle
  b.turned(0, 0, 0, [[0.84, -0.30], [0.84, 0.40], [0.80, 0.44], [0.80, 0.44], [0.24, 0.46]], STONE, 0, 8, Math.PI / 8);
  b.box([0, 0.70, 0], [0.44, 0.52, 0.44], STONE);
};
const basket = (b, x, y, z, r = 0.30) => { b.ball(x, y, z, r, MILK, 14, 9, 6, 0.72); };
const mast = b => {
  stone(b);
  b.turned(0, 0, 0, footOf(0.95, 1.12), WHITE, 2, 12);
  b.turned(0, 0, 0, [[0.070, 2.60], [0.066, 4.0], [0.046, 10.55], [0.075, 10.62], [0.080, 10.72], [0.050, 10.80], [0.050, 10.98], [0.090, 11.05], [0.096, 11.16], [0.046, 11.26], [0.030, 11.40]], WHITE, 2, 10);
};
const MODELS = [
  // A steel mast with its arm over the carriageway and a flat head under it.
  b => {
    b.turned(0, 0, 0, [[0.100, -0.2], [0.095, 1.15], [0.095, 1.15], [0.074, 1.20], [0.044, 9.0]], ZINC, 2, 7);
    b.bar([0, 8.92, 0], [1.15, 9.18, 0], 0.030, ZINC, 2, 5);
    b.box([1.46, 9.20, 0], [0.66, 0.085, 0.26], [0.10, 0.105, 0.11], 2);
    b.box([1.50, 9.155, 0], [0.46, 0.012, 0.20], WHITE, 13, 'y');
  },
  // A low one for paths and parks: a post and a light under its lid.
  b => {
    b.turned(0, 0, 0, [[0.060, -0.2], [0.058, 0.8], [0.058, 0.8], [0.042, 0.84], [0.034, 4.2]], DARK, 2, 7);
    b.turned(0, 0, 0, [[0.05, 4.20], [0.11, 4.24], [0.13, 4.50]], MILK, 13, 10);
    b.turned(0, 0, 0, [[0.27, 4.50], [0.27, 4.53], [0.10, 4.62], [0.001, 4.64]], DARK, 2, 12);
  },
  // The Upper Town's gas lantern: four panes wider at the top, a lid with its chimney.
  b => {
    b.turned(0, 0, 0, [[0.165, -0.2], [0.165, 0.10], [0.130, 0.16], [0.120, 0.55], [0.145, 0.60], [0.090, 0.70], [0.072, 1.10], [0.085, 1.14], [0.056, 1.22], [0.040, 2.70], [0.066, 2.74], [0.066, 2.80], [0.032, 2.86], [0.030, 3.02]], DARK, 2, 10);
    b.bar([-0.30, 2.62, 0], [0.30, 2.62, 0], 0.014, DARK, 2, 5);                    // where the lamplighter leans his ladder
    const lo = 0.115, hi = 0.195, y0 = 3.06, y1 = 3.50;
    for (let k = 0; k < 4; k++) {
      const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2), at = (u, v, y) => [u * c - v * s, y, u * s + v * c];
      b.quad([at(lo, lo, y0), at(lo, -lo, y0), at(hi, -hi, y1), at(hi, hi, y1)], [c * 0.98, -0.18, s * 0.98], MILK, 13);
      b.bar(at(lo, lo, y0), at(hi, hi, y1), 0.013, DARK, 2, 4);
      b.bar(at(hi, hi, y1), at(hi, -hi, y1), 0.018, DARK, 2, 4); b.bar(at(lo, lo, y0), at(lo, -lo, y0), 0.013, DARK, 2, 4);
      b.quad([at(hi + 0.03, hi + 0.03, y1), at(hi + 0.03, -hi - 0.03, y1), at(0.06, -0.06, y1 + 0.17), at(0.06, 0.06, y1 + 0.17)], [c * 0.72, 0.69, s * 0.72], DARK, 2);
    }
    b.turned(0, 0, 0, [[0.075, y1 + 0.16], [0.075, y1 + 0.24], [0.100, y1 + 0.26], [0.02, y1 + 0.34], [0.001, y1 + 0.40]], DARK, 2, 8);
  },
  // A post with one globe and two baskets of geraniums, on its round seat of stone.
  b => {
    stone(b);
    b.turned(0, 0, 0, [...footOf(0.95), [0.052, 2.95], [0.040, 3.70], [0.056, 3.74], [0.056, 3.80], [0.036, 3.84], [0.036, 3.98], [0.072, 4.02], [0.072, 4.07]], WHITE, 2, 12);
    b.ball(0, 4.31, 0, 0.26, MILK, 13, 16, 10);
    for (const s of [-1, 1]) { b.bar([0, 3.72, 0], [0.34 * s, 4.02, 0], 0.010, WHITE, 2, 4); basket(b, 0.42 * s, 3.52, 0); b.bar([0.34 * s, 4.02, 0], [0.42 * s, 3.66, 0], 0.005, WHITE, 2, 3); }
  },
  // The square's tall one: five globes at its head.
  b => {
    mast(b);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      b.bar([0, 11.20, 0], [0.62 * x, 11.42, 0.62 * z], 0.030, WHITE, 2, 6); b.bar([0.62 * x, 11.42, 0.62 * z], [1.04 * x, 11.44, 1.04 * z], 0.026, WHITE, 2, 6);
      b.turned(1.04 * x, 0, 1.04 * z, [[0.05, 11.44], [0.085, 11.54]], WHITE, 2, 8);
      b.ball(1.04 * x, 11.74, 1.04 * z, 0.215, MILK, 13, 12, 8);
    }
    b.turned(0, 0, 0, [[0.030, 11.38], [0.030, 11.86], [0.075, 11.92]], WHITE, 2, 8);
    b.ball(0, 12.12, 0, 0.215, MILK, 13, 12, 8);
  },
  // And the one between, for a flag: two globes low down, two baskets, a yard at the top.
  b => {
    mast(b);
    b.turned(0, 0, 0, [[0.030, 11.38], [0.020, 12.6], [0.001, 12.64]], WHITE, 2, 6);
    b.bar([-0.36, 2.70, 0], [0.36, 2.70, 0], 0.016, WHITE, 2, 5);
    for (const s of [-1, 1]) { b.turned(0.30 * s, 0, 0, [[0.03, 2.70], [0.06, 2.75]], WHITE, 2, 8); b.ball(0.30 * s, 2.90, 0, 0.165, MILK, 13, 12, 8); b.bar([0, 3.40, 0], [0.32 * s, 3.62, 0], 0.009, WHITE, 2, 4); basket(b, 0.38 * s, 3.24, 0, 0.21); }
    b.bar([0, TOP, 0], [WIDE + 0.10, TOP, 0], 0.022, WHITE, 2, 5);
  },
];
// The clock: x to its face. Two tubes in a block of stone, a round case a hand deep with a face either side.
function clockOf(b) {
  const Y = CLOCK.high, R = 0.92, D = 0.17;
  b.box([0, 0.16, 0], [0.70, 0.62, 1.70], STONE);
  for (const z of [-0.52, 0.52]) b.turned(0, 0, z, [[0.075, 0.4], [0.075, Y - 0.72]], WHITE, 2, 12);
  for (const y of [1.2, 3.1]) b.bar([0, y, -0.52], [0, y, 0.52], 0.040, WHITE, 2, 8);
  const n = 40, p = (t, r, x) => [x, Y + r * Math.sin(t), -r * Math.cos(t)];
  for (let k = 0; k < n; k++) {
    const s = k / n * 2 * Math.PI, t = (k + 1) / n * 2 * Math.PI, m = (s + t) / 2;
    b.quad([p(s, R, -D), p(s, R, D), p(t, R, D), p(t, R, -D)], [0, Math.sin(m), -Math.cos(m)], WHITE, 2);
    for (const e of [-1, 1]) b.quad([p(s, R, D * e), p(t, R, D * e), p(t, R - 0.07, D * e), p(s, R - 0.07, D * e)], [e, 0, 0], WHITE, 2);
  }
  const f = R - 0.07;                                                            // each face the right way round for whoever stands before it
  for (const e of [-1, 1]) b.quad([[e * (D - 0.02), Y - f, e * f], [e * (D - 0.02), Y - f, -e * f], [e * (D - 0.02), Y + f, -e * f], [e * (D - 0.02), Y + f, e * f]], [e, 0, 0], MILK, 15);
}
// A trough of granite, x along it: box clipped to a cushion, with a few geraniums in it.
function troughOf(b) {
  const L = 9.4, S = [0.27, 0.262, 0.25];
  b.box([0, 0.10, 0], [L, 0.80, 0.74], S, 0, 'xXzZ');
  for (const z of [-0.31, 0.31]) b.box([0, 0.515, z], [L + 0.06, 0.07, 0.16], S, 0, 'xXYyzZ');
  for (const x of [-1, 1]) b.box([x * (L / 2 - 0.05), 0.515, 0], [0.16, 0.07, 0.46], S, 0, 'xXYy');
  const green = [0.030, 0.075, 0.050], ring = [[-0.24, 0.44], [-0.27, 0.66], [-0.16, 0.82], [0.16, 0.82], [0.27, 0.66], [0.24, 0.44]], n = 9, l = L - 0.3;
  for (let k = 0; k < n; k++) for (let j = 0; j + 1 < ring.length; j++) {
    const [z0, y0] = ring[j], [z1, y1] = ring[j + 1], d = Math.hypot(z1 - z0, y1 - y0), a = (k / n - 0.5) * l, c = ((k + 1) / n - 0.5) * l;
    b.quad([[a, y0, z0], [c, y0, z0], [c, y1, z1], [a, y1, z1]], [0, (z1 - z0) / d, -(y1 - y0) / d], green, 10);
  }
  for (const x of [-1, 1]) b.quad([[x * l / 2, 0.44, -0.24 * -x], [x * l / 2, 0.44, 0.24 * -x], [x * l / 2, 0.80, 0.18 * -x], [x * l / 2, 0.80, -0.18 * -x]], [x, 0, 0], green, 10);
  for (let k = 0; k < 6; k++) b.ball((k / 5 - 0.5) * (l - 1.2), 0.72, 0.05 * (k % 2 ? 1 : -1), 0.22, MILK, 14, 10, 6, 0.75);
}

// ---------- flags ----------
// A banner hangs from its yard and gives way to the wind: every row of it leans a little more than the one above.
const FLAG_VERT = /* glsl */`
  in vec4 aAt;                 // where its yard meets the mast, and which way the yard points
  in vec2 aHow;                // which flag, and its own chance
  in vec4 aCut;                // how wide, how long, how steeply its yard falls, how stiffly it stands out
  uniform float uNow, uBlow;
  out vec3 vW, vN;
  out vec2 vUv;
  flat out float vWhich, vLong;
  void main() {
    float s = position.y, t = position.x, u = uNow * (0.8 + 0.5 * uBlow) + aHow.y * 40.0;
    vec2 along = vec2(cos(aAt.w), sin(aAt.w)), out_ = vec2(-along.y, along.x);
    float gust = uBlow * (0.55 + 0.30 * sin(u * 0.47) + 0.15 * sin(u * 1.13 + 2.0));
    vec2 fall = vec2(0.0);
    float lean = 0.0, side = 0.0;
    for (int i = 0; i < 8; i++) {                     // down the cloth in eight steps, as far as this row
      float q = (float(i) + 0.5) / 8.0 * s;
      lean = aCut.w + gust * (0.15 + 0.75 * q) * (1.0 - 0.5 * aCut.w) + 0.16 * uBlow * sin(7.0 * q - 3.1 * u + 1.5 * t) * q;
      side = 0.30 * gust * q + 0.10 * uBlow * sin(4.0 * q - 1.7 * u);
      fall += vec2(sin(lean), -cos(lean)) * (aCut.y / 8.0 * s);
    }
    float fold = 0.055 * uBlow * sin(9.0 * t + 5.0 * s - 2.3 * u) * smoothstep(0.0, 0.25, s);
    vec2 way = normalize(out_ + along * 0.55);        // the wind comes over the shoulder of the yard
    vec3 p = aAt.xyz + vec3(along.x * cos(aCut.z), sin(aCut.z), along.y * cos(aCut.z)) * (t * aCut.x) + vec3(along.x, 0.0, along.y) * side + vec3(way.x, 0.0, way.y) * (fall.x + fold) + vec3(0.0, fall.y, 0.0);
    vN = normalize(vec3(out_.x, 0.0, out_.y) * cos(lean) + vec3(0.0, sin(lean), 0.0) + vec3(along.x, 0.0, along.y) * 0.45 * uBlow * cos(9.0 * t + 5.0 * s - 2.3 * u));
    vW = p; vUv = vec2(t, s); vWhich = aHow.x; vLong = aCut.y / aCut.x / 5.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const FLAG_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  uniform sampler2D uFlags;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vW, vN;
  in vec2 vUv;
  flat in float vWhich, vLong;
  out vec4 o;
  #define gl_FragColor o
  void main() {
    vec3 eye = vW - cameraPosition, dir = normalize(eye), n = normalize(vN);
    bool back = dot(n, dir) > 0.0;
    if (back) n = -n;
    // The picture is five times as long as it is wide, its arms in the middle: a shorter flag shows that much of it.
    vec3 c = texture(uFlags, vec2((vWhich + clamp(vUv.x, 0.01, 0.99)) / 4.0, 1.0 - mix(vUv.y, 0.459 + (vUv.y - 0.5) * vLong, step(vLong, 0.9)))).rgb;
    // Thin cloth: the sun on its far side shines through it.
    vec2 s = vec2(mapShadow(vW, n).x, 0.0);
    vec3 lit = c * realLight(n, s.x, 1.0) + c * uSunE * max(-dot(n, uSun), 0.0) * 0.30 * s.x;
    o = vec4(aerial(lit, eye), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// The flags as they hang, drawn once: Zagreb's (its arms on blue), Croatia's, the Union's, and Croatia's as it flies from a
// staff, its arms turned with it.
function flagsOf(THREE) {
  const W = 192, H = 960, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 4 * W; c.height = H;
  const star = (x, y, r, points = 5, inner = 0.4) => { g.beginPath(); for (let i = 0; i < 2 * points; i++) { const a = (i / points - 0.5) * Math.PI, k = i % 2 ? r * inner : r; g.lineTo(x + k * Math.cos(a), y + k * Math.sin(a)); } g.closePath(); g.fill(); };
  const shield = (x, y, w, h) => { g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w / 2, y + h * 0.5); g.quadraticCurveTo(x + w / 2, y + h * 0.86, x, y + h); g.quadraticCurveTo(x - w / 2, y + h * 0.86, x - w / 2, y + h * 0.5); g.closePath(); };
  // Zagreb: three white towers and a wall with open golden doors on a green hill, a golden star and a silver moon over them.
  g.fillStyle = '#0a5cad'; g.fillRect(0, 0, W, H);
  g.save(); shield(W / 2, 360, 132, 158); g.fillStyle = '#d9a721'; g.fill(); shield(W / 2, 367, 119, 143); g.fillStyle = '#1470c4'; g.fill(); g.clip();
  g.fillStyle = '#2f8a3c'; g.beginPath(); g.ellipse(W / 2, 524, 88, 58, 0, 0, 7); g.fill();
  g.fillStyle = '#f4f2ea'; g.fillRect(W / 2 - 38, 436, 76, 36);
  for (const [x, w, y] of [[-34, 15, 416], [0, 19, 400], [34, 15, 416]]) { g.fillRect(W / 2 + x - w / 2, y, w, 472 - y); g.fillRect(W / 2 + x - w / 2 - 2, y - 4, w + 4, 5); g.beginPath(); g.moveTo(W / 2 + x - w / 2 - 2, y - 4); g.lineTo(W / 2 + x, y - 19); g.lineTo(W / 2 + x + w / 2 + 2, y - 4); g.fill(); }
  g.fillStyle = '#d9a721'; g.fillRect(W / 2 - 6, 446, 12, 26); star(W / 2 - 38, 389, 11, 6, 0.55);
  g.fillStyle = '#eceae2'; g.beginPath(); g.arc(W / 2 + 38, 389, 10, 0, 7); g.fill(); g.fillStyle = '#1470c4'; g.beginPath(); g.arc(W / 2 + 43, 387, 9, 0, 7); g.fill();
  g.restore();
  // Croatia: the red to the left where it hangs, the chequered shield under its five small ones.
  for (const at of [1, 3]) for (const [k, colour] of ['#c8102e', '#f5f5f2', '#1d3b8b'].entries()) { g.fillStyle = colour; g.fillRect(at * W + k * W / 3, 0, W / 3 + 1, H); }
  for (const flown of [0, 1]) {
  g.save(); if (flown) { g.translate(3.5 * W, 441); g.rotate(-Math.PI / 2); g.translate(-1.5 * W, -441); }
  g.save(); shield(1.5 * W, 380, 100, 122); g.clip(); for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) { g.fillStyle = (a + b) % 2 ? '#f5f5f2' : '#c8102e'; g.fillRect(1.5 * W - 50 + a * 20, 380 + b * 20.4, 20.5, 21); } g.restore();
  for (const [k, colour] of ['#5a9bd5', '#1d3b8b', '#5a9bd5', '#4a8fd0', '#1d3b8b'].entries()) { g.fillStyle = colour; g.fillRect(1.5 * W - 48 + k * 19.6, 354 - 4 * (k % 2), 17, 24); }
  g.restore();
  }
  // The Union: twelve golden stars.
  g.fillStyle = '#123a94'; g.fillRect(2 * W, 0, W, H); g.fillStyle = '#f7c600';
  for (let k = 0; k < 12; k++) star(2.5 * W + 56 * Math.sin(k * Math.PI / 6), 440 - 56 * Math.cos(k * Math.PI / 6), 11);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const FLAG = { zagreb: 0, croatia: 1, union: 2, flown: 3 };

// lamps(): x, z of every lamp the real look has, or null while they are counted (web/roads-layer.js); street(x, z): what
// lampAt wants to know of the street there, with the way to its middle (dx, dz); taken(x, z): a house or a carriageway
// stands there; raised: how far a platform lifts; hour(): the hour whose light the map shows; wind(): 0 to 1.
export function makePosts({ THREE, uniforms, surfaceAt, lamps, known = 0, street, taken = () => false, raised = () => 0, hour = () => 12, wind = () => 0.6, small = false }) {
  const group = new THREE.Group(), own = { uBlow: { value: 0.6 }, uFlags: { value: null } };
  group.name = 'posts'; group.visible = false;
  const iron = paintOf(THREE, uniforms, true), along = Math.atan2(-FRONT[0], FRONT[1]);          // the square's long axis, as the masts' arms point
  const many = (name, fill, cap) => {
    const b = builder();
    fill(b);
    const mesh = new THREE.InstancedMesh(geometryOf(THREE, b), iron, cap), how = new THREE.InstancedBufferAttribute(new Float32Array(2 * cap), 2);
    mesh.geometry.setAttribute('aHow', how);
    mesh.name = `post-${name}`; mesh.frustumCulled = false; mesh.count = 0; mesh.layers.enable(STILL_LAYER);
    group.add(mesh);
    return { mesh, how, cap };
  };
  const kinds = MODELS.map((fill, k) => many(Object.keys(LAMP)[k], fill, Math.round(MOST[k] * (small && k < 4 ? 0.5 : 1)))), clock = many('clock', clockOf, 1), troughs = many('trough', troughOf, TROUGHS.length), all = [...kinds, clock, troughs];
  const ALL = FLAGS.length + HUNG.length, cloth = new THREE.InstancedBufferGeometry(), GRID = [4, 22], xy = [], idx = [];
  for (let j = 0; j <= GRID[1]; j++) for (let i = 0; i <= GRID[0]; i++) xy.push(i / GRID[0], j / GRID[1], 0);
  for (let j = 0; j < GRID[1]; j++) for (let i = 0; i < GRID[0]; i++) { const a = j * (GRID[0] + 1) + i, b = a + GRID[0] + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  cloth.setAttribute('position', new THREE.BufferAttribute(new Float32Array(xy), 3)); cloth.setIndex(idx);
  const flagAt = new THREE.InstancedBufferAttribute(new Float32Array(4 * ALL), 4), flagHow = new THREE.InstancedBufferAttribute(new Float32Array(2 * ALL), 2), flagCut = new THREE.InstancedBufferAttribute(new Float32Array(4 * ALL), 4);
  cloth.setAttribute('aAt', flagAt); cloth.setAttribute('aHow', flagHow); cloth.setAttribute('aCut', flagCut); cloth.instanceCount = 0;
  own.uFlags.value = flagsOf(THREE);
  const flags = new THREE.Mesh(cloth, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, side: THREE.DoubleSide }));
  flags.name = 'flags'; flags.frustumCulled = false;
  group.add(flags);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), p = new THREE.Vector3(), what = new Map();
  const seed = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  function put(k, x, z, turn, scale, number) {
    const { mesh, how, cap } = k, n = mesh.count;
    if (n >= cap) return;
    mesh.setMatrixAt(n, m.compose(p.set(x, surfaceAt(x, z) + raised(x, z), z), q.setFromAxisAngle(up, -turn), size.set(scale < 1 ? 0.8 : 1, scale, scale < 1 ? 0.8 : 1)));
    how.array[2 * n] = number; how.array[2 * n + 1] = seed(x, z);
    mesh.count = n + 1;
  }
  const dry = () => { for (const { mesh, how } of all) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; how.needsUpdate = true; } };
  // What each lamp near (x, z) is, found once.
  function whatIs(i, x, z) {
    let w = what.get(i);
    if (w !== undefined) return w;
    const s = street(x, z);
    w = lampAt(x, z, s);
    if (w) w.turn = s ? Math.atan2(s.dz, s.dx) : seed(x, z) * 6.28;
    what.set(i, w);
    return w;
  }
  const far = small ? 0.65 : 1, close = [];
  function stand(x, z) {
    for (const k of all) k.mesh.count = 0;
    const l = lamps(), r = FAR[0] * far;
    close.length = 0;
    if (l) for (let i = 0; i < l.length; i += 2) { const d = (l[i] - x) ** 2 + (l[i + 1] - z) ** 2; if (d < r * r) close.push([d, i]); }
    close.sort((a, b) => a[0] - b[0]);
    for (const [d, i] of close) {
      const w = whatIs(i, l[i], l[i + 1]);
      if (!w || d > (FAR[w.kind] * far) ** 2 || i >= known && taken(l[i], l[i + 1])) continue;       // only those nobody mapped give way
      put(kinds[w.kind], l[i], l[i + 1], w.turn, w.size, w.number);
    }
    const away = Math.hypot(x - 10, z);
    if (away < FAR[LAMP.mast]) {
      for (const [a, b] of MASTS) put(kinds[LAMP.mast], a, b, along, 1, 0);
      for (const [a, b] of FLAGS) put(kinds[LAMP.flag], a, b, along, 1, 0);
      for (const [a, b] of TROUGHS) put(troughs, a, b, along, 1, 0);
      put(clock, CLOCK.x, CLOCK.z, along, 1, 0);
    }
    let n = 0;
    const hang = (a, b, up, turn, which, ...cut) => { flagAt.setXYZW(n, a, surfaceAt(a, b) + up, b, turn); flagHow.setXY(n, FLAG[which], seed(a, b)); flagCut.setXYZW(n, ...cut); n++; };
    if (away < FAR[LAMP.mast]) for (const [a, b] of FLAGS) hang(a, b, TOP, along, 'zagreb', WIDE, LONG, 0, 0);
    for (const [a, b, up, turn, fall, which, wide, long_, stiff] of HUNG) if (Math.hypot(x - a, z - b) < FAR[LAMP.flag]) hang(a, b, up, turn, which, wide, long_, fall, stiff);
    flagAt.needsUpdate = flagHow.needsUpdate = flagCut.needsUpdate = true;
    cloth.instanceCount = n; flags.visible = n > 0;
    dry();
  }
  let at = null, relief = null, told = -1, had = null;
  return {
    group,
    get drawn() { return Object.fromEntries(all.map(({ mesh }) => [mesh.name.slice(5), mesh.count])); },
    again() { at = null; },                               // the houses are known now, or others
    step(camera) {
      group.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= SINCE && camera.position.y < 520;
      if (!group.visible) return;
      const { x, z } = camera.position, now = uniforms.uRelief?.value ?? 1, l = lamps();
      if (relief !== now || had !== l) { if (had !== l) what.clear(); relief = now; had = l; at = null; }
      if (!at || Math.hypot(x - at[0], z - at[1]) > STEP) { at = [x, z]; stand(x, z); }
      const t = Math.floor(hour() * 60);
      if (t !== told) { told = t; clock.how.array[0] = t; clock.how.needsUpdate = true; }
      own.uBlow.value = wind();
    },
  };
}
