// Vegetation and the cable car: real OpenStreetMap data (data/<version>/veg.json, veg_trees.bin, veg_mask.bin.gz,
// cable.bin; pipeline/s07_zagreb_veg.py).
//
// - Trees: 144,878 symbols at mapped coordinates (individual `natural=tree` nodes plus a nominal 8 m fill of the
//   mapped `natural=tree_row` lines). Each is one camera-facing quad with an alpha-tested baked sprite (#21:
//   172 triangles per tree could not stay); size and hue vary per tree (a look, not data).
// - Green cover: a 16 m class mask (grass, meadow, forest, wood, scrub, orchard, park, garden, allotments, ...)
//   rasterized from the real polygons and painted into the TERRAIN by its shader, so it follows every hill by
//   construction. Never geometry: a kilometre-wide triangle sinks under a slope and whole forests disappear.
// - Cable car: the mapped `aerialway=cable_car` way, drawn as its line with the terrain heights, cabins moving along
//   it at a speed derived from the mapped trip duration, and the two mapped stations.
import { steady } from './net.js';
import { chooseDataFile, decodeVeg2, VEG2_FORMAT } from './compact-data.js';
import { gunzip } from './gz.js';
export { gunzip } from './gz.js';
import { REAL_GLSL, SHADOWMAP_GLSL, STILL_LAYER } from './real.js';
import { CLIPMAP_GLSL } from './ortho-clipmap.js';
import { MEADOW_GLSL } from './fall.js';
import { makeTrees, kindOf, BROAD, EVER_GLSL, KINDS, LEAF_GLSL, VIEWS } from './trees.js';
import { makeCanopy, parseCrowns } from './canopy.js';

// The trees' seasons (#33): the crown keeps the look's own colour and takes a hue shift on top, month by month. Every
// tint's Rec. 709 luminance is at or above 1, so a season can never darken the picture — the picture gate holds mean
// luminance to the baseline, and an autumn brown that dimmed the canopy would fail it. `bare` thins the canopy instead:
// the same sprite, more of it cut away by the alpha test, which is what a November plane tree looks like from above.
export const SEASONS = [
  { key: 'winter', months: [12, 1, 2], tint: [1.06, 1.02, 0.98], bare: 0.45 },
  { key: 'spring', months: [3, 4, 5], tint: [1.04, 1.06, 0.94], bare: 0.06 },
  { key: 'summer', months: [6, 7, 8], tint: [1.00, 1.00, 1.00], bare: 0 },
  { key: 'autumn', months: [9, 10, 11], tint: [1.10, 1.00, 0.86], bare: 0.10 },
];
export const PHOTO_MONTH = 7;     // the City's photograph shows every tree in leaf: those on the map match the ground they stand on
export const seasonOf = month => SEASONS.find(s => s.months.includes(Number(month))) || SEASONS[2];
// How much the crowns lean at the top in a full wind (fraction of the canopy's own width): a few tenths of a metre,
// enough to read as moving leaves at 400 m and nothing at 20 km.
export const WIND = 0.35;
const BLOCK = 5000;               // metres of a block of trees drawn, or left out, as one
const GONE = [4600, 6800];        // metres from the eye: in the real look a tree fades from here, and is gone there

export const VEG_COLOURS = {
  arg: {
    grass: '#93b06b', meadow: '#a0bb76', forest: '#527a3c', wood: '#4a7038', scrub: '#6f9251', grassland: '#a6bd80',
    heath: '#82985f', orchard: '#7d9f52', park: '#8aad62', garden: '#97b271', allotments: '#a59f6d',
    trunk: '#6b5844', crown: '#4e7538',
  },
  kalk: {
    grass: '#bcc78d', meadow: '#c3cd97', forest: '#77904f', wood: '#6d8549', scrub: '#93a668', grassland: '#c8d1a0',
    heath: '#a6ab7c', orchard: '#93a95f', park: '#aabb7d', garden: '#b2c08e', allotments: '#bdb489',
    trunk: '#7a6250', crown: '#6d8a45',
  },
  blatimme: {
    grass: '#22322c', meadow: '#25352e', forest: '#182722', wood: '#162420', scrub: '#1f2f28', grassland: '#26362f',
    heath: '#232f29', orchard: '#1e2d24', park: '#22332b', garden: '#24352c', allotments: '#2a3128',
    trunk: '#5a4c42', crown: '#1c3326',
  },
  paper: {
    grass: '#b9c39b', meadow: '#bfc9a1', forest: '#7f9569', wood: '#748a60', scrub: '#9aab84', grassland: '#c4cda8',
    heath: '#a7ae94', orchard: '#93ab74', park: '#aebc94', garden: '#b6c29e', allotments: '#bdb795',
    trunk: '#7d6a58', crown: '#75905b',
  },
  foto: {
    grass: '#8fb163', meadow: '#9cba72', forest: '#43683a', wood: '#3d6136', scrub: '#6f9455', grassland: '#a2c07a',
    heath: '#87a066', orchard: '#7ba34f', park: '#84ad5c', garden: '#95b56c', allotments: '#a5a273',
    trunk: '#5d4c3a', crown: '#3a5f31',
  },
};

