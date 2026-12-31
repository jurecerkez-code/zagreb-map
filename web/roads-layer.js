// The streets drawn on the map (issue #27: the mesher lives in web/roads-worker.js, typed arrays in as typed
// arrays out; this file is the orchestrator). One ribbon per way, painted by the fragment shader into pavement,
// kerbstone and asphalt bands by distance from the centreline — the old map drew three overlapping ribbons where
// one does the work now. The ribbons lift like the buildings do: aT * uRelief - aCut * uCutK, so the Hills slider
// moves two uniforms and nothing is rebuilt (roads.rebuild() is gone; only the lamps still re-seat themselves).
//
// pipeline/s17_zagreb_roads.py writes the ways (OpenStreetMap, ODbL): roads.json the index, roads.bin.gz the
// points, lamps.bin.gz the 5,821 mapped street lamps lit at night.
import { steady } from './net.js';
import { shed } from './shed.js';
import { gunzip } from './veg.js';
import { TILE, KERB, EDGE_W, LIFT, CLASSES, PAVEMENT } from './roads-worker.js';
import { nearestStreetDirection } from './monument-forms.js';
import { DISPLAY_FOG_GLSL } from './display-fog.js';
import { SUN_LIGHT } from './themes.js';
import { REAL_GLSL, SHADOWMAP_GLSL } from './real.js';
import { MEADOW_GLSL } from './fall.js';
import { UNDER_CARPET_GLSL, indexWays, CELL } from './carpet.js';
import { CLIPMAP_GLSL, FAR_GROUND_GLSL } from './ortho-clipmap.js';
import { chooseDataFile, decodeRoads2, decodeRoads3, joinRoads, ROADS2_FORMAT } from './compact-data.js';
import { lampsBy, streetAt, lampAt, HEAD, LAMP } from './lamps.js';

async function dataJson(url) {
  const response = await steady(url);
  if (!response.ok) throw new Error(`data ${response.status}: ${url}`);
  return response.json();
}

const dataFile = async (base, name) => {
  const response = await steady(`${base}${name}`);
  if (!response.ok) throw new Error(`data ${response.status}: ${name}`);
  const bytes = await response.arrayBuffer();
  return name.endsWith('.gz') ? gunzip(bytes) : bytes;
};

// Name fetched here, not in a global config pointer: config belongs to this exact version. Old folders make the same
// requests as before. A v2 index may name only roads0.bin beside itself, never a parent or another version.
export async function loadStreetData(base, config = null) {
  const packed = config?.roads2 && typeof config.roads2 === 'object' ? config.roads2 : null;
  const file = chooseDataFile(config, 'roads2', 'roads.json', 'roads2.json');
  const meta = packed ?? await dataJson(`${base}${file}`);
  const compact = meta.format === ROADS2_FORMAT;
  if (compact && !['roads0.bin', 'roads2.bin.gz'].includes(meta.file)) throw new Error('roads2: bad sibling file');
  // In two files (pipeline/s32_dense.py): the opening view's streets now, the others when `rest` is asked for them.
  const inTwo = compact && meta.near === 'roads-near.bin.gz' && meta.far === 'roads-far.bin.gz';
  const [ptsBuf, lampBuf] = await Promise.all([inTwo ? meta.near : compact ? meta.file : 'roads.bin.gz', 'lamps.bin.gz'].map(name => dataFile(base, name)));
  if (inTwo) {
    const near = decodeRoads3(meta, ptsBuf), kept = { ...near, pts: near.pts.slice() };      // the mesher takes the other's memory with it
    const rest = async () => { const far = decodeRoads3(meta, await dataFile(base, meta.far)); return { far, all: joinRoads(kept, far) }; };
    return { meta: { ...meta, ways: near.ways }, pts: near.pts, xyz: null, lampPts: new Float32Array(lampBuf), rest };
  }
  if (compact) {
    const decoded = decodeRoads2(meta, ptsBuf);
    return { meta: { ...meta, ways: decoded.ways }, pts: decoded.pts, xyz: decoded.xyz, lampPts: new Float32Array(lampBuf) };
  }
  return { meta, pts: new Float32Array(ptsBuf), xyz: null, lampPts: new Float32Array(lampBuf) };
}

