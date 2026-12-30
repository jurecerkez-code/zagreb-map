// The people in the streets, at the stops and in the trams: how they are drawn and how they move.
//
// The bodies come from Blender (blender/people.py, MakeHuman's CC0 data), each at three levels of detail: twelve in
// summer's clothes, as the trees of the City's photograph are in leaf, and eight in coats for a day on which it snows. The movement is code: the joint angles of an ordinary gait (hip, knee and ankle through one stride, as gait
// laboratories publish them), a few ways of standing, a seat, a hand on the rail. At load every pose becomes a row of
// bone matrices in one texture, and the planted foot is put on the ground, so nobody slides or floats.
//
// All of them are one draw call a level: the vertex shader fetches its corner of the right body from a texture by
// gl_VertexID (vertex pulling), so a street of three hundred different people costs what one costs.
import { steady } from './net.js';
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { gunzip } from './gz.js';

const BONES = 19, ROWS = 3, GEO_W = 2048;
export const BONE = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, toeL: 14, thighR: 15, shinR: 16, footR: 17, toeR: 18 };
// Every clip: its first frame, how many, and seconds a cycle takes (a walk's comes from its speed instead).
export const CLIPS = (() => {
  const out = {};
  let at = 0;
  for (const [name, n, s] of [['walk', 24, 0], ['stand', 10, 5.5], ['phone', 10, 6.5], ['pockets', 10, 6], ['rail', 10, 4.2], ['sit', 10, 6], ['sitPhone', 10, 7]]) {
    out[name] = { at, n, s };
    at += n;
  }
  return Object.assign(out, { frames: at });
})();

// ---------- the gait ----------
// Knots over one stride, from one heel strike to the next of the same foot: [share of the stride, degrees].
const HIP = [[0, 27], [0.10, 24], [0.30, 6], [0.50, -11], [0.60, -6], [0.73, 16], [0.86, 30], [1, 27]];          // flexion
const KNEE = [[0, 4], [0.13, 17], [0.40, 5], [0.50, 10], [0.62, 38], [0.72, 60], [0.86, 24], [0.96, 3], [1, 4]];  // flexion
const ANKLE = [[0, 1], [0.07, -6], [0.40, 10], [0.50, 5], [0.62, -18], [0.75, -2], [0.88, 3], [1, 1]];            // dorsiflexion
const TOE = [[0, 0], [0.42, 0], [0.58, 28], [0.68, 4], [1, 0]];                                                   // the ball of the foot, bending up
export function knots(list, t) {
  t -= Math.floor(t);
  let i = 0;
  while (list[i + 1][0] < t) i++;
  const [a, x] = list[i], [b, y] = list[i + 1], n = list.length - 1;
  // Catmull-Rom through the knots, round the loop.
  const [pa, px] = i ? list[i - 1] : [list[n - 1][0] - 1, list[n - 1][1]], [qa, qx] = i + 2 <= n ? list[i + 2] : [list[1][0] + 1, list[1][1]];
  const h = b - a, u = (t - a) / h, m0 = (y - px) / (b - pa) * h, m1 = (qx - x) / (qa - a) * h;
  return ((2 * u - 3) * u * u + 1) * x + (((u - 2) * u + 1) * u) * m0 + ((3 - 2 * u) * u * u) * y + ((u - 1) * u * u) * m1;
}
const RAD = Math.PI / 180, TAU = Math.PI * 2;

