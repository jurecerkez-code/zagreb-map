// The Dolac market: an open square on a terrace over the halls, full of red parasols. The city's model gives the terrace
// (web/worker.js openSquares puts the plate where it belongs); the paving, the stalls and the parasols are set out here in
// rows, a type and not a survey, in the real look only.
import { SHADOWMAP_GLSL, REAL_GLSL, STILL_LAYER } from './real.js';

export const OPENED = 1930, GROUND = 24.6, TERRACE = 4.3;            // the year, and metres: the building's ground and its terrace over it
// The terrace's open part, west to east; the halls' own roofs stand on the rest.
export const SQUARE = [[-10.1, -166.4], [26.1, -159.4], [26.0, -136.3], [20.4, -103.2], [-18.6, -105.2], [-23.0, -106.4]];
const HALL = [[1.2, -163], [15.0, -160.4], [13.4, -151.8], [-0.2, -154.4]];     // the lift house, and a step round it
const UP = [-0.213, 0.977], ACROSS = [0.977, 0.213];                 // along a row of stalls, and from row to row
const ROW = 3.35, STEP = 2.95, R = 1.42;

export function within(poly, x, z, inset = 0) {
  let inside = false, near = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return inside && near >= inset;
}
// Where the parasols stand: [x, z] each. Every fourth gap between rows is a wider aisle.
export function stalls() {
  const out = [];
  let a = -24;
  for (let row = 0; a < 44; row++) {
    for (let u = -4; u < 74; u += STEP) {
      const x = -10.1 + ACROSS[0] * a + UP[0] * u, z = -166.4 + ACROSS[1] * a + UP[1] * u;
      if (within(SQUARE, x, z, 1.9) && !within(HALL, x, z)) out.push([x, z]);
    }
    a += ROW + (row % 3 === 2 ? 1.5 : 0);
  }
  return out;
}

