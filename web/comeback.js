// A phone short of memory takes the graphics away from a page (webglcontextlost). The map then opens itself again, over the
// same place, instead of asking the visitor to reload it; but not in circles: a second loss within a minute is told.
export const KEY = 'zagreb-back', AGAIN_MS = 60000, FRESH_MS = 20000;

// → true when the page is on its way out. view: { at: [x, y, z], to: [x, y, z] }, the camera and what it looks at.
// again: the graphics are back, so there is no circle to fear (a browser that takes them again and again stops giving them back).
export function comeBack(view, { again = false, store = globalThis.sessionStorage, now = Date.now(), reload = () => location.reload() } = {}) {
  try {
    const was = JSON.parse(store.getItem(KEY));
    if (!again && was && now - was.when < AGAIN_MS) return false;
    store.setItem(KEY, JSON.stringify({ when: now, ...view }));
  } catch { return false; }                    // no storage: it could not tell a second time from the first
  reload();
  return true;
}

// The view the page was over when it lost its picture, once: null on any other visit.
export function cameBackTo({ store = globalThis.sessionStorage, now = Date.now() } = {}) {
  try {
    const was = JSON.parse(store.getItem(KEY));
    if (!was || was.taken || now - was.when > FRESH_MS) return null;
    store.setItem(KEY, JSON.stringify({ ...was, taken: true }));
    return [...was.at, ...was.to].every(Number.isFinite) && was.at.length === 3 && was.to.length === 3 ? { at: was.at, to: was.to } : null;
  } catch { return null; }
}
