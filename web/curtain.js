// What stands in front of the page while the city is fetched and put together (web/boot.js puts it there): a bar and how much
// has come, over a picture of the first view. It used to go at the first touch, and whoever touched it watched streets, trees
// and colours arrive one after the other (reported 2026-12-30). Now it goes when the map behind it is whole, when the
// city cannot be had, and in any case LONGEST_MS after the houses stand.
export const LONGEST_MS = 120000;

export const EXPECTED = 24e6;         // what the first view weighs, until every file has told its length
// How far the opening is, 0 to 99. Three quarters are the files on their way, the rest is the work on them: houses, then
// layers. It never goes back: a file whose length turns up late makes the share smaller, not the bar.
export function shareOf({ files, houses = 0, layers = 0 }) {
  let got = 0, all = 0, told = true;
  for (const [n, size] of files) { got += n; all += Math.max(n, size); told &&= size > 0; }
  if (!told) all = Math.max(all, EXPECTED);
  return { got, all: told ? all : 0, pct: Math.min(99, Math.floor(75 * got / Math.max(1, all) + 10 * Math.min(1, houses) + 15 * Math.min(1, layers))) };
}
const MB = (n, lang) => (n / 1e6).toLocaleString(lang === 'hr' ? 'hr-HR' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const farLine = ({ got, all, pct }, lang) => `${got ? `${MB(got, lang)}${all ? ` / ${MB(all, lang)}` : ''} MB · ` : ''}${pct} %`;

export function makeCurtain({ box = globalThis.document?.getElementById('curtain'), longest = LONGEST_MS, later = setTimeout } = {}) {
  let up = !!box, best = 0, went;
  const gone = new Promise(resolve => { went = resolve; });
  if (!up) went();
  function lift() {
    if (!up) return;
    up = false;
    went();
    box.classList.add('lifted');
    later(() => box.remove(), 900);
  }
  return {
    lift,
    opened() { if (up) later(lift, longest); },
    // far: what shareOf said; what: the line beside it, when it changes.
    show(far, lang, what = null) {
      if (!up) return;
      best = Math.max(best, far.pct);
      box.style.setProperty('--came', best / 100);
      box.querySelector('.curtain-bar').setAttribute('aria-valuenow', best);
      box.querySelector('.curtain-far').textContent = farLine({ ...far, pct: best }, lang);
      if (what) box.querySelector('.curtain-what').textContent = what;
    },
    say(what) { if (up) box.querySelector('.curtain-what').textContent = what; },
    // The map opens on something else than its first view: the bar alone.
    plain() { if (up) box.querySelector('img')?.remove(); },
    gone,                         // settles when it goes; at once where there is none
    get up() { return up; },
  };
}
export const curtain = makeCurtain();
