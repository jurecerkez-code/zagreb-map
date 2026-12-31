// The digital tour: the city's best-known places one after another (web/data/guide.json, scripts/build_guide.py), in the
// real look. The camera goes slowly round each while a card says what it is, when it was built and by whom, beside a
// photograph of the real one; then it flies to the next. ?tour=<id> opens it at a place. app.js gives it the camera.
const rad = d => d * Math.PI / 180, mix = (a, b, k) => a + (b - a) * k;

// How long one stays: the time its text takes to read, and never less than a look round.
export const stay = text => Math.min(26, Math.max(13, 5 + String(text).split(/\s+/).length * 0.36));
// The share of the way round after the share u of the stay: it starts and ends gently.
export function round(u, soft = 0.22) {
  u = Math.min(1, Math.max(0, u));
  const v = 1 / (1 - soft);
  if (u < soft) return v * u * u / (2 * soft);
  if (u > 1 - soft) return 1 - v * (1 - u) ** 2 / (2 * soft);
  return v * (u - soft / 2);
}
// Where the camera looks and from where, at a stop: { x, z, up, dist, az, el }, degrees clockwise from the south.
// A tall screen steps back, for the place is wider than it.
export function viewOf(s, u, aspect = 16 / 9) {
  const tall = Math.min(1.75, Math.max(1, 1.12 / aspect));
  return { x: s.x, z: s.z, up: s.up, dist: s.dist * tall, az: s.az + s.sweep * (round(u) - 0.5), el: s.el + 7 * (tall - 1) };
}
// The flight from one view to another, k from 0 to 1: up and over for a far one, the short way round.
export const flightTime = (a, b) => Math.min(9, 2.6 + 1.25 * Math.log(1 + Math.hypot(b.x - a.x, b.z - a.z) / 260));
export function between(a, b, k) {
  const e = k * k * k * (k * (6 * k - 15) + 10), way = Math.hypot(b.x - a.x, b.z - a.z), arch = 4 * e * (1 - e), high = Math.max(a.dist, b.dist);
  const over = Math.max(0, Math.log(Math.max(1, 0.55 * way / high)));
  let turn = (b.az - a.az) % 360;
  if (turn > 180) turn -= 360; else if (turn < -180) turn += 360;
  return {
    x: mix(a.x, b.x, e), z: mix(a.z, b.z, e), up: mix(a.up, b.up, e), az: a.az + turn * e,
    dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist), e) + over * arch),
    el: mix(a.el, b.el, e) + (Math.max(26, Math.max(a.el, b.el)) - Math.max(a.el, b.el)) * arch * Math.min(1, way / 700),
  };
}
// The camera's own place from a view: [target, eye], the target shifted so that the place stands beside the card and not
// under it. aside, below: the shares of the screen's width and height the card covers at its left and at its foot.
export function stand(v, ground, { aspect = 16 / 9, fov = 45, aside = 0, below = 0 } = {}) {
  const az = rad(v.az), el = rad(v.el), half_ = Math.tan(rad(fov) / 2) * v.dist, out = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const right = [Math.cos(az), 0, -Math.sin(az)], up = [-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az)];
  const at = [v.x, ground + v.up, v.z].map((c, i) => c - right[i] * half_ * aspect * aside - up[i] * half_ * below);
  return [at, at.map((c, i) => c + out[i] * v.dist)];
}

const el = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
const icon = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', again: 'M8 2.2a5.8 5.8 0 1 1-5.5 4h1.7A4.2 4.2 0 1 0 8 3.8V6L4.6 3 8 0z' };