// 3x3 rotations, row-major, in the body's rest axes: x its left, y up, z where it looks.
const axis = (x, y, z, a) => {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
const mul = (a, b) => {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
};
const X = a => axis(1, 0, 0, a), Y = a => axis(0, 1, 0, a), Z = a => axis(0, 0, 1, a);
const on = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

// A strap's grip over the tram's floor, how far ahead a hand reaches for it, and from the wrist to the palm: metres.
export const GRIP = 1.64;
const REACH = 0.30, PALM = 0.07;

// The rotations of one pose, a 3x3 a bone in the rest pose's own axes. J: the joints, [x, y, z] each.
function rotations(clip, t, J) {
  const R = Array.from({ length: BONES }, () => null), w = TAU * t, B = BONE;
  // The rest pose holds its arms out and its feet apart: these bring the one down to the side and the other under it.
  const down = side => {
    const a = J[side > 0 ? B.armL : B.armR], h = J[side > 0 ? B.handL : B.handR];
    return -side * (Math.PI / 2 - Math.atan2(a[1] - h[1], Math.abs(h[0] - a[0])));
  };
  const under = side => {
    const a = J[side > 0 ? B.thighL : B.thighR], h = J[side > 0 ? B.footL : B.footR];
    return -side * Math.atan2(Math.abs(h[0]) - Math.abs(a[0]), a[1] - h[1]);
  };
  // The rest pose's elbows are bent already, by this much; a pose's `elbow` is the whole angle, so it comes off first.
  const bent = side => {
    const f = J[side > 0 ? B.foreL : B.foreR], h = J[side > 0 ? B.handL : B.handR];
    return Math.atan2(h[2] - f[2], Math.hypot(h[0] - f[0], h[1] - f[1]));
  };
  // out: how far the arm hangs off the side; fwd: the shoulder's flexion; elbow: its own; turn: the forearm's turn inward.
  const arm = (side, out, fwd, elbow, turn = 0) => {
    const [a, f] = side > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR], lower = Z(down(side) + side * out * RAD), back = Z(-down(side) - side * out * RAD);
    R[a] = mul(mul(X(-fwd * RAD), Y(-side * turn * RAD)), lower);
    const ax = on(back, [1, 0, 0]);
    R[f] = axis(ax[0], ax[1], ax[2], bent(side) - elbow * RAD);
  };
  const leg = (side, hip, knee, ankle, toe, spread = 1.5, out = 5) => {
    const [a, b, c, d] = side > 0 ? [B.thighL, B.shinL, B.footL, B.toeL] : [B.thighR, B.shinR, B.footR, B.toeR];
    R[a] = mul(X(-hip * RAD), mul(Y(side * (out - 6) * RAD), Z(under(side) + side * spread * RAD)));
    R[b] = X(knee * RAD); R[c] = X(-ankle * RAD); R[d] = X(-toe * RAD);
  };
  const breath = Math.sin(w) * 0.6;
  let root = [0, 0, 0];
  if (clip === 'walk') {
    for (const side of [1, -1]) {
      const p = t + (side > 0 ? 0 : 0.5);
      leg(side, knots(HIP, p), knots(KNEE, p), knots(ANKLE, p), knots(TOE, p), 0.6, 6);
      const swing = Math.cos(TAU * p);                                     // the arm goes with the other leg
      arm(side, 7, -swing * 17 + 3, 20 - swing * 9);
    }
    R[B.hips] = mul(Y(Math.cos(w) * -4.5 * RAD), mul(Z(Math.sin(w) * 2.6 * RAD), X(3.5 * RAD)));
    R[B.spine] = mul(Y(Math.cos(w) * 4.5 * RAD), Z(Math.sin(w) * -2.4 * RAD));
    R[B.chest] = Y(Math.cos(w) * 4.8 * RAD);
    R[B.neck] = Y(Math.cos(w) * -4.4 * RAD);
    R[B.head] = X((1.6 * Math.cos(2 * w) - 3) * RAD);
    return { R, root };
  }
  const sway = Math.sin(w) * 0.8;
  if (clip === 'sit' || clip === 'sitPhone') {
    leg(1, 84, 82, 0, 0, -1, 8); leg(-1, 86, 88, 0, 0, -1, 8);           // knees together: a seat is 42 cm wide and stands by the wall
    R[B.hips] = X(-9 * RAD);
    R[B.spine] = X((4 + breath * 0.4) * RAD); R[B.chest] = X((5 + breath) * RAD);
    if (clip === 'sit') {
      arm(1, 3, 24, 62, 30); arm(-1, 3, 27, 58, 34);
      R[B.neck] = Y(Math.sin(w) * 9 * RAD); R[B.head] = mul(Y(Math.sin(w + 0.4) * 12 * RAD), X(2 * RAD));
    } else {
      arm(1, 2, 30, 84, 34); arm(-1, 2, 34, 88, 30);
      R[B.neck] = X((13 + sway) * RAD); R[B.head] = X(17 * RAD);
    }
    return { R, root, seated: true };
  }
  leg(1, 1 + sway * 0.4, 3, 1, 0, 3.2, 9); leg(-1, 3 - sway * 0.4, 6, 2, 0, 3.4, 10);
  R[B.hips] = mul(Z(sway * 1.2 * RAD), Y(-2 * RAD)); R[B.spine] = Z(-sway * 1.4 * RAD); R[B.chest] = X(breath * RAD);
  R[B.neck] = Y(Math.sin(w) * 10 * RAD); R[B.head] = Y(Math.sin(w + 0.5) * 12 * RAD);
  arm(1, 6, 2 + sway, 12); arm(-1, 6, 3 - sway, 14);
  if (clip === 'phone') {
    arm(-1, 9, 34, 98, 28);
    R[B.neck] = X(12 * RAD); R[B.head] = X((15 + sway) * RAD);
  } else if (clip === 'pockets') {
    arm(1, 17, -9, 38, 26); arm(-1, 17, -9, 38, 26);
  } else if (clip === 'rail') {
    // The hand goes to the strap: shoulder and elbow solved for its height and an easy reach, whoever's arm it is.
    const s = J[B.armR], f = J[B.foreR], h = J[B.handR], len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const a = len(s, f), b = len(f, h) + PALM, up = GRIP - s[1], d = Math.min(a + b - 0.01, Math.hypot(up, REACH));
    const lift = Math.atan2(REACH, -up) - Math.acos((a * a + d * d - b * b) / (2 * a * d)), bend = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
    arm(-1, 4, lift / RAD, bend / RAD + sway, 0);
  }
  return { R, root };
}

