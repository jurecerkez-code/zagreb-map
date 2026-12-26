// The growth film in the real look: Zagreb falls into place, year by year, and the camera backs away as the city grows
// from the two hills to the plain. Here are its pace, its camera path and what it writes on the screen (the year, the
// period, the names of the known buildings as they land); app.js runs the clock, web/fall.js drops the buildings.
import { FILM_NAMES } from './film-names.js';
import { FALL_S, LANDS } from './fall.js';

const smooth = t => t * t * (3 - 2 * t);
// The clock: elapsed share of the film to year. A third of it for the six centuries on the hills, half for 1850 to 1945.
const PACE = [[0, 1200], [0.10, 1600], [0.18, 1700], [0.34, 1850], [0.78, 1945], [1, 2026]];
export function paceYear(t, end = 2026) {
  t = Math.min(1, Math.max(0, t));
  const i = Math.max(1, PACE.findIndex(p => t <= p[0])), [a, from] = PACE[i - 1], [b, to] = PACE[i];
  return Math.min(end, from + (t - a) / (b - a) * (to - from));
}
export function paceTime(year) {
  const i = Math.max(1, PACE.findIndex(p => year <= p[1])), k = i < 1 ? PACE.length - 1 : i, [a, from] = PACE[k - 1], [b, to] = PACE[k];
  return Math.min(1, Math.max(0, a + (year - from) / (to - from) * (b - a)));
}

// The camera, by the film's clock: what it looks at, how far from it, from which side and how high (degrees).
const PATH = [
  { t: 0, x: -70, z: -330, dist: 500, az: -24, el: 27 },
  { t: 0.18, x: -60, z: -330, dist: 620, az: -10, el: 27 },
  { t: 0.34, x: -20, z: -200, dist: 820, az: 2, el: 29 },
  { t: 0.56, x: -60, z: 90, dist: 1000, az: 12, el: 29 },
  { t: 0.78, x: 40, z: 140, dist: 1220, az: 20, el: 30 },
  { t: 1, x: 60, z: 60, dist: 1450, az: 28, el: 29 },
];
export function pathAt(t, out = {}) {
  t = Math.min(1, Math.max(0, t));
  const i = Math.max(1, PATH.findIndex(p => t <= p.t)), p = PATH[Math.max(0, i - 2)], a = PATH[i - 1], b = PATH[i], q = PATH[Math.min(PATH.length - 1, i + 1)], w = b.t - a.t, u = (t - a.t) / w;
  // through every stop, without a jolt at any (cubic Hermite, the slopes from the neighbours)
  const h = [2 * u ** 3 - 3 * u * u + 1, (u ** 3 - 2 * u * u + u) * w, 3 * u * u - 2 * u ** 3, (u ** 3 - u * u) * w];
  for (const k of ['x', 'z', 'dist', 'az', 'el']) {
    const s0 = i > 1 ? (b[k] - p[k]) / (b.t - p.t) : (b[k] - a[k]) / w, s1 = i < PATH.length - 1 ? (q[k] - a[k]) / (q.t - a.t) : 0;
    out[k] = h[0] * a[k] + h[1] * s0 + h[2] * b[k] + h[3] * s1;
  }
  return out;
}

// When a building that belongs to `year` touches the ground, on a clock that covers `rise` years while one falls.
export const landsAt = (year, rise) => year - 1 + rise * LANDS;

