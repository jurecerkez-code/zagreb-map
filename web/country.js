// The country round the city: Zagorje behind Medvednica, Samobor's hills, Turopolje, out to the haze. The City's photograph
// and model end at the border, and beyond it there used to be plain air. pipeline/s44_country.py wrote the net (Copernicus'
// heights, fine at the border and wide at the horizon) and its picture (one cloudless day of Sentinel-2, in the colours of
// the City's own photograph). One draw call, of the part of the round that is on the screen.
//
// Where the city's ground used to fade into the sky it fades into this picture instead (web/app.js TERRAIN_FRAG, uCountry).
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { REAL_GLSL } from './real.js';
import { FAR_GROUND_GLSL } from './ortho-clipmap.js';

export const NET = 'data/country/v1/country.bin.gz', PICTURE = 'data/country/v1/country-2048.avif', SMALL = 'data/country/v1/country-1024.avif';
const MAGIC = 0x31434648, PARTS = 3, WEDGES = 48;         // 'HFC1'; a parted square's cells along a side; the slices of the round

// { nx, nz, x, z, kind, h, part }: the lines and heights in metres (pipeline/s44_country.py).
export function readCountry(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 16 || v.getUint32(0, true) !== MAGIC) throw new Error('not the country');
  const nx = v.getUint32(4, true), nz = v.getUint32(8, true), fine = v.getUint32(12, true), cells = (nx - 1) * (nz - 1), n = (PARTS + 1) ** 2;
  let o = 16;
  const lines = m => { const a = new Float32Array(buf, o, m); o += 4 * m; return a; }, x = lines(nx), z = lines(nz), kind = new Uint8Array(buf, o, cells);
  o += cells + (4 - cells % 4) % 4;
  if (buf.byteLength !== o + 2 * nx * nz + 2 * fine * n) throw new Error(`${buf.byteLength} bytes for a net of ${nx} x ${nz}`);
  const d = new Int16Array(buf, o, nx * nz), h = new Float32Array(nx * nz), part = Float32Array.from(new Int16Array(buf, o + 2 * nx * nz, fine * n), q => q / 10);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0, last = 0; i < nx; i++, k++) h[k] = (last += d[k]) / 10;
  return { nx, nz, x, z, kind, h, part };
}

