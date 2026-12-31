// The closed roof of a wood. The trees of web/canopy.js stand sixteen metres apart, and from the cable car or from a hill
// one looked between them on a lawn; a beech wood on Medvednica shows no ground at all. So a sheet lies over the woods of the
// map, two thirds as high as their trees: crowns by the shader, the colour from the City's photograph, and where that shows
// a roof, a road, a clearing or a piste it has a hole. The trees near the eye stand out of it.
//
// leavesFor() is pure and tested: a quadtree round the eye, its pieces the smaller the nearer (after F. Strugar's CDLOD: a
// piece's points slide onto the next coarser grid before that one takes over, so no crack opens). One draw call.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { CLIPMAP_GLSL, FAR_GROUND_GLSL } from './ortho-clipmap.js';

export const CELLS = 16;                         // the squares along a piece's side
const FINE = 32, LEVELS = 8;                     // metres of the smallest piece; how often it doubles
export const FAR = 5200;                         // metres from the eye at which the sheet has sunk into the photograph
export const HIGH = 10.5;                        // metres: its height over the ground in a grown wood
const SPLIT = 3;                                 // a piece is parted when nearer than so many of its halves

// The pieces to draw: [x, z, side] of each, flat, into out. eye { x, y, z }; stands(x, z, side): is there a wood in it;
// sees(x, z, side): is it on the screen.
export function leavesFor(eye, floor, stands, sees, out = [], split = SPLIT, fine = FINE) {
  out.length = 0;
  const top = fine * 2 ** (LEVELS - 1), up = Math.max(0, eye.y - floor);
  const visit = (x, z, side) => {
    const dx = Math.max(x - eye.x, 0, eye.x - x - side), dz = Math.max(z - eye.z, 0, eye.z - z - side), d = Math.hypot(dx, dz, up);
    if (d > FAR || !stands(x, z, side) || !sees(x, z, side)) return;
    if (side > fine && d < split * side) { const h = side / 2; visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h); } else out.push(x, z, side);
  };
  for (let i = Math.floor((eye.x - FAR) / top); i <= Math.floor((eye.x + FAR) / top); i++) for (let j = Math.floor((eye.z - FAR) / top); j <= Math.floor((eye.z + FAR) / top); j++) visit(i * top, j * top, top);
  return out;
}

// The groves of a town are no wood: their trees stand each by itself, and a roof over them is a lighter patch among them.
// So the woods are told apart in squares of 64 metres that touch, and one of fewer cells than least is left out.
const LEAST = 1200, BLOCK = 4;                   // cells of 16 m: some thirty hectares; and the cells along a square's side (>> 2 below)
function smallOut(field, w, h, least) {
  const W = Math.ceil(w / BLOCK), H = Math.ceil(h / BLOCK), n = new Uint8Array(W * H), id = new Uint32Array(W * H), sizes = [0], stack = [];
  for (let y = 0, k = 0; y < h; y++) for (let x = 0, r = (y >> 2) * W; x < w; x++, k++) if (field[k]) n[r + (x >> 2)]++;
  for (let s = 0; s < n.length; s++) {
    if (n[s] < BLOCK * BLOCK / 2 || id[s]) continue;             // a square half in the wood is of it; a hedge joins nothing
    const of = sizes.length; let size = 0;
    id[s] = of; stack.push(s);
    while (stack.length) {
      const c = stack.pop(), x = c % W, y = (c - x) / W;
      size += n[c];
      for (const q of [x ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y ? c - W : -1, y < H - 1 ? c + W : -1]) if (q >= 0 && !id[q] && n[q] >= BLOCK * BLOCK / 2) { id[q] = of; stack.push(q); }
    }
    sizes.push(size);
  }
  // a square on the edge of a big wood is of it as well
  const big = c => id[c] > 0 && sizes[id[c]] >= least;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = y * W + x;
    if (!n[c] || big(c) || (x && big(c - 1)) || (x < W - 1 && big(c + 1)) || (y && big(c - W)) || (y < H - 1 && big(c + W))) continue;
    for (let j = y * BLOCK, to = Math.min(h, j + BLOCK); j < to; j++) field.fill(0, j * w + x * BLOCK, j * w + Math.min(w, x * BLOCK + BLOCK));
  }
}