// gzip have a native implementation and the same fflate fallback used by the terrain. New tree records are also
// gzip streams; the legacy veg0 chunk stays raw, and the legacy city keeps its original names.
export async function loadVegetationData(base, config = null, ground = null) {
  const packed = config?.veg2 && typeof config.veg2 === 'object' ? config.veg2 : null;
  const file = chooseDataFile(config, 'veg2', 'veg.json', 'veg2.json');
  let meta = packed;
  if (!meta) {
    const response = await steady(`${base}${file}`);
    if (!response.ok) throw new Error(`vegetation ${response.status}`);
    meta = await response.json();
  }
  const compact = meta.format === VEG2_FORMAT;
  if (compact && !['veg0.bin', 'veg2.bin.gz'].includes(meta.file)) throw new Error('veg2: bad sibling file');
  const treeName = compact ? meta.file : `veg_trees.bin${config?.treesGz === true ? '.gz' : ''}`;
  const [treeBuf, maskBuf] = await Promise.all([
    steady(`${base}${treeName}`).then(r => {
      if (!r.ok) throw new Error(`vegetation ${r.status}`);
      return r.arrayBuffer();
    }).then(buf => treeName.endsWith('.gz') ? gunzip(buf) : buf),
    steady(`${base}veg_mask.bin.gz`).then(r => {
      if (!r.ok) throw new Error(`vegetation mask ${r.status}`);
      return r.arrayBuffer();
    }).then(b => gunzip(b)),
  ]);
  if (compact) {
    const decoded = decodeVeg2(meta, treeBuf, ground);
    return { meta, trees: decoded.trees, scales: decoded.scales, items: decoded.items, mask: new Uint8Array(maskBuf) };
  }
  return { meta, trees: new Float32Array(treeBuf), scales: null, items: null, mask: new Uint8Array(maskBuf) };
}

// The trees that were mapped on the asphalt or inside a house (pipeline/s21_streets.py): [which, metres east, south], or
// [which, null] for one that has no place to stand.
export function offTheRoad(loaded, moved) {
  if (!moved?.length) return loaded;
  const trees = loaded.trees.slice(), n = trees.length / 3, gone = new Set();
  for (const [i, dx, dz] of moved) if (i < n) { if (dx === null) gone.add(i); else { trees[3 * i] += dx; trees[3 * i + 2] += dz; } }
  if (!gone.size) return { ...loaded, trees };
  const stay = (a, w) => a && a.filter((_, k) => !gone.has(Math.floor(k / w)));
  return { ...loaded, trees: stay(trees, 3), scales: stay(loaded.scales, 1), items: stay(loaded.items, 1) };
}

// The City's own register of the trees in its streets and parks (pipeline/s38_green.py city_trees.bin): where each stands,
// its crown's radius in 10 cm, its shape, and which of the older map's trees it is.
export function parseCityTrees(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 12 || v.getUint32(0, true) !== 0x31455254) throw new Error('not the City’s trees');       // 'TRE1'
  const n = v.getUint32(4, true), many = v.getUint32(8, true), up = k => Math.ceil(k / 4) * 4;
  if (buf.byteLength !== 12 + 8 * n + 2 * up(n) + 4 * many) throw new Error(`the City’s trees are ${buf.byteLength} bytes`);
  const dx = new Int32Array(buf, 12, n), dz = new Int32Array(buf, 12 + 4 * n, n), at = new Float32Array(2 * n);
  for (let i = 0, x = 0, z = 0; i < n; i++) { x += dx[i]; z += dz[i]; at[2 * i] = x * 0.05; at[2 * i + 1] = z * 0.05; }
  let last = 0;
  return { n, at, crown: new Uint8Array(buf, 12 + 8 * n, n), kind: new Uint8Array(buf, 12 + 8 * n + up(n), n), same: Array.from(new Uint32Array(buf, 12 + 8 * n + 2 * up(n), many), d => (last += d)) };
}
// Where a house stands in what the map calls a wood, its garden is (s38_green.py clearings.bin): no roof of leaves closes over it.
export function clearWoods(mask, classes, buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 8 || v.getUint32(0, true) !== 0x31524c43 || buf.byteLength !== 8 + 4 * v.getUint32(4, true)) throw new Error('not the clearings');       // 'CLR1'
  const garden = classes.indexOf('garden') + 1;
  let at = 0;
  for (const d of new Uint32Array(buf, 8)) if ((at += d) < mask.length) mask[at] = garden;
}
// A tree's size by its crown, for a shape WIDE metres from its middle to its edge at scale 1; null for a broad one.
const WIDE = [0, 1.7, 2.3, 1.0];
export const shapeScale = (kind, crown) => (kind & 7 ? Math.min(2.7, Math.max(0.45, (crown || 22) / 10 / WIDE[kind & 7])) : null);
// The City's trees after the others, the first of them `own`. Theirs is no height: they stand on the ground as it is drawn.
export function withCity(loaded, city, ground) {
  if (!city) return loaded;
  const old = loaded.trees.length / 3, n = old + city.n, trees = new Float32Array(3 * n), scales = new Float32Array(n), forms = new Uint8Array(n);
  trees.set(loaded.trees);
  for (let i = 0; i < old; i++) scales[i] = loaded.scales ? loaded.scales[i] : scaleOf(i, 0);
  for (let j = 0; j < city.n; j++) {
    const i = old + j, x = city.at[2 * j], z = city.at[2 * j + 1];
    trees[3 * i] = x; trees[3 * i + 1] = ground(x, z); trees[3 * i + 2] = z;
    scales[i] = shapeScale(city.kind[j], city.crown[j]) ?? scaleOf(i, city.crown[j]);
    forms[i] = city.kind[j];
  }
  return { ...loaded, trees, scales, forms, own: old };
}

