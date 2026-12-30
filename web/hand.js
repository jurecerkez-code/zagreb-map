// The visitor's hand on the map. The city goes where the hand goes, in the same frame, and stands when the hand lets go.
// three.js's own damping does neither: it spreads every movement of the mouse over the next twenty frames or so, so the city
// trails a third of a second behind a drag and slides on for seconds after it (reported 2026-12-30). So here
//   a drag       is followed one to one; a finger's throw goes on for a moment, a mouse stands still at once;
//   the wheel    zooms towards the pointer, a quarter of the distance a notch, and is there within a fifth of a second;
//   the arrows   ease, because a key repeats in steps.
// No three.js here: the caller hands in the controls and the place under the pointer (node --test drives the rest).
export const NOTCH = 1.27;            // one click of a wheel, 100 points of a trackpad: that much nearer or further
export const EASE_MS = 45;            // what is left of a zoom shrinks to a third in this time
export const KEY_MS = 55;             // the same for the arrows
export const THROW_MS = 95;           // and for a finger's throw
const STALE_MS = 60;                  // a finger that rested this long before it left does not throw

// The factor a wheel's turn asks the distance to change by. delta: points, as OrbitControls hands them on (a pinch on a
// trackpad comes ten times as large as the fingers' way).
export const wheelFactor = delta => NOTCH ** (Math.max(-600, Math.min(600, delta)) / 100);
// Of what is left to go, how much this beat takes.
export const share = (dt, ms) => 1 - Math.exp(-Math.max(0, dt) / ms);

export function makeHand({ controls, camera, under, moved = () => {}, now = () => performance.now() }) {
  let held = 0, touch = false, zoom = null, trail = [];
  const distance = () => camera.position.distanceTo(controls.target);
  const clamp = d => Math.min(controls.maxDistance, Math.max(controls.minDistance, d));

  function zoomTo(factor, at = null) {
    const d = distance(), goal = clamp((zoom?.goal ?? d) * factor);
    // The place under the pointer stays there. Towards the horizon that place runs off: no further than three times the view.
    let p = at ?? controls.target;
    const far = Math.hypot(p.x - controls.target.x, p.z - controls.target.z);
    if (far > d * 3) { const k = d * 3 / far, t = controls.target; p = { x: t.x + (p.x - t.x) * k, z: t.z + (p.z - t.z) * k }; }
    zoom = { goal, x: p.x, z: p.z };
    moved();
  }
  controls._handleMouseWheel = e => { if (e.deltaY) zoomTo(wheelFactor(e.deltaY), under(e.clientX, e.clientY)); };

  return {
    down(e) {
      held++; touch = e.pointerType !== 'mouse'; zoom = null; trail = [];
      controls.dampingFactor = 1;     // the controls apply what they are told at once
    },
    up(e) {
      held = Math.max(0, held - 1);
      if (held) { trail = []; return; }            // one of two fingers left: a pinch does not throw
      const last = trail.at(-1), first = trail[0], t = now();
      if (touch && e.type !== 'pointercancel' && trail.length > 2 && t - last.t < STALE_MS && last.t > first.t) {
        const k = THROW_MS / (last.t - first.t);
        controls._panOffset.set((last.x - first.x) * k, 0, (last.z - first.z) * k);
      }
      trail = [];
    },
    zoomTo,
    // Every beat, before controls.update(). dt in ms.
    step(dt) {
      if (held) {
        controls.dampingFactor = 1;
        const t = now();
        if (held === 1) { trail.push({ t, x: controls.target.x, z: controls.target.z }); while (trail.length > 2 && t - trail[0].t > 100) trail.shift(); } else trail = [];
      } else controls.dampingFactor = share(dt, touch ? THROW_MS : KEY_MS);
      if (!zoom) return;
      const d = distance(), left = Math.log(zoom.goal / d), done = Math.abs(left) < 0.002, k = Math.exp(done ? left : left * share(dt, EASE_MS)), t = controls.target, c = camera.position;
      // everything grows from the place under the pointer, so that place does not move on the screen
      c.set(zoom.x + (c.x - zoom.x) * k, t.y + (c.y - t.y) * k, zoom.z + (c.z - zoom.z) * k);
      t.x = zoom.x + (t.x - zoom.x) * k; t.z = zoom.z + (t.z - zoom.z) * k;
      if (done) zoom = null;
      moved();
    },
    stop() { zoom = null; controls._panOffset?.set(0, 0, 0); },
    get busy() { return !!zoom || held > 0; },
  };
}
