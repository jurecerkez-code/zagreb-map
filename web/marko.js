// St Mark's on Gradec in the real look, modelled in Blender (blender/marko.py) on the city model's own plan, its south
// side, choir and tower to the photograph on its card. The roof's picture is painted here, tile by tile, after the same
// photograph: the arms of the Triune Kingdom of Croatia, Slavonia and Dalmatia on the west half, those of Zagreb on the
// east half. The light mesh (62 KB) comes with the city, the full one (260 KB) once someone comes near.
import { makeChurch, stoneMaterial } from './cathedral.js';

// The foot of the south portal's middle; how high the model's own zero lies, metres above the sea; the way the portal
// faces (x, z); its number in the city's data; where its two dials hang (blender/marko.py: TOWER, DIAL).
export const MARKO = { x: -278, z: -357.3, up: 53.5, front: [-0.1211, 0.9927], gid: 89286, tall: 57.3, middle: [8, 25, 8], near: 330 };

const W = 1536, NAVE = 24.7, SLOPE = 15.7;                 // the canvas's width, and the nave's south slope in metres
const PX = W / NAVE, H = Math.round(SLOPE * PX);           // pixels to a metre, and the height of either half
const RED = '#a8341f', WHITE = '#ddd8cd', BLUE = '#3f78b4', GOLD = '#d99a2c', ORANGE = '#cf6a2c', GREEN = '#1f4a33', DARK = '#1f1a17', BROWN = '#8a4a38';

// Everything below is drawn in metres: x along the nave from its west gable, y down the slope from the ridge.
const poly = (g, colour, pts) => { g.fillStyle = colour; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * PX, y * PX) : g.moveTo(x * PX, y * PX))); g.closePath(); g.fill(); };
const rect = (g, colour, x, y, w, h) => { g.fillStyle = colour; g.fillRect(x * PX, y * PX, w * PX + 0.5, h * PX + 0.5); };
const line = (g, colour, width, pts) => { g.strokeStyle = colour; g.lineWidth = width * PX; g.lineJoin = 'miter'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * PX, y * PX) : g.moveTo(x * PX, y * PX))); g.stroke(); };
const zigzag = (y, tall, step, shift = 0) => Array.from({ length: Math.ceil(NAVE / step) * 2 + 4 }, (_, i) => [(i / 2 - 1) * step + shift, y + (i & 1 ? 0 : tall)]);

// Slanted tiles, blue and red in turn with white between, each row a tile further on: the field runs in stripes.
function field(g, y0, y1, w = 0.29, h = 0.47) {
  for (let r = 0; y0 + r * h < y1; r++) for (let c = -2; c * w < NAVE + 1; c++) {
    const k = (((c - r) % 4) + 4) % 4, x = c * w + r * 0.0, y = y0 + r * h, b = Math.min(y1, y + h), s = w * 0.30;
    poly(g, k === 0 ? BLUE : k === 2 ? RED : WHITE, [[x, y], [x + w + 0.02, y], [x + w + s + 0.02, b], [x + s, b]]);
    if ((r * 7919 + c * 104729) % 5 === 0) poly(g, 'rgba(0,0,0,0.10)', [[x, y], [x + w, y], [x + w + s, b], [x + s, b]]);      // no two tiles fired alike
  }
}
function dashes(g, y, h, ground = DARK, colour = GOLD, step = 0.36) {
  rect(g, ground, 0, y, NAVE, h);
  for (let x = 0; x < NAVE; x += step) rect(g, colour, x, y + h * 0.3, step * 0.55, h * 0.42);
}
// The wide border: six-sided frames, red and blue in turn, and between them hourglasses in black, gold and green.
function frames(g, y, h) {
  rect(g, WHITE, 0, y, NAVE, h);
  const step = NAVE / 16, m = y + h / 2, a = h * 0.44;
  const six = (x, w, t) => [[x - w, m], [x - w * 0.52, m - t], [x + w * 0.52, m - t], [x + w, m], [x + w * 0.52, m + t], [x - w * 0.52, m + t], [x - w, m]];
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.5) * step, one = i & 1 ? RED : BLUE, two = i & 1 ? BLUE : RED;
    line(g, one, 0.13, six(x, step * 0.56, a)); line(g, two, 0.09, six(x, step * 0.32, a * 0.56));
    poly(g, GREEN, [[x - 0.13, m], [x, m - 0.24], [x + 0.13, m], [x, m + 0.24]]);
  }
  for (let i = 0; i <= 16; i++) for (const s of [-1, 1]) {
    const x = i * step, t = m + s * a * 0.94;
    poly(g, DARK, [[x - 0.56, t], [x + 0.56, t], [x + 0.09, m], [x - 0.09, m]]);
    poly(g, GOLD, [[x - 0.36, t - s * 0.12], [x + 0.36, t - s * 0.12], [x + 0.05, m], [x - 0.05, m]]);
    poly(g, GREEN, [[x - 0.24, t - s * 0.12], [x + 0.24, t - s * 0.12], [x, t - s * 0.66]]);
    line(g, DARK, 0.05, [[x - 0.24, t - s * 0.12], [x, t - s * 0.66], [x + 0.24, t - s * 0.12]]);
  }
}
function eaves(g, y, h) {                                  // the last rows over the gutter
  const t = h / 6;
  rect(g, GREEN, 0, y, NAVE, h);
  for (let i = 0; i < 2; i++) { dashes(g, y + (0.4 + 2 * i) * t, t, GREEN, WHITE, 0.30); rect(g, GOLD, 0, y + (1.6 + 2 * i) * t, NAVE, t * 0.45); }
  rect(g, DARK, 0, y + 4.6 * t, NAVE, 1.5 * t);
}

