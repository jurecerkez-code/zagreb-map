// What hangs over a tram street: the contact wire above every mapped rail, a span wire across the street every thirty
// metres, tied to a house where one stands close and to a pole where none does, and the lamps that hang from them.
// The rails are the mapped ones, so the contact wire is where it really is; where the poles and the ties stand is worked
// out from the houses and the kerbs, as a line crew would, and is not surveyed.
//
// layout() is pure and tested; makeWires() draws it: one call for the wires, each a strip turned to the eye that never
// gets thinner than a pixel but fades instead, and one for the poles with their lamps.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { whitePole } from './lamps.js';

export const CONTACT = 5.47, SPAN = 31, POLE = 8.1, REACH = 13.5;   // metres: the pantograph's height, between two ties, a pole, how far a tie reaches

// How far a point is from a segment [ax, az, bx, bz].
const off = (r, x, z) => {
  const dx = r[2] - r[0], dz = r[3] - r[1], l = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - r[0]) * dx + (z - r[1]) * dz) / l));
  return Math.hypot(x - r[0] - dx * t, z - r[1] - dz * t);
};

// rails: segments [ax, az, bx, bz] in the order their ways run; over(x, z): metres of house there; ground(x, z): its
// height; clear(x, z): no carriageway there. Returns wires [x0, y0, z0, x1, y1, z1, radius], poles [x, y, z, heading]
// and lamps [x, y, z].
export function layout(rails, { over, ground, clear = () => true }) {
  const wires = [], poles = [], lamps = [], ties = [];
  const pole = (x, z, face) => {
    const near = poles.find(p => Math.hypot(p[0] - x, p[2] - z) < 9);
    if (near) return near;
    const p = [x, ground(x, z), z, face];
    poles.push(p);
    return p;
  };
  let run = SPAN * 0.5;
  rails.forEach((r, i) => {
    const [ax, az, bx, bz] = r, l = Math.hypot(bx - ax, bz - az);
    if (l < 0.05) return;
    wires.push([ax, ground(ax, az) + CONTACT, az, bx, ground(bx, bz) + CONTACT, bz, 0.007]);
    const last = rails[i - 1];
    if (!last || Math.hypot(last[2] - ax, last[3] - az) > 0.5) run = SPAN * 0.5;
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    for (let s = SPAN - run; s < l; s += SPAN) {
      const x = ax + ux * s, z = az + uz * s;
      // The other track of the street hangs from the same tie.
      if (ties.some(t => Math.hypot(t.x - x, t.z - z) < SPAN * 0.55)) continue;
      const g = ground(x, z), hold = g + CONTACT + 0.55, ends = [];
      for (const side of [-1, 1]) {
        const nx = -uz * side, nz = ux * side;
        let end = null, post = null;
        for (let o = 1.8; o <= REACH && !end; o += 0.45) {
          const px = x + nx * o, pz = z + nz * o, h = over(px, pz);
          if (h > 4.6) end = [px, g + Math.min(h - 0.5, 8.4), pz];
          else if (!post && h < 0.5 && o > 2.6 && clear(px, pz) && rails.every(q => off(q, px, pz) > 2.0)) post = [px, pz];
        }
        if (!end && post) { const p = pole(post[0], post[1], Math.atan2(-nz, -nx)); end = [p[0], p[1] + POLE - 0.35, p[2]]; }
        if (end) ends.push(end);
      }
      if (!ends.length) continue;
      ties.push({ x, z });
      if (ends.length === 1) wires.push([...ends[0], x, hold, z, 0.030]);             // a bracket from the one side
      else for (const e of ends) wires.push([...e, x, hold, z, 0.006]);
      wires.push([x, hold, z, x, g + CONTACT, z, 0.008]);
      if (ends.length === 2 && ties.length % 2) lamps.push([x, hold - 0.42, z]);
    }
    run = (run + l) % SPAN;
  });
  return { wires, poles, lamps };
}