// Each tree's display scale from the crown the city's picture shows (pipeline/s25_trees.py: its radius in 10 cm, 0 where
// none is seen), a tree of 1 being 9.5 m high; null where the file does not fit these trees.
export const TALL = 9.5;
export const scaleOf = (i, crown) => (crown ? (3.2 + 0.235 * crown) / TALL * (0.94 + ((i * 7) % 11) * 0.012) : 0.88 + ((i * 7) % 11) * 0.028);
export const crownScales = (crowns, n) => (crowns?.length === n ? Float32Array.from(crowns, (c, i) => scaleOf(i, c)) : null);

// DataTexture bytes remain authored sRGB even though THREE.Color's working values are linear. getHex converts
// the shaded working colour back to display bytes; sampling the sRGB-tagged texture then decodes it exactly once.
export function srgbLut(THREE, classes, palette, shade = 1) {
  const lut = new Uint8Array(256 * 3), colour = new THREE.Color();
  for (let i = 1; i <= classes.length; i++) {
    const packed = colour.set(palette[classes[i - 1]] || palette.grass).multiplyScalar(shade).getHex(THREE.SRGBColorSpace);
    lut[i * 3] = (packed >> 16) & 255; lut[i * 3 + 1] = (packed >> 8) & 255; lut[i * 3 + 2] = packed & 255;
  }
  return lut;
}

