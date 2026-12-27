// The tables under the cafes' awnings: a round table and four chairs each, in rows, a type and not a survey (the awnings
// are surveyed, web/openings.js). Drawn close to, in the real look: from the air the cloth hides them.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';

export const NEAR = 130, MOST = 420, SINCE = 2000;         // metres: how far they are drawn; how many; and from which year on

// One table with its chairs round the origin: corners, normals and what each is (0 the top, 1 metal, 2 wicker).
export function setting() {
  const pos = [], nor = [], what = [];
  const quad = (a, b, c, d, n, w) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); nor.push(...n); what.push(w); } };
  const ring = (r, k) => [r * Math.cos(k * Math.PI / 5), r * Math.sin(k * Math.PI / 5)];
  for (let k = 0; k < 10; k++) {
    const [x0, z0] = ring(0.35, k), [x1, z1] = ring(0.35, k + 1), n = [(x0 + x1) / 0.7, 0, (z0 + z1) / 0.7];
    for (const v of [[0, 0.74, 0], [x1, 0.74, z1], [x0, 0.74, z0]]) { pos.push(...v); nor.push(0, 1, 0); what.push(0); }
    quad([x0, 0.71, z0], [x0, 0.74, z0], [x1, 0.74, z1], [x1, 0.71, z1], n, 0);
  }
  for (const [x, z] of [[0.03, 0], [0, 0.03]]) quad([-x, 0, -z], [x, 0, z], [x, 0.72, z], [-x, 0.72, -z], [z ? 1 : 0, 0, x ? 1 : 0], 1);
  for (const [x, z] of [[0.24, 0], [0, 0.24]]) quad([-x - z * 0.1, 0.02, -z - x * 0.1], [x - z * 0.1, 0.02, z - x * 0.1], [x + z * 0.1, 0.02, z + x * 0.1], [-x + z * 0.1, 0.02, -z + x * 0.1], [0, 1, 0], 1);
  for (let k = 0; k < 4; k++) {
    const a = (k + 0.5) * Math.PI / 2 + 0.12 * Math.sin(k * 7.1), c = Math.cos(a), s = Math.sin(a), out = 0.66 + 0.07 * Math.sin(k * 3.3);
    const at = (u, y, v) => [c * (out + u) - s * v, y, s * (out + u) + c * v], dir = (u, y, v) => [c * u - s * v, y, s * u + c * v];
    const W = 0.21, D = 0.21;
    quad(at(-D, 0.45, -W), at(-D, 0.45, W), at(D, 0.45, W), at(D, 0.45, -W), [0, 1, 0], 2);
    quad(at(-D, 0.39, -W), at(-D, 0.45, -W), at(-D, 0.45, W), at(-D, 0.39, W), dir(-1, 0, 0), 2);
    quad(at(D, 0.45, -W), at(D, 0.45, W), at(D + 0.06, 0.84, W), at(D + 0.06, 0.84, -W), dir(-1, 0.1, 0), 2);
    for (const v of [-W, W]) {
      quad(at(-D, 0.62, v), at(D, 0.64, v), at(D, 0.67, v), at(-D, 0.65, v), dir(0, 0, Math.sign(v)), 1);
      for (const u of [-D, D]) quad(at(u - 0.014, 0, v), at(u + 0.014, 0, v), at(u + 0.014, u > 0 ? 0.45 : 0.63, v), at(u - 0.014, u > 0 ? 0.45 : 0.63, v), dir(0, 0, Math.sign(v)), 1);
    }
  }
  return { pos, nor, what };
}

// Which of them are drawn from here: the nearest first, no more than `most`.
export function nearest(all, x, z, near = NEAR, most = MOST) {
  return all.map(t => [Math.hypot(t[0] - x, t[1] - z), t]).filter(([d]) => d < near).sort((a, b) => a[0] - b[0]).slice(0, most).map(([, t]) => t);
}

const VERT = /* glsl */`
  in float aWhat;
  out vec3 vN, vW;
  out vec2 vWhat;
  void main() {
    vec4 w = instanceMatrix * vec4(position, 1.0);
    vN = mat3(instanceMatrix) * normal; vW = w.xyz;
    vWhat = vec2(aWhat, fract(sin(dot(floor(instanceMatrix[3].xz / 14.0), vec2(12.99, 78.23))) * 43758.5));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in vec2 vWhat;
  out vec4 o;
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition;
    if (dot(n, eye) > 0.0) n = -n;
    float one = vWhat.y;
    vec3 c = vWhat.x < 0.5 ? mix(vec3(0.34, 0.33, 0.31), vec3(0.20, 0.11, 0.06), step(0.5, one)) : vWhat.x < 1.5 ? vec3(0.055) : one < 0.35 ? vec3(0.24, 0.15, 0.08) : one < 0.7 ? vec3(0.07, 0.065, 0.06) : vec3(0.38, 0.35, 0.30);
    if (vWhat.x > 1.5) { vec2 w = fract((vW.xz + vW.y * 0.7) * 38.0); c *= 0.8 + 0.35 * step(0.5, fract(w.x + 0.5 * step(0.5, w.y))) * (1.0 - smoothstep(12.0, 30.0, length(eye))); }
    vec3 lit = c * (realLight(n, mapShadow(vW, n).x, 0.55) + vec3(1.0, 0.7, 0.4) * max(uNight, 0.0) * 0.30);
    o = vec4(aerial(lit, eye), 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// tables: [x, z, turn, …] a tile, more of them as the city comes in.
export function makeCafes({ THREE, uniforms, surfaceAt, tables }) {
  const { pos, nor, what } = setting(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aWhat', new THREE.BufferAttribute(new Float32Array(what), 1));
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }), MOST);
  mesh.name = 'cafes'; mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
  const all = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let taken = 0, at = null;
  return {
    mesh, get all() { return all.length; },
    step(camera) {
      const seen = uniforms.uReal.value === 1 && uniforms.uYear.value >= SINCE && camera.position.y < 400;
      if (!seen) { mesh.visible = false; at = null; return; }
      const { x, z } = camera.position;
      if (at && taken === tables.length && Math.hypot(x - at[0], z - at[1]) < 15) return;
      for (; taken < tables.length; taken++) { const t = tables[taken]; for (let i = 0; i < t.length; i += 3) all.push([t[i], t[i + 1], t[i + 2]]); }
      at = [x, z];
      const here = nearest(all, x, z);
      here.forEach(([tx, tz, turn], i) => mesh.setMatrixAt(i, m.compose(p.set(tx, surfaceAt(tx, tz), tz), q.setFromAxisAngle(up, -turn), one)));
      mesh.count = here.length; mesh.visible = here.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
