// The dust a building throws up as it lands (web/fall.js): a ring of soft puffs that runs out from its walls, rises and
// thins. Nothing here keeps time of its own: every puff reads its age off the year on the film's clock, or off the last
// wave, so a paused film holds its dust and a rewound one takes it back. The real look only, only while the film runs.
import { REAL_GLSL, SHADOWMAP_GLSL } from './real.js';
import { FALL_GLSL, FALL_S, LANDS } from './fall.js';

export const PUFFS = 11, LIVES = 1.9;            // puffs a building, and the seconds one lasts
const VERT = /* glsl */`
  uniform float uYear, uRise, uPlaying, uShowUnknown;
  ${FALL_GLSL}
  in vec3 aAt;                                  // x, ground, z
  in vec4 aWho;                                 // its year (0: nobody knows), its id, half its width and half its depth
  out vec2 vP;
  out vec3 vW, vMid;
  out float vAge, vSeed;
  void main() {
    float seed = seedOf(aWho.y);
    float s = aWho.x > 0.5 ? (uPlaying > 0.5 ? (uYear - aWho.x + 1.0) / uRise : -1.0) : uLast.z > 0.5 ? waved(aAt.xz, seed, uShowUnknown) : -1.0;
    float t = (s - ${LANDS.toFixed(3)}) * ${(FALL_S / LIVES).toFixed(4)};
    if (t <= 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float k = position.z, one = fract(seed * 17.0 + k * 0.618), a = (k + seed + 0.35 * one) * ${(2 * Math.PI / PUFFS).toFixed(5)};
    float run = 1.0 - pow(1.0 - t, 3.0), big = min(30.0, 0.5 * (aWho.z + aWho.w));
    vec2 way = vec2(cos(a), sin(a)), out_ = way * aWho.zw * 1.12 + way * (5.0 + big * 0.55) * run * (0.6 + 0.8 * one);
    float size = (2.4 + big * 0.36) * (0.55 + 1.05 * sqrt(t)) * (0.75 + 0.5 * one);
    vMid = vec3(aAt.x + out_.x, aAt.y + size * (0.32 + 0.30 * t), aAt.z + out_.y);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vW = vMid + (right * position.x + up * position.y) * size;
    vP = position.xy; vAge = t; vSeed = one * 40.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec2 vP;
  in vec3 vW, vMid;
  in float vAge, vSeed;
  out vec4 o;
  float h2(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 q = vP * 2.1 + vSeed;
    float puff = n2(q) * 0.6 + n2(q * 2.3 + 3.0) * 0.4, r = length(vP);
    float a = smoothstep(1.0, 0.25, r + 0.55 * (0.62 - puff)) * pow(1.0 - vAge, 1.6) * smoothstep(0.0, 0.05, vAge) * 0.80;
    if (a < 0.01) discard;
    // A ball of it, lit on the side of the sun; light goes through, so its shade is only half dark.
    vec3 n = normalize(vec3(vP.x, 0.0, vP.x) * 0.4 + vec3(0.0, 0.7 + 0.5 * vP.y, 0.0) + uSun * 0.25);
    vec3 c = vec3(0.50, 0.44, 0.37) * (0.80 + 0.35 * puff) * realLight(n, 0.55 + 0.45 * smoothstep(-0.8, 0.8, vP.y), 1.0);
    o = vec4(aerial(c, vW - cameraPosition), a);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// rows: [x, ground, z, year or 0, gid, half its width, half its depth] …
export function makeDust({ THREE, uniforms, rows }) {
  const at = new Float32Array(rows.length * 3), who = new Float32Array(rows.length * 4);
  rows.forEach((r, i) => { at.set(r.slice(0, 3), 3 * i); who.set(r.slice(3), 4 * i); });
  const xyz = [], idx = [];
  for (let k = 0; k < PUFFS; k++) { idx.push(...[0, 1, 2, 0, 2, 3].map(i => i + 4 * k)); xyz.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setIndex(idx);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3));
  g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 4));
  g.instanceCount = rows.length;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false }));
  mesh.name = 'dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  return { mesh, step(on) { mesh.visible = on; }, dispose() { g.dispose(); mesh.material.dispose(); mesh.removeFromParent(); } };
}