export async function makeVeg({ THREE, renderer = null, base, scene, uniforms, on = true, config = null, surfaceAt = null, small = false, compiled = async () => {}, moved = null, crowns = null, single = null, city = null, clear = null }) {
  const [all, seen, lone, own, open] = await Promise.all([loadVegetationData(base, config, surfaceAt), crowns, single, city, clear]);
  const loaded = withCity(offTheRoad({ ...all, scales: crownScales(seen, all.trees.length / 3) ?? all.scales }, own ? [...(moved ?? []), ...own.same.map(i => [i, null])] : moved), own, surfaceAt);
  const { meta, mask } = loaded;
  const m = meta.green.mask;
  if (open) clearWoods(mask, meta.green.classes, open);
  const classes = meta.green.classes;

  const group = new THREE.Group();
  group.name = 'veg';

  // ---- trees: one camera-facing quad per tree (2 triangles), alpha-tested against a baked sprite.
  // The issue: 144,878 trees at 172 triangles each (two ico crowns + trunk) = 24.9 M triangles, 93% of the map.
  // 144,878 quads = 289,756, inside the 400,000 this issue allows. A crossed-quads pair would take 579,512.
  // The sprite is white-on-alpha so the theme tints it like the blobs were tinted, and its luminance keeps the
  // baked bottom-dark shading of the old crowns so the picture gate still recognizes the views.
  // #33: the canopy is a lumpy, dappled disc with holes rather than an ellipse with hard edges — at the home view a tree
  // is four pixels wide, and what reads there is the silhouette's raggedness, not its shape. The trunk sliver stays: it
  // is the sprite's darkest value and keeps the crown from floating in the street.
  function treeSprite() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const img = g.createImageData(64, 64);
    const hash = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const noise = (x, y) => {   // value noise, 6 px cells, smoothed: the canopy's own dappling
      const px = x / 6, py = y / 6;
      const i = Math.floor(px), j = Math.floor(py);
      let fx = px - i, fy = py - j;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const a = hash(i, j), b = hash(i + 1, j), cc = hash(i, j + 1), d = hash(i + 1, j + 1);
      return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy;
    };
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const dx = (x - 32) / 26, dy = (y - 26) / 24;
        const r = Math.sqrt(dx * dx + dy * dy);
        const n = noise(x, y);
        let a = 0, l = 0;
        // the canopy's edge wanders by the noise (±10%), so no two ends of the row sit on the same line
        const edge = 0.90 + 0.10 * n;
        if (r < edge) {
          // holes in the crown where the noise dips: a few, never enough to break the silhouette
          const hole = r < edge * 0.92 && n < 0.13;
          a = hole ? 0 : 255;
          l = Math.round(255 * (0.60 + 0.40 * (1 - y / 52)) * (0.94 + 0.12 * n));
        } else if (y >= 44 && y < 62 && Math.abs(x - 32) <= 2) {
          a = 255;                                  // trunk sliver under the canopy, darkest part of the sprite
          l = 96;
        }
        const o = (y * 64 + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = l;
        img.data[o + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    return tex;
  }
  const treeShader = {
    defines: { MSAA: renderer?.getContextAttributes?.().antialias ? '1.0' : '0.0' },
    uniforms: { ...uniforms, uTex: { value: treeSprite() }, uTint: { value: new THREE.Color(0xffffff) },
      uSeason: { value: new THREE.Vector3(1, 1, 1) }, uBare: { value: 0 }, uWind: { value: WIND }, uTime: { value: 0 },
      uShot: { value: null }, uGreen: { value: 1 }, uNearAt: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: /* glsl */`
      attribute vec3 iOffset;
      attribute float iScale;
      attribute vec3 iColor;
      attribute float iPhase;
      uniform float uWind, uTime;
      uniform vec3 uSeason;
      varying vec2 vUv;
      varying vec3 vColor, vN, vWorld;
      uniform float uReal;
      uniform vec4 uNearAt;              // where the grown trees stand (web/trees.js), and how far out
      varying float vSunView;
      varying vec4 vShot;                // the picture's kind, its lower view, the mix to the next one, the hue
      varying vec4 vCrown;               // its colour in the City's photograph, and how sure that is a crown
      varying float vSeen;               // how far the photographed crown stands in for it, seen from above
      uniform sampler2D uVegTex;
      uniform vec2 uVegN, uVegOrigin;
      uniform float uVegCell;
      ${CLIPMAP_GLSL}
      ${MEADOW_GLSL}
      // The film: today's woods stood then too, but of the trees in fields and streets only a few, until the place is as today.
      float stoodThen() {
        if (uTown.x < 0.5) return 1.0;
        vec4 vg = textureLod(uVegTex, ((iOffset.xz - uVegOrigin) / uVegCell + 0.5) / uVegN, 0.0);
        vec3 now = thenAt(iOffset.xz);
        float some = max(max(mix(0.30 + 0.3 * now.z, 0.14, now.x), now.y), step(0.5, vg.a) * step(dot(vg.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.19));
        return smoothstep(fract(iPhase * 91.7) - 0.02, fract(iPhase * 91.7) + 0.06, some * 1.08);
      }
      void main() {
        vCrown = vec4(0.0); vSeen = 0.0;
        float size = iScale * stoodThen(), photographed = 0.0;
        if (uReal > 0.5 && uClipOn > 0.5) photographed = orthoAt(iOffset.xz, vec2(3.0, 0.0), vec2(0.0, 3.0)).a * uClipLand;
        // Far off the photograph has the wood itself, and a card to each tree would lie on it like a net of dots; and past
        // ${GONE[1]} m a tree is no more than such a dot anywhere.
        if (uReal > 0.5 && projectionMatrix[3][3] < 0.5) { float d = distance(cameraPosition, iOffset); size *= 1.0 - max(photographed * smoothstep(1500.0, 2600.0, d), smoothstep(${GONE[0].toFixed(1)}, ${GONE[1].toFixed(1)}, d)); }
        vUv = uv;
        vColor = iColor * uSeason;   // #33: the season is a hue shift of the tree's own colour, never a darkening
        // Spherical billboard in the view matrix's own axes: the map is seen from above, where a merely
        // vertical billboard foreshortens into a standing sticker. Facing the camera whole keeps one canopy
        // disc from every angle the orbit controls allow. The centre sits at blob height (4.3*s).
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 centre = iOffset + vec3(0.0, 4.3 * size, 0.0);
        float real = step(0.5, uReal);
        vec3 wp = centre + right * position.x * (mix(5.9, 9.5, real) * size) + up * position.y * (mix(8.6, 9.5, real) * size);
        if (real > 0.5) {
          // A tree seen from the side stands on its foot; its picture is the view nearest to how steeply it is seen.
          bool sunView = projectionMatrix[3][3] > 0.5;
          vSunView = sunView ? 1.0 : 0.0;
          float steep = asin(clamp(viewMatrix[1][2], 0.0, 1.0)) / 0.7854;
          vShot = vec4(iPhase < 1.0 ? floor(iPhase * ${BROAD}.0) : ${BROAD - 1}.0 + floor(iPhase), min(floor(steep), ${VIEWS - 2}.0), 0.0, fract(iPhase * 37.0));
          vShot.z = steep - vShot.y;
          if (fract(iPhase) > 0.5) vUv.x = 1.0 - vUv.x;
          if (uClipOn > 0.5) {
            vec4 p = orthoAt(iOffset.xz, vec2(3.0, 0.0), vec2(0.0, 3.0));
            float lum = dot(p.rgb, vec3(0.3, 0.59, 0.11));
            // A crown is a quiet green: what is louder in the photograph is a lawn, a court or an awning beside it.
            vec3 hue = p.rgb / max(lum, 1e-3) - 1.0;
            hue *= min(1.0, 0.5 / max(max(abs(hue.r), abs(hue.g)), max(abs(hue.b), 1e-3)));
            vCrown = vec4((1.0 + hue) * clamp(lum * 1.35, 0.055, 0.17), p.a * smoothstep(0.03, 0.14, (p.g - max(p.r, p.b)) / max(lum, 1e-3)));
            // Straight from above a tree is a round card, and the photograph has the crown itself.
            vec3 off = cameraPosition - centre;
            float d = length(off);
            if (!sunView) vSeen = p.a * uClipLand * smoothstep(0.80, 0.96, off.y / d) * smoothstep(120.0, 300.0, d);
          }
          if (!sunView && uNearAt.w > 0.0 && distance(iOffset.xz, uNearAt.xy) < uNearAt.w) wp = vec3(0.0, -9999.0, 0.0);
        }
        // #33: the wind, pivoting at the trunk: the crown's top leans a few tenths of a metre, by the tree's own phase,
        // so a row in the park moves as a crowd and not as one card. Only while frames are drawn at all (uTime stops
        // with the map), so a still map still idles at nothing.
        float lean = sin(uTime * 1.6 + iPhase * 6.2831853) * 0.06 * uWind * max(0.0, position.y + 0.5);
        wp.x += lean * 8.6 * size;
        wp.z += lean * 3.4 * size;
        vWorld = wp;
        // the crown is a ball: its card carries the ball's normals, so a tree has a sunny side and a shaded one
        vec3 fwd = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec2 b = vec2(position.x, position.y - 0.08) * 1.9;
        vN = right * b.x + up * b.y + fwd * sqrt(max(0.05, 1.0 - dot(b, b))) + vec3(0.0, 0.25, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      uniform vec3 uTint;
      uniform float uBare, uNight, uSnow;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vColor, vN, vWorld;
      varying float vSunView;
      varying vec4 vShot, vCrown;
      varying float vSeen;
      uniform sampler2D uShot;
      uniform float uGreen;
      ${SHADOWMAP_GLSL}
      ${REAL_GLSL}
      ${LEAF_GLSL}
      ${EVER_GLSL}
      void main() {
        vec3 c;
        float cover = 1.0;
        if (uReal < 0.5) {
          vec4 t = texture2D(uTex, vUv);
          // #33: a winter tree is thinner before it is browner: the same sprite, more of it cut away
          if (t.a < 0.5 + 0.30 * uBare) discard;
          c = t.rgb * uTint * vColor;
        } else {
          // The picture of a grown tree (web/trees.js): twigs that let the street through.
          vec2 cell = vec2(${KINDS}.0, ${VIEWS}.0), q = clamp(vUv, 0.004, 0.996);
          vec4 t = mix(texture2D(uShot, (vec2(vShot.x, vShot.y) + q) / cell), texture2D(uShot, (vec2(vShot.x, vShot.y + 1.0) + q) / cell), smoothstep(0.35, 0.65, vShot.z));
          // Far off the twigs are finer than the picture's own pixels: they add up to a brown haze, and never to nothing.
          float far = smoothstep(120.0, 900.0, length(vWorld - cameraPosition));
          if (t.a < mix(0.10, 0.05, far)) discard;
          t.rgb /= t.a;
          cover = min(1.0, t.a * mix(1.25, mix(1.9, 2.6, t.g), far)) * (1.0 - vSeen);
          if (cover < 0.02) discard;
          // Without samples to count (a shadow map, a sharp screen) a fixed grain decides pixel by pixel.
          if (vSunView > 0.5 || MSAA < 0.5) { if (cover < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; cover = 1.0; }
          vec3 n = normalize(vN);
          vec3 bark = mix(vec3(0.150, 0.125, 0.100), vec3(0.215, 0.195, 0.165), vShot.w) * (0.35 + 1.1 * t.r)
            * mix(0.80, 0.45, far);      // a bare crown afar is as much its own twigs' shade as their sunlit bark: a dark haze, no pale star
          bool needles = everOf(vShot.x);
          float green = needles ? 1.0 : uGreen;
          vec3 leaf = mix(leafOf(needles ? 0.25 * vShot.w : vShot.w, green), vCrown.rgb, vCrown.a * green) * (0.45 + 0.9 * t.r) * vColor;
          vec3 wood = mix(bark, leaf, t.g);
          wood = mix(wood, vec3(0.80, 0.84, 0.90), uSnow * smoothstep(0.45, 0.75, t.r) * 0.75);
          vec3 lit = wood * (realLight(n, mapShadow(vWorld + uSun * 3.0, n).x, 0.45 + 0.55 * t.b) + uSunE * 0.10 * t.g);
          c = aerial(lit, vWorld - cameraPosition);
        }
        gl_FragColor = vec4(c, cover);
        // #24: the display transform is the renderer's own tail (non-GLSL3: pc_fragColor maps to gl_FragColor)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  // Twigs thinner than a pixel cover a part of it: the multisampled canvas counts them (alpha to coverage), and the page
  // behind the canvas never shows through.
  const treeMaterial = uniforms => Object.assign(new THREE.ShaderMaterial({ ...treeShader, uniforms }), { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const treeMat = treeMaterial(treeShader.uniforms);
  const plane = new THREE.PlaneGeometry(1, 1);
  let offsets = new Float32Array(0), scales = new Float32Array(0), colors = new Float32Array(0);
  let phases = new Float32Array(0);          // #33: each tree's own phase for the wind, so a row does not lean as one card
  const drawn = [], mapped = [];             // the blocks of trees, and the places of what stands on the City's word alone: seat() puts those on the ground
  const longer = (was, n) => { const now = new Float32Array(was.length + n); now.set(was); return now; };
  const parts = () => [['iOffset', offsets, 3], ['iScale', scales, 1], ['iColor', colors, 3], ['iPhase', phases, 1]];
  // A block's own numbers: a window into those of all the trees, or a copy once its trees came in two files.
  function share(all, size, runs) {
    if (runs.length === 1) return all.subarray(runs[0][0] * size, (runs[0][0] + runs[0][1]) * size);
    const out = new Float32Array(size * runs.reduce((s, r) => s + r[1], 0));
    let at = 0;
    for (const [from, count] of runs) { out.set(all.subarray(from * size, (from + count) * size), at); at += count * size; }
    return out;
  }
  // Block by block, so that only the blocks on the screen are drawn. at: x, y, z a tree; those from `own` on are the City's.
  function plant({ trees: at, scales: sizes, forms, own = Infinity }) {
    const n = at.length / 3, first = offsets.length / 3;
    offsets = longer(offsets, 3 * n); scales = longer(scales, n); colors = longer(colors, 3 * n); phases = longer(phases, n);
    for (const { geometry: geo } of drawn) if (geo.userData.runs.length === 1) for (const [name, all, size] of parts()) geo.attributes[name].array = share(all, size, geo.userData.runs);
    const blockOf = i => Math.floor((at[i * 3] + 65536) / BLOCK) * 4096 + Math.floor((at[i * 3 + 2] + 65536) / BLOCK);
    const order = Uint32Array.from({ length: n }, (_, i) => i), blocks = Float64Array.from(order, blockOf);
    order.sort((a, b) => blocks[a] - blocks[b] || a - b);
    for (let k = 0; k < n; k++) {
      const i = order[k], j = first + k;
      offsets.set(at.subarray(i * 3, i * 3 + 3), j * 3);
      scales[j] = sizes ? sizes[i] : scaleOf(i, 0);
      const h = 0.86 + ((i * 13) % 17) * 0.0125;          // ... and the same per-tree hue
      colors[j * 3] = h; colors[j * 3 + 1] = h * 1.04; colors[j * 3 + 2] = h * 0.92;
      const form = forms?.[i] ?? 0;
      phases[j] = ((i * 2654435761) % 1000) / 1000 + (form & 7);
      if (form & 8) { colors[j * 3] = 1.25 * h; colors[j * 3 + 1] = 0.38 * h; colors[j * 3 + 2] = 0.90 * h; }        // dark red leaves
      else if ((form & 7) === 1 || (form & 7) === 2) for (let k = 0; k < 3; k++) colors[j * 3 + k] *= 0.8;             // needles
      if (i >= own) mapped[j] = true;
    }
    const fresh = [];
    for (let a = 0; a < n;) {
      let b = a;
      const key = blocks[order[a]], old = drawn.find(q => q.geometry.userData.key === key), box = new THREE.Box3(), p = new THREE.Vector3();
      while (b < n && blocks[order[b]] === key) b++;
      const runs = [...(old?.geometry.userData.runs ?? []), [first + a, b - a]];
      for (const [from, count] of runs) for (let j = from; j < from + count; j++) box.expandByPoint(p.fromArray(offsets, j * 3));
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = plane.index;
      geo.setAttribute('position', plane.getAttribute('position'));
      geo.setAttribute('uv', plane.getAttribute('uv'));
      for (const [name, all, size] of parts()) geo.setAttribute(name, new THREE.InstancedBufferAttribute(share(all, size, runs), size));
      geo.instanceCount = runs.reduce((s, r) => s + r[1], 0);
      geo.boundingSphere = box.expandByScalar(24).getBoundingSphere(new THREE.Sphere());
      geo.userData = { key, runs };
      if (old) {                              // still one block, one call; the card itself is everybody's and stays
        const was = old.geometry;
        was.index = null; was.deleteAttribute('position'); was.deleteAttribute('uv');
        old.geometry = geo; was.dispose();
      }
      else {
        const quads = new THREE.Mesh(geo, treeMat);
        quads.name = 'trees';
        quads.layers.enable(STILL_LAYER);     // it casts a shadow (web/real.js)
        fresh.push(quads);
      }
      a = b;
    }
    drawn.push(...fresh);
    if (fresh.length) group.add(...fresh);
  }
  plant(loaded);
  // The City's trees stand on the ground as it is now: it rises once at the start, and the visitor can pull it higher.
  const seat = () => {
    if (!mapped.length || !surfaceAt) return;
    for (const { geometry: geo } of drawn) {
      const box = new THREE.Box3(), p = new THREE.Vector3();
      const place = geo.attributes.iOffset.array;
      let k = 0;
      for (const [from, count] of geo.userData.runs) for (let j = from; j < from + count; j++, k++) {
        if (mapped[j]) place[k * 3 + 1] = offsets[j * 3 + 1] = surfaceAt(offsets[j * 3], offsets[j * 3 + 2]);
        box.expandByPoint(p.fromArray(offsets, j * 3));
      }
      geo.attributes.iOffset.needsUpdate = true;
      geo.boundingSphere = box.expandByScalar(24).getBoundingSphere(new THREE.Sphere());
    }
    nearAt = null;
  };
  // The woods and parks between the mapped trees, in the real look.
  const canopy = surfaceAt ? makeCanopy({ THREE, mask, m, classes, mapped: offsets, surfaceAt, scaleOf, crown: lone ? parseCrowns(lone, m) : undefined, cap: small ? 6000 : 16000,
    material: treeMaterial({ ...treeMat.uniforms, uNearAt: treeMat.uniforms.uNearAt }) }) : null;
  if (canopy) group.add(canopy.mesh);

  // ---- the grown trees round the eye
  const CELL = 60, cells = new Map(), NEAR = small ? 45 : 70;
  let grown = null, season = SEASONS[2], nearAt = null, wind = WIND;
  function grow() {
    if (grown || !renderer) return;
    grown = makeTrees({ THREE, renderer, uniforms, cap: small ? 26 : 90 });
    treeMat.uniforms.uShot.value = grown.texture;
    group.add(grown.mesh);
    sorted(0);
    dressTrees();
  }
  // Which trees stand in which cell, from tree `i` on.
  function sorted(i) {
    for (; i < offsets.length / 3; i++) {
      const key = Math.floor(offsets[i * 3] / CELL) * 65536 + Math.floor(offsets[i * 3 + 2] / CELL);
      const list = cells.get(key);
      if (list) list.push(i); else cells.set(key, [i]);
    }
  }
  // Leaves by the month: none but a few brown ones in winter, half of them in spring, all in summer.
  function dressTrees() {
    if (!grown) return;
    const [leaf, green] = { winter: [0.035, 0], spring: [0.62, 1], summer: [1, 1], autumn: [0.55, 0.25] }[season.key];
    grown.season(leaf, green);
    treeMat.uniforms.uGreen.value = green;
  }

  // ---- green cover painted into the terrain
  let greenTexture = null;
  let nightOn = false;                       // the Night mode: unlit materials are not shaded, so they are darkened here
  const NIGHT = 0.36;
  let painted = 'arg';
  function paintMask(look) {
    painted = look;
    const c = VEG_COLOURS[look] || VEG_COLOURS.arg;
    const k = nightOn ? NIGHT : 1;
    const lut = srgbLut(THREE, classes, c, k);
    const rgba = new Uint8Array(m.w * m.h * 4);
    for (let k = 0, o = 0; k < mask.length; k++, o += 4) {
      const v = mask[k];
      if (!v) continue;
      rgba[o] = lut[v * 3]; rgba[o + 1] = lut[v * 3 + 1]; rgba[o + 2] = lut[v * 3 + 2]; rgba[o + 3] = 255;
    }
    greenTexture?.dispose();
    greenTexture = new THREE.DataTexture(rgba, m.w, m.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    greenTexture.colorSpace = THREE.SRGBColorSpace;
    greenTexture.minFilter = greenTexture.magFilter = THREE.LinearFilter;
    greenTexture.needsUpdate = true;
    uniforms.uVegTex.value = greenTexture;
    uniforms.uVegN.value.set(m.w, m.h);
    uniforms.uVegOrigin.value.set(m.x0, m.z0);
    uniforms.uVegCell.value = m.cell;
    uniforms.uVegOn.value = show ? 1 : 0;
  }

  let show = on;
  group.visible = show;
  const retheme = look => {
    const c = VEG_COLOURS[look] || VEG_COLOURS.arg;
    const k = nightOn ? NIGHT : 1;
    // the sprite bakes the trunk darker, so the crown colour tints the whole tree like the old blobs did
    treeMat.uniforms.uTint.value.set(c.crown).multiplyScalar(k);
    paintMask(look);
  };

  await compiled(group);
  seat();                                // the ground may have risen meanwhile
  scene.add(group);
  return {
    group, get trees() { return offsets.length / 3; }, get triangles() { return offsets.length / 3 * 2; }, maskCells: m.w * m.h, classes, mask, m,
    setOn(v) {
      show = !!v;
      group.visible = show;
      uniforms.uVegOn.value = show ? 1 : 0;
    },
    get on() { return show; },
    retheme,
    // #33: the season of a month (the photograph's, or ?month=): a hue shift on the crowns and, in winter, a
    // thinner canopy. The look's own colour is untouched, so the seasons cannot fight the theme.
    setSeason(month = PHOTO_MONTH) {
      const s = seasonOf(month);
      season = s;
      dressTrees();
      treeMat.uniforms.uSeason.value.set(s.tint[0], s.tint[1], s.tint[2]);
      treeMat.uniforms.uBare.value = s.bare;
      if (uniforms.uLeafy) uniforms.uLeafy.value = { winter: 0, spring: 0.8, summer: 1, autumn: 0.45 }[s.key];
      return s;
    },
    // 0 stills the wind (reduced motion, ?wind=0); no argument is the default breeze.
    setWind(v) {
      const n = v === undefined || v === null ? WIND : Number(v);
      wind = treeMat.uniforms.uWind.value = Math.max(0, Math.min(1, Number.isFinite(n) ? n : WIND));
    },
    get season() { return season.key; },
    // The trees and the green cover are unlit: at night they are darkened by hand, or they would glow.
    setNight(v, look) {
      nightOn = !!v;
      retheme(look);
    },
    // The grown trees stand round `at` while the eye is low enough to see twigs (dist: metres from it to the point it looks at).
    near(at, camera, dist) {
      if (uniforms.uReal.value > 0) grow();
      const real = uniforms.uReal.value === 1;
      for (const q of drawn) q.visible = !real || camera.position.distanceTo(q.geometry.boundingSphere.center) - q.geometry.boundingSphere.radius < GONE[1];
      canopy?.look(at.x, at.z, dist, uniforms.uReal.value >= 0.5 && !!grown);
      if (!grown) return;
      const on = uniforms.uReal.value >= 0.5 && dist < 260, from = camera.position, u = treeMat.uniforms.uNearAt.value;
      grown.mesh.visible = on;
      if (!on) { u.w = 0; nearAt = null; return; }
      if (nearAt && nearAt.of === canopy?.planted && Math.hypot(nearAt.x - from.x, nearAt.z - from.z) < 5) return;
      nearAt = { x: from.x, z: from.z, of: canopy?.planted };
      const found = [];
      for (let a = Math.floor((from.x - NEAR) / CELL); a <= Math.floor((from.x + NEAR) / CELL); a++) {
        for (let b = Math.floor((from.z - NEAR) / CELL); b <= Math.floor((from.z + NEAR) / CELL); b++) {
          for (const i of cells.get(a * 65536 + b) ?? []) { const d = Math.hypot(offsets[i * 3] - from.x, offsets[i * 3 + 2] - from.z); if (d < NEAR) found.push([d, i]); }
        }
      }
      // The canopy's are numbered on from the mapped ones; it lies nearest first from where it was planted.
      const many = offsets.length / 3, tree = i => (i < many ? [offsets[i * 3], offsets[i * 3 + 1], offsets[i * 3 + 2], scales[i], phases[i]] : canopy.tree(i - many));
      const hueOf = (i, kind, f) => { const h = (f * 37) % 1; return i < many && colors[i * 3 + 1] < 0.6 ? 1 + h : kind === BROAD || kind === BROAD + 1 ? 0.25 * h : h; };
      for (let k = 0; k < (canopy?.count ?? 0); k++) { const [x, , z] = canopy.tree(k), d = Math.hypot(x - from.x, z - from.z); if (d < NEAR) found.push([d, many + k]); }
      found.sort((p, q) => p[0] - q[0]);
      const cap = small ? 26 : 90;
      // All the trees inside one circle are grown and all outside it are pictures: the circle ends where the places do.
      u.set(from.x, from.z, 0, found.length > cap ? found[cap][0] - 0.01 : NEAR);
      grown.place(found.slice(0, cap).map(([, i]) => { const [x, y, z, s, f] = tree(i); const kind = kindOf(f); return [x, y, z, s, kind, f * 97, f, hueOf(i, kind, f)]; }));
    },
    // the animation a render loop can call: the crowns lean in the wind
    step(dt) {
      if (grown) { grown.uniforms.uTime.value = treeMat.uniforms.uTime.value; grown.uniforms.uWind.value = wind * 2; }
      treeMat.uniforms.uTime.value += Math.min(dt, 0.1);   // the wind's clock: it stops when the map stops drawing
    },
    gardens(from) { canopy?.gardens(from); },
    bare(on) { canopy?.bare(on); },
    // The rest of the City's trees, once the map stands open (parseCityTrees): they take their places beside the first.
    more(far) {
      if (!surfaceAt) return;
      const i = offsets.length / 3;
      plant({ ...withCity({ trees: new Float32Array(0) }, far, surfaceAt) });
      canopy?.taken(offsets.subarray(3 * i));
      if (grown) sorted(i);
      nearAt = null;
    },
    beyond(crowns) { canopy?.beyond(parseCrowns(crowns, m)); },
    replant() { seat(); canopy?.again(); },
    // A cell of the mask is 16 m wide: a flower bed on a paved square paints a lawn over it. paved(x, z) says where not.
    pave(paved, { x, z, r }) {
      const cells_ = v => Math.round(v / m.cell);
      for (let j = cells_(z - r - m.z0); j <= cells_(z + r - m.z0); j++) for (let i = cells_(x - r - m.x0); i <= cells_(x + r - m.x0); i++) {
        if (paved(m.x0 + i * m.cell, m.z0 + j * m.cell)) mask[j * m.w + i] = 0;
      }
      paintMask(painted);
    },
  };
}
