// The growth film in the real look: what one sees of it besides the city. Its camera, which backs away as the town grows
// from the two hills to the plain and over the river, and its screen: the year, the period, how many houses stand, a line
// to drag, the names of the known buildings as they land. web/reel.js is its clock; app.js runs it.
import { FILM_NAMES } from './film-names.js';
import { paceTime } from './fall.js';

// The camera, by the film's clock: what it looks at, how far from it, from which side and how high (degrees).
const PATH = [
  { t: 0, x: -150, z: -330, dist: 780, az: 26, el: 13.5 },
  { t: 0.15, x: -110, z: -310, dist: 930, az: 15, el: 19 },
  { t: 0.25, x: -60, z: -190, dist: 1280, az: 6, el: 24 },
  { t: 0.44, x: 20, z: 200, dist: 2700, az: -4, el: 30 },
  { t: 0.57, x: 80, z: 520, dist: 4400, az: -10, el: 32 },
  { t: 0.84, x: 250, z: 1300, dist: 7600, az: -16, el: 35 },
  { t: 1, x: 300, z: 1500, dist: 8700, az: -20, el: 36 },
].map(p => ({ ...p, far: Math.log(p.dist) }));
// aspect: the screen's width to its height. A tall one steps back and looks down more steeply.
export function pathAt(t, aspect = 16 / 9, out = {}) {
  t = Math.min(1, Math.max(0, t));
  const i = Math.max(1, PATH.findIndex(p => t <= p.t)), p = PATH[Math.max(0, i - 2)], a = PATH[i - 1], b = PATH[i], q = PATH[Math.min(PATH.length - 1, i + 1)], w = b.t - a.t, u = (t - a.t) / w;
  // through every stop, without a jolt at any (cubic Hermite, the slopes from the neighbours)
  const h = [2 * u ** 3 - 3 * u * u + 1, (u ** 3 - 2 * u * u + u) * w, 3 * u * u - 2 * u ** 3, (u ** 3 - u * u) * w];
  for (const k of ['x', 'z', 'far', 'az', 'el']) {
    const s0 = i > 1 ? (b[k] - p[k]) / (b.t - p.t) : (b[k] - a[k]) / w, s1 = i < PATH.length - 1 ? (q[k] - a[k]) / (q.t - a.t) : 0;
    out[k] = h[0] * a[k] + h[1] * s0 + h[2] * b[k] + h[3] * s1;
  }
  const tall = Math.min(1.6, Math.max(1, 0.95 / aspect));
  out.dist = Math.exp(out.far) * tall;
  out.el += 14 * (tall - 1) * Math.min(1, t / 0.25);      // it opens under the sky on every screen
  return out;
}

// Who asks for less motion gets three still pictures of it in turn: the two hills, the Lower Town, the plain.
export const stillAt = t => (t < 0.28 ? 0.17 : t < 0.55 ? 0.46 : 0.86);

