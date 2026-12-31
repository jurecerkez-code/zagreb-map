// What a passenger reads and presses: the line and where it goes, the next stop and when, whether the tram's place is
// ZET's live feed or the timetable, the building in view with its year, and five buttons — seat, radio, sound,
// weather, out. app.js startRide shows it, update() fills it every ride step, endRide hides it.
//
// The words come from web/i18n through T; nothing here knows the map. A press calls the matching `on` handler.
const ICON = {
  seat: '<path d="M5 3v8h6.5M5 8h5M6.5 11v4M11.5 11v4"/><circle cx="7.6" cy="2.6" r="1.5"/>',
  radio: '<rect x="2" y="6" width="14" height="9" rx="2"/><path d="M5 6 13 2.4"/><circle cx="6.4" cy="10.5" r="2"/><path d="M11 9h2.6M11 12h2.6"/>',
  sound: '<path d="M3 7v4h2.6L9 14V4L5.6 7z"/><path class="waves" d="M11.4 6.6a3.4 3.4 0 0 1 0 4.8M13.4 4.6a6.2 6.2 0 0 1 0 8.8"/><path class="mute" d="m11.6 7 4 4m0-4-4 4"/>',
  weather: '<path d="M5.2 11.4a3 3 0 0 1 .3-6 4 4 0 0 1 7.6 1 2.6 2.6 0 0 1 0 5z"/><path d="m6.4 13.2-.7 1.6M9.4 13.2l-.7 1.6M12.4 13.2l-.7 1.6"/>',
  pace: '<path d="m3 4 6 5-6 5zM9.5 4l6 5-6 5z"/>',
  out: '<path d="M8 3H4v12h4M8 9h7.5M12.8 6l3 3-3 3"/>',
};
const icon = k => `<svg viewBox="0 0 18 18" aria-hidden="true">${ICON[k]}</svg>`;