// The class palette: asphalt greys for the carriageway, warmer greys for the pavements: measured off Zagreb
// (#4f5450 asphalt, #8d908e kerb side pavement), the motorway the darkest, a service lane the lightest. The row
// is laid out in roads-worker.js's CLASSES order — one vec3 per class index.
const COLOUR = {
  motorway: '#4a4e4b', trunk: '#4b4f4c', primary: '#4c504d', secondary: '#4e524f', tertiary: '#4f5350',
  residential: '#4f5450', unclassified: '#515652', living_street: '#545955', service: '#575c58', pedestrian: '#7d817b',
  footway: '#8d908e', path: '#9a9791', steps: '#8a8781', cycleway: '#8b8f8c', tram: '#4d524e',
};
const SIDEWALK = '#8d908e';   // the pavements a carriageway sits between, painted by proximity like the kerb
const EDGE = '#c9ccc9';       // kerbstone: the dressed granite between a Zagreb pavement and its asphalt reads near-white
const POOL_R = 12, POOL_Y = 0.14, LAMP_H = 7.0;
const NIGHT_TINT = 'vec3(0.30, 0.36, 0.56)';   // the walls' own night cooling (app.js FRAG)
const NEAR_M = 1500;          // tiles under this draw every class; past it only tertiary and above

