// The look the map wears, and the atmospheres that play over it (the weather). There is one look, the city as it is:
// the palettes there used to be a choice of (Zagreb Lab, Patina, Limewash, Blue hour, Classic) are off the page, and
// neither a choice a browser still remembers nor a ?theme= in an old link brings one back.
// Pure apart from the page's URL, history and localStorage, which are passed in, so it can be tested without a browser.

export const DEFAULT_LOOK = 'foto';
// What earlier versions remembered: the palette picked, and that the map was last seen by year instead of as it is.
export const OLD_KEYS = ['hfh-look', 'zagreb-real'];

// One choice out of a list of {id, name}, with change notifications: the atmospheres.
// set() ignores an unknown id and the current one; subscribers hear (id, previous id).
function choice(items, first) {
  let current = first;
  const subs = new Set();
  return {
    items,
    get current() { return current; },
    set(id) {
      if (id === current || !items.some(it => it.id === id)) return false;
      const was = current;
      current = id;
      for (const fn of [...subs]) fn(id, was);
      return true;
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

// Atmospheres: effects over whichever look is on, such as snow, Halloween or Lucia. Each is one module that
// exports an object and is added with atmospheres.add():
//   { id: 'snow', name: 'Snow', start(ctx) { ... }, stop() { ... } }
// start(ctx) builds and shows the effect; ctx is atmospheres.context, what app.js lends an effect (the scene, the
// shared uniforms, the camera, the renderer, the look on now). stop() takes it away and disposes what it made.
// 'none' is the plain map, shown as Clear: the atmospheres so far are the weather (web/weather.js, added by app.js once
// the scene exists). The switcher shows their row, headed Weather, once there is one besides 'none'.
function atmospheres() {
  const a = choice([{ id: 'none', name: 'Clear' }], 'none');
  a.context = null;
  a.add = effect => { a.items.push(effect); };
  a.subscribe((id, was) => {
    a.items.find(e => e.id === was)?.stop?.();
    a.items.find(e => e.id === id)?.start?.(a.context);
  });
  return a;
}

const localStore = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

// The look, with what an earlier choice left behind cleared away: the keys in the storage, ?theme= in the address (the
// other parameters kept). Storage may be missing or throw (private windows, blocked site data).
export function createLooks({ location = globalThis.location, history = globalThis.history, storage = localStore() } = {}) {
  try { for (const key of OLD_KEYS) storage?.removeItem(key); } catch {}
  const u = new URL(location.href);
  if (u.searchParams.has('theme')) {
    u.searchParams.delete('theme');
    history.replaceState(null, '', u);
  }
  return { current: DEFAULT_LOOK, atmospheres: atmospheres() };
}