export function makeRideHud({ T, on = {}, stations = [] }) {
  const el = document.createElement('section');
  el.className = 'ride-hud';
  el.innerHTML = `
    <div class="ride-view" hidden><b></b><span></span></div>
    <div class="ride-bar">
      <div class="ride-facts" role="status">
        <span class="ride-line" aria-hidden="true"></span>
        <span class="ride-head"><span class="ride-dest"></span><span class="ride-next"></span></span>
        <span class="ride-speed" aria-hidden="true"></span>
        <span class="ride-live"></span>
      </div>
      <div class="ride-tools">
        <button type="button" data-do="seat">${icon('seat')}<span></span></button>
        <button type="button" data-do="radio" aria-expanded="false">${icon('radio')}<span></span></button>
        <button type="button" data-do="sound" aria-pressed="true">${icon('sound')}<span></span></button>
        <button type="button" data-do="weather">${icon('weather')}<span></span></button>
        <button type="button" data-do="pace" hidden>${icon('pace')}<span></span></button>
      </div>
    </div>
    <div class="ride-radio" hidden role="group">
      <p class="radio-now" aria-live="polite"></p>
      <div class="radio-list">${stations.map(s => `<button type="button" data-station="${s.id}" aria-pressed="false">${s.name}</button>`).join('')}<button type="button" data-station="" class="radio-off"></button></div>
    </div>
    <p class="ride-tip" hidden></p>`;
  const $ = s => el.querySelector(s);
  const line = $('.ride-line'), dest = $('.ride-dest'), next = $('.ride-next'), speedEl = $('.ride-speed'), liveEl = $('.ride-live'),
    view = $('.ride-view'), radio = $('.ride-radio'), now = $('.radio-now'), tip = $('.ride-tip');
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };   // a live region speaks on change only
  const label = (k, text, title = text) => { const b = $(`[data-do="${k}"]`); put(b.querySelector('span'), text); b.title = title; b.setAttribute('aria-label', title.includes(text) ? title : `${title}: ${text}`); };

  function fmtMins(seconds) {
    const m = Math.max(0, Math.round(seconds / 60));
    return m <= 0 ? T('ui.ride.now') : `${T.num ? T.num(m) : m} min`;
  }
  function openRadio(open) { radio.hidden = !open; $('[data-do="radio"]').setAttribute('aria-expanded', String(open)); }
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.station !== undefined) { on.station?.(b.dataset.station || null); if (!b.dataset.station) openRadio(false); return; }
    if (b.dataset.do === 'radio') openRadio(radio.hidden);
    else on[b.dataset.do]?.();
  });

  let tipTimer = 0, words = null;
  const api = {
    el,
    text() {
      words = T.lang;
      label('radio', T('ui.ride.radio'));
      put($('.radio-off'), T('ui.radio.off'));
      radio.setAttribute('aria-label', T('ui.ride.radio'));
    },
    // { line: '11', colour: '#1c3f94', headsign, next: {name, sec}, standing, speedKmh, live: bool, staleSec, fetchedAt }
    update({ line: ln, colour, headsign, next: n, standing = false, speedKmh, live, staleSec, fetchedAt, note = null, noteTitle = '' }) {
      if (words !== T.lang) api.text();
      put(line, ln ?? '');
      line.style.background = colour || '#1c3f94';
      put(dest, headsign || '');
      put(next, !n?.name ? '' : standing ? T('ui.ride.at', { stop: n.name }) : T('ui.ride.next', { stop: n.name, time: fmtMins(n.sec ?? 0) }));
      put(speedEl, speedKmh == null ? '' : `${Math.max(0, Math.round(speedKmh))} km/h`);
      put(liveEl, note ?? (live ? T('ui.ride.live') : T('ui.ride.tt')));             // a lift has no feed: how high it is, or how old
      liveEl.classList.toggle('ride-live-on', !!live);
      liveEl.classList.toggle('ride-live-stale', !!live && Number.isFinite(staleSec) && staleSec > 600);
      // The feed's own time in the tooltip is the whole story when the feed is old (issue #26's freshness line).
      if (note !== null) liveEl.title = noteTitle;
      else liveEl.title = live && Number.isFinite(staleSec) && fetchedAt
        ? `${T('ui.ride.snapshot')} ${new Date(fetchedAt * 1000).toLocaleTimeString()} · ${Math.round(staleSec / 60)} min` : live ? '' : T('ui.ride.tt.note');
    },
    seat(place) { label('seat', T(`ui.ride.seat.${place}`), `${T('ui.ride.change')} · ${T(`ui.ride.seat.${place}`)} (V)`); },
    sound(onNow) { const b = $('[data-do="sound"]'); label('sound', T('ui.ride.sound')); b.setAttribute('aria-pressed', String(onNow)); },
    weather(kind) { label('weather', T(kind === 'rain' ? 'ui.weather.rain' : kind === 'snow' ? 'ui.weather.snow' : 'ui.weather.clear'), T('ui.weather')); },
    // Only what may run ahead of the clock has this key: n times as fast as it really goes; 0 hides it.
    pace(n) { $('[data-do="pace"]').hidden = !n; if (n) label('pace', `${n}×`, T('ui.lift.pace')); },
    // The building the eye rests on: what it is, and when it was built if a source says so.
    building(b) {
      view.hidden = !b;
      if (!b) return;
      put(view.querySelector('b'), b.year);
      put(view.querySelector('span'), b.name);
    },
    radio({ station, state }) {
      for (const b of el.querySelectorAll('[data-station]')) b.setAttribute('aria-pressed', String(!!station && b.dataset.station === station.id));
      $('[data-do="radio"]').classList.toggle('playing', state === 'playing');
      put(now, state === 'loading' ? T('ui.radio.loading', { name: station.name }) : state === 'playing' ? T('ui.radio.playing', { name: station.name })
        : state === 'failed' ? T('ui.radio.failed', { name: station.name }) : T('ui.radio.pick'));
    },
    // One line of help, gone by itself.
    tip(text, ms = 6000) { clearTimeout(tipTimer); put(tip, text); tip.hidden = !text; if (text) tipTimer = setTimeout(() => { tip.hidden = true; }, ms); },
    hide() { el.hidden = true; openRadio(false); tip.hidden = true; view.hidden = true; },
    show() { el.hidden = false; api.text(); },
    dispose() { el.remove(); },
  };
  return api;
}