// Where a point of the rest pose, moved with bone b, is in a pose: from the feet, [to their left, up, ahead].
const moved = (rows, b, q) => [0, 1, 2].map(r => { const o = b * 12 + 4 * r; return rows[o] * q[0] + rows[o + 1] * q[1] + rows[o + 2] * q[2] + rows[o + 3]; });
const palm = (J, rows, fore, hand, on = PALM) => {
  const f = J[fore], h = J[hand], l = Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]);
  return moved(rows, fore, h.map((v, k) => v + (v - f[k]) / l * on));
};
// The hand on a strap, of the one who holds it.
export const gripOf = (J, parents) => palm(J, poseBones(J, parents, 'rail', 0).rows, BONE.foreR, BONE.handR);
// The telephone in the hands of one who looks at it: where it is, and the way its screen faces.
export function phoneOf(J, parents, clip) {
  const { rows } = poseBones(J, parents, clip, 0), right = palm(J, rows, BONE.foreR, BONE.handR, 0.095), left = palm(J, rows, BONE.foreL, BONE.handL, 0.095);
  const apart = Math.hypot(...right.map((v, k) => v - left[k])), at = right.map((v, k) => (clip === 'sitPhone' && apart < 0.3 ? (v + left[k]) / 2 : v));
  const eyes = moved(rows, BONE.head, [J[BONE.head][0], J[BONE.head][1] + 0.10, J[BONE.head][2] + 0.09]), to = eyes.map((v, k) => v - at[k]), l = Math.hypot(...to), face = to.map(v => v / l);
  return { at: at.map((v, k) => v + face[k] * 0.025), face };
}

