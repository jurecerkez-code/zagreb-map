// Zagreb on a table (web/table.html): the middle of the city as one small file (pipeline/s33_table.py), to turn in the
// browser, and to stand on one's own table: through WebXR where the browser has it (Chrome on Android), through Quick Look
// on an iPhone, which gets the same model as USDZ.
import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { parseGlb } from './glb.js';
import { gunzip } from './gz.js';
import { steady } from './net.js';
import { pickLang } from './i18n.js';

export const SAY = {
  hr: { title: 'Zagreb na stolu', back: 'Karta', lead: 'Od Gornjeg grada do Glavnog kolodvora, u mjerilu 1 : 2400.', place: 'Postavi na svoj stol', scan: 'Skeniraj mobitelom i postavi Zagreb na svoj stol.',
    none: 'Ovaj preglednik nema AR. Na Androidu otvori stranicu u Chromeu, na iPhoneu u Safariju.', lost: 'Maketa se nije učitala.', again: 'Pokušaj ponovno',
    source: 'Podaci: Grad Zagreb (3D model, ortofoto 2022.), © OpenStreetMap. Pročelja su tipična.', look: 'Polako pomiči mobitel iznad stola ili poda.', tap: 'Dodirni mjesto na koje Zagreb treba stati.',
    turn: 'Povuci da ga okreneš, prstima ga povećaj, dodirni da ga premjestiš.', out: 'Završi', failed: 'Kamera se nije otvorila. Dopusti je u postavkama preglednika pa pokušaj ponovno.',
    label: 'Maketa središta Zagreba: Gornji grad, Kaptol, Trg bana Jelačića i Donji grad do Glavnog kolodvora', wait: 'Učitavanje makete' },
  en: { title: 'Zagreb on your table', back: 'Map', lead: 'From the Upper Town to the main station, at 1 : 2400.', place: 'Put it on your table', scan: 'Scan with your phone and put Zagreb on your table.',
    none: 'This browser has no AR. On Android open the page in Chrome, on an iPhone in Safari.', lost: 'The model did not load.', again: 'Try again',
    source: 'Data: City of Zagreb (3D model, orthophoto 2022), © OpenStreetMap. Fronts are typical.', look: 'Move the phone slowly over a table or the floor.', tap: 'Tap where Zagreb should stand.',
    turn: 'Drag to turn it, pinch to size it, tap to move it.', out: 'Finish', failed: 'The camera did not open. Allow it in the browser’s settings and try again.',
    label: 'A model of the middle of Zagreb: the Upper Town, Kaptol, Ban Jelačić Square and the Lower Town to the main station', wait: 'Loading the model' },
};
export const WIDE = 1700 / 2400;                       // metres across, on the table
// What to offer: Quick Look, the browser's own AR, a code to scan where there is no phone, or a word on why there is nothing.
export const offer = ({ quick, xr, touch }) => (quick || xr ? 'room' : touch ? 'none' : 'scan');
// Fingers on the glass: how the model turns and grows from one moment to the next. a, b: [[x, y], …] before and after.
export function handled(a, b, wide) {
  if (a.length !== b.length || !a.length) return { turn: 0, size: 1 };
  if (a.length === 1) return { turn: (b[0][0] - a[0][0]) / wide * Math.PI * 1.5, size: 1 };
  const span = p => Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), way = p => Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
  let turn = way(a) - way(b);
  turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
  return { turn, size: span(b) / Math.max(1, span(a)) };
}
export const sized = s => Math.min(4, Math.max(0.3, s));

export async function modelOf(buffer) {
  const { meshes, images } = parseGlb(buffer), group = new THREE.Group();
  const pictures = await Promise.all(images.map(async im => {
    const t = new THREE.Texture(await createImageBitmap(im));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  }));
  let n = 0;
  for (const [name, { scale, parts }] of meshes) {
    const { index, attributes: at } = parts[0], g = new THREE.BufferGeometry(), give = (to, a) => g.setAttribute(to, a.step > a.size ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a.array, a.step), a.size, 0, a.normalized) : new THREE.BufferAttribute(a.array, a.size, a.normalized));
    give('position', at.POSITION); give('normal', at.NORMAL); give('uv', at.TEXCOORD_0);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: pictures[n++] }));
    mesh.name = name; mesh.scale.setScalar(scale);
    group.add(mesh);
  }
  return group;
}