const el = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
const ICON = { play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', again: 'M8 2.2a5.8 5.8 0 1 1-5.5 4h1.7A4.2 4.2 0 1 0 8 3.8V6L4.6 3 8 0z' };

const MARKS = [1200, 1600, 1850, 1914, 1945, 1991, 2026];   // the years under the line
const READ_MS = 3400;                                        // a name stands this long
// What happened meanwhile, by the ids of data/facts.json: each stands under the year for EVENT of the film, one at a time.
const EVENTS = ['gradec-1242', 'sveuciliste-1669', 'potres-1880', 'elektricni-tramvaj-1910', 'dolac-1930', 'poplava-1964', 'potres-2020'], EVENT = 0.055;
const titled = (e, s) => `${e.year}: ${s.replace(/(\s+of)?\s+\d{4}\.?$/, '')}`;      // its own year, for the big one runs on
const plural = {};
const few = (n, lang) => (plural[lang] ??= new Intl.PluralRules(lang)).select(n) === 'few';

// T: the page's words; lang(): 'hr' or 'en'; building(gid): its row; lands(gid, b): the film's share at which it touches
// the ground; at(gid, b): its top on the screen, null when it is behind the camera (the last three only after know());
// era(year): { name, color }; events(): the facts of the map; from, to: the clock's ends. It calls back: toggle(),
// seek(year), close().
export function makeFilm({ T, lang, building, lands, at, era, events = () => [], from, to, number, whenLine, toggle, seek, close }) {
  const root = el('section', 'film'), share = y => Math.round(1000 * paceTime(y));
  root.hidden = true;
  root.setAttribute('aria-label', T('ui.grow'));
  root.innerHTML = `
    <div class="film-tags" aria-hidden="true"></div>
    <div class="film-floor">
      <p class="film-when" aria-hidden="true"><span class="film-year"></span><span class="film-era"></span></p>
      <p class="film-count"><b></b><span></span></p>
      <div class="film-bar">
        <button type="button" class="film-play"><svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg></button>
        <div class="film-line"><input type="range" class="film-at" min="0" max="1000" step="1">
          <div class="film-marks" aria-hidden="true">${MARKS.map(y => `<i style="--k:${share(y) / 1000}">${y}</i>`).join('')}</div></div>
        <button type="button" class="film-close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg></button>
      </div>
      <p class="visually-hidden film-says" aria-live="polite"></p>
    </div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s), year = $('.film-year'), eraEl = $('.film-era'), bar = $('.film-at'), play = $('.film-play'), count = $('.film-count'), says = $('.film-says'), tagBox = $('.film-tags');
  bar.setAttribute('aria-label', T('ui.film.at'));
  $('.film-close').setAttribute('aria-label', T('ui.film.close'));
  play.onclick = toggle;
  $('.film-close').onclick = close;
  // The line is the film's own time, long where much was built. The keyboard goes by years.
  let whole = to;
  const yearAt = k => { let a = from, b = to; while (a < b) { const m = (a + b + 1) >> 1; if (share(m) <= k) a = m; else b = m - 1; } return a; };
  bar.oninput = () => seek(yearAt(+bar.value));
  bar.onkeydown = e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: from - whole, End: to - whole }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    seek(Math.min(to, Math.max(from, whole + by)));
  };
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  let names = [], tags = [], told = [], next = 0, was = -1, shownEra = '', state = '', shownCount = '', known_ = false;
  const drop = () => { tags.forEach(t => t.node.remove()); tags = []; };
  const clash = (a, b, gap) => Math.abs(a.p[0] - b.p[0]) < (a.w + b.w) / 2 + gap && Math.abs(a.p[1] - b.p[1]) < 54;
  function tag(r, now) {
    const p = at(r.gid, r.b);
    if (!p || p[0] < 70 || p[0] > innerWidth - 70 || p[1] < 84 || p[1] > innerHeight * 0.74) return;
    if (tags.length >= (innerWidth < 600 ? 2 : 5)) return;
    const node = el('div', 'film-tag', '<p><b></b><span></span></p>'), box = node.firstChild;
    box.firstChild.textContent = r.n[lang() === 'hr' ? 0 : 1]; box.lastChild.textContent = whenLine(r.b);
    tagBox.append(node);
    const own = { node, r, p, at: now, w: box.offsetWidth };
    if (tags.some(t => clash(own, t, 14))) node.remove(); else tags.push(own);
  }
  return {
    root, get open() { return !root.hidden; }, get names() { return names; },
    // The buildings' rows may land after the film has begun: the names join it then.
    know() {
      if (known_) return;
      known_ = true;
      names = Object.entries(FILM_NAMES).map(([gid, n]) => ({ gid: +gid, n, b: building(+gid) })).filter(r => r.b.year > 0);
      for (const r of names) r.t = lands(r.gid, r.b);
      names.sort((a, b) => a.t - b.t);
      told = events().filter(e => EVENTS.includes(e.id)).map(e => ({ t: paceTime(e.year), hr: titled(e, e.title_hr), en: titled(e, e.title_en) }));
      was = Infinity;
    },
    show(v) {
      if (root.hidden === !v) return;
      root.hidden = !v;
      document.body.classList.toggle('film-on', v);
      drop(); was = -1; shownEra = state = shownCount = '';
      if (v) play.focus({ preventScroll: true });
    },
    // Once a frame while it is open. t: the film's share; y: its year; mode: web/reel.js's; known: how many of the
    // buildings with a year stand, stands: how many of all.
    step({ now, t, y, mode, known, stands }) {
      const runs = mode === 'play' || mode === 'back' || mode === 'wait';
      whole = Math.floor(y + 1e-6);
      if (String(whole) !== year.textContent) { year.textContent = whole; bar.setAttribute('aria-valuetext', String(whole)); }
      if (bar.value !== String(Math.round(1000 * t))) { bar.value = Math.round(1000 * t); root.style.setProperty('--at', `${(100 * t).toFixed(2)}%`); }
      const l = lang(), event = (mode === 'play' || mode === 'pause') && told.find(e => t >= e.t && t < e.t + EVENT), line = event ? event[l === 'hr' ? 'hr' : 'en'] : era(whole).name;
      if (line !== shownEra) {
        shownEra = line; eraEl.textContent = line; eraEl.classList.toggle('event', !!event);
        eraEl.getAnimations?.().forEach(a => { a.cancel(); a.play(); });
        if (mode === 'play' && line) says.textContent = event ? line : `${whole}: ${line}`;
      }
      const n = number(stands ?? known), of = mode === 'end' && stands ? T('ui.film.rest', { n: number(known) }) : stands ? T('ui.film.of', { n: number(known) }) : stands === 0 ? '' : T('ui.film.dated');
      if (n + of !== shownCount) {
        shownCount = n + of;
        count.firstChild.textContent = `${n} ${T(few(stands ?? known, l) ? 'ui.film.houses.few' : 'ui.film.houses')}`; count.lastChild.textContent = of;
        if (mode === 'end') says.textContent = count.textContent;
      }
      if (mode !== state) {
        state = mode;
        root.dataset.state = runs ? 'play' : mode;
        play.setAttribute('aria-label', T(runs ? 'ui.pause' : mode === 'end' ? 'ui.film.again' : 'ui.play'));
        play.querySelector('path').setAttribute('d', ICON[runs ? 'pause' : mode === 'end' ? 'again' : 'play']);
      }
      // the names: each as its building touches the ground, for as long as one reads it
      if (t < was || t > was + 0.02) { drop(); next = names.findIndex(r => r.t > t); if (next < 0) next = names.length; }
      was = t;
      if (mode === 'play') while (next < names.length && names[next].t <= t) tag(names[next++], now);
      tags = tags.filter(q => {
        const p = now - q.at < READ_MS && at(q.r.gid, q.r.b);
        if (!p) { q.node.remove(); return false; }
        q.p = p; q.node.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
        return true;
      });
      // the camera backs away and the names close in on each other: the older one goes first
      tags.forEach((a, i) => { if (tags.some((b, j) => j > i && clash(a, b, 4))) a.at = Math.min(a.at, now - READ_MS + 500); a.node.classList.toggle('going', now - a.at > READ_MS - 500); });
    },
  };
}
