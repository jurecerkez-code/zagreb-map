// The names over the shops, for the real look: who is there and over which window comes from pipeline/s35_signs.py
// (Overture's places, each put on the nearest front that looks on a street); how a sign is made is a type, but for the
// chains whose colours everybody knows. A board or letters on the wall, for some a second one out over the pavement, for a
// pharmacy its cross. The nearest are drawn, in two calls: the boards, and the letters, each a small picture out of one
// sheet. The wall's shader hears whose shop is where and puts that trade's room behind the glass.
import { SHADOWMAP_GLSL, REAL_GLSL } from './real.js';
import { SHOP_TABLE, putShop } from './walls.js';

export const FACES = ['700 {}px Arial, Helvetica, sans-serif', '700 {}px Georgia, "Times New Roman", serif', '600 {}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif', 'italic 700 {}px Georgia, "Times New Roman", serif'];
const NEAR = 210, STEP = 16, SINCE = 1995, EM = 52, HIGH = 72;                // metres seen, between two looks round; the year; the sheet's letters, pixels
const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = hex => [0, 2, 4].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

// The file (pipeline/s35_signs.py COLUMNS) as a list of signs; metres, and y over the building's own ground.
export function readSigns(d) {
  return d.name.map((n, i) => { const [back, ink, face] = d.looks[d.look[i]]; return { text: d.names[n], back, ink, face, x: d.x[i] / 10, z: d.z[i] / 10, turn: d.turn[i] / 256 * 2 * Math.PI, w: d.wide[i] / 10, high: d.high[i] / 100,
    up: d.up[i] / 100, foot: d.foot[i] / 100, ground: d.ground[i] / 10, more: d.more[i], room: d.room[i], key: d.key[i] }; });
}
// How high the middle of a sign hangs, as the wall's shader (realWall) lays out its ground floor: it stands on the street,
// `street` high at that point, on a building whose own ground is drawn at s.ground * relief. A board halfway up goes half
// of the way with the street.
export function heightOf(s, street, relief = 1) {
  const own = s.ground * relief, storey = s.foot < 1 ? s.up / (1 - s.foot) : 9;
  return own + s.up + s.foot * Math.min(Math.max(0, Math.min(1.3, storey - 2.3)), Math.max(s.foot < 1 ? -1.7 : -9, street - own));
}
// Which letters the names want of each face, once each.
export const lettersOf = signs => FACES.map((_, f) => [...new Set(signs.filter(s => s.face === f).flatMap(s => [...s.text]))].filter(c => c !== ' ').sort());
// Where the letters of a text go on a board `wide` metres across: [letter, middle along, width], and the letters' size.
export function setText(text, wide, size, advance) {
  const w = [...text].map(c => advance(c)), all = w.reduce((a, b) => a + b, 0), em = Math.min(size, wide / Math.max(all, 0.1));
  const out = []; let at = -all / 2;
  [...text].forEach((c, i) => { if (c !== ' ') out.push([c, (at + w[i] / 2) * em, w[i] * em]); at += w[i]; });
  return { em, out, wide: all * em };
}