// Towards the meadow the sheet slopes down under the crowns of the outermost trees: upright, it stood round the lawns of
// Maksimir like a cliff. SLOPE: the most a cell may hold, by how many cells it lies from the wood's edge. What is kept
// clear inside a wood (the lane of the cable car) has its trees like a wall on both sides, and keeps them.
export const SLOPE = [0, 108, 146];
function slopeDown(field, mask, much, w, h) {
  const far = new Uint8Array(w * h), most = SLOPE.length;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) far[k] = !much[mask[k]] ? 0 : !x || !y || x === w - 1 || y === h - 1 ? 1 : Math.min(most, 1 + Math.min(far[k - 1], far[k - w], far[k - w - 1], far[k - w + 1]));
  for (let y = h - 1, k = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, k--) {
    if (far[k] > 1 && x < w - 1 && y < h - 1 && x) far[k] = Math.min(far[k], 1 + Math.min(far[k + 1], far[k + w], far[k + w + 1], far[k + w - 1]));
    if (field[k] && far[k] < most) field[k] = Math.min(field[k], SLOPE[far[k]]);
  }
}

// How much wood there is in each cell of the mask, 0 to 255; bare(x, z): what is kept clear. And a pyramid of its greatest,
// so that a piece without any is left out.
export function woodField({ mask, m, classes, bare = null, least = LEAST }) {
  const much = [0, ...classes.map(c => (c === 'forest' || c === 'wood' ? 255 : c === 'scrub' ? 96 : 0))], field = new Uint8Array(m.w * m.h);
  for (let k = 0; k < field.length; k++) if (much[mask[k]]) field[k] = bare?.(m.x0 + (k % m.w) * m.cell, m.z0 + Math.floor(k / m.w) * m.cell) ? 0 : much[mask[k]];
  if (least) smallOut(field, m.w, m.h, least);
  slopeDown(field, mask, much, m.w, m.h);
  const steps = [];
  for (let side = 4; side <= 256; side *= 4) {
    const w = Math.ceil(m.w / side), h = Math.ceil(m.h / side), any = new Uint8Array(w * h), from = steps.at(-1);
    if (from) for (let k = 0; k < from.any.length; k++) { if (from.any[k]) any[(Math.floor(k / from.w) >> 2) * w + ((k % from.w) >> 2)] = 1; }
    else for (let k = 0; k < field.length; k++) { if (field[k]) any[(Math.floor(k / m.w) >> 2) * w + ((k % m.w) >> 2)] = 1; }
    steps.push({ side, w, h, any });
  }
  const stands = (x, z, side) => {
    const n = side / m.cell, s = steps.find(q => q.side >= n / 2) ?? steps.at(-1), c = s.side * m.cell;
    const i0 = Math.max(0, Math.floor((x - m.x0) / c)), i1 = Math.min(s.w - 1, Math.floor((x + side - m.x0) / c)), j0 = Math.max(0, Math.floor((z - m.z0) / c)), j1 = Math.min(s.h - 1, Math.floor((z + side - m.z0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (s.any[j * s.w + i]) return true;
    return false;
  };
  return { field, stands };
}

const SHARED = /* glsl */`
  uniform sampler2D uWood;
  uniform vec4 uWoodAt;                                        // x0, z0 of its first cell's middle, metres of a cell, how far it is up
  uniform float uLow;
  float cr(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float crN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cr(i), cr(i + vec2(1, 0)), f.x), mix(cr(i + vec2(0, 1)), cr(i + vec2(1, 1)), f.x), f.y); }
  float woodAt(vec2 w) { return textureLod(uWood, ((w - uWoodAt.xy) / uWoodAt.z + 0.5) / vec2(textureSize(uWood, 0)), 0.0).r; }
  // The crowns under w: how high here (0 between them, 1 on top), which way they lean, one's own number.
  vec4 crown(vec2 w) {
    vec2 p = w / 7.6, i = floor(p), f = fract(p), at = vec2(0.0); float best = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(x, y), r = c + 0.5 + 0.72 * (vec2(cr(i + c), cr(i + c + 17.0)) - 0.5) - f;
      float n = cr(i + c + 31.0), l = dot(r, r) * mix(0.8, 1.35, n);
      if (l < best) { best = l; at = -r; id = n; }
    }
    return vec4(sqrt(max(0.0, 1.0 - best * 1.35)), at, id);
  }
  // A clearing by the photograph: brighter than any crown, be it a road, a roof or a meadow.
  float clearBy(vec4 p, float lo, float hi) { return p.a * smoothstep(lo, hi, dot(p.rgb, vec3(0.3, 0.59, 0.11))); }
`;
const VERT = glsl => /* glsl */`
  precision highp float;
  ${glsl}
  ${CLIPMAP_GLSL}
  ${SHARED}
  in vec3 aPiece;                                              // x, z, side
  uniform float uSplit;
  out vec3 vW;
  out float vHigh;
  void main() {
    float cell = aPiece.z / ${CELLS.toFixed(1)};
    vec2 k = position.xz, w = aPiece.xy + k * cell;
    float d = distance(cameraPosition, vec3(w.x, hEff(w), w.y)), end = uSplit * aPiece.z * 2.0;
    k -= fract(k * 0.5) * 2.0 * smoothstep(0.72, 0.98, d / end);      // an odd point slides to its even neighbour
    w = aPiece.xy + k * cell;
    d = distance(cameraPosition.xz, w);
    float wood = woodAt(w), high = ${HIGH.toFixed(1)} * smoothstep(0.25, 0.80, wood) * (0.80 + 0.45 * crN(w / 90.0) + 0.30 * (crN(w / 17.0) - 0.5));
    if (uClipOn > 0.5) high *= 1.0 - 0.9 * clearBy(orthoAt(w, vec2(max(6.0, cell), 0.0), vec2(0.0, max(6.0, cell))), 0.13, 0.22);
    float round_ = 1.0 - smoothstep(110.0, 210.0, d);            // near by the crowns stand up out of it
    if (round_ > 0.0) high += smoothstep(3.0, 8.0, high) * round_ * 3.4 * (crown(w).x - 0.55);
    high *= uWoodAt.w * (1.0 - smoothstep(${(FAR * 0.62).toFixed(1)}, ${(FAR * 0.96).toFixed(1)}, distance(cameraPosition, vec3(w.x, 0.0, w.y))));
    high *= mix(1.0, smoothstep(55.0, 150.0, d), uLow);               // who walks in the wood has trunks round him, not its roof on his head
    high *= mix(0.45, 1.0, smoothstep(30.0, 120.0, d));               // and right beside the eye it is the undergrowth of the trees that stand there
    vHigh = high;
    vW = vec3(w.x, hEff(w) + high - 0.8, w.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const WOOD_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow;
  ${SHADOWMAP_GLSL}
  ${CLIPMAP_GLSL}
  ${FAR_GROUND_GLSL}
  ${REAL_GLSL}
  ${SHARED}
  FADE
  in vec3 vW;
  in float vHigh;
  out vec4 o;
  #define gl_FragColor o
  // Noise in the round, where the wood's edge stands upright: two slices of the flat one. steep: how upright, 0 to 1.
  float steep;
  float nz(float f, float at) {
    float flat_ = crN(vW.xz * f + at);
    if (steep < 0.01) return flat_;
    float y = vW.y * f, k = floor(y), t = y - k;
    vec2 p = vW.xz * f + at;
    return mix(flat_, mix(crN(p + k * vec2(17.31, 9.17)), crN(p + (k + 1.0) * vec2(17.31, 9.17)), t * t * (3.0 - 2.0 * t)), steep);
  }
  void main() {
    if (vHigh < 0.9) discard;
    vec3 eye = vW - cameraPosition;
    float d = length(eye);
    vec3 ax = dFdx(vW), ay = dFdy(vW), face = cross(ax, ay);
    steep = 1.0 - smoothstep(0.42, 0.66, abs(face.y) / max(length(face), 1e-9));
    vec2 gx = ax.xz, gy = ay.xz;
    float px = max(length(gx), length(gy)), fine = 1.0 - smoothstep(1.6, 5.5, px);        // do a crown's sides still show
    vec4 seen = vec4(0.0);
    if (uClipOn > 0.5) { seen = orthoAt(vW.xz, gx, gy); seen.a *= uClipLand; }
    if (clearBy(uClipOn > 0.5 ? orthoAt(vW.xz, vec2(3.5, 0.0), vec2(0.0, 3.5)) : seen, 0.0, 1.0) > 0.17) discard;
    float stand = crN(vW.xz / 160.0) * 0.6 + crN(vW.xz / 47.0) * 0.4;
    vec3 green = mix(vec3(0.034, 0.058, 0.020), vec3(0.060, 0.088, 0.030), stand);
    vec3 big = green;
    if (seen.a > 0.0) {                                          // the wood's own colour hereabouts, if it is a leaf's
      big = orthoAt(vW.xz, max(abs(gx), vec2(22.0, 0.0)), max(abs(gy), vec2(0.0, 22.0))).rgb;
      float lum = dot(big, vec3(0.3, 0.59, 0.11));
      big = mix(green, big * clamp(0.062 / max(lum, 1e-3), 0.7, 1.7), smoothstep(-0.02, 0.10, (big.g - max(big.r, big.b)) / max(lum, 1e-3)) * (1.0 - smoothstep(0.10, 0.16, lum)));
    }
    // One pixel of the photograph is no curtain down its edge. Without the photograph: the green of the single trees, which show their shaded sides.
    vec3 c = mix(green * 0.62, mix(seen.rgb, big, max(fine, steep)), seen.a);
    vec4 q = crown(vW.xz);
    float edge = 1.0 - smoothstep(2.0, 6.5, vHigh);                 // its outermost trees, lit down to the ground
    // Leaves: clumps of a metre and a half, tufts in them, and between them the dark.
    float clump = nz(0.72, 0.0), tuft = nz(2.3, 0.0), leaf = nz(7.1, 0.0);
    float t1 = 1.0 - smoothstep(0.25, 1.1, px), t2 = 1.0 - smoothstep(0.08, 0.35, px);
    float deep = mix(0.5, clump, fine) * 0.5 + mix(0.5, tuft, t1) * 0.32 + mix(0.5, leaf, t2) * 0.18;
    float open_ = smoothstep(0.26, 0.74, deep * 0.62 + mix(q.x, 0.55, edge) * 0.44);
    c *= mix(1.0, mix(0.16, 1.42, open_) * (0.78 + 0.44 * q.w), fine);
    c = mix(c, c * vec3(1.22, 1.03, 0.72), fine * smoothstep(0.55, 1.0, q.w));
    c = mix(c, c * vec3(0.62, 0.74, 0.86), fine * smoothstep(0.80, 0.90, cr(floor(vec2(q.w * 911.0))) ));      // a fir among the beeches
    vec2 tilt_ = vec2(nz(1.5, 7.0), nz(1.5, 47.0)) - 0.5, fuzz = vec2(nz(4.6, 3.0), nz(4.6, 83.0)) - 0.5;
    vec3 n = normalize(vec3(0.0, 1.0, 0.0) + fine * vec3(q.y, 0.0, q.z) * 1.3 + fine * vec3(tilt_.x, 0.0, tilt_.y) * 1.8 + t1 * vec3(fuzz.x, 0.0, fuzz.y) * 1.6);
    c = groundPhoto(c);
    // The photograph holds the crowns' own shade already: where they are drawn instead, they are lit instead.
    vec3 lit = c * mix(1.0, 1.28, fine) * realLight(n, mapShadow(vW, n).x * mix(1.0, smoothstep(0.0, 0.5, open_), fine), mix(1.0, 0.35 + 0.65 * open_, fine));
    vec3 c_ = aerial(lit, eye);
    o = vec4(mix(skyLin(normalize(vec3(eye.x, 0.0, eye.z))), c_, fadeAt(vW.xz)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// field: woodField()'s; glsl: { grid, terrain, fade } of app.js. floorAt(x, z): the ground's height under the eye.
export function makeWood({ THREE, uniforms, field, m, glsl, surfaceAt, small = false }) {
  const n = CELLS + 1, pos = new Float32Array(n * n * 3), idx = [], MOST = 640;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i, 0, j], 3 * (j * n + i));
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.InstancedBufferGeometry(), piece = new THREE.InstancedBufferAttribute(new Float32Array(3 * MOST), 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('aPiece', piece);
  piece.setUsage(THREE.DynamicDrawUsage);
  g.instanceCount = 0;
  const tex = new THREE.DataTexture(field.field, m.w, m.h, THREE.RedFormat, THREE.UnsignedByteType);      // #24: data texture, not display colour: how much wood a cell holds
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  const split = small ? 2.4 : SPLIT;
  const own = { uWood: { value: tex }, uWoodAt: { value: new THREE.Vector4(m.x0, m.z0, m.cell, 0) }, uLow: { value: 0 }, uSplit: { value: split } };
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: VERT(glsl.grid + glsl.terrain), fragmentShader: WOOD_FRAG.replace('FADE', () => glsl.grid + glsl.fade), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, material), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3(), out = [];
  mesh.name = 'wood'; mesh.frustumCulled = false; mesh.visible = false;
  let up = 0;
  return {
    mesh,
    // Another place is kept clear: the field is read anew.
    clear(next) { field = next; tex.image.data = next.field; tex.needsUpdate = true; },
    get pieces() { return g.instanceCount; },
    // dt: seconds since the last frame; on: is the real look shown. It rises once, when it has come.
    step(camera, dt, on) {
      const e = camera.position, floor = surfaceAt(e.x, e.z);
      if (!on || e.y - floor > FAR) { mesh.visible = false; return; }
      up = Math.min(1, up + dt / 1.2);
      own.uWoodAt.value.w = up;
      own.uLow.value = Math.min(1, Math.max(0, (HIGH + 9 - (e.y - floor)) / 6));
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const sees = (x, z, side) => { box.min.set(x, -40, z); box.max.set(x + side, 1100, z + side); return frustum.intersectsBox(box); };
      leavesFor(e, floor, field.stands, sees, out, split);
      const n_ = Math.min(MOST, out.length / 3);
      for (let i = 0; i < 3 * n_; i++) piece.array[i] = out[i];
      piece.clearUpdateRanges(); piece.addUpdateRange(0, 3 * n_); piece.needsUpdate = true;
      g.instanceCount = n_;
      mesh.visible = n_ > 0;
    },
  };
}