// The net as triangles, slice by slice round the middle of the map: { position, uv, index, wedges: [{ start, count, r0, r1, lo, hi }] }.
// uv: the lines' own numbers, 0 to 1. The index is there twice over, so that any run of slices is one run of it.
export function meshOf({ nx, nz, x, z, kind, h, part }) {
  const pos = [], uv = [], at = new Int32Array(nx * nz).fill(-1), mids = new Map(), slices = Array.from({ length: WEDGES }, () => ({ tri: [], r0: Infinity, r1: 0, lo: Infinity, hi: -Infinity }));
  const put = (px, py, pz, u, v) => { pos.push(px, py, pz); uv.push(u / (nx - 1), v / (nz - 1)); return pos.length / 3 - 1; };
  const node = (i, j) => { const k = j * nx + i; if (at[k] < 0) at[k] = put(x[i], h[k], z[j], i, j); return at[k]; };
  const mid = (i, j, a, b, y) => {
    if (a % PARTS === 0 && b % PARTS === 0) return node(i + a / PARTS, j + b / PARTS);
    const key = (j * PARTS + b) * (nx * PARTS) + i * PARTS + a;
    if (!mids.has(key)) mids.set(key, put(x[i] + (x[i + 1] - x[i]) * a / PARTS, y, z[j] + (z[j + 1] - z[j]) * b / PARTS, i + a / PARTS, j + b / PARTS));
    return mids.get(key);
  };
  let p = 0;
  for (let j = 0, c = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++, c++) {
    if (!kind[c]) continue;
    const mx = (x[i] + x[i + 1]) / 2, mz = (z[j] + z[j + 1]) / 2, s = slices[Math.min(WEDGES - 1, Math.floor((Math.atan2(mz, mx) / (2 * Math.PI) + 0.5) * WEDGES))];
    const k = j * nx + i, four = [h[k], h[k + 1], h[k + nx], h[k + nx + 1]], half = Math.hypot(x[i + 1] - x[i], z[j + 1] - z[j]) / 2, r = Math.hypot(mx, mz);
    s.r0 = Math.min(s.r0, r - half); s.r1 = Math.max(s.r1, r + half); s.lo = Math.min(s.lo, ...four); s.hi = Math.max(s.hi, ...four);
    if (kind[c] === 1) { const a = node(i, j), b = node(i + 1, j), d = node(i, j + 1), e = node(i + 1, j + 1); s.tri.push(a, d, b, b, d, e); continue; }
    const grid = [];
    for (let b = 0; b <= PARTS; b++) for (let a = 0; a <= PARTS; a++, p++) {
      const u = a / PARTS, v = b / PARTS, y = (four[0] * (1 - u) + four[1] * u) * (1 - v) + (four[2] * (1 - u) + four[3] * u) * v + part[p];
      s.lo = Math.min(s.lo, y); s.hi = Math.max(s.hi, y);
      grid.push(mid(i, j, a, b, y));
    }
    for (let b = 0; b < PARTS; b++) for (let a = 0; a < PARTS; a++) { const q = b * (PARTS + 1) + a; s.tri.push(grid[q], grid[q + PARTS + 1], grid[q + 1], grid[q + 1], grid[q + PARTS + 1], grid[q + PARTS + 2]); }
  }
  const all = slices.reduce((n, s) => n + s.tri.length, 0), index = new Uint32Array(2 * all), wedges = [];
  let o = 0;
  for (const s of slices) { index.set(s.tri, o); index.set(s.tri, all + o); wedges.push({ start: o, count: s.tri.length, r0: s.r0, r1: s.r1, lo: s.lo, hi: s.hi }); o += s.tri.length; }
  return { position: new Float32Array(pos), uv: new Float32Array(uv), index, wedges };
}

// The one run of slices, round the clock, that holds all that are seen: [start, count] in the index, count 0 for none.
export function runOf(wedges, seen) {
  const n = wedges.length, all = wedges.at(-1).start + wedges.at(-1).count;
  let gap = 0, after = -1;                                      // the longest run of slices nobody sees, and what comes after it
  for (let i = 0; i < n; i++) if (seen[i] && !seen[(i + n - 1) % n]) { let k = 1; while (k < n && !seen[(i + n - 1 - k) % n]) k++; if (k > gap) { gap = k; after = i; } }
  if (after < 0) return seen[0] ? [0, all] : [0, 0];
  const last = (after + n - gap - 1) % n, start = wedges[after].start, end = wedges[last].start + wedges[last].count;
  return [start, last >= after ? end - start : end + all - start];
}

