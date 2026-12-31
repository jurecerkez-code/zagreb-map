// Getting on: the button on the map and the sheet of trams it opens — those standing at a stop this very minute first,
// then the ones about to pull in, nearest the middle of the town (or of the view) first. Each row says where the tram
// is, where it goes and when its doors shut, and whether that is ZET's live feed or the timetable; a press gets on.
// The list is web/trams-layer.js boarding(); pure sorting here, tested by web/test/boarding.test.mjs.
const FEW = 700;                 // metres of its way a tram must still have before it is worth getting on

// rows: boarding()'s; at: { x, z } the town's middle or the view's; stop: only trams at or bound for this stop.
export function boardingList(rows, { at = { x: 0, z: 0 }, stop = '', limit = 8 } = {}) {
  const far = r => Math.hypot(r.x - at.x, r.z - at.z);
  const score = r => (r.standing ? 0 : 60 + r.arrives) + far(r) / 25 + (r.standing && r.leaves < 3 ? 400 : 0);
  return rows.filter(r => r.left > FEW && r.stop && (!stop || r.stop === stop)).sort((a, b) => score(a) - score(b)).slice(0, limit);
}
// The stops worth a button of their own: where most trams stand or are bound for near the middle, by name.
export function busyStops(rows, { at = { x: 0, z: 0 }, reach = 2600, limit = 6 } = {}) {
  const n = new Map();
  for (const r of rows) if (r.stop && r.left > FEW && Math.hypot(r.x - at.x, r.z - at.z) < reach) n.set(r.stop, (n.get(r.stop) || 0) + (r.standing ? 2 : 1));
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'hr')).slice(0, limit).map(([s]) => s);
}

export function makeBoarding({ T, esc, rows, at, board, source, wakes = () => null, loading = () => false, lifts = () => [], lift = () => {}, home = document.body }) {
  const cta = document.createElement('button');
  cta.type = 'button';
  cta.className = 'board-open';
  cta.setAttribute('aria-haspopup', 'dialog');
  cta.hidden = true;
  cta.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM5 12h14M12 5V2M9 2h6M8 18l-2 3M16 18l2 3"/><circle cx="8.6" cy="15" r=".9"/><circle cx="15.4" cy="15" r=".9"/></svg><span></span>';
  const dlg = document.createElement('dialog');
  dlg.className = 'about board';
  dlg.setAttribute('aria-labelledby', 'board-title');
  home.prepend(cta);
  document.body.append(dlg);
  let stop = '', timer = 0, stops = [];

  const time = s => (s < 60 ? `${Math.max(0, Math.round(s))} s` : `${Math.round(s / 60)} min`);
  function row(r) {
    const when = r.standing ? T('ui.board.leaves', { time: time(r.leaves) }) : T('ui.board.arrives', { time: time(r.arrives) });
    return `<li><button type="button" data-trip="${r.trip}"><i style="background:${esc(r.colour || '#1c3f94')}">${esc(r.line)}</i>
      <span><b>${esc(T('ui.board.to', { place: r.to }))}</b><small>${esc(r.stop)} · ${esc(when)}</small></span>
      <em class="${r.standing ? 'here' : ''}">${esc(T(r.standing ? 'ui.board.here' : 'ui.board.soon'))}</em></button></li>`;
  }
  // What goes uphill, under the trams: the cable car and the funicular (web/lifts.js).
  const uphill = r => `<li><button type="button" data-lift="${esc(r.id)}"><i style="background:${esc(r.colour)}">${esc(r.badge)}</i>
      <span><b>${esc(T('ui.board.to', { place: r.to }))}</b><small>${esc(r.name)} · ${esc(r.from)}</small></span><em>${esc(r.long)}</em></button></li>`;
  function draw() {
    const all = rows(), list = boardingList(all, { at: at(), stop }), src = source();
    if (!stops.length) stops = busyStops(all);
    const keep = document.activeElement?.dataset;
    const wake = list.length ? null : wakes();
    dlg.innerHTML = `<button type="button" class="about-close" aria-label="${esc(T('ui.close'))}">×</button>
      <article><h2 id="board-title">${esc(T('ui.board.title'))}</h2>
      <p class="board-src ${src.live ? 'live' : ''}">${esc(loading() ? '' : src.live ? T('ui.board.live', { time: src.time }) : T('ui.board.tt'))}</p>
      <div class="board-stops" role="group" aria-label="${esc(T('ui.board.stops'))}">${['', ...stops].map(s => `<button type="button" data-stop="${esc(s)}" aria-pressed="${s === stop}">${esc(s || T('ui.board.all'))}</button>`).join('')}</div>
      ${list.length ? `<ul>${list.map(row).join('')}</ul>` : `<p class="board-none">${esc(all.length ? T('ui.board.none') : wake ? T('ui.board.asleep', { time: wake }) : T(loading() ? 'ui.board.loading' : 'ui.board.none.now'))}</p>`}</article>`;
    const more = lifts();
    // The two ways up stand over the trams too: nobody looks for a cable car under twenty of them.
    if (more.length) dlg.querySelector('.board-src').insertAdjacentHTML('afterend', `<div class="board-stops board-up" role="group" aria-label="${esc(T('ui.lift.title'))}">${more.filter(r => r.up).map(r =>
      `<button type="button" data-lift="${esc(r.id)}"><i style="background:${esc(r.colour)}">${esc(r.badge)}</i>${esc(r.name)} · ${esc(r.to)}</button>`).join('')}</div>`);
    if (more.length) dlg.querySelector('article').insertAdjacentHTML('beforeend', `<h3>${esc(T('ui.lift.title'))}</h3><ul>${more.map(uphill).join('')}</ul>`);
    // the list is written anew every second: the key that had the keyboard keeps it
    if (keep?.trip) dlg.querySelector(`[data-trip="${keep.trip}"]`)?.focus();
    else if (keep?.lift) dlg.querySelector(`[data-lift="${keep.lift}"]`)?.focus();
    else if (keep?.stop !== undefined) [...dlg.querySelectorAll('[data-stop]')].find(b => b.dataset.stop === keep.stop)?.focus();
  }
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.about-close')) { dlg.close(); return; }
    const b = e.target.closest('button');
    if (b?.dataset.stop !== undefined) { stop = b.dataset.stop; draw(); }
    else if (b?.dataset.lift) { dlg.close(); lift(b.dataset.lift); }
    else if (b?.dataset.trip) { dlg.close(); board(Number(b.dataset.trip)); }
  });
  dlg.addEventListener('close', () => clearInterval(timer));
  function open() {
    stops = []; stop = '';
    draw();
    if (!dlg.open) dlg.showModal();
    clearInterval(timer);
    // a finger on its way down must not find another row under it
    timer = setInterval(() => { if (!dlg.matches(':active')) draw(); }, 1000);
  }
  cta.addEventListener('click', open);
  return { open, cta, dlg, show(v) { if (cta.hidden === v) cta.hidden = !v; }, text() { cta.querySelector('span').textContent = T('ui.board.cta'); } };
}
