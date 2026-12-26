// St Mark's roof: glazed tiles in red, white and blue, laid about 1880, with the arms of the Triune Kingdom of Croatia,
// Slavonia and Dalmatia on the west half of the nave's south slope and those of Zagreb on the east half. The shape is
// the city model's own roof (pipeline/s19_wall_kinds.py glazed); the picture on it is drawn here, in the real look only.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';

export const LAID = 1880;                                  // Schmidt and Bolle's restoration, 1876 to 1882
const W = 1024, H = 648, NAVE = 24.8, SLOPE = 15.7;        // the canvas's half, and the south slope in metres
const PX = W / NAVE;                                       // pixels to a metre
const RED = '#a02c27', WHITE = '#d9d2c4', BLUE = '#33468a', GOLD = '#d8a63c', DARK = '#3a2a22', SKY = '#5f97c4';

// Where a roof triangle lies on the canvas: [u, v] of each corner, in 0..1 with v up from the foot. The nave's south
// slope takes the upper half with the arms; every other slope the lower, tiles alone. tri: nine numbers, metres.
const RIDGE = { x: -289.3, z: -368.0, dx: 0.9927, dz: 0.1211, foot: 12.4, top: 25.4 };
export function place(tri) {
  const p = [0, 3, 6].map(i => tri.slice(i, i + 3)), u = p[1].map((v, k) => v - p[0][k]), w = p[2].map((v, k) => v - p[0][k]);
  let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const len = Math.hypot(...n) * (n[1] < 0 ? -1 : 1);
  n = n.map(v => v / len);
  const along = q => (q[0] - RIDGE.x) * RIDGE.dx + (q[2] - RIDGE.z) * RIDGE.dz;
  const high = Math.max(...p.map(q => q[1]));
  const arms = n[2] > 0.75 && p.every(q => along(q) > -2.5 && along(q) < NAVE + 1.5) && high > 17 && Math.min(...p.map(q => q[1])) < 18 && p.every(q => q[1] > 11.5);
  if (arms) return { arms, n, uv: p.map(q => [along(q) / NAVE, 0.5 + 0.5 * (q[1] - RIDGE.foot) / (RIDGE.top - RIDGE.foot)]) };
  const flat = Math.hypot(n[0], n[2]), side = [n[2] / flat, -n[0] / flat], foot = Math.min(...p.map(q => q[1])) >= 16 ? 16.1 : high > 18 ? RIDGE.foot : 10.2;
  return { arms, n, uv: p.map(q => [((q[0] - RIDGE.x) * side[0] + (q[2] - RIDGE.z) * side[1]) / NAVE, 0.5 * Math.min(0.995, Math.max(0.005, (q[1] - foot) / flat / SLOPE))]) };
}

// Glazed tiles over the rectangle from y0 down, h high: a chequer of blue and red with white, a saw-toothed border at the foot.
function tiles(g, y0, h) {
  const t = 0.30 * PX, rows = Math.ceil(h / t), cols = Math.ceil(W / t);
  for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) {
    g.fillStyle = (r + c) % 2 ? WHITE : (r + (c >> 1)) % 2 ? BLUE : RED;
    g.fillRect(c * t, y0 + r * t, t + 0.5, t + 0.5);
    g.fillStyle = `rgba(0,0,0,${0.05 + 0.13 * ((r * 7919 + c * 104729) % 97) / 97})`;      // no two tiles fired alike
    g.fillRect(c * t, y0 + r * t, t + 0.5, t + 0.5);
  }
  const foot = y0 + h, step = 1.55 * PX, tall = 2.5 * PX;
  g.save(); g.beginPath(); g.rect(0, foot - tall, W, tall); g.clip();
  g.fillStyle = WHITE; g.fillRect(0, foot - tall, W, tall);
  const saw = (lift, width, colour) => {
    g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = 'miter'; g.beginPath();
    for (let i = -1; i * step / 2 < W + step; i++) g.lineTo(i * step / 2, foot - lift * PX - (i & 1 ? 0.85 * PX : 0));
    g.stroke();
  };
  saw(0.25, 0.42 * PX, DARK); saw(0.72, 0.34 * PX, GOLD); saw(1.12, 0.34 * PX, RED); saw(1.50, 0.22 * PX, DARK);
  g.fillStyle = DARK; g.fillRect(0, foot - tall, W, 0.16 * PX); g.fillRect(0, foot - 0.14 * PX, W, 0.14 * PX);
  g.restore();
  g.fillStyle = GOLD; g.fillRect(0, y0, W, 0.28 * PX);
}