function shield(g, cx, top, w, h, paint) {
  const path = grow => {
    const a = (w / 2 + grow) * PX, x = cx * PX, t = (top - grow) * PX, b = (top + h + grow) * PX, s = (top + h * 0.60) * PX;
    g.beginPath(); g.moveTo(x - a, t); g.lineTo(x + a, t); g.lineTo(x + a, s);
    g.bezierCurveTo(x + a * 0.80, s + (b - s) * 0.62, x + a * 0.40, b - (b - s) * 0.10, x, b);
    g.bezierCurveTo(x - a * 0.40, b - (b - s) * 0.10, x - a * 0.80, s + (b - s) * 0.62, x - a, s); g.closePath();
  };
  path(0.13); g.fillStyle = DARK; g.fill();
  g.save(); path(0); g.clip(); paint((u, v) => [cx + (u - 0.5) * w, top + v * h]); g.restore();
}
const patch = (g, at, colour, u, v, du, dv) => { const [x, y] = at(u, v), [a, b] = at(u + du, v + dv); rect(g, colour, x, y, a - x, b - y); };

function triune(g, at) {
  for (let r = 0; r < 5; r++) for (let q = 0; q < 5; q++) patch(g, at, (r + q) % 2 ? RED : WHITE, q * 0.1, r * 0.098, 0.1, 0.098);
  patch(g, at, BLUE, 0.5, 0, 0.5, 0.49); patch(g, at, BLUE, 0, 0.49, 1, 0.51);
  for (const [u, v] of [[0.63, 0.14], [0.86, 0.14], [0.745, 0.36]]) {                        // Dalmatia's crowned leopards' heads
    poly(g, ORANGE, [[-0.10, -0.075], [-0.055, -0.045], [-0.045, -0.085], [0, -0.05], [0.045, -0.085], [0.055, -0.045], [0.10, -0.075], [0.075, 0.03], [0.045, 0.085], [-0.045, 0.085], [-0.075, 0.03]].map(([a, b]) => at(u + a, v + b)));
    poly(g, DARK, [[0, -0.02], [0.022, 0.025], [-0.022, 0.025]].map(([a, b]) => at(u + a, v + b)));
    for (const a of [-0.052, 0.026]) patch(g, at, DARK, u + a, v - 0.020, 0.026, 0.014);
    patch(g, at, DARK, u - 0.028, v + 0.045, 0.056, 0.014);
  }
  patch(g, at, WHITE, 0, 0.485, 1, 0.025); patch(g, at, WHITE, 0, 0.62, 1, 0.07);
  patch(g, at, RED, 0, 0.69, 1, 0.14); patch(g, at, WHITE, 0, 0.83, 1, 0.07);               // Slavonia: a marten between two rivers
  poly(g, ORANGE, Array.from({ length: 12 }, (_, i) => { const r = i & 1 ? 0.022 : 0.05, a = i * Math.PI / 6; return at(0.5 + r * Math.sin(a), 0.555 - r * 0.72 * Math.cos(a)); }));
  poly(g, DARK, [[0.20, 0.735], [0.30, 0.735], [0.33, 0.712], [0.38, 0.735], [0.62, 0.735], [0.66, 0.745], [0.80, 0.74], [0.80, 0.756], [0.66, 0.768], [0.72, 0.805], [0.66, 0.805], [0.61, 0.775], [0.42, 0.775], [0.30, 0.805], [0.20, 0.805], [0.20, 0.795], [0.31, 0.775], [0.30, 0.757], [0.20, 0.752]].map(([a, b]) => at(a, b)));
}