const COMMON = /* glsl */`
  in vec4 aAt;                 // the middle of the sign and the way it looks
  vec3 out_() { return vec3(cos(aAt.w), 0.0, sin(aAt.w)); }
  vec3 along_() { return vec3(sin(aAt.w), 0.0, -cos(aAt.w)); }
`;
const BOARD_VERT = /* glsl */`
  ${COMMON}
  in vec4 aSize, aCol;         // width, height, depth, how far its middle stands off; the paint, and how much it shines at night
  out vec3 vN, vW;
  flat out vec4 vCol;
  void main() {
    vec3 a = along_(), n = out_();
    vN = a * normal.x + vec3(0.0, normal.y, 0.0) + n * normal.z;
    vW = aAt.xyz + a * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0) + n * (position.z * aSize.z + aSize.w);
    vCol = aCol;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const BOARD_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vN, vW;
  flat in vec4 vCol;
  out vec4 o;
  #define gl_FragColor o
  void main() {
    vec3 n = normalize(vN), eye = vW - cameraPosition, r = reflect(normalize(eye), n), c = vCol.rgb * vCol.rgb;
    vec3 lit = c * realLight(n, mapShadow(vW, n).x, 0.9) + c * vCol.a * uNight * 1.5;
    lit += skyLin(vec3(r.x, abs(r.y), r.z)) * (0.03 + 0.20 * pow(1.0 - abs(dot(normalize(eye), n)), 4.0));
    o = vec4(aerial(lit, eye), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const TEXT_VERT = /* glsl */`
  ${COMMON}
  in vec4 aBox, aUv, aInk;     // along, up, width, height; the letter's place in the sheet; its colour, and how far it stands off
  in float aOff;
  out vec3 vW;
  out vec2 vUv;
  flat out vec4 vInk;
  flat out vec3 vN;
  void main() {
    vec2 q = position.xy;
    vN = out_();
    vW = aAt.xyz + along_() * (aBox.x + q.x * aBox.z) + vec3(0.0, aBox.y + q.y * aBox.w, 0.0) + vN * aOff;
    vUv = mix(aUv.xy, aUv.zw, q + 0.5); vInk = aInk;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const TEXT_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight;
  uniform sampler2D uSheet;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  in vec3 vW;
  in vec2 vUv;
  flat in vec4 vInk;
  flat in vec3 vN;
  out vec4 o;
  #define gl_FragColor o
  void main() {
    vec3 eye = vW - cameraPosition, n = vN, c = vInk.rgb * vInk.rgb;
    float a = texture(uSheet, vUv).r;
    a = clamp((a - 0.5) * 1.25 + 0.5, 0.0, 1.0);
    if (dot(n, eye) > 0.0 || a < 0.02) discard;             // nobody reads it from behind
    vec3 lit = c * realLight(n, mapShadow(vW, n).x, 0.95) + (c + 0.04) * vInk.a * uNight * 2.2;
    o = vec4(aerial(lit, eye), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The sheet of letters: rows of one height, each letter as wide as it is.
function sheetOf(THREE, letters) {
  const W = 2048, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: false }), at = FACES.map(() => new Map()), pad = 5;
  let x = pad, y = 0;
  const spots = [];
  for (const [f, list] of letters.entries()) for (const ch of list) {
    g.font = FACES[f].replace('{}', EM);
    const w = Math.max(6, g.measureText(ch).width);
    if (x + w + 2 * pad > W) { x = pad; y += HIGH; }
    spots.push([f, ch, x, y, w]); x += Math.ceil(w) + 2 * pad;
  }
  const H = Math.max(256, 2 ** Math.ceil(Math.log2(y + HIGH)));
  c.width = W; c.height = H;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  for (const [f, ch, px, py, w] of spots) {
    g.font = FACES[f].replace('{}', EM);
    g.fillText(ch, px, py + 53);
    at[f].set(ch, { uv: [(px - 3) / W, 1 - (py + HIGH - 1) / H, (px + w + 3) / W, 1 - (py + 1) / H], w: (w + 6) / EM, step: w / EM });
  }
  const t = new THREE.CanvasTexture(c);   // #24: data texture, not display colour: the letters' coverage
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return { texture: t, at };
}

export function makeSigns({ THREE, uniforms, doc, surfaceAt, small = false }) {
  const signs = readSigns(doc), sheet = sheetOf(THREE, lettersOf(signs)), group = new THREE.Group(), most = small ? 80 : 170, BOARDS = most * 3, LETTERS = most * 24;
  group.name = 'signs'; group.visible = false;
  const inst = (g, name, n, size, Type = Float32Array, norm = false) => { const a = new THREE.InstancedBufferAttribute(new Type(n * size), size, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const made = (base, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.instanceCount = 0; return [g, inst(g, 'aAt', n, 4)]; };
  const [bg, bAt] = made(new THREE.BoxGeometry(1, 1, 1), BOARDS), bSize = inst(bg, 'aSize', BOARDS, 4), bCol = inst(bg, 'aCol', BOARDS, 4, Uint8Array, true);
  const [tg, tAt] = made(new THREE.PlaneGeometry(1, 1), LETTERS), tBox = inst(tg, 'aBox', LETTERS, 4), tUv = inst(tg, 'aUv', LETTERS, 4), tInk = inst(tg, 'aInk', LETTERS, 4, Uint8Array, true), tOff = inst(tg, 'aOff', LETTERS, 1);
  const boards = new THREE.Mesh(bg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: BOARD_VERT, fragmentShader: BOARD_FRAG }));
  const text = new THREE.Mesh(tg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uSheet: { value: sheet.texture } }, vertexShader: TEXT_VERT, fragmentShader: TEXT_FRAG, transparent: true, depthWrite: false }));
  boards.name = 'sign-boards'; text.name = 'sign-letters'; text.renderOrder = 4;
  for (const m of [boards, text]) { m.frustumCulled = false; group.add(m); }

  const paint = (hex, glow) => [...rgb(hex).map(v => Math.round(255 * Math.sqrt(v))), Math.round(255 * glow)];     // as its root, for the dark ones' sake
  let nb = 0, nt = 0;
  function board(x, y, z, turn, w, h, d, off, colour) {
    if (nb >= BOARDS) return;
    bAt.array.set([x, y, z, turn], nb * 4); bSize.array.set([w, h, d, off], nb * 4); bCol.array.set(colour, nb * 4); nb++;
  }
  function write(line, x, y, z, turn, off, ink, face, em) {
    for (const [c, u, w] of line) {
      const g = sheet.at[face].get(c);
      if (!g || nt >= LETTERS) continue;
      const wide = w * g.w / g.step, high = em * HIGH / EM;
      tAt.array.set([x, y, z, turn], nt * 4); tBox.array.set([u, em * 0.02, wide, high * (HIGH - 2) / HIGH], nt * 4); tUv.array.set(g.uv, nt * 4); tInk.array.set(ink, nt * 4); tOff.array[nt] = off; nt++;
    }
  }
  function hang(s, relief) {
    const c = Math.cos(s.turn), n = Math.sin(s.turn), y = heightOf(s, surfaceAt(s.x + c * 0.3, s.z + n * 0.3), relief), adv = ch => sheet.at[s.face].get(ch)?.step ?? 0.3;
    const { em, out } = setText(s.text, s.w * (s.back ? 0.88 : 1), s.high * (s.back ? 0.72 : 1), adv), ink = paint(s.ink, s.back ? 0.9 : 0.55);
    if (s.back) board(s.x, y, s.z, s.turn, s.w + 0.02, s.high + 0.02, 0.08, 0.05, paint(s.back, 0.55));
    write(out, s.x, y, s.z, s.turn, s.back ? 0.105 : 0.06, ink, s.face, em);
    if (s.more === 1) {                                     // a second one out over the pavement, read by whoever comes along it
      const b = setText(s.text, 0.86, 0.34, adv), side = s.w / 2 + 0.26, px = s.x + n * side, pz = s.z - c * side, high = Math.max(0.34, b.em * 1.5), back = s.back ?? 'e9e6df';
      board(px + c * 0.58, y - 0.05, pz + n * 0.58, s.turn + Math.PI / 2, 0.98, high, 0.09, 0, paint(back, 0.55));
      board(px + c * 0.09, y - 0.05, pz + n * 0.09, s.turn + Math.PI / 2, 0.16, 0.05, 0.04, 0, paint('2a2c2e', 0));
      for (const e of [1, -1]) write(b.out, px + c * 0.58, y - 0.05, pz + n * 0.58, s.turn + e * Math.PI / 2, 0.052, ink, s.face, b.em);
    } else if (s.more === 2) {                              // a pharmacy's green cross
      const side = s.w / 2 + 0.26, px = s.x + n * side + c * 0.55, pz = s.z - c * side + n * 0.55, green = paint('00a34a', 1);
      board(px, y + 0.10, pz, s.turn + Math.PI / 2, 0.74, 0.25, 0.13, 0, green); board(px, y + 0.10, pz, s.turn + Math.PI / 2, 0.25, 0.74, 0.128, 0, green);
      board(px - c * 0.45, y + 0.10, pz - n * 0.45, s.turn + Math.PI / 2, 0.24, 0.05, 0.04, 0, paint('2a2c2e', 0));
    }
  }
  const rooms = new THREE.DataTexture(new Uint8Array(SHOP_TABLE[0] * SHOP_TABLE[1] * 4), ...SHOP_TABLE);
  uniforms.uShopAt.value = rooms;
  let at = null, relief = null;
  const near = [];
  return {
    group, signs,
    get drawn() { return { boards: nb, letters: nt }; },
    step(camera) {
      group.visible = uniforms.uReal.value === 1 && uniforms.uYear.value >= SINCE && camera.position.y < 420;
      if (!group.visible) return;
      const { x, z } = camera.position, now = uniforms.uRelief?.value ?? 1;
      if (at && relief === now && Math.hypot(x - at[0], z - at[1]) < STEP) return;
      at = [x, z]; relief = now; near.length = 0; nb = nt = 0;
      const r = small ? NEAR * 0.7 : NEAR;
      for (const s of signs) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < r * r) near.push([d, s]); }
      near.sort((a, b) => a[0] - b[0]);
      rooms.image.data.fill(0);
      for (const [d, s] of near.slice(0, most)) { hang(s, now); if (s.key && d < 80 * 80) putShop(rooms.image.data, s.key, s.room); }
      rooms.needsUpdate = true;
      for (const a of [bAt, bSize, bCol, tAt, tBox, tUv, tInk, tOff]) a.needsUpdate = true;
      bg.instanceCount = nb; tg.instanceCount = nt; boards.visible = nb > 0; text.visible = nt > 0;
    },
  };
}
