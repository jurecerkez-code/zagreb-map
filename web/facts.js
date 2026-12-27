// The history facts: data/facts.json, the 24 verified events of data/facts/zagreb_facts.json (forged by the facts
// worker, each with at least two sources), placed at the spot they are about.
//
// A gold disc marks the place, the same size on screen at any distance, following the relief as it changes. The
// timeline drives them: an event appears once the year on the slider reaches it, and goes again when it is scrubbed
// back, so the map tells the city's story in the order it happened.
// Over the city as it is (`quiet`) the mark is a small light one with a soft shadow, so that the houses are seen first.
export function makeFacts({ THREE, list, surfaceAt, camera, renderer, quiet = () => false }) {
  const group = new THREE.Group();
  group.name = 'facts';

  // A four-pointed gold star with a dark edge: a mark that says "a story happened here", and that can never be read as
  // a letter or a punctuation mark (an "i" in a disc was tried first and read as an exclamation mark).
  const drawn = (fill, edge, wide, soft) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const star = (outer, inner) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? inner : outer;
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const x = 48 + r * Math.cos(a);
        const y = 48 + r * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    star(soft ? 36 : 44, soft ? 14 : 17);
    if (soft) { ctx.shadowColor = edge; ctx.shadowBlur = 14; ctx.strokeStyle = edge; ctx.lineWidth = wide; ctx.stroke(); }
    ctx.fillStyle = fill;
    ctx.fill();
    if (!soft) {
      ctx.lineWidth = wide;
      ctx.strokeStyle = edge;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(48, 48, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fffaf0';
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const map = drawn('#e0b437', '#241f16', 8, false);
  let light = null;                                       // drawn when it is first wanted
  // All the marks are one draw: points, each PX wide on any screen.
  const PX = 22;
  const material = new THREE.PointsMaterial({ map, size: PX, sizeAttenuation: false, depthTest: false, transparent: true });
  const at = new THREE.BufferAttribute(new Float32Array(list.length * 3), 3);
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', at), material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  group.add(points);
  const marks = list.map(fact => ({ fact, position: new THREE.Vector3(), visible: false }));

  const projected = new THREE.Vector3();
  let year = Infinity;
  let on = true;
  const wanted = fact => on && fact.year <= year;

  // Of two marks that would lie on each other the later one waits until the map comes nearer.
  const seen = [];
  function step() {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    if (!group.visible || !w || !h) return;
    const calm = quiet();
    if (calm) light ??= drawn('#ffe9b0', 'rgba(16, 14, 24, .85)', 9, true);
    material.map = calm ? light : map;
    material.size = calm ? 17 : PX;                       // points of the screen: three.js itself knows how many pixels each has
    seen.length = 0;
    let n = 0;
    for (const mark of marks) {
      mark.visible = wanted(mark.fact);
      if (!mark.visible) continue;
      mark.position.set(mark.fact.x, surfaceAt(mark.fact.x, mark.fact.z) + 12, mark.fact.z);
      projected.copy(mark.position).project(camera);
      const x = projected.x * w / 2, y = projected.y * h / 2;
      mark.visible = projected.z <= 1 && !seen.some(p => Math.hypot(p[0] - x, p[1] - y) < PX * 1.3);
      if (mark.visible) { seen.push([x, y]); mark.position.toArray(at.array, 3 * n++); }
    }
    points.geometry.setDrawRange(0, n);
    at.needsUpdate = true;
  }

  // The fact whose disc is under the pointer, in screen pixels: a click gives a generous 16 px around it, the same
  // lesson as the statues' grab box (a small target falls through to whatever stands behind).
  function under(clientX, clientY) {
    const el = renderer.domElement;
    const w = el.clientWidth;
    const h = el.clientHeight;
    let best = null;
    let bestDistance = 16;
    for (const mark of marks) {
      if (!mark.visible) continue;
      projected.copy(mark.position).project(camera);
      if (projected.z > 1) continue;                       // behind the camera
      const x = ((projected.x + 1) / 2) * w;
      const y = ((1 - projected.y) / 2) * h;
      const distance = Math.hypot(x - clientX, y - clientY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = mark.fact;
      }
    }
    return best;
  }

  step();

  return {
    group,
    list,                     // the facts themselves, for the sightseeing walk (app.js renderTour)
    count: list.length,
    under,
    step,
    setYear(y) {
      if (y === year) return false;
      year = y;
      step();
      return true;
    },
    setOn(v) {
      on = !!v;
      group.visible = on;
      step();
    },
    get on() { return on; },
  };
}
