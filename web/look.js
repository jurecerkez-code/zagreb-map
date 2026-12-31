// The two looks of the map, and the atmospheres that play over them (the weather). Foto is the city as it is; Classic
// (themes.js paper) is the city by year or by floors. Which one is on follows from what the map shows (app.js setReal),
// so Foto is never seen in the colours of the years. The map opens in Foto on every visit: neither a choice a browser
// still remembers nor a ?theme= in an old link changes that.
// Pure apart from the page's URL, history and localStorage, which are passed in, so it can be tested without a browser.

export const DEFAULT_LOOK = 'foto';
export const YEARS_LOOK = 'paper';
// What earlier versions remembered: the palette picked, and that the map was last seen by year instead of as it is.
export const OLD_KEYS = ['hfh-look', 'zagreb-real'];

// What the map opens on: as it is, unless the address asks for something only the coloured map shows. ?real=1 and ?real=0
// say it outright. A browser told so opens by year (playwright.config.mjs); the page never writes that.
const COLOURED = ['layer', 'photos', 'scene', 'hgtshow'];
export function opensReal(search, storage = localStore()) {
  const q = new URLSearchParams(search);
  if (q.has('real')) return q.get('real') !== '0';
  if (COLOURED.some(k => q.has(k))) return false;
  try { return storage?.getItem('zagreb-view') !== 'years'; } catch { return true; }
}

// One choice out of a list of {id, name}, with change notifications: the looks and the atmospheres.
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

// The looks, starting on what the map opens on, with what an earlier choice left behind cleared away: the keys in the storage, ?theme= in the address (the
// other parameters kept). Storage may be missing or throw (private windows, blocked site data).
export function createLooks({ location = globalThis.location, history = globalThis.history, storage = localStore() } = {}) {
  try { for (const key of OLD_KEYS) storage?.removeItem(key); } catch {}
  const u = new URL(location.href);
  if (u.searchParams.has('theme')) {
    u.searchParams.delete('theme');
    history.replaceState(null, '', u);
  }
  const looks = choice([{ id: DEFAULT_LOOK, name: 'Foto' }, { id: YEARS_LOOK, name: 'Classic' }], opensReal(location.search, storage) ? DEFAULT_LOOK : YEARS_LOOK);
  looks.atmospheres = atmospheres();
  return looks;
}