// T: the page's words; lang(); view(): the camera's view now; put(view, share of the screen): takes the camera there;
// light('night' | 'golden'); act(name): gets on the funicular, the cable car or a tram; calm: less motion; closed().
export function makeGuide({ T, lang, esc, stops, view, put, light, act, closed, calm = () => false, site = location.origin + location.pathname }) {
  const root = el('section', 'guide');
  root.hidden = true;
  root.setAttribute('aria-label', T('ui.guide'));
  root.innerHTML = `
    <div class="guide-dark" aria-hidden="true"></div>
    <div class="guide-floor">
      <article class="guide-card">
        <figure><img alt=""><figcaption></figcaption></figure>
        <div class="guide-says"><p class="guide-when"></p><h2></h2><p class="guide-who"></p><p class="guide-text"></p><p class="guide-foot"></p><button type="button" class="guide-act"></button></div>
      </article>
      <div class="guide-bar">
        <button type="button" class="guide-prev">${icon('M10.5 3 5.5 8l5 5')}</button>
        <button type="button" class="guide-play">${icon(ICON.play)}</button>
        <button type="button" class="guide-next">${icon('M5.5 3l5 5-5 5')}</button>
        <ol class="guide-dots"></ol>
        <button type="button" class="guide-share">${icon('M8 10V2M5 4.6 8 1.8l3 2.8M3.2 8v5.4h9.6V8')}<span></span></button>
        <button type="button" class="guide-close">${icon('M3.5 3.5l9 9M12.5 3.5l-9 9')}</button>
      </div>
      <p class="visually-hidden" aria-live="polite"></p>
    </div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s), dots = $('.guide-dots'), card = $('.guide-card'), play = $('.guide-play'), says = $('[aria-live]'), dark = $('.guide-dark'), share = $('.guide-share');
  for (const [s, k] of [['.guide-prev', 'ui.guide.prev'], ['.guide-next', 'ui.guide.next'], ['.guide-close', 'ui.guide.close']]) $(s).setAttribute('aria-label', T(k));
  share.lastChild.textContent = T('ui.guide.share');
  dots.innerHTML = stops.map((s, i) => `<li><button type="button" data-i="${i}"><i></i></button></li>`).join('');
  const own = s => s[lang() === 'hr' ? 'hr' : 'en'];
  const doors = [...dots.querySelectorAll('button')];
  doors.forEach((b, i) => { b.setAttribute('aria-label', `${i + 1}. ${own(stops[i]).name}`); b.title = own(stops[i]).name; });

  // at: which stop; t: seconds into it (below 0: still on the way there); runs: the tour goes on by itself; held: a hand
  // has the camera, until the tour is asked to go on.
  let at = -1, t = 0, runs = false, held = false, from = null, flying = 0, night = false, cut = 0, over = false, state = '';
  const aspect = () => innerWidth / innerHeight, narrow = () => innerWidth < 760 || innerHeight > innerWidth;
  const room = () => (narrow() ? { below: Math.min(0.52, card.offsetHeight / innerHeight * 0.92) } : { aside: Math.min(0.42, (card.offsetWidth + 40) / innerWidth) });

  function write() {
    const s = stops[at], o = own(s), fig = $('figure'), img = $('img'), a = $('.guide-act');
    $('h2').textContent = o.name; $('.guide-when').textContent = o.when; $('.guide-text').textContent = o.text;
    $('.guide-who').textContent = o.who; $('.guide-who').hidden = !o.who;
    fig.hidden = !s.photo;
    if (s.photo) { img.src = s.photo.url; img.alt = T('ui.guide.photo', { place: o.name }); fig.lastElementChild.innerHTML = `<a href="${esc(s.photo.page)}" target="_blank" rel="noopener">${esc(s.photo.by)}, ${esc(s.photo.lic)}</a>`; }
    $('.guide-foot').innerHTML = `${esc(T('ui.guide.source'))} ${s.src.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace(/^www\./, ''))}</a>`).join(', ')}`;
    a.hidden = !s.act;
    if (s.act) { a.textContent = T(`ui.guide.act.${s.act}`); a.onclick = () => { close(); act(s.act); }; }
    doors.forEach((b, i) => { b.toggleAttribute('data-been', i < at); if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.firstChild.style.setProperty('--k', i < at ? 1 : 0); });
    says.textContent = `${at + 1} / ${stops.length}. ${o.name}, ${o.when} ${o.text}`;
    card.getAnimations?.().forEach(q => { q.cancel(); q.play(); });
    const next = stops[at + 1]?.photo;
    if (next) new Image().src = next.url;
  }
  const lit = s => { const want = s.light === 'night'; if (want !== night) { night = want; light(want ? 'night' : 'golden'); } };
  function go(i, { jump = false } = {}) {
    i = Math.max(0, Math.min(stops.length - 1, i));
    const s = stops[i], to = viewOf(s, 0, aspect());
    over = held = false;
    at = i;
    write();
    // Into the night and out of it one goes through the dark: a cut, not a flight.
    const cuts = !calm() && !jump && (s.light === 'night') !== night;
    cut = cuts ? 0.55 : 0; dark.classList.toggle('on', cuts);
    from = jump || cuts || calm() ? null : view();
    flying = from ? flightTime(from, to) : 0;
    t = -flying - cut;
    if (!cuts) lit(s);
  }
  function toggle() { if (over) return begin(0); if (held) { held = false; from = view(); flying = 2.2; t = -flying; runs = true; } else runs = !runs; }
  function begin(i = 0, how) { runs = !calm(); go(i, how); }
  play.onclick = toggle;
  $('.guide-prev').onclick = () => go(at - 1);
  $('.guide-next').onclick = () => (at + 1 < stops.length ? go(at + 1) : begin(0));
  dots.onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
  $('.guide-close').onclick = () => close();
  share.onclick = async () => {
    const s = stops[at], url = `${site}?tour=${s.id}`, title = `${own(s).name} · Zagreb`;
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { navigator.share({ title, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); } catch { return; }
    share.lastChild.textContent = says.textContent = T('ui.guide.copied');
    setTimeout(() => { share.lastChild.textContent = T('ui.guide.share'); }, 2200);
  };
  const keys = e => {
    if (root.hidden || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest('dialog, input, a'))) return;
    const on = e.target instanceof Element && e.target.closest('button');
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') $('.guide-next').onclick();
    else if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === ' ' && !on) toggle();
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  addEventListener('keydown', keys, true);
  function close() {
    if (root.hidden) return;
    root.hidden = true; runs = false; night = false;
    dark.classList.remove('on');
    document.body.classList.remove('guide-on');
    closed();
  }
  return {
    root, stops, get open() { return !root.hidden; }, get at() { return stops[at]?.id; }, get runs() { return runs; }, get leads() { return !root.hidden && !held; }, get seconds() { return t; }, go, toggle, close,
    show(id) {
      root.hidden = false;
      document.body.classList.add('guide-on');
      const i = stops.findIndex(s => s.id === id);
      const asked = document.activeElement?.closest?.('button');     // by the button on the map, not by a link
      begin(Math.max(0, i), { jump: i >= 0 });
      if (asked) play.focus({ preventScroll: true });
    },
    // A probe's (window.__dbg): at that stop, the share u of the way round, and standing.
    jump(id, u = 0.5) { go(stops.findIndex(s => s.id === id), { jump: true }); lit(stops[at]); runs = false; t = u * stay(own(stops[at]).text); from = null; },
    // A hand on the map: it keeps the camera, and the tour waits.
    hold() { if (root.hidden) return; held = true; runs = false; },
    // Once a frame while it is open; true while there is something to draw.
    step(dt) {
      if (root.hidden || at < 0) return false;
      const s = stops[at], long = stay(own(s).text), moves = !held && (runs || t < 0);
      if (moves) t += Math.min(dt, 0.1);
      if (cut && t >= -flying) { cut = 0; lit(s); dark.classList.remove('on'); }
      if (!held && !cut) {
        const still = calm() ? 0.5 : Math.max(0, t) / long;
        const v = t < 0 && from ? between(from, viewOf(s, 0, aspect()), 1 + t / flying) : viewOf(s, still, aspect());
        put(v, room());
      }
      doors[at].firstChild.style.setProperty('--k', Math.max(0, Math.min(1, t / long)).toFixed(3));
      if (runs && t >= long) { if (at + 1 < stops.length) go(at + 1); else { runs = false; over = true; } }
      const now = over ? 'again' : runs ? 'pause' : 'play';
      if (now !== state) { state = now; play.querySelector('path').setAttribute('d', ICON[now]); play.setAttribute('aria-label', T(now === 'pause' ? 'ui.pause' : now === 'again' ? 'ui.film.again' : 'ui.play')); }
      return moves;
    },
  };
}