function town(g, at) {
  patch(g, at, RED, 0, 0, 1, 1);
  const tower = (u, v, w, foot) => {                       // it widens under its battlements
    poly(g, WHITE, [[-0.5, foot], [-0.5, v + 0.075], [-0.72, v + 0.045], [-0.72, v], [-0.40, v], [-0.40, v + 0.022], [-0.17, v + 0.022], [-0.17, v], [0.17, v], [0.17, v + 0.022], [0.40, v + 0.022], [0.40, v], [0.72, v], [0.72, v + 0.045], [0.5, v + 0.075], [0.5, foot]].map(([a, b]) => at(u + a * w, b)));
    poly(g, DARK, [[0, v + 0.085], [0.024, v + 0.108], [0.016, v + 0.108], [0.016, v + 0.138], [-0.016, v + 0.138], [-0.016, v + 0.108], [-0.024, v + 0.108]].map(([a, b]) => at(u + a, b)));
  };
  tower(0.215, 0.195, 0.13, 0.5); tower(0.785, 0.195, 0.13, 0.5); tower(0.50, 0.115, 0.15, 0.5);
  poly(g, WHITE, [[0.13, 0.36], [0.87, 0.36], [0.89, 0.62], [0.11, 0.62]].map(p => at(...p)));
  for (let u = 0.16; u < 0.86; u += 0.05) patch(g, at, WHITE, u, 0.345, 0.028, 0.02);
  for (const u of [0.22, 0.50, 0.78]) poly(g, '#5e2a20', [[0, 0.42], [0.042, 0.49], [0.026, 0.49], [0.026, 0.56], [-0.026, 0.56], [-0.026, 0.49], [-0.042, 0.49]].map(([a, b]) => at(u + a, b)));
  patch(g, at, WHITE, 0, 0.66, 1, 0.34);                   // the hill: a brown palisade, bare rock, a gate
  const saw = (v, tall, back) => Array.from({ length: 15 }, (_, i) => at((back ? 14 - i : i) / 14, v + ((back ? 14 - i : i) & 1 ? 0 : tall)));
  poly(g, BROWN, [...saw(0.535, 0.055), ...saw(0.655, 0.055, true)]);
  g.save(); line(g, DARK, 0.09, saw(0.535, 0.055)); line(g, DARK, 0.09, saw(0.655, 0.055)); g.restore();
  poly(g, '#5e2a20', [[0.50, 0.75], [0.56, 0.84], [0.53, 0.89], [0.47, 0.89], [0.44, 0.84]].map(p => at(...p)));
  poly(g, BROWN, [[0.30, 0.97], [0.36, 0.925], [0.42, 0.965], [0.50, 0.92], [0.58, 0.965], [0.64, 0.925], [0.70, 0.97], [0.70, 1.0], [0.30, 1.0]].map(p => at(...p)));
  poly(g, WHITE, Array.from({ length: 12 }, (_, i) => { const r = i & 1 ? 0.022 : 0.052, a = i * Math.PI / 6; return at(0.885 + r * Math.sin(a), 0.105 - r * 0.72 * Math.cos(a)); }));
  poly(g, WHITE, [[0.075, 0.075], [0.115, 0.070], [0.145, 0.105], [0.115, 0.140], [0.075, 0.135], [0.108, 0.105]].map(p => at(...p)));
}

// The picture: the nave's south slope above, the tiles of every other slope below, their border along the lower edge.
export function paintRoof(g) {
  field(g, 1.45, 11.55);
  rect(g, DARK, 0, 0, NAVE, 1.45);
  line(g, WHITE, 0.15, zigzag(0.78, 0.42, 1.235)); line(g, WHITE, 0.15, zigzag(0.12, 0.42, 1.235, 0.6175)); line(g, GOLD, 0.15, zigzag(0.22, 0.90, 1.235, 0.6175));
  dashes(g, 11.55, 0.42); frames(g, 11.97, 2.36); dashes(g, 14.33, 0.45); eaves(g, 14.78, SLOPE - 14.78);
  const w = 5.8, h = 8.05;
  shield(g, 6.75, 2.56, w, h, at => triune(g, at));
  shield(g, 17.1, 2.56, w, h, at => town(g, at));
  g.save(); g.translate(0, H);
  field(g, 0, SLOPE - 1.6, 0.24, 0.40);
  dashes(g, SLOPE - 1.75, 0.22); rect(g, WHITE, 0, SLOPE - 1.55, NAVE, 1.1);
  for (let i = -1; i < 21; i++) {
    const x = i * NAVE / 20, s = NAVE / 20;
    poly(g, '#6d2a1c', [[x, SLOPE - 0.45], [x + s / 2, SLOPE - 1.5], [x + s, SLOPE - 0.45]]);
    poly(g, WHITE, [[x + s / 2 - 0.12, SLOPE - 0.72], [x + s / 2, SLOPE - 0.95], [x + s / 2 + 0.12, SLOPE - 0.72], [x + s / 2, SLOPE - 0.54]]);
  }
  line(g, GOLD, 0.17, zigzag(SLOPE - 1.5, 1.05, NAVE / 20, NAVE / 40)); eaves(g, SLOPE - 0.45, 0.45);
  g.restore();
}

export async function makeMarko({ THREE, uniforms, year, invalidate, anisotropy = 8, base }) {
  const c = document.createElement('canvas'); c.width = W; c.height = 2 * H; paintRoof(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.wrapS = THREE.RepeatWrapping;
  const material = stoneMaterial(THREE, uniforms);
  material.defines = { MARK: 1 }; material.uniforms.uTiles = { value: t };
  return makeChurch({ THREE, uniforms, material, year, invalidate, base, at: MARKO, name: 'marko', slot: 'z' });
}