// A soft round light: a radial falloff in a texture, so 5,821 of them cost two draw calls and no per-pixel maths.
function radialTexture(THREE, stops) {
  const S = 64, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (const [at, a] of stops) grad.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// The fetch lands as early as it can (the page hands the layer in at boot); the grid lands when the terrain
// answers. The worker starts on the later of the two.
export async function makeRoads({ THREE, base, baseGrid = null, scene, surfaceAt, uniforms, on = true, config = null, compiled = async () => {}, gl }) {
  const { meta, pts, lampPts, rest } = await loadStreetData(base, config);
  // A card may be opened after the mesher transfers pts.buffer. Keep a small CPU copy for that later nearest-street view.
  let nearestPts = pts.slice(), ways = meta.ways;

  const group = new THREE.Group();
  group.name = 'roads';
  group.renderOrder = -1;          // under everything: a road is the floor of the scene

  // The shader: one draw per tile. Bands by signed distance across the ribbon; the class's own grey on the asphalt,
  // the pavement and kerb stones by proximity for a carriageway, the class's colour down the whole width for a
  // pavement way. Fog and the night's cooling exactly as before.
  const myUniforms = {
    ...uniforms,
    uFog: uniforms.uFog,
    uFogColor: uniforms.uFogColor,
    uFogDisplay: uniforms.uFogDisplay,
    uNight: uniforms.uNight,
    uRelief: uniforms.uRelief,
    uCutK: uniforms.uCutK,
    uSun: uniforms.uSun,
    uSunCol: uniforms.uSunCol,
    uSkyCol: uniforms.uSkyCol,
    uHgt: uniforms.uHgt,
    uHgtN: uniforms.uHgtN,
    uHgtO: uniforms.uHgtO,
    uHgtCell: uniforms.uHgtCell,
    uHgtOn: uniforms.uHgtOn,
    uLift: { value: LIFT },
    uCls: { value: CLASSES.map(c => new THREE.Color(COLOUR[c] || '#94989c')) },
    uSide: { value: new THREE.Color(SIDEWALK) },
    uEdge: { value: new THREE.Color(EDGE) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: myUniforms,
    vertexShader: /* glsl */`
      attribute float aU, aHalf, aCls, aT, aCut;
      uniform float uRelief, uCutK, uLift;
      varying float vU, vHalf, vCls, vDepth;
      varying vec3 vWorld;
      void main() {
        vec4 w = vec4(position.x, aT * uRelief - aCut * uCutK + uLift, position.z, 1.0);
        vec4 mv = modelViewMatrix * w;
        vWorld = (modelMatrix * w).xyz;
        vU = aU; vHalf = aHalf; vCls = aCls; vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uFogColor;
      uniform vec2 uFog;
      uniform float uNight, uWet, uSnow;
      uniform vec3 uCls[${CLASSES.length}], uSide, uEdge;
      uniform vec3 uSun, uSunCol, uSkyCol;
      uniform sampler2D uHgt;
      uniform vec2 uHgtN, uHgtO;
      uniform float uHgtCell, uHgtOn;
      ${DISPLAY_FOG_GLSL}
      varying float vU, vHalf, vCls, vDepth;
      varying vec3 vWorld;
      uniform sampler2D uFade;
      uniform vec2 uGridO, uGridN;
      uniform float uCell;
      float hillAt(vec2 xz) {
        vec2 uv = (xz - uHgtO) / (uHgtCell * uHgtN);
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -500.0;
        return texture(uHgt, uv).r;
      }
      ${SHADOWMAP_GLSL}
      ${REAL_GLSL}
      ${MEADOW_GLSL}
      ${UNDER_CARPET_GLSL}
      ${CLIPMAP_GLSL}
      ${FAR_GROUND_GLSL}
      float fieldShadow(vec3 p) {
        if (uHgtOn < 0.5 || uNight > 0.5) return 1.0;
        float horizontal = length(uSun.xz);
        if (horizontal < 0.06) return 1.0;
        vec2 dir = uSun.xz / horizontal;
        float rise = uSun.y / horizontal;
        float t = 10.0;
        for (int i = 0; i < 20; i++) {
          if (hillAt(p.xz + dir * t) > p.y + t * rise + 1.5) return 0.0;
          t += 14.0 + float(i) * 6.0;
        }
        return 1.0;
      }
      float sunShadow(vec3 p, vec3 n) {
        if (uNight > 0.5) { unlit(p, n); return 1.0; }
        vec2 m = mapShadow(p, n);
        return m.y > 0.999 ? m.x : mix(fieldShadow(p), m.x, m.y);
      }
      vec3 lighting(vec3 n, float visibility) {
        vec3 direct = uSunCol * (max(dot(n, uSun), 0.0) * ${SUN_LIGHT.direct.toFixed(1)} * visibility);
        vec3 ambient = uSkyCol * (mix(0.6, 1.0, n.y * 0.5 + 0.5) * ${SUN_LIGHT.skyFill.toFixed(1)});
        return direct + ambient;
      }
      void main() {
        vec2 planX = dFdx(vWorld.xz), planY = dFdy(vWorld.xz);
        if (uReal > 0.5 && texture(uFade, ((vWorld.xz - uGridO) / uCell + 0.5) / uGridN).r < 0.01) discard;   // past the border the ground ends, and its roads with it
        // The film: over open land only a main road runs, a dirt one; the motorways came last.
        vec3 then_ = thenAt(vWorld.xz);
        float wild = then_.x, worn = wild > 0.5 ? mainAt(vWorld.xz) : 1.0;
        if (then_.y > 0.5 && underCarpet(vWorld.xz)) discard;   // the real street is painted into the ground here (web/carpet.js)
        if (uTown.x > 0.5 && (uTown.z < (vCls < 0.5 ? 1979.0 : vCls < 1.5 ? 1950.0 : 0.0) || (wild > 0.5 && (vCls > ${CLASSES.indexOf('tertiary')}.5 || worn < 0.03)))) discard;
        vec3 c = uCls[int(vCls + 0.5)];
        float eyeD = length(vWorld - cameraPosition);
        // A carriageway's bands by distance from the centreline: asphalt out to aHalf, the kerb just past it, the
        // pavement's tone at the flanks; fwidth anti-aliases the edges. A pavement way is solid across.
        float a = abs(vU);
        float fw = max(fwidth(a), 1e-4);
        float pave = (vCls >= ${CLASSES.indexOf('pedestrian')}.5 && vCls <= ${CLASSES.indexOf('cycleway')}.5) ? 1.0 : 0.0;
        // A way in to a yard has neither pavements nor kerbs of its own.
        float drive = abs(vCls - ${CLASSES.indexOf('service')}.0) < 0.5 ? uReal : 0.0;
        if (drive > 0.5 && a > vHalf + 0.3) discard;
        float kerb = (1.0 - drive) * smoothstep(vHalf - fw, vHalf + fw, a) * (1.0 - smoothstep(vHalf + ${EDGE_W.toFixed(2)} - fw, vHalf + ${EDGE_W.toFixed(2)} + fw, a));
        float side = smoothstep(vHalf + ${EDGE_W.toFixed(2)} - fw, vHalf + ${EDGE_W.toFixed(2)} + fw, a);
        c = mix(c, uEdge, kerb * (1.0 - pave));
        c = mix(c, uSide, side * (1.0 - pave));
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float sunlit = sunShadow(vWorld, n);
        // The real look's materials, the carpet's own means: tar, granite, slabs.
        // From far off a street is its asphalt and the crowns over it; its pavements and a park's paths are not lines.
        vec4 seen = vec4(0.0);
        if (uReal > 0.5 && uClipOn > 0.5) seen = orthoAt(vWorld.xz, planX, planY);
        seen.a *= farGround(eyeD) * uClipLand;
        seen.a *= then_.y;
        if (uReal > 0.5 && pave > 0.5 && eyeD > 700.0 && seen.a < 0.5) discard;
        float town = 1.0 - 0.45 * smoothstep(500.0, 2200.0, eyeD);
        vec3 mat_ = mix(mix(vec3(0.098, 0.097, 0.096), vec3(0.36) * town, kerb), vec3(0.24, 0.232, 0.22) * town, side);
        mat_ = mix(mat_, vec3(0.24, 0.232, 0.22), pave) * (1.0 - 0.4 * uWet);
        mat_ = mix(vec3(0.200, 0.160, 0.112), mat_, then_.y);
        if (worn < 1.0) mat_ = mix(landAt(vWorld.xz, vWorld.y, planX, planY), mat_, worn);
        mat_ = mix(mat_, vec3(0.80, 0.83, 0.88), uSnow * mix(0.35, 0.85, max(side, pave)));
        mat_ = mix(mat_, groundPhoto(seen.rgb), seen.a);
        vec3 real = mat_ * realLight(n, sunlit, 1.0);
        c *= lighting(n, mix(0.58, 1.0, sunlit));
        if (uReal > 0.0) c = mix(c, aerial(real, vWorld - cameraPosition), uReal);
        gl_FragColor = vec4(c, 1.0);
        // #24: the display transform, then one Night dim and the display-space fog.
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * ${NIGHT_TINT}, uNight * (1.0 - uReal));
        gl_FragColor.rgb = mix(displayFog(gl_FragColor.rgb, vDepth, 1.0), gl_FragColor.rgb, uReal);
      }`,
    polygonOffset: true,             // the terrain writes its own depth at the same height: pull the street forward
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  // A corner to wear it: three.js makes another program for a geometry without positions.
  const ready = compiled(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), mat));

  // ---- street lamps: dark by day, and at night a warm head with a pool under it (relift() now does only these
  // two draws — the streets themselves ride uRelief like the buildings, so there is nothing to rebuild)
  const lamps = new THREE.Group();
  lamps.name = 'streetlamps';
  lamps.visible = false;
  const glowTex = radialTexture(THREE, [[0, 0.95], [0.35, 0.45], [1, 0]]);
  const glowGeo = new THREE.BufferGeometry();
  const lampPos = new Float32Array((lampPts.length / 2) * 3), lampUp = new Float32Array(lampPts.length / 2).fill(LAMP_H);
  const seatLamp = i => {
    const x = lampPts[i * 2], z = lampPts[i * 2 + 1];
    lampPos[i * 3] = x; lampPos[i * 3 + 1] = surfaceAt(x, z) + lampUp[i]; lampPos[i * 3 + 2] = z;
  };
  for (let i = 0; i < lampPts.length / 2; i++) seatLamp(i);
  glowGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
  const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({
    map: glowTex, color: 0xffd7a4, size: 11, sizeAttenuation: true, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.frustumCulled = false;
  lamps.add(glow);
  // The real look lights the streets whose lamps nobody has mapped as well (web/lamps.js), from its first night on.
  let litPts = null, more = null, counting = null, cells = null;
  // Every lamp the real look has, the mapped ones first: counted for `ms` milliseconds at a time, null until it is done.
  function everyLamp(ms = Infinity) {
    if (litPts) return litPts;
    counting ??= lampsBy(lampPts, ways, nearestPts);
    const from = performance.now();
    let step;
    do step = counting.next(); while (!step.done && performance.now() - from < ms);
    if (step.done) { litPts = step.value; counting = null; }
    return litPts;
  }
  const nextStreet = (x, z) => streetAt(ways, nearestPts, cells ??= indexWays(ways, nearestPts), CELL, x, z);
  // How high a lamp's light hangs (web/lamps.js), where web/posts.js stands it: of those along a street the tall ones are known.
  const headAt = (x, z, way) => { const w = lampAt(x, z, way); return w ? HEAD[w.kind] * w.size : HEAD[LAMP.mast]; };
  const SIDE = { cls: 'residential', w: 5, d: 3 }, MAIN = { cls: 'primary', w: 12, d: 7 };
  function lightStreets() {
    everyLamp();
    for (let i = 0; i < lampPts.length / 2; i++) { const x = lampPts[2 * i], z = lampPts[2 * i + 1]; lampUp[i] = headAt(x, z, nextStreet(x, z)); seatLamp(i); }
    glowGeo.attributes.position.needsUpdate = true;
    const from = lampPts.length / 2, n = litPts.length / 2 - from, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    more = new THREE.Points(geo, glow.material);
    more.frustumCulled = false;
    seatMore();
    lamps.add(more);
  }
  function seatMore() {
    const a = more.geometry.attributes.position, from = lampPts.length;
    for (let i = 0; i < a.count; i++) { const x = litPts[from + i * 2], z = litPts[from + i * 2 + 1]; a.array[i * 3] = x; a.array[i * 3 + 1] = surfaceAt(x, z) + headAt(x, z, litPts.tall[from / 2 + i] ? MAIN : SIDE); a.array[i * 3 + 2] = z; }
    a.needsUpdate = true;
  }

  const poolGeo = new THREE.PlaneGeometry(POOL_R * 2, POOL_R * 2).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xffc98a, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), lampPts.length / 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
  const seatPool = i => {
    v3.set(lampPts[i * 2], surfaceAt(lampPts[i * 2], lampPts[i * 2 + 1]) + POOL_Y, lampPts[i * 2 + 1]);
    m4.compose(v3, q, s1);
    pools.setMatrixAt(i, m4);
  };
  for (let i = 0; i < lampPts.length / 2; i++) seatPool(i);
  pools.instanceMatrix.needsUpdate = true;
  pools.frustumCulled = false;
  lamps.add(pools);
  group.add(lamps);
  scene.add(group);

  function relift() {
    for (let i = 0; i < lampPts.length / 2; i++) { seatLamp(i); seatPool(i); }
    glowGeo.attributes.position.needsUpdate = true;
    pools.instanceMatrix.needsUpdate = true;
    if (more) seatMore();
  }

  // The worker's tiles land: one geometry per tile with the major classes leading the index (roads-worker.js
  // guarantees it), so a tile beyond 1.5 km draws only its first range, set by update(camera) each due frame.
  const meshes = [];
  let drawnTris = 0;

  function addTile(t) {
    const geo = new THREE.BufferGeometry();
    // The chip's copy is the only one (web/shed.js): the city's streets are fifty megabytes.
    const only = (array, size, index) => shed(new THREE.BufferAttribute(array, size), gl, index);
    for (const [name, array, size] of [['position', t.pos, 3], ['aU', t.aU, 1], ['aHalf', t.aHalf, 1], ['aCls', t.aCls, 1], ['aT', t.aT, 1], ['aCut', t.aCut, 1]]) geo.setAttribute(name, only(array, size));
    geo.setIndex(only(t.idx, 1, true));
    // The culling sphere arrives computed (roads-worker.js): the main thread is array wrangling, not scans.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.sphere.x, t.sphere.y, t.sphere.z), t.sphere.r);
    geo.userData = { hiCount: t.hiCount, full: t.idx.length };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = true;
    group.add(mesh);
    meshes.push(mesh);
    drawnTris += t.tris;
  }

  // reach: metres past which a tile is not drawn at all, for a ride that has the photograph under it.
  function update(camera, reach = Infinity) {
    for (const m of meshes) {
      const b = m.geometry.boundingSphere, d2 = b ? (camera.position.x - b.center.x) ** 2 + (camera.position.z - b.center.z) ** 2 : 0;
      const far = d2 > NEAR_M * NEAR_M;
      m.visible = d2 < (reach + (b?.radius ?? 0)) ** 2;
      const u = m.geometry.userData;
      const count = far && u.hiCount ? u.hiCount : u.full;
      if (m.geometry.drawRange.count !== count) m.geometry.setDrawRange(0, count);
    }
  }

  const api = {
    group, update,
    ways, points: nearestPts,   // the real look's street is drawn from the same ways (web/carpet.js)
    get drawn() { return { tiles: meshes.length, triangles: drawnTris, lamps: lampPts.length / 2 }; },
    relift,   // the streets ride uRelief like the buildings; only the lamps' seats are one breath of CPU
    nearestStreet: (x, z) => nearestStreetDirection(x, z, ways, nearestPts),
    everyLamp, nextStreet, lampsKnown: lampPts.length,       // for web/posts.js; the known ones come first, two numbers each
    setNight(night) { lamps.visible = !!night && on; },
    // Under the real look the ground's own shader holds the lamps' light (web/real.js makeSkyMap), and a lamp is as big
    // as a lamp from the pavement, a spark from the air. dist: from the eye to what it looks at.
    // Returns every lamp that shines, x and z.
    lampsAt(real, dist) {
      if (real && lamps.visible && !more) lightStreets();
      if (more) more.visible = real;
      pools.visible = !real;
      glow.material.size = real ? Math.min(11, Math.max(1.5, dist * 0.011)) : 11;
      return real && litPts || lampPts;
    },
    setVisible(v) { group.visible = !!v && on; },
  };
  api.setNight(false);

  if (!baseGrid) return api;   // no terrain in this build: the streets stand flat at their lift, as before

  // The terrain is in: kick the worker with everything it needs, then build the tile meshes on the main thread.
  // The points transfer; the (t, cut) texture stays put for the ground's own shader, so it goes by clone. The
  // worker's round trip gets its own measure, reachable from perf.json as builders['roads-worker'].
  // The ribbons of some ways, laid on the ground on the other thread.
  async function lay(list, points) {
    const worker = new Worker(new URL('roads-worker.js', import.meta.url), { type: 'module' });
    try {
      return await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => resolve(data);
        worker.onerror = e => reject(e);
        worker.postMessage({ pts: points.buffer, ways: list, tex: baseGrid.tex, grid: { x0: baseGrid.x0, z0: baseGrid.z0, cell: baseGrid.cell, nx: baseGrid.nx, nz: baseGrid.nz } },
          [points.buffer]);
      });
    } finally { worker.terminate(); }
  }
  if (rest) api.rest = async () => {
    delete api.rest;                                       // once, whoever asks
    const { far, all } = await rest(), answer = await lay(far.ways, far.pts);
    for (const t of Object.values(answer.tiles)) { addTile(t); await new Promise(resolve => setTimeout(resolve, 0)); }
    ways = api.ways = all.ways; nearestPts = api.points = all.pts;
    if (more) { lamps.remove(more); more.geometry.dispose(); more = null; }
    litPts = counting = cells = null;                      // the lamps along the mapped ways, anew
  };

  performance.mark('roads-worker-start');
  const answer = await lay(meta.ways, pts);
  performance.measure('roads-worker', 'roads-worker-start');   // fetch + bake on the other thread, wall time

  await ready;
  let mainMs = 0;
  for (const t of Object.values(answer.tiles)) {
    // Per-tile attribution: the stream is still flying (buildings' GL uploads own most of this thread right now),
    // so a single wall-clock measure of the loop reads contention, not roads. The sum of the tiles' own segments
    // is the main-thread cost issue #27 budgets (≤ 50 ms).
    const a = performance.now();
    addTile(t);
    mainMs += performance.now() - a;
  }
  performance.measure('roads', { start: performance.now() - mainMs, end: performance.now() });   // the loop's own time
  console.log(`[roads] ${meshes.length} tiles, ${drawnTris} tris, main thread ${Math.round(mainMs)} ms`);
  return api;
}