const VERT = /* glsl */`
  uniform float uRelief;
  in vec2 aLine;
  out vec3 vW, vN;
  out vec2 vAt;
  void main() {
    vW = vec3(position.x, position.y * uRelief, position.z);
    vN = normalize(vec3(normal.x * uRelief, normal.y, normal.z * uRelief));
    vAt = aLine;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow, uCountry;
  uniform sampler2D uCountryTex;
  uniform vec2 uReach;
  ${REAL_GLSL}
  ${FAR_GROUND_GLSL}
  in vec3 vW, vN;
  in vec2 vAt;
  out vec4 o;
  #define gl_FragColor o
  float cr(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float crN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cr(i), cr(i + vec2(1, 0)), f.x), mix(cr(i + vec2(0, 1)), cr(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec3 eye = vW - cameraPosition, c = texture(uCountryTex, vAt).rgb;
    // A texel is thirty metres and more: near by the woods show their crowns and the fields their patches all the same.
    float px = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))), lum = dot(c, vec3(0.3, 0.59, 0.11)), woods = 1.0 - smoothstep(0.050, 0.085, lum);
    float crowns = mix(0.5, crN(vW.xz / 7.0), 1.0 - smoothstep(2.0, 7.0, px)) * 0.6 + mix(0.5, crN(vW.xz / 19.0 + 5.0), 1.0 - smoothstep(5.0, 18.0, px)) * 0.4;
    float plots = mix(0.5, crN(vec2(vW.x + 0.4 * vW.z, vW.z - 0.4 * vW.x) / vec2(24.0, 70.0)), 1.0 - smoothstep(8.0, 26.0, px));
    c *= mix(0.80 + 0.40 * plots, 0.35 + 1.30 * crowns, woods);
    c = groundPhoto(c);
    c = aerial(c * realLight(normalize(vN), 1.0, 1.0), eye);
    // its own end lies in the haze
    float stands = uCountry * (1.0 - smoothstep(uReach.x, uReach.y, length(vW.xz)));
    o = vec4(mix(skyLin(normalize(vec3(eye.x, 0.0, eye.z))), c, stands), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// uniforms: the map's own; uCountry goes from 0 to 1 as the country comes, uCountryTex and uCountryAt are its picture and
// where a place lies in it (a line's number is k * metres + o in the part the city's edge runs through).
export async function makeCountry({ THREE, uniforms, small = false, anisotropy = 1, compiled = async () => {} }) {
  const file = async (name, as) => { const r = await steady(name); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r[as](); };
  const [net, picture] = await Promise.all([file(NET, 'arrayBuffer').then(gunzip), file(small ? SMALL : PICTURE, 'blob')]);
  const data = readCountry(net), { position, uv, index, wedges } = meshOf(data);
  const bmp = await createImageBitmap(picture, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const tex = new THREE.Texture(bmp);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = anisotropy; tex.needsUpdate = true;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('aLine', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index.subarray(0, index.length / 2), 1));
  g.computeVertexNormals();
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const end = Math.min(-data.x[0], data.x.at(-1), -data.z[0], data.z.at(-1));
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uReach: { value: new THREE.Vector2(end * 0.8, end) } }, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(g, material), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), seen = new Uint8Array(WEDGES), p = new THREE.Vector3();
  mesh.name = 'country'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;                // after the city: what stands before it is there already
  // the lines are evenly spaced where the city's edge runs
  const i = data.nx >> 1, j = data.nz >> 1, kx = 1 / (data.x[i + 1] - data.x[i]), kz = 1 / (data.z[j + 1] - data.z[j]);
  uniforms.uCountryTex.value = tex;
  uniforms.uCountryAt.value.set(kx / (data.nx - 1), kz / (data.nz - 1), (i - data.x[i] * kx) / (data.nx - 1), (j - data.z[j] * kz) / (data.nz - 1));
  await compiled(mesh, 'both');
  let come = 0;
  return {
    mesh,
    get triangles() { return g.drawRange.count / 3; },
    // dt: seconds since the last frame; on: is the real look shown. True while it still comes.
    step(camera, dt, on) {
      come = on ? Math.min(1, come + dt / 1.6) : 0;
      uniforms.uCountry.value = come * come * (3 - 2 * come);
      mesh.visible = on;
      if (!on) return false;
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const relief = uniforms.uRelief.value;
      wedges.forEach((w, k) => {
        seen[k] = w.count > 0 && frustum.planes.every(({ normal: n, constant }) => {
          for (const a of [k, k + 1]) for (const r of [w.r0, w.r1 * 1.003]) for (const y of [w.lo, w.hi]) {
            const t = (a / WEDGES - 0.5) * 2 * Math.PI;
            if (n.dot(p.set(r * Math.cos(t), y * relief, r * Math.sin(t))) + constant > -400) return true;
          }
          return false;
        });
      });
      const [start, count] = runOf(wedges, seen);
      g.setDrawRange(start, count);
      mesh.visible = count > 0;
      return come < 1;
    },
  };
}