const el = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
const ICON = { play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', again: 'M8 2.2a5.8 5.8 0 1 1-5.5 4h1.7A4.2 4.2 0 1 0 8 3.8V6L4.6 3 8 0z' };

// T: the page's words; lang(): 'hr' or 'en'; building(gid): its row; at(gid, b): its top on the screen, null when it is
// not in view (both only after know()); era(year): { name, color }; from, to: the clock's ends. It calls back: toggle(), seek(year), close().
export function makeFilm({ T, lang, building, at, era, from, to, number, whenLine, toggle, seek, close }) {
  const root = el('section', 'film');
  root.hidden = true;
  root.setAttribute('aria-label', T('ui.grow'));
  root.innerHTML = `
    <div class="film-tags" aria-hidden="true"></div>
    <div class="film-floor">
      <p class="film-when" aria-hidden="true"><span class="film-year"></span><span class="film-era"><i></i><span></span></span></p>
      <p class="film-count"></p>
      <div class="film-bar">
        <button type="button" class="film-play"><svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg></button>
        <input type="range" class="film-at" min="${from}" max="${to}" step="1">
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
  bar.oninput = () => seek(+bar.value);
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  let names = [], tags = [], next = 0, was = -1, shownEra = '', state = '', shownCount = '';
  const drop = () => { tags.forEach(t => t.node.remove()); tags = []; };
  function tag(r, now) {
    const p = at(r.gid, r.b);
    if (!p || p[0] < 60 || p[0] > innerWidth - 60 || p[1] < 96 || p[1] > innerHeight * 0.72) return;
    if (tags.length >= (innerWidth < 600 ? 2 : 4) || tags.some(t => Math.abs(t.p[0] - p[0]) < 170 && Math.abs(t.p[1] - p[1]) < 60)) return;
    const node = el('div', 'film-tag', '<p><b></b><span></span></p>'), box = node.firstChild;
    box.firstChild.textContent = r.n[lang() === 'hr' ? 0 : 1]; box.lastChild.textContent = whenLine(r.b);
    tagBox.append(node);
    tags.push({ node, r, p, at: now });
  }
  return {
    root, get open() { return !root.hidden; }, get names() { return names; },
    // The buildings' rows may land after the film has begun: the names join it then.
    know() {
      if (names.length) return;
      names = Object.entries(FILM_NAMES).map(([gid, n]) => ({ gid: +gid, n, b: building(+gid) })).filter(r => r.b.year > 0).sort((a, b) => a.b.year - b.b.year);
      was = Infinity;
    },
    show(v) {
      if (root.hidden === !v) return;
      root.hidden = !v;
      document.body.classList.toggle('film-on', v);
      drop(); was = -1; shownEra = state = shownCount = '';
      if (v) play.focus({ preventScroll: true });
    },
    // Once a frame while it is open. mode: 'play', 'pause' or 'end'; rise: the years that pass while one building falls.
    step({ now, y, rise, mode, known, unknown }) {
      const whole = Math.floor(y);
      if (String(whole) !== year.textContent) { year.textContent = whole; if (document.activeElement !== bar || mode === 'play') bar.value = whole; bar.setAttribute('aria-valuetext', String(whole)); root.style.setProperty('--at', `${((whole - from) / (to - from) * 100).toFixed(2)}%`); }
      const e = era(whole);
      if (e.name !== shownEra) {
        shownEra = e.name; eraEl.lastChild.textContent = e.name; eraEl.firstChild.style.background = e.color; root.style.setProperty('--era', e.color);
        if (mode === 'play') says.textContent = `${whole}: ${e.name}`;
      }
      const words = mode === 'end' ? T('ui.film.rest', { n: number(unknown) }) : T('ui.film.known', { n: number(known) });
      if (words !== shownCount) { shownCount = words; count.textContent = words; if (mode === 'end') says.textContent = words; }
      if (mode !== state) {
        state = mode;
        root.dataset.state = mode;
        play.setAttribute('aria-label', T(mode === 'play' ? 'ui.pause' : mode === 'end' ? 'ui.film.again' : 'ui.play'));
        play.querySelector('path').setAttribute('d', ICON[mode === 'play' ? 'pause' : mode === 'end' ? 'again' : 'play']);
      }
      // the names: each as its building touches the ground, for as long as one reads it
      if (y < was - 0.5 || y > was + 40) { drop(); next = names.findIndex(r => landsAt(r.b.year, rise) > y); if (next < 0) next = names.length; }
      was = y;
      if (mode === 'play') while (next < names.length && landsAt(names[next].b.year, rise) <= y) tag(names[next++], now);
      tags = tags.filter(t => {
        const p = now - t.at < 3400 && at(t.r.gid, t.r.b);
        if (!p) { t.node.remove(); return false; }
        t.p = p; t.node.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
        t.node.classList.toggle('going', now - t.at > 2900);
        return true;
      });
    },
  };
}
