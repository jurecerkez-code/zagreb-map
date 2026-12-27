// The radio in the tram: Croatian stations, off until the visitor switches one on. A station is the station's own
// public stream, played by the browser's own <audio>; the map neither stores nor passes anything on. Streams move, so
// when none of the addresses here answers, the community's directory (radio-browser.info) is asked for the station by
// name — only then, and only after the press that asked for it. A station that cannot be reached says so.
export const STATIONS = [
  { id: 'hr1', name: 'HRT – HR 1', find: 'HRT HR 1', urls: ['https://playerservices.streamtheworld.com/api/livestream-redirect/PROGRAM1.mp3'] },
  { id: 'hr2', name: 'HRT – HR 2', find: 'HRT HR 2', urls: ['https://playerservices.streamtheworld.com/api/livestream-redirect/PROGRAM2.mp3'] },
  { id: 'otvoreni', name: 'Otvoreni', find: 'Otvoreni radio', urls: ['https://stream.otvoreni.hr/otvoreni'] },
  { id: 'antena', name: 'Antena Zagreb', find: 'Antena Zagreb', urls: ['https://audio.social3.hr/listen/antena_aac/radio'] },
  { id: 'extra', name: 'Extra FM', find: 'Extra FM', urls: ['https://relay2.social3.hr/radio/8190/radio.mp3'] },
  { id: 'yammat', name: 'Yammat FM', find: 'Yammat', urls: ['https://stream.yammat.fm/radio/8000/yammat.mp3'] },
];
export const DIRECTORY = 'https://de1.api.radio-browser.info/json/stations/search';
const WAIT_MS = 9000;        // a stream that has not begun by then is not going to

// The directory's answer, best first: Croatian, https (an https page may play nothing else), last seen working.
export function pickStreams(list, find) {
  const words = find.toLowerCase().split(/\s+/);
  return (Array.isArray(list) ? list : [])
    .filter(s => s && s.countrycode === 'HR' && s.lastcheckok === 1 && !s.hls && /^https:\/\//.test(s.url_resolved || '')
      && words.every(w => String(s.name).toLowerCase().includes(w)))
    .sort((a, b) => (b.votes || 0) - (a.votes || 0)).map(s => s.url_resolved).filter((u, i, a) => a.indexOf(u) === i).slice(0, 3);
}

export function makeRadio({ changed = () => {}, audio = null, ask = (...a) => fetch(...a), volume = 0.8, wait = WAIT_MS } = {}) {
  let station = null, state = 'off', turn = 0;
  const say = s => { state = s; changed({ station, state }); };
  const quiet = () => { if (audio) { audio.pause(); audio.removeAttribute?.('src'); audio.load?.(); } };
  // One address: true once it plays, false when it fails or keeps still for too long.
  const attempt = (url, mine) => new Promise(done => {
    let over = false;
    const end = ok => { if (over) return; over = true; clearTimeout(timer); for (const k of ['playing', 'error']) audio.removeEventListener(k, k === 'playing' ? yes : no); done(ok && mine === turn); };
    const yes = () => end(true), no = () => end(false), timer = setTimeout(no, wait);
    audio.addEventListener('playing', yes);
    audio.addEventListener('error', no);
    audio.src = url;
    audio.volume = volume;
    Promise.resolve(audio.play?.()).catch(no);
  });
  async function directory(s) {
    const q = new URLSearchParams({ name: s.find, countrycode: 'HR', hidebroken: 'true', limit: '20' });
    const res = await ask(`${DIRECTORY}?${q}`, { referrerPolicy: 'no-referrer', credentials: 'omit' });
    return res.ok ? pickStreams(await res.json(), s.find) : [];
  }
  return {
    get state() { return state; }, get station() { return station; },
    async play(id) {
      const s = STATIONS.find(x => x.id === id);
      const mine = ++turn;
      if (!s) { station = null; quiet(); say('off'); return false; }
      if (!audio) { audio = new Audio(); audio.preload = 'none'; }
      station = s;
      say('loading');
      const tried = new Set();
      for (const more of [() => s.urls, () => directory(s).catch(() => [])]) {
        const urls = await more();
        for (const url of urls) {
          if (mine !== turn) return false;
          if (tried.has(url)) continue;
          tried.add(url);
          if (await attempt(url, mine)) { say('playing'); return true; }
          if (mine !== turn) return false;
        }
      }
      if (mine !== turn) return false;
      quiet();
      say('failed');
      return false;
    },
    off() { return this.play(null); },
  };
}