// One pose as BONES affine rows [m00 m01 m02 tx ...] that carry a rest vertex where it belongs, and where its feet are.
// `head`: the file's joints and parents.
export function poseBones(J, parents, clip, t) {
  const { R, seated } = rotations(clip, t, J), G = [];
  const id = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let b = 0; b < BONES; b++) {
    const local = R[b] ?? id, p = parents[b];
    if (p < 0) { G.push({ r: local, at: J[b].slice() }); continue; }
    const g = G[p], d = on(g.r, [J[b][0] - J[p][0], J[b][1] - J[p][1], J[b][2] - J[p][2]]);
    G.push({ r: mul(g.r, local), at: [g.at[0] + d[0], g.at[1] + d[1], g.at[2] + d[2]] });
  }
  const point = (b, q) => { const d = on(G[b].r, [q[0] - J[b][0], q[1] - J[b][1], q[2] - J[b][2]]); return [G[b].at[0] + d[0], G[b].at[1] + d[1], G[b].at[2] + d[2]]; };
  // The soles: heel, ball and tip of each foot, on the rest pose's own ground.
  const soles = [[BONE.footL, BONE.toeL], [BONE.footR, BONE.toeR]].map(([f, k]) => [
    point(f, [J[f][0], 0, J[f][2] - 0.055]), point(f, [J[k][0], 0, J[k][2]]), point(k, [J[k][0], 0, J[k][2] + 0.075])]);
  let lift = -Math.min(...soles.flat().map(p => p[1])), fwd = 0;
  if (seated) { lift = 0.105 - G[0].at[1]; fwd = -G[0].at[2]; }        // the hips over the seat's own surface
  const rows = new Float32Array(BONES * 12);
  G.forEach((g, b) => {
    const o = on(g.r, J[b]);
    for (let r = 0; r < 3; r++) {
      rows.set(g.r.slice(r * 3, r * 3 + 3), b * 12 + r * 4);
      rows[b * 12 + r * 4 + 3] = g.at[r] - o[r] + (r === 1 ? lift : r === 2 ? fwd : 0);
    }
  });
  return { rows, soles: soles.map(s => s.map(p => [p[0], p[1] + lift, p[2] + fwd])) };
}

// How far one stride carries this body: what the planted foot travels backwards under it over the cycle.
export function strideOf(J, parents, frames = 24) {
  let way = 0, last = null;
  for (let i = 0; i <= frames; i++) {
    const { soles } = poseBones(J, parents, 'walk', i / frames), all = soles.flat();
    // Of what touches the ground, the part that goes back fastest bears the weight; a toe that scuffs past does not.
    if (last) way += Math.max(0, ...all.map((p, k) => (p[1] < 0.02 && last[k][1] < 0.03 ? last[k][2] - p[2] : 0)));
    last = all;
  }
  return way;
}

// ---------- the file ----------
export function parsePeople(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const base = 4 + n, parents = head.bones.map(b => b[1]);
  const people = head.people.map(p => ({
    name: p.name, old: !!p.old,
    joints: Array.from({ length: BONES }, (_, b) => p.joints.slice(b * 3, b * 3 + 3)),
    lods: p.lods.map(([at, nv, ni]) => {
      const cols = new Int16Array(buf.slice(base + at, base + at + nv * 16)), steps = new Int16Array(buf.slice(base + at + nv * 16, base + at + nv * 16 + ni * 2));
      const idx = new Uint16Array(ni);
      for (let i = 0, v = 0; i < ni; i++) idx[i] = v += steps[i];
      return { nv, ni, cols, idx };
    }),
  }));
  return { unit: head.unit, parents, people };
}