function shield(g, cx, top, w, h, paint) {
  const path = grow => {
    const a = w / 2 + grow, t = top - grow, b = top + h + grow, s = top + h * 0.58;
    g.beginPath(); g.moveTo(cx - a, t); g.lineTo(cx + a, t); g.lineTo(cx + a, s);
    g.bezierCurveTo(cx + a, s + (b - s) * 0.62, cx + a * 0.55, b, cx, b);
    g.bezierCurveTo(cx - a * 0.55, b, cx - a, s + (b - s) * 0.62, cx - a, s); g.closePath();
  };
  path(0.22 * PX); g.fillStyle = WHITE; g.fill();
  path(0.08 * PX); g.fillStyle = DARK; g.fill();
  g.save(); path(0); g.clip(); paint(cx - w / 2, top, w, h); g.restore();
}

function triune(g, x, y, w, h) {
  const half = h * 0.5, c = w / 2 / 5;
  for (let r = 0; r < 6; r++) for (let q = 0; q < 5; q++) { g.fillStyle = (r + q) % 2 ? WHITE : RED; g.fillRect(x + q * c, y + r * half / 5, c + 0.5, half / 5 + 0.5); }
  g.fillStyle = SKY; g.fillRect(x + w / 2, y, w / 2, half + 1); g.fillRect(x, y + half, w, h);
  g.fillStyle = GOLD;                                      // Dalmatia's three crowned leopards' heads
  for (const [a, b] of [[0.64, 0.14], [0.86, 0.14], [0.75, 0.33]]) {
    g.beginPath(); g.arc(x + a * w, y + b * h, w * 0.062, 0, 7); g.fill();
    g.fillRect(x + a * w - w * 0.055, y + b * h - w * 0.115, w * 0.11, w * 0.045);
  }
  g.fillStyle = WHITE; g.fillRect(x, y + h * 0.605, w, h * 0.035); g.fillRect(x, y + h * 0.80, w, h * 0.035);
  g.fillStyle = RED; g.fillRect(x, y + h * 0.64, w, h * 0.16);                              // Slavonia: a marten between two rivers
  g.fillStyle = DARK; g.beginPath(); g.ellipse(x + w * 0.5, y + h * 0.72, w * 0.20, h * 0.028, 0, 0, 7); g.fill();
  g.beginPath(); g.arc(x + w * 0.31, y + h * 0.70, w * 0.036, 0, 7); g.fill();
  g.fillStyle = GOLD; g.beginPath(); g.arc(x + w * 0.5, y + h * 0.555, w * 0.04, 0, 7); g.fill();
}

