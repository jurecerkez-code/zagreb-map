// The eye in a ride and over a street: in the shade it opens, in the sun it closes, a second or two behind, as a camera's
// exposure does. What it asks is the shadow map the street itself is lit by (web/real.js): nine points within a few metres
// of the seat, so that a tram on the edge of a shadow does not blink, or as wide as the part of a street that is looked at.
import { SHADOWMAP_GLSL } from './real.js';

const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uAt;
  uniform float uWide;
  ${SHADOWMAP_GLSL}
  out vec4 o;
  void main() {
    float lit = 0.0;
    for (int i = 0; i < 9; i++) {
      float a = float(i) * 2.399963, r = 0.35 * uWide * sqrt(float(i));
      lit += uShOn > 0.5 ? shadowTap(uShMap, uShM, uAt + vec3(cos(a) * r, 0.0, sin(a) * r)).x : 1.0;
    }
    o = vec4(lit / 9.0, 0.0, 0.0, 1.0);
  }
`;
// Asks the shadow map about one place: a pixel drawn and read back without waiting for it. The answer is the last one
// that came, 0 in shade to 1 in the sun; null before the first.
export function makeProbe({ THREE, renderer, uniforms }) {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), px = new Uint8Array(4), at = { value: new THREE.Vector3() }, wide = { value: 1 };
  const scene = new THREE.Scene(), camera = new THREE.Camera(), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uAt: at, uWide: wide },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  let seen = null, busy = false;
  return {
    get seen() { return seen; },
    async ask(p, metres) {
      if (busy) return;
      busy = true;
      const was = renderer.getRenderTarget();
      at.value.copy(p); wide.value = metres;
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(was);
        await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, px);
        seen = px[0] / 255;
      } catch { /* a lost context: the eye stays as it was */ } finally { busy = false; }
    },
  };
}

export const SHADE = 1.72, SUN = 1.12, SOFT = 1.45;            // the gain in shade, in the sun, under a sky without one
export function makeEye() {
  let gain = 1, want = 1, asked = -Infinity;
  return {
    get gain() { return gain; },
    // Every frame. probe: makeProbe's, asked four times a second within `wide` metres of `p`; soft: rain, snow; dark:
    // night; part: how much of it counts, 0 for the city from the air, 1 in a street. True when the light has to be set again.
    step(dt, now, { on = true, dark = false, soft = false, probe = null, p = null, wide = 3, part = 1 } = {}) {
      if (!on || dark || part <= 0) want = 1;
      else if (soft) want = SOFT;
      else {
        if (now - asked > 250) { asked = now; probe?.ask(p, wide); }
        want = SHADE + (SUN - SHADE) * (probe?.seen ?? 1);
      }
      want = 1 + (want - 1) * Math.min(1, part);
      if (Math.abs(want - gain) < 0.002) { if (gain === want) return false; gain = want; return true; }
      gain += (want - gain) * (1 - Math.exp(-Math.min(dt, 0.25) / 0.7));
      return true;
    },
    reset() { const was = gain; gain = want = 1; asked = -Infinity; return was !== 1; },
  };
}