function start() {
  const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
  let saved = null;
  try { saved = localStorage.getItem('hfh-lang'); } catch { /* a private window */ }
  const lang = pickLang({ param: query.get('lang'), saved, languages: navigator.languages }), say = SAY[lang], canvas = $('table');
  document.documentElement.lang = lang; document.title = say.title;
  for (const e of document.querySelectorAll('[data-say]')) e.textContent = say[e.dataset.say];
  canvas.setAttribute('aria-label', say.label); $('wait').setAttribute('aria-label', say.wait);

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { $('wait').hidden = true; $('lost').hidden = false; $('lost').querySelector('button').hidden = true; return; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20), stand = new THREE.Group(), sun = new THREE.DirectionalLight(0xfff1dc, 3.5);
  sun.position.set(-0.8, 1.3, 0.55);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0xc4b59c, 2.3), sun, stand);
  // The shadow it throws on whatever it stands on.
  const blot = document.createElement('canvas'); blot.width = blot.height = 256;
  const pen = blot.getContext('2d'), glow = pen.createRadialGradient(128, 128, 78, 128, 128, 128);
  glow.addColorStop(0, 'rgba(38,30,20,.62)'); glow.addColorStop(0.35, 'rgba(38,30,20,.26)'); glow.addColorStop(1, 'rgba(38,30,20,0)');
  pen.fillStyle = glow; pen.fillRect(0, 0, 256, 256);
  const painted = new THREE.CanvasTexture(blot); painted.colorSpace = THREE.SRGBColorSpace;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 1.56, WIDE * 1.56), new THREE.MeshBasicMaterial({ map: painted, transparent: true, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.set(0.012, 0.0006, -0.012);
  stand.add(shade);

  const orbit = new OrbitControls(camera, canvas), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  Object.assign(orbit, { enableDamping: !calm, dampingFactor: 0.12, minDistance: 0.12, maxDistance: 3.8, maxPolarAngle: 1.5, autoRotate: !calm, autoRotateSpeed: 0.5, zoomToCursor: true });
  orbit.addEventListener('start', () => { orbit.autoRotate = false; });
  orbit.listenToKeyEvents(canvas);
  canvas.addEventListener('keydown', e => {
    const turn = { ArrowLeft: 0.12, ArrowRight: -0.12 }[e.key], nearer = { '+': 0.88, '=': 0.88, '-': 1.14 }[e.key];
    if (!turn && !nearer) return;
    orbit.autoRotate = false; e.preventDefault(); e.stopImmediatePropagation();
    if (turn) stand.rotation.y -= turn; else camera.position.sub(orbit.target).multiplyScalar(nearer).add(orbit.target);
  }, true);
  let phone = false;
  const placed = () => { phone = innerWidth < 700; const far = phone ? 3.05 : 1.55; orbit.target.set(phone ? 0 : -0.16, phone ? -0.10 : -0.03, 0); camera.position.set(-0.28, 0.62, 0.74).normalize().multiplyScalar(far).add(orbit.target); };
  const fit = () => { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (phone !== innerWidth < 700) placed(); };
  placed(); fit(); addEventListener('resize', fit);
  let frameInRoom = null;
  renderer.setAnimationLoop((t, frame) => {
    if (frame && frameInRoom) frameInRoom(frame);
    else { orbit.update(); document.body.classList.toggle('close', camera.position.length() < 0.95); }
    renderer.render(scene, camera);
  });

  async function load() {
    $('lost').hidden = true; $('wait').hidden = false;
    try {
      const bar = $('wait'), res = await steady('models/table.glb.gz', undefined, { got: (n, all) => {
        const part = Math.round(100 * n / (all || 8e6)); bar.setAttribute('aria-valuenow', Math.min(99, part)); bar.firstChild.style.transform = `scaleX(${Math.min(1, part / 100)})`; bar.lastChild.textContent = `${Math.min(99, part)} %`;
      } });
      if (!res.ok) throw new Error(`table.glb.gz: ${res.status}`);
      const model = await modelOf(await gunzip(await res.arrayBuffer()));
      stand.add(model); $('wait').hidden = true;
      document.documentElement.dataset.ready = '1';
      await offerRoom();
    } catch (e) { console.error(e); $('wait').hidden = true; $('lost').hidden = false; }
  }
  $('lost').querySelector('button').addEventListener('click', load);

  async function offerRoom() {
    const quick = document.createElement('a').relList?.supports?.('ar') ?? false, xr = !quick && await (navigator.xr?.isSessionSupported?.('immersive-ar').catch(() => false) ?? false);
    const what = offer({ quick, xr, touch: matchMedia('(pointer: coarse)').matches });
    for (const id of ['room', 'scan', 'none']) $(id).hidden = id !== what;
  }
  // Safari opens Quick Look for a link that holds one picture and nothing else.
  function look() {
    const a = document.createElement('a');
    a.rel = 'ar'; a.href = 'models/table.usdz'; a.hidden = true; a.append(new Image());
    document.body.append(a); a.click(); a.remove();
  }
  $('room').addEventListener('click', async () => {
    if (document.createElement('a').relList?.supports?.('ar')) { look(); return; }
    const over = $('over'), hint = $('hint');
    try {
      // the words lie in an overlay over the camera's picture: it has to be in the page before the session begins
      over.hidden = false; hint.textContent = say.look;
      const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay', 'light-estimation'], domOverlay: { root: over } });
      renderer.xr.setReferenceSpaceType('local');
      const back = { at: stand.position.clone(), turn: stand.rotation.y };
      stand.visible = false;
      await renderer.xr.setSession(session);
      const source = await session.requestHitTestSource({ space: await session.requestReferenceSpace('viewer') });
      const ring = new THREE.Mesh(new THREE.RingGeometry(WIDE / 2 - 0.006, WIDE / 2, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
      ring.visible = false; scene.add(ring);
      let stands = false, held = new Map(), moved = 0;
      frameInRoom = frame => {
        const hit = frame.getHitTestResults(source)[0], pose = hit?.getPose(renderer.xr.getReferenceSpace());
        if (pose) { ring.position.copy(pose.transform.position); if (!stands && !ring.visible) hint.textContent = say.tap; }
        ring.visible = !!pose && !stands;
      };
      const put = () => {
        if (!stands && !ring.visible) return;
        stand.position.copy(ring.position); stand.visible = true;
        if (!stands) { const eye = renderer.xr.getCamera().position; stand.rotation.y = Math.atan2(eye.x - ring.position.x, eye.z - ring.position.z); hint.textContent = say.turn; setTimeout(() => { hint.textContent = ''; }, 6000); }
        stands = true;
      };
      const down = e => { if (e.target === $('out')) return; held.set(e.pointerId, [e.clientX, e.clientY]); if (held.size === 1) moved = 0; };
      const move = e => {
        if (!held.has(e.pointerId)) return;
        const before = [...held.values()]; held.set(e.pointerId, [e.clientX, e.clientY]);
        const { turn, size } = handled(before, [...held.values()], innerWidth);
        moved += Math.abs(turn) + Math.abs(size - 1);
        if (stands) { stand.rotation.y += turn; stand.scale.setScalar(sized(stand.scale.x * size)); }
      };
      const up = e => { if (held.delete(e.pointerId) && !held.size && moved < 0.05) put(); };
      over.addEventListener('pointerdown', down); over.addEventListener('pointermove', move); over.addEventListener('pointerup', up); over.addEventListener('pointercancel', up);
      const end = () => session.end();
      $('out').addEventListener('click', end);
      session.addEventListener('end', () => {
        frameInRoom = null; source.cancel?.(); scene.remove(ring); over.hidden = true;
        for (const [k, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) over.removeEventListener(k, f);
        $('out').removeEventListener('click', end);
        stand.position.copy(back.at); stand.rotation.y = back.turn; stand.scale.setScalar(1); stand.visible = true;
        placed(); fit();
      });
    } catch (e) { console.error(e); over.hidden = true; stand.visible = true; $('none').textContent = say.failed; $('none').hidden = false; }
  });
  window.__table = { stand, camera, orbit, renderer };
  load();
}
if (typeof document !== 'undefined') start();