const VERT = /* glsl */`
  precision highp float;
  precision highp int;
  precision highp isampler2D;
  uniform isampler2D uGeo;
  uniform sampler2D uPose;
  uniform int uCorners;
  uniform float uUnit;
  in vec4 aAt;        // where the feet (or the seat) are, and the way it faces
  in vec4 aHow;       // which body, the clip's first frame, how many it has, how far through it
  in vec4 aTop, aLeg, aHair, aKnit;   // the colours it wears; aTop.a: its size, aLeg.a: 1 inside a tram
  out vec3 vWorld, vN, vTint;
  out vec2 vUv;
  flat out ivec2 vKind;   // what this triangle is, and whether it sits in a tram
  const int BONES = ${BONES};
  mat3x4 bone(int row, int b) {
    int x = b * 3;
    return mat3x4(texelFetch(uPose, ivec2(x, row), 0), texelFetch(uPose, ivec2(x + 1, row), 0), texelFetch(uPose, ivec2(x + 2, row), 0));
  }
  void main() {
    int who = int(aHow.x + 0.5), k = (who * uCorners + gl_VertexID) * 2;
    ivec4 a = texelFetch(uGeo, ivec2(k % ${GEO_W}, k / ${GEO_W}), 0), b = texelFetch(uGeo, ivec2((k + 1) % ${GEO_W}, (k + 1) / ${GEO_W}), 0);
    vec3 p = vec3(a.xyz) / uUnit;
    int code = b.z & 65535;
    vec2 q = vec2(ivec2((a.w << 24) >> 24, (a.w << 16) >> 24)) / 127.0;
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))) * ((code >> 13 & 1) == 1 ? -1.0 : 1.0));
    int kind = code >> 10 & 7;
    float f = fract(aHow.w) * aHow.z, w = float(b.w) / 255.0;
    int r0 = who * ${CLIPS.frames} + int(aHow.y + 0.5), i0 = int(f) % int(aHow.z), i1 = (i0 + 1) % int(aHow.z);
    float t = fract(f);
    int b0 = code & 31, b1 = code >> 5 & 31;
    mat3x4 m = bone(r0 + i0, b0) * (w * (1.0 - t)) + bone(r0 + i1, b0) * (w * t);
    if (w < 0.996) m += bone(r0 + i0, b1) * ((1.0 - w) * (1.0 - t)) + bone(r0 + i1, b1) * ((1.0 - w) * t);
    p = vec4(p, 1.0) * m;
    n = normalize(vec4(n, 0.0) * m);
    p *= 0.8 + 0.4 * aTop.a;
    // The body looks along +z; the street's headings are measured from +x towards +z.
    float c = cos(aAt.w), s = sin(aAt.w);
    mat3 turn = mat3(s, 0.0, -c, 0.0, 1.0, 0.0, c, 0.0, s);
    vWorld = aAt.xyz + turn * p;
    vN = turn * n;
    vUv = vec2(ivec2(b.xy) & 65535) / 65535.0;
    vUv.y = 1.0 - vUv.y;                      // the file counts from the bottom, the picture from the top
    vTint = kind == 1 ? aTop.rgb : kind == 2 ? aLeg.rgb : kind == 3 ? aHair.rgb : kind == 5 ? aKnit.rgb : vec3(-1.0);
    vKind = ivec2(kind, aLeg.a > 0.5 ? 1 : 0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow, uSkyT, uSeen;
  uniform sampler2D uAtlas;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vWorld, vN, vTint;
  in vec2 vUv;
  flat in ivec2 vKind;
  out vec4 pc_fragColor;
  #define gl_FragColor pc_fragColor
  void main() {
    vec4 t = texture(uAtlas, vUv);
    if (vKind.x == 3 && t.a < 0.42) discard;
    vec3 eye = vWorld - cameraPosition;
    float d = length(eye);
    vec3 dir = eye / max(d, 1e-3), n = normalize(vN);
    if (vKind.x == 3 && dot(n, dir) > 0.0) n = normalize(n - dir * 2.0 * dot(n, dir));
    vec3 c = t.rgb * t.rgb;                                       // near enough to linear, and what the tints were made for
    if (vTint.x >= 0.0) c = vTint * vTint * c * 4.0;
    bool skin = vKind.x == 0;
    float aboard = float(vKind.y);
    float facing = dot(n, uSun), vis = 0.0;
    vis = facing > -0.3 ? mapShadow(vWorld, n).x : unlit(vWorld, n);
    // Skin and wool let some light round the edge.
    float soft = skin ? 0.28 : 0.12, wrap = max((facing + soft) / (1.0 + soft), 0.0);
    vec3 amb = ambient(n) * (0.62 + 0.38 * smoothstep(-0.9, 0.4, n.y));
    amb = mix(amb, (uSkyE * 0.72 + uGrdE * 0.3) * (0.62 + 0.38 * n.y) + vec3(0.92, 0.96, 1.0) * mix(0.10, 0.5, uNight), aboard);
    vec3 sun = uSunE * vis * wrap;
    if (skin) sun *= mix(vec3(1.0, 0.72, 0.62), vec3(1.0), smoothstep(0.0, 0.35, facing));
    if (uSnow > 0.0 && !skin) c = mix(c, vec3(0.80, 0.84, 0.90), uSnow * (1.0 - aboard) * smoothstep(0.55, 0.95, n.y) * 0.7);
    c *= 1.0 - 0.30 * uWet * (1.0 - aboard) * (skin ? 0.2 : 1.0);
    vec3 lit = c * (sun + amb);
    float rim = pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 4.0);
    lit += amb * rim * (skin ? 0.05 : 0.035);
    vec3 r = reflect(dir, n);
    float shine = vKind.x == 3 ? 0.35 : vKind.x == 4 ? 0.22 : skin ? 0.05 : 0.0;
    lit += uSunE * vis * pow(max(dot(r, uSun), 0.0), 26.0) * shine * 0.4;
    gl_FragColor = vec4(mix(aerial(lit, eye), lit, aboard), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function loadPeople(base, winter = false) {
  const name = winter ? 'people-winter' : 'people';
  const [bin, image] = await Promise.all([
    steady(`${base}${name}.bin.gz`).then(r => { if (!r.ok) throw new Error(`${name}.bin.gz: ${r.status}`); return r.arrayBuffer(); }).then(gunzip),
    steady(`${base}${name}.webp`).then(r => { if (!r.ok) throw new Error(`${name}.webp: ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })),
  ]);
  return { ...parsePeople(bin.buffer ? bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) : bin), image };
}

