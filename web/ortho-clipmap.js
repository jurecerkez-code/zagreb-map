// The orthophoto clipmap (issue #36): the City's photograph in tiles (pipeline/s18_zagreb_ortho_tiles.py), laid into the layers
// of one texture that the ground and the roofs sample. No three.js here, so node --test can drive the maths.
//
// Each layer is a square window of the city, twice as wide as the one before (the last two four times), at half its detail:
// 25 cm a texel round the point the map looks at, 4 m out to four kilometres, and 16 m out to sixteen: the whole city and
// the country round it. What lies further keeps the mean colours.
//
// A layer wraps: the tile at (tx, tz) always lands in the slot (tx mod SIDE, tz mod SIDE), so following the camera never
// moves a pixel — a window that steps on by a tile only writes the row that came in. `w / span` is all the shader needs
// to find a point, and because the pattern repeats, its derivatives and with them its mipmaps are right everywhere.
export const LEVELS = Object.freeze([
  { span: 512, res: 0.25 },
  { span: 1024, res: 0.5 },
  { span: 2048, res: 1 },
  { span: 8192, res: 4 },
  { span: 32768, res: 16 },
]);
export const TILE_PX = 512;
export const SIDE = 4;                 // tiles across a layer
export const PER_FRAME = 2;            // tiles handed to the graphics card in one frame: a megabyte each
export const AT_ONCE = 6;              // and asked for at a time
export const tileM = level => level.span / SIDE;

// index.json: which tiles were cut. Everything the client needs to avoid asking for one that was not.
export function parseIndex(doc, base = '') {
  if (doc?.format !== 'zagreb-ortho-tiles' || !Array.isArray(doc.levels)) throw new Error('ortho index: not a zagreb-ortho-tiles index');
  if (doc.tilePx !== TILE_PX) throw new Error(`ortho index: tiles are ${doc.tilePx} px, this build reads ${TILE_PX}`);
  return {
    base: base.endsWith('/') ? base : `${base}/`, ext: doc.ext ?? 'avif', true: doc.true ?? [0, 0, 0, 0],
    levels: LEVELS.map(({ res }) => {
      const found = doc.levels.find(l => l.res === res);
      if (!found || !Array.isArray(found.tiles)) throw new Error(`ortho index: no ${res} m level`);
      return { dir: found.dir, keys: new Set(found.tiles.map(([x, z]) => `${x}_${z}`)) };
    }),
  };
}

// The window of a level round (x, z): its first tile. It holds the point at least a tile and a half from its edge.
export const windowAt = (level, x, z) => ({ tx: Math.round(x / tileM(level) - SIDE / 2), tz: Math.round(z / tileM(level) - SIDE / 2) });
export const slotOf = t => ((t % SIDE) + SIDE) % SIDE;
export const tileUrl = (index, at, tx, tz) => `${index.base}${index.levels[at].dir}/${tx}_${tz}.${index.ext}`;

// Which tiles the levels show, which of them are in, and what to ask for next: the coarse levels first (they cover
// everything), then outwards from the point the map looks at.
export class Clipmap {
  // load(url) resolves with a picture; put(at, slotX, slotZ, picture|null) writes a slot, null clears it.
  constructor({ index, load, put, levels = LEVELS }) {
    Object.assign(this, { index, load, put });
    this.levels = levels.map((l, at) => ({ ...l, at, tx: null, tz: null, on: false, slots: new Array(SIDE * SIDE).fill(null) }));
    this.flying = new Set();
    this.failed = new Set();           // asked for once, not every frame
    this.ready = [];                   // decoded, waiting for their frame
    this.blank = [];                   // slots that hold another place's picture
    this.queue = [];
    this.stats = { asked: 0, loaded: 0, bytes: 0, failed: 0 };
  }

  // Stand the levels round a point; `finest` is the texel in metres the view can tell, so a finer level is not fetched.
  // The two widest always are: together a few hundred kilobytes.
  update(x, z, finest = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    let moved = false;
    for (const level of this.levels) {
      const w = windowAt(level, x, z), on = level.res * 2 > finest || level.at >= this.levels.length - 2;
      if (level.tx === w.tx && level.tz === w.tz && level.on === on) continue;
      Object.assign(level, w, { on });
      moved = true;
      for (let i = 0; i < SIDE * SIDE; i++) {
        const held = level.slots[i];
        if (held && held.key !== this.keyAt(level, i)) { level.slots[i] = null; this.blank.push([level.at, i]); }
      }
    }
    if (moved || this.x === undefined) this.plan(x, z);
    this.x = x; this.z = z;
    return moved;
  }

  // The tile that belongs into slot i of a level where its window stands now.
  tileAt(level, i) {
    const sx = i % SIDE, sz = Math.floor(i / SIDE);
    return { tx: level.tx + slotOf(sx - level.tx), tz: level.tz + slotOf(sz - level.tz) };
  }
  keyAt(level, i) { const { tx, tz } = this.tileAt(level, i); return `${tx}_${tz}`; }

  plan(x, z) {
    this.queue = [];
    for (const level of [...this.levels].reverse()) {
      if (!level.on) continue;
      const m = tileM(level), wanted = [];
      for (let i = 0; i < SIDE * SIDE; i++) {
        const { tx, tz } = this.tileAt(level, i), key = `${tx}_${tz}`;
        if (level.slots[i] || !this.index.levels[level.at].keys.has(key)) continue;
        wanted.push({ at: level.at, i, tx, tz, key, far: Math.hypot((tx + 0.5) * m - x, (tz + 0.5) * m - z) });
      }
      this.queue.push(...wanted.sort((a, b) => a.far - b.far));
    }
    this.ask();
  }