const WIRE_VERT = /* glsl */`
  in vec4 aFrom;              // one end, and the radius
  in vec3 aTo;
  uniform float uPx;          // half the screen's height in pixels over the tangent of half the view
  out float vCover;
  out vec3 vEye;
  void main() {
    vec2 q = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4 ? 1.0 : 0.0, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5 ? 1.0 : -1.0);
    vec3 p = mix(aFrom.xyz, aTo, q.x);
    vEye = p - cameraPosition;
    vec3 side = cross(aTo - aFrom.xyz, vEye);
    side /= max(length(side), 1e-5);
    float d = length(vEye), px = d / uPx, r = max(aFrom.w, 0.62 * px);
    vCover = min(1.0, aFrom.w / (0.62 * px)) ;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * q.y * r, 1.0);
  }
`;
const WIRE_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  ${REAL_GLSL}
  in float vCover;
  in vec3 vEye;
  out vec4 o;
  void main() {
    float d = length(vEye);
    o = vec4(aerial(uSkyE * 0.045, vEye), clamp(sqrt(vCover) * 0.95, 0.0, 1.0) * (1.0 - smoothstep(FADE.x, FADE.y, d)));
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// A pole is a twelve-sided taper, a lamp a globe under its cap: both turned profiles, told apart by aKind.
const POLE_VERT = /* glsl */`
  in vec4 aAt;                // the foot or the lamp's middle; w: 0 a pole, 1 a lamp, 2 one of the centre's white poles
  out vec3 vN, vW;
  out float vUp;              // metres over the pole's foot
  flat out float vLamp;
  // The centre's poles are white cast iron, as in the photographs of its houses: a drum, a slim shaft with a ring, a knob.
  const vec2 IRON[7] = vec2[7](vec2(0.175, -0.25), vec2(0.165, 1.24), vec2(0.092, 1.34), vec2(0.078, 5.70), vec2(0.104, 5.78), vec2(0.060, 8.02), vec2(0.0, 8.22));
  void main() {
    int ring = gl_VertexID / 72, k = gl_VertexID % 6, seg = (gl_VertexID / 6) % 12;
    float u = float(seg + (k == 1 || k == 2 || k == 4 ? 1 : 0)) / 12.0 * 6.2831853, up = float(ring + (k == 2 || k == 4 || k == 5 ? 1 : 0)) / 6.0;
    vec3 n = vec3(cos(u), 0.0, sin(u)), p;
    if (aAt.w > 1.5) {
      vec2 q = IRON[int(up * 6.0 + 0.5)];
      p = vec3(n.x * q.x, q.y, n.z * q.x);
    } else if (aAt.w > 0.5) {
      float a = (up - 0.5) * 3.14159265;
      n = vec3(n.x * cos(a), sin(a), n.z * cos(a));
      p = n * 0.19;
    } else {
      float h = up * ${(POLE).toFixed(2)}, r = up < 0.01 ? 0.16 : up < 0.18 ? 0.15 : mix(0.115, 0.062, up);
      if (ring == 5 && up > 0.99) r = 0.0;
      p = vec3(n.x * r, h - 0.25 * step(up, 0.01), n.z * r);
    }
    vN = n; vLamp = aAt.w; vUp = p.y;
    vW = aAt.xyz + p;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const POLE_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  in float vUp;
  flat in float vLamp;
  out vec4 o;
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition;
    float vis = mapShadow(vW, n).x;
    bool lamp = vLamp > 0.5 && vLamp < 1.5;
    vec3 c = lamp ? vec3(0.80, 0.79, 0.75) : vLamp > 1.5 ? vec3(0.60, 0.60, 0.575) : vec3(0.105, 0.125, 0.115);
    vec3 lit = c * realLight(n, vis, lamp ? 1.0 : 0.8);
    // A pole is round in the shade too: the sky is brighter on the sun's side of it, and by night the lamps stand to one side.
    float side = dot(n.xz, normalize(uSun.xz + vec2(1e-4)));
    if (!lamp) lit *= mix(1.0 + 0.20 * side, 0.62 + 0.46 * side, uNight) * (0.62 + 0.38 * smoothstep(0.0, 0.7, vUp));
    vec3 r = reflect(normalize(eye), n);
    lit += skyLin(r) * (0.03 + 0.25 * pow(1.0 - max(dot(-normalize(eye), n), 0.0), 4.0));
    lit = aerial(lit, eye);
    if (lamp) lit += vec3(1.0, 0.80, 0.52) * 3.2 * step(0.5, uNight);
    o = vec4(lit, 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// fade: from where to where, in metres, a wire goes out of sight.
export const wirePaint = (THREE, uniforms, own, fade = [170, 330]) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: WIRE_VERT, fragmentShader: WIRE_FRAG,
  defines: { FADE: `vec2(${fade.map(v => v.toFixed(1)).join()})` }, transparent: true, depthWrite: false, side: THREE.DoubleSide });

export function makeWires({ THREE, uniforms, cap = 2600, posts = 700 }) {
  const group = new THREE.Group();
  group.name = 'wires';
  const own = { uPx: { value: 1000 } };
  const inst = (g, name, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); g.setAttribute(name, a); return a; };
  const wg = new THREE.InstancedBufferGeometry(), from = inst(wg, 'aFrom', cap, 4), to = inst(wg, 'aTo', cap, 3);
  wg.setDrawRange(0, 6); wg.instanceCount = 0;
  const wire = new THREE.Mesh(wg, wirePaint(THREE, uniforms, own));
  const pg = new THREE.InstancedBufferGeometry(), at = inst(pg, 'aAt', posts, 4);
  pg.setDrawRange(0, 72 * 6); pg.instanceCount = 0;
  const post = new THREE.Mesh(pg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: POLE_VERT, fragmentShader: POLE_FRAG, side: THREE.DoubleSide }));
  wire.frustumCulled = post.frustumCulled = false;
  wire.renderOrder = 3; wire.name = 'wire'; post.name = 'pole';
  group.add(post, wire);
  return {
    group, get count() { return { wires: wg.instanceCount, poles: pg.instanceCount }; },
    build(rails, how) {
      const l = layout(rails, how), n = Math.min(cap, l.wires.length);
      for (let i = 0; i < n; i++) { const w = l.wires[i]; from.setXYZW(i, w[0], w[1], w[2], w[6]); to.setXYZ(i, w[3], w[4], w[5]); }
      wg.instanceCount = n; from.needsUpdate = to.needsUpdate = true;
      const all = [...l.poles.map(p => [p[0], p[1], p[2], whitePole(p[0], p[2]) ? 2 : 0]), ...l.lamps.map(p => [...p, 1])].slice(0, posts);
      all.forEach((p, i) => at.setXYZW(i, ...p));
      pg.instanceCount = all.length; at.needsUpdate = true;
    },
    view(camera, height) { own.uPx.value = height / 2 / Math.tan(camera.fov * Math.PI / 360); },
  };
}