const PHONE_VERT = /* glsl */`
  in vec4 aAt, aHeld;      // the feet and the way they face; the telephone from there, w the body's size
  in vec3 aFace;
  out vec3 vP, vN, vWorld;
  void main() {
    vec3 z = normalize(aFace), x = normalize(cross(vec3(0.0, 1.0, 0.0), z)), y = cross(z, x);
    vP = position;
    vec3 p = aHeld.xyz * aHeld.w + x * position.x + y * position.y + z * position.z, n = x * normal.x + y * normal.y + z * normal.z;
    float c = cos(aAt.w), s = sin(aAt.w);
    mat3 turn = mat3(s, 0.0, -c, 0.0, 1.0, 0.0, c, 0.0, s);
    vN = turn * n; vWorld = aAt.xyz + turn * p;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const PHONE_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vP, vN, vWorld;
  out vec4 o;
  void main() {
    vec3 lit = vec3(0.025) * realLight(normalize(vN), 0.4, 0.9);
    if (vP.z > 0.0035 && abs(vP.x) < 0.034 && abs(vP.y) < 0.071) {      // the screen: a bar, a picture, some lines
      vec2 q = vec2(vP.x / 0.068 + 0.5, vP.y / 0.142 + 0.5);
      vec3 c = q.y > 0.92 ? vec3(0.10, 0.16, 0.30) : q.y > 0.52 ? mix(vec3(0.20, 0.32, 0.45), vec3(0.62, 0.46, 0.30), q.x * q.y) : vec3(0.62) - 0.38 * step(0.5, fract(q.y * 14.0)) * step(q.x, 0.86) * step(0.08, q.x);
      lit = c * (uNight > 0.5 ? 0.55 : 0.8);
    }
    o = vec4(lit, 1.0);
    #define gl_FragColor o
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// caps: how many can be drawn at each level, nearest first.
export function makeCrowd({ THREE, uniforms, data, caps = [22, 130, 520], cast = 0, layer = 0 }) {
  const group = new THREE.Group();
  group.name = 'people';
  const { people, parents, unit } = data;
  // Every pose of everybody: a row of BONES * 3 texels.
  const poses = new Float32Array(people.length * CLIPS.frames * BONES * ROWS * 4);
  people.forEach((p, i) => {
    for (const [clip, c] of Object.entries(CLIPS)) {
      if (!c.n) continue;
      for (let f = 0; f < c.n; f++) poses.set(poseBones(p.joints, parents, clip, f / c.n).rows, (i * CLIPS.frames + c.at + f) * BONES * ROWS * 4);
    }
    p.stride = strideOf(p.joints, parents);
  });
  const poseTex = new THREE.DataTexture(poses, BONES * ROWS, people.length * CLIPS.frames, THREE.RGBAFormat, THREE.FloatType);
  poseTex.needsUpdate = true;
  const atlas = new THREE.Texture(data.image);
  atlas.flipY = false; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = 4; atlas.needsUpdate = true;
  const make = (l, cap, shadow) => {
    const corners = Math.max(...people.map(p => p.lods[l].ni)), total = corners * people.length * 2;
    const h = Math.ceil(total / GEO_W), geo = new Int16Array(GEO_W * h * 4);
    people.forEach((p, i) => {
      const { nv, ni, cols, idx } = p.lods[l];
      for (let k = 0; k < corners; k++) {
        const v = idx[k < ni ? k : ni - 1], at = (i * corners + k) * 8;     // past its own triangles: one point, no area
        for (let c = 0; c < 8; c++) geo[at + c] = cols[c * nv + v];
      }
    });
    const tex = new THREE.DataTexture(geo, GEO_W, h, THREE.RGBAIntegerFormat, THREE.ShortType);
    tex.internalFormat = 'RGBA16I';
    tex.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry();
    const inst = (name, type, norm) => {
      const a = new THREE.InstancedBufferAttribute(new type(cap * 4), 4, norm);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const at = inst('aAt', Float32Array), how = inst('aHow', Float32Array), dress = ['aTop', 'aLeg', 'aHair', 'aKnit'].map(n => inst(n, Uint8Array, true));
    g.setDrawRange(0, corners);
    g.instanceCount = 0;
    const u = { ...uniforms, uGeo: { value: tex }, uPose: { value: poseTex }, uCorners: { value: corners }, uUnit: { value: unit }, uAtlas: { value: atlas } };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, side: THREE.DoubleSide,
      fragmentShader: shadow ? 'precision mediump float; out vec4 o; void main() { o = vec4(1.0); }' : FRAG }));
    mesh.frustumCulled = false;
    if (shadow) mesh.layers.set(layer);                 // in the sun's view only the shape counts
    mesh.name = shadow ? 'people-cast' : `people-${l}`;
    group.add(mesh);
    return { cap, mesh, g, at, how, dress, n: 0 };
  };
  const levels = caps.map((cap, l) => make(l, cap, false)), shade = cast ? make(caps.length - 1, cast, true) : null, all = shade ? [...levels, shade] : levels;
  // The telephones, for those near enough to see one.
  const PHONES = 40, held = {}, pg = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(0.073, 0.150, 0.008));
  const [pAt, pHeld, pFace] = [['aAt', 4], ['aHeld', 4], ['aFace', 3]].map(([n, s]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PHONES * s), s); a.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(n, a); return a; });
  const phones = new THREE.Mesh(pg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: PHONE_VERT, fragmentShader: PHONE_FRAG }));
  phones.frustumCulled = false; phones.name = 'phones'; group.add(phones);
  let nPhones = 0;
  function phone(who, clip, x, y, z, heading, size) {
    if (nPhones >= PHONES) return;
    const h = held[`${who},${clip}`] ??= phoneOf(people[who].joints, parents, clip);
    pAt.setXYZW(nPhones, x, y, z, heading); pHeld.setXYZW(nPhones, ...h.at, size); pFace.setXYZ(nPhones++, ...h.face);
  }
  function write(l, who, clip, phase, x, y, z, heading, look, aboard) {
    const i = l.n++ * 4, c = CLIPS[clip], A = l.at.array, H = l.how.array;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = heading;
    H[i] = who; H[i + 1] = c.at; H[i + 2] = c.n; H[i + 3] = phase - Math.floor(phase);
    const [t, g, h, k] = l.dress;
    t.array.set(look.top, i); t.array[i + 3] = Math.round((look.size - 0.8) / 0.4 * 255);
    g.array.set(look.leg, i); g.array[i + 3] = aboard ? 255 : 0;
    h.array.set(look.hair, i); k.array.set(look.knit, i);
    return true;
  }
  return {
    group, levels, people,
    strideOf: who => people[who].stride,
    begin() { for (const l of all) l.n = 0; nPhones = 0; },
    // who: the body; clip: its name; phase: 0..1 through it; look: { top, leg, hair, knit } as [r, g, b] bytes, size 0.8..1.2.
    put(level, who, clip, phase, x, y, z, heading, look, aboard = 0, casts = false) {
      if (casts && shade && shade.n < shade.cap) write(shade, who, clip, phase, x, y, z, heading, look, aboard);
      if (level === 0 && (clip === 'phone' || clip === 'sitPhone')) phone(who, clip, x, y, z, heading, look.size);
      while (level < levels.length && levels[level].n >= levels[level].cap) level++;
      return !!levels[level] && write(levels[level], who, clip, phase, x, y, z, heading, look, aboard);
    },
    end() {
      pg.instanceCount = nPhones; phones.visible = nPhones > 0;
      if (nPhones) for (const a of [pAt, pHeld, pFace]) a.needsUpdate = true;
      for (const l of all) {
        l.g.instanceCount = l.n;
        l.mesh.visible = l.n > 0;
        if (!l.n) continue;
        for (const a of [l.at, l.how, ...l.dress]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; }
      }
    },
  };
}

// What somebody wears, from a seed: summer's light cottons, now and then a bright one, or winter's darker wool.
const LIGHT = ['#f2efe8', '#e9e6dd', '#dfe5ea', '#f0ece0', '#c9d3dc', '#d9cfbd', '#1d1e22', '#2b2e36', '#33435e', '#64798f', '#8fb0c9', '#b9c7a8', '#6f7f5c', '#a8524c', '#cf9486', '#d8c28c', '#7b8086', '#a9aeb3', '#d7a9b0', '#3f6f6a'];
const COTTONS = ['#424d61', '#56657c', '#2f3847', '#74808f', '#1f2126', '#a8977a', '#c2b596', '#5a5f66', '#8d8f88', '#34435c'];
const TOPS = ['#22283a', '#1b1c20', '#3a3c42', '#5a4632', '#7c6248', '#2e3a30', '#4a1f28', '#33455f', '#6d6a63', '#23405a', '#8d1f2a', '#c9bfae', '#51606e', '#2b2b2f', '#3f5a4a', '#b5752c'];
const LEGS = ['#2b3a55', '#1f2430', '#1c1c1f', '#3b4a66', '#4a4640', '#2a2f3a', '#5b5a58', '#38455a'];
const HAIRS = ['#2a1d15', '#1a1412', '#4b3423', '#6d4a2c', '#8c6b42', '#3a2820'], GREYS = ['#8e8c88', '#a9a7a2', '#6f6d6a'];
const KNITS = ['#6a2630', '#b9b3a6', '#2b3650', '#4d4f55', '#2a2a2e', '#36473c', '#1f1f24', '#6b5d58'];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function dress(seed, old = false, winter = false) {
  const r = k => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const pick = (l, k) => rgb(l[Math.floor(r(k) * l.length)]);
  return { top: pick(winter ? TOPS : LIGHT, 1), leg: pick(winter ? LEGS : COTTONS, 2), hair: pick(old ? GREYS : HAIRS, 3), knit: pick(KNITS, 4), size: 0.95 + 0.10 * r(5) };
}