function town(g, x, y, w, h) {
  g.fillStyle = RED; g.fillRect(x, y, w, h);
  g.fillStyle = '#5d7a43'; g.beginPath(); g.ellipse(x + w / 2, y + h * 0.90, w * 0.62, h * 0.20, 0, 0, 7); g.fill();
  g.fillStyle = WHITE;
  const tower = (a, b, tw, th) => { g.fillRect(x + a * w, y + b * h, tw * w, th * h); for (let i = 0; i < 3; i++) g.fillRect(x + (a - 0.015 + i * (tw - 0.03) / 2) * w, y + (b - 0.045) * h, 0.06 * w, 0.05 * h); };
  g.fillRect(x + 0.14 * w, y + 0.47 * h, 0.72 * w, 0.26 * h);
  tower(0.13, 0.33, 0.17, 0.40); tower(0.70, 0.33, 0.17, 0.40); tower(0.405, 0.24, 0.19, 0.48);
  g.fillStyle = DARK;
  g.beginPath(); g.arc(x + 0.5 * w, y + 0.63 * h, 0.075 * w, Math.PI, 0); g.fill(); g.fillRect(x + 0.425 * w, y + 0.63 * h, 0.15 * w, 0.10 * h);
  for (const [a, b] of [[0.215, 0.43], [0.785, 0.43], [0.5, 0.36]]) g.fillRect(x + (a - 0.022) * w, y + b * h, 0.044 * w, 0.055 * h);
  g.fillStyle = GOLD;                                      // a star on one side of the towers, the moon on the other
  g.beginPath(); for (let i = 0; i < 12; i++) { const r = (i & 1 ? 0.03 : 0.075) * w, a = i * Math.PI / 6; g.lineTo(x + 0.17 * w + r * Math.sin(a), y + 0.13 * h - r * Math.cos(a)); } g.fill();
  g.beginPath(); g.arc(x + 0.83 * w, y + 0.13 * h, 0.07 * w, 0, 7); g.fill();
  g.fillStyle = RED; g.beginPath(); g.arc(x + 0.865 * w, y + 0.12 * h, 0.06 * w, 0, 7); g.fill();
}

export function paintRoof(g) {
  tiles(g, 0, H); tiles(g, H, H);
  const w = 6.1 * PX, h = 7.5 * PX, top = 1.75 * PX;
  shield(g, 0.277 * W, top, w, h, (...a) => triune(g, ...a));
  shield(g, 0.732 * W, top, w, h, (...a) => town(g, ...a));
}

const VERT = /* glsl */`
  uniform float uRelief, uGroundM;
  out vec2 vUv;
  out vec3 vN, vW;
  void main() {
    vUv = uv; vN = normal;
    vW = position + vec3(0.0, uGroundM * uRelief, 0.0) + normal * 0.06;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform sampler2D uTiles;
  uniform float uSnow, uWet;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec2 vUv;
  in vec3 vN, vW;
  out vec4 o;
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition, c = texture(uTiles, vUv).rgb;
    float vis = mapShadow(vW, n).x;
    c *= 1.0 - 0.25 * uWet;
    c = mix(c, vec3(0.86, 0.89, 0.94), uSnow * 0.55);
    vec3 lit = c * realLight(n, vis, 1.0);
    // Glaze: it mirrors the sky and flashes in the sun.
    vec3 v = normalize(eye), r = reflect(v, n);
    float f = 0.04 + 0.5 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
    lit = mix(lit, skyLin(r), f * (1.0 - uSnow * 0.7)) + uSunE * pow(max(dot(r, uSun), 0.0), 90.0) * 0.12 * vis;
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeArmsRoof({ THREE, uniforms, glazed, anisotropy = 8 }) {
  const n = glazed.tris.length / 9, pos = new Float32Array(9 * n), nor = new Float32Array(9 * n), uv = new Float32Array(6 * n);
  for (let i = 0; i < n; i++) {
    const tri = glazed.tris.slice(9 * i, 9 * i + 9).map(v => v / 10), at = place(tri);
    pos.set(tri, 9 * i); for (let k = 0; k < 3; k++) { nor.set(at.n, 9 * i + 3 * k); uv.set(at.uv[k], 6 * i + 2 * k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const c = document.createElement('canvas'); c.width = W; c.height = 2 * H; paintRoof(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.wrapS = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uTiles: { value: t }, uGroundM: { value: glazed.ground / 10 } }, vertexShader: VERT, fragmentShader: FRAG,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  mesh.name = 'arms-roof'; mesh.frustumCulled = false;
  const middle = new THREE.Vector3(pos[0], glazed.ground / 10 + 20, pos[2]);
  return { mesh, step(camera) { mesh.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= LAID && camera.position.distanceTo(middle) < 2600; } };
}