  ask() {
    while (this.flying.size < AT_ONCE && this.queue.length) {
      const t = this.queue.shift(), url = tileUrl(this.index, t.at, t.tx, t.tz);
      if (this.flying.has(url) || this.failed.has(url) || this.ready.some(r => r.url === url)) continue;
      this.flying.add(url);
      this.stats.asked++;
      this.load(url).then(({ bmp, bytes = 0 }) => {
        this.stats.loaded++;
        this.stats.bytes += bytes;
        this.ready.push({ ...t, url, bmp });
      }, () => { this.failed.add(url); this.stats.failed++; }).then(() => { this.flying.delete(url); this.ask(); });
    }
  }

  // Once a frame: at most `most` pictures to the card. True when anything was written.
  step(most = PER_FRAME) {
    let wrote = false;
    while (this.blank.length) {
      const [at, i] = this.blank.pop();
      if (!this.levels[at].slots[i]) { this.put(at, i % SIDE, Math.floor(i / SIDE), null); wrote = true; }
    }
    while (most > 0 && this.ready.length) {
      const t = this.ready.shift(), level = this.levels[t.at];
      if (this.keyAt(level, t.i) === t.key && !level.slots[t.i]) {      // the window may have moved on since
        this.put(t.at, t.i % SIDE, Math.floor(t.i / SIDE), t.bmp);
        level.slots[t.i] = { key: t.key };
        wrote = true; most--;
      }
      t.bmp?.close?.();
    }
    return wrote;
  }

  get busy() { return this.ready.length > 0 || this.flying.size > 0 || this.queue.length > 0; }
  // For the shader: a level's middle and its width. A level that is not fetched for this height covers nothing.
  place(at) {
    const l = this.levels[at], m = tileM(l);
    return l.tx === null ? [0, 0, 0] : [(l.tx + SIDE / 2) * m, (l.tz + SIDE / 2) * m, l.span];
  }
}

// The ground's photograph shows every house of today from above. While the map holds one back (a range of years, the film,
// the houses without a year put away) the ground is drawn instead, and once the last house stands the photograph comes in.
export const wholeCity = ({ from, to, first, last, unknown, playing }) => from <= first && to >= last && unknown > 0.99 && !playing;
const LAND_S = 0.9;                                           // seconds from one to the other
export const fadeLand = (land, whole, seconds) => Math.min(1, Math.max(0, land + (whole ? 1 : -1) * Math.min(0.5, seconds) / LAND_S));

// The GLSL both shaders include (app.js FRAG and TERRAIN_FRAG). gx, gy: the derivatives of w, taken outside any branch.
// The finest level that covers a point answers; where it ends or a tile is not in yet the next one shows through. An
// empty slot is 0 in all four channels, so what a mipmap blurs over its edge stays a premultiplied colour.
export const CLIPMAP_GLSL = /* glsl */`
  uniform highp sampler2DArray uClip;
  uniform vec3 uClipAt[${LEVELS.length}];     // each layer's middle x, z and its width, metres
  uniform vec4 uClipTrue;                      // x0, z0, x1, z1: where the photograph has its roofs back over their houses
  uniform float uClipOn;
  uniform float uClipLand;                     // how far the ground shows it: not while the map holds houses back
  vec4 orthoAt(vec2 w, vec2 gx, vec2 gy) {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < ${LEVELS.length}; i++) {
      float span = max(uClipAt[i].z, 1.0);
      vec2 e = abs(w - uClipAt[i].xy) / span;
      float rim = (1.0 - smoothstep(0.44, 0.495, max(e.x, e.y))) * step(1.5, uClipAt[i].z);
      if (rim <= 0.0) continue;
      sum += (1.0 - sum.a) * rim * textureGrad(uClip, vec3(w / span, float(i)), gx / span, gy / span);
      if (sum.a > 0.995) break;
    }
    return vec4(sum.rgb / max(sum.a, 1e-3), sum.a);
  }
  // Elsewhere a roof leans off its house in the photograph, the more the higher it stands: a tower keeps its mean colour.
  float roofTrue(vec2 w, float high) {
    vec2 in_ = min(w - uClipTrue.xy, uClipTrue.zw - w);
    return max(smoothstep(0.0, 20.0, min(in_.x, in_.y)), 1.0 - smoothstep(5.0, 13.0, high));
  }
`;

// The real look's far ground (needs uWet and uSnow): the photograph under today's weather and season. It was taken with the leaves out.
export const FAR_GROUND_GLSL = /* glsl */`
  uniform float uLeafy;
  float farGround(float d) { return smoothstep(80.0, 260.0, d); }
  vec3 groundPhoto(vec3 c) {
    float lum = dot(c, vec3(0.3, 0.59, 0.11)), green = smoothstep(0.02, 0.22, (c.g - max(c.r, c.b)) / max(lum, 0.01));
    c = mix(c, vec3(1.22, 1.02, 0.74) * lum * 1.12, green * 0.80 * (1.0 - uLeafy));
    c *= 1.0 - 0.42 * uWet;
    return mix(c, vec3(0.84, 0.87, 0.92), uSnow * mix(0.92, 0.55, (1.0 - smoothstep(0.04, 0.25, lum)) * (1.0 - green)));
  }
`;