const VERT = /* glsl */`
  uniform float uRelief;
  in vec3 aPaint;      // what it is (0 paving, 1 parasol, 2 stall, 3 pole), how far out on the parasol, a number of its own
  out vec3 vN, vW;
  out vec3 vPaint;
  void main() {
    vN = normal; vPaint = aPaint;
    vW = position + vec3(0.0, ${GROUND.toFixed(1)} * uRelief, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uSnow, uWet;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in vec3 vPaint;
  out vec4 o;
  float ring(float r, float from, float to, float f) { return smoothstep(from - f, from + f, r) * (1.0 - smoothstep(to - f, to + f, r)); }
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition, c;
    if (!gl_FrontFacing) n = -n;
    float kind = floor(vPaint.x + 0.5), open = 1.0;
    if (kind < 0.5) {
      vec2 s = vW.xz * mat2(0.977, 0.213, -0.213, 0.977) / vec2(1.2, 0.8), f = fwidth(s), j = smoothstep(vec2(0.0), vec2(0.02) + f, 0.5 - abs(fract(s) - 0.5));
      float laid = 1.0 - smoothstep(0.3, 0.8, max(f.x, f.y)), one = fract(sin(dot(floor(s), vec2(12.99, 78.23))) * 43758.5);
      c = vec3(0.265, 0.250, 0.228) * mix(1.0, (0.88 + 0.2 * one) * mix(0.7, 1.0, j.x * j.y), laid);
    } else if (kind < 1.5) {
      // The Šestine umbrella: red cloth with a broad woven border towards its rim, white, green, gold, blue and white
      // again, and a red hem. From the air the stripes run together, but the border still shows.
      float r = vPaint.y, f = fwidth(r) + 0.002, fine = 1.0 - smoothstep(0.03, 0.12, f);
      c = mix(vec3(0.56, 0.026, 0.022), vec3(0.47, 0.022, 0.026), vPaint.z);
      vec3 red = c, white = vec3(0.80, 0.76, 0.66);
      c = mix(c, white, ring(r, 0.58, 0.61, f)); c = mix(c, vec3(0.03, 0.24, 0.10), ring(r, 0.61, 0.68, f));
      c = mix(c, vec3(0.80, 0.50, 0.04), ring(r, 0.68, 0.74, f)); c = mix(c, vec3(0.04, 0.11, 0.42), ring(r, 0.74, 0.81, f));
      c = mix(c, white, ring(r, 0.81, 0.84, f));
      c = mix(mix(red, vec3(0.36, 0.20, 0.13), ring(r, 0.58, 0.84, f)), c, fine);
      if (!gl_FrontFacing) { c *= 0.8; open = 0.5; }
    } else if (kind < 2.5) {
      vec3 crop = vPaint.z < 0.2 ? vec3(0.45, 0.16, 0.02) : vPaint.z < 0.4 ? vec3(0.10, 0.22, 0.03) : vPaint.z < 0.6 ? vec3(0.42, 0.05, 0.03) : vPaint.z < 0.8 ? vec3(0.50, 0.42, 0.10) : vec3(0.30, 0.34, 0.16);
      float heap = fract(sin(dot(floor(vW.xz * 7.0), vec2(12.99, 78.23))) * 43758.5);
      c = n.y > 0.5 ? crop * (0.6 + 0.8 * heap) : vec3(0.16, 0.11, 0.07);
      open = 0.42;
    } else { c = vec3(0.30, 0.30, 0.29); open = 0.5; }
    float vis = mapShadow(vW, n).x;
    c *= 1.0 - 0.35 * uWet * (kind < 0.5 ? 1.0 : 0.6);
    if (kind < 1.5) c = mix(c, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.2, 0.6, n.y) * (kind < 0.5 ? 0.45 : 0.75));
    vec3 lit = c * realLight(n, vis, open);
    if (kind > 0.5 && kind < 1.5) lit += c * uSunE * vis * 0.10;             // the cloth lets some sun through
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeDolac({ THREE, uniforms }) {
  const pos = [], nor = [], paint = [];
  const tri = (a, b, c, n, p) => { for (const [i, v] of [a, b, c].entries()) { pos.push(...v); nor.push(...(Array.isArray(n[0]) ? n[i] : n)); paint.push(...(Array.isArray(p[0]) ? p[i] : p)); } };
  const y0 = TERRACE;
  const flat = SQUARE.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const p = [a, b, c].map(i => [flat[i].x, y0 + 0.06, flat[i].y]);
    const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) >= 0;
    tri(p[0], up ? p[1] : p[2], up ? p[2] : p[1], [0, 1, 0], [0, 0, 0]);
  }
  stalls().forEach(([x, z], i) => {
    const h = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    const top = y0 + 2.72 + 0.22 * h(1), rim = top - 0.56, px = x + 0.3 * (h(2) - 0.5), pz = z + 0.3 * (h(3) - 0.5), r = R * (0.94 + 0.12 * h(4)), turn = h(5);
    const at = k => { const a = (k + turn) * Math.PI / 4; return [Math.sin(a), Math.cos(a)]; };
    for (let k = 0; k < 8; k++) {
      const [s0, c0] = at(k), [s1, c1] = at(k + 1), n = ([s, c]) => { const l = Math.hypot(0.56, r); return [s * 0.56 / l, r / l, c * 0.56 / l]; };
      tri([px, top, pz], [px + r * s0, rim, pz + r * c0], [px + r * s1, rim, pz + r * c1], [[0, 1, 0], n([s0, c0]), n([s1, c1])], [[1, 0, turn], [1, 1, turn], [1, 1, turn]]);
      // the cloth's hem hangs a hand down
      const hem = rim - 0.15, q = [s0 + s1, c0 + c1], l = Math.hypot(...q);
      tri([px + r * s0, rim, pz + r * c0], [px + r * s0, hem, pz + r * c0], [px + r * s1, hem, pz + r * c1], [q[0] / l, 0.1, q[1] / l], [1, 0.8, turn]);
      tri([px + r * s0, rim, pz + r * c0], [px + r * s1, hem, pz + r * c1], [px + r * s1, rim, pz + r * c1], [q[0] / l, 0.1, q[1] / l], [1, 0.8, turn]);
    }
    // the stall: a table along the row, its goods in heaps
    const u = [UP[0] * 1.15, UP[1] * 1.15], w = [ACROSS[0] * 0.55, ACROSS[1] * 0.55], th = y0 + 0.86;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + u[0] * a + w[0] * b, z + u[1] * a + w[1] * b]);
    const kind = [2, 0, h(6)];
    tri([c[0][0], th, c[0][1]], [c[1][0], th, c[1][1]], [c[2][0], th, c[2][1]], [0, 1, 0], kind); tri([c[0][0], th, c[0][1]], [c[2][0], th, c[2][1]], [c[3][0], th, c[3][1]], [0, 1, 0], kind);
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4], n = [(a[0] + b[0]) / 2 - x, 0, (a[1] + b[1]) / 2 - z], l = Math.hypot(...n), m = n.map(v => v / l);
      tri([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], th, b[1]], m, kind); tri([a[0], y0, a[1]], [b[0], th, b[1]], [a[0], th, a[1]], m, kind);
    }
    for (const [dx, dz] of [[0.03, 0], [0, 0.03]]) {
      tri([px - dx, th, pz - dz], [px + dx, th, pz + dz], [px + dx, top, pz + dz], [dz ? 1 : 0, 0, dx ? 1 : 0], [3, 0, 0]); tri([px - dx, th, pz - dz], [px + dx, top, pz + dz], [px - dx, top, pz - dz], [dz ? 1 : 0, 0, dx ? 1 : 0], [3, 0, 0]);
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, all] of [['position', pos], ['normal', nor], ['aPaint', paint]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(all), 3));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
  mesh.name = 'dolac';
  mesh.frustumCulled = false;
  mesh.layers.enable(STILL_LAYER);                 // the parasols cast shadows (web/real.js)
  const middle = new THREE.Vector3(0, GROUND, -132);
  return { mesh, step(camera) { mesh.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= OPENED && camera.position.distanceTo(middle) < 3200; } };
}
