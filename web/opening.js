// The first look: once the ground and the roofs have their colours, the camera glides by itself from the view over the
// city down to the cathedral and the square, and stays there. Once a page, never over an address that asks for
// something, never for a visitor who asked for less motion, and the first press, key or wheel takes the camera back
// where it is. Pure: no three.js, no document; web/app.js moves the camera (node --test: web/test/opening.test.mjs).
export const OPENING = { azimuth: -50, elevation: 15.5, span: 440, x: 100, z: -145 };
export const OPENING_RULE = { seconds: 11, after: 1200, before: 40000, slow: 48, stumbles: 6 };

// Still at both ends, and still turning evenly in between.
export const glide = k => { const t = Math.max(0, Math.min(1, k)); return t * t * t * (t * (t * 6 - 15) + 10); };

// The view at share k of the way from a to b: distances shrink by equal shares, so the ground nears at an even pace,
// and the camera comes down before it comes close.
export function viewBetween(a, b, k) {
  const e = glide(k), mix = (p, q, t = e) => p + (q - p) * t;
  return { azimuth: mix(a.azimuth, b.azimuth), elevation: mix(a.elevation, b.elevation), span: a.span * (b.span / a.span) ** e,
    x: mix(a.x, b.x), z: mix(a.z, b.z), y: mix(a.y ?? 0, b.y ?? 0) };
}

// asked: whether the visit may have it at all. step(now, { ready, cost }) answers the share of the way (0 to 1) while
// the camera glides and null while it does not; cost is what a frame takes, in ms.
export function makeOpening({ asked, seconds = OPENING_RULE.seconds, after = OPENING_RULE.after, before = OPENING_RULE.before,
  slow = OPENING_RULE.slow, stumbles = OPENING_RULE.stumbles }) {
  let state = asked ? 'waits' : 'over', opened = -1, from = 0, was = 0, bad = 0;
  return {
    get state() { return state; },
    stop() { state = 'over'; },
    step(now, { ready, cost }) {
      if (state === 'over') return null;
      if (state === 'waits') {
        if (opened < 0) opened = now;
        if (now - opened > before) state = 'over';        // whoever has looked at the city this long has a view of their own
        if (!ready || now - opened < after || state === 'over' || cost > slow) return null;
        state = 'glides'; from = was = now;
      }
      // A frame that stumbles does not skip a part of the way; a machine that keeps stumbling is left where it is.
      const dt = now - was; was = now;
      if (dt > 100) { from += dt - 100; if (++bad >= stumbles) { state = 'over'; return null; } }
      const k = (now - from) / (seconds * 1000);
      if (k >= 1) state = 'over';
      return Math.min(1, k);
    },
  };
}
