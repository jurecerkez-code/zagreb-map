// How sharp the picture is, on any machine: as sharp while the map moves as while it stands. An earlier version drew the still
// picture finer than the moving one, and every touch of the mouse was seen as the picture falling apart and coming back
// (reported 2026-12-30). So there is one sharpness. It changes when a machine turns out to be slower or faster than thought,
// once, and not because somebody zooms; edges are smoothed at every one of its steps.
//
// What a machine can do is read from the frames it was asked for one after another while the camera moved, and from those
// only. The page draws people at 30 frames a second and trams at 20 on purpose, and a phone that saves its battery shows 30
// and no more: an earlier version took both for a slow machine, went down to 0.75 pixels a point on a screen of three, and
// asked for 45 frames a second to come back up, which such a phone never shows (reported from an iPhone, 2026-12-27).
//
// The pure parts are exported for node --test, which drives the whole of it over models of devices.
export const SHARP = 2;                              // pixels a point at most: beyond it a hand-held screen shows no more
export const STEPS = [1, 0.875, 0.75, 0.625, 0.5];   // of the sharpest, finest first
export const SLOW_MS = 42;       // a frame that takes longer reads as lag while the map is dragged
export const QUICK_MS = 22;      // and one that takes less leaves room for a finer picture
export const WINDOW_MS = 1200;   // of movement, before a verdict
export const COOLDOWN_MS = 3000; // of movement, before the next step up
export const RETRY_MS = 120000;  // a finer step that proved too much is left alone this long, then twice as long
export const REST_MS = 160;      // the camera has stood this long: it rests
export const FINE = 1.2;         // pixels a point above which a coarser picture is the smaller loss; below it, drawing less is

// The pixel ratios this screen may be drawn at, finest first. Never under one pixel a point on any readable screen: the
// user's report 2026-12-31 was every camera sweep literally pixelating the city at 0.75 px/point, which reads as "lag".
// Beyond cap (2 on retina) the steps free the GPU; below one pixel a point they do not. Underpowered hardware drops more
// frames, not pixels — when the picture can't keep up we go to lite/plain drawing, not to coarser pixels.
export function ladder(dpr) {
  const top = Math.min(dpr > 0 ? dpr : 1, SHARP), floor = Math.min(top, 1);
  return STEPS.map(s => Math.round(s * top * 1000) / 1000).filter(r => r >= floor);
}

export const median = list => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : null);

// How long one refresh of the screen is, from the beats between which nothing was drawn: 8 ms at 120 Hz, 17 at 60, and 33 on
// a phone in its low-power mode.
export function refreshOf(idle) {
  return idle.length < 12 ? 1000 / 60 : Math.min(50, Math.max(4, median(idle)));
}

// The verdict on a run of frames drawn one after another: 1 too slow, -1 room to spare, 0 neither. A machine that keeps up
// with its screen has room, whatever the screen's own rate.
export function verdict(gaps, refresh) {
  if (gaps.length < 12) return 0;
  const gap = median(gaps);
  return gap > Math.max(SLOW_MS, refresh * 1.6) ? 1 : gap < Math.max(QUICK_MS, refresh * 1.3) ? -1 : 0;
}

// A device that takes a seventh of a second and more for one frame is judged by three frames instead of a second's worth:
// the slower, the further down at once. When the coarsest step still crawls, `lite` asks the page for its cheaper drawing
// (app.js goLite), and that stays for the visit.
export const CRAWL_MS = 140, CRAWL_RUN = 3;
// Where even that takes half a second a frame, the processor draws what a graphics chip should. There a map that answers
// is worth more than a fine one: two thirds of the coarsest step, until the machine is quick again.
export const HOPELESS_MS = 440, BARE = 2 / 3;
export function crawlStep(i, costs, last = STEPS.length - 1) {
  const run = costs.slice(-CRAWL_RUN);
  if (run.length < CRAWL_RUN || Math.min(...run) < CRAWL_MS) return { step: i, lite: false };
  const cost = median(run);
  return { step: Math.min(last, i + (cost > HOPELESS_MS ? last : cost > 220 ? 2 : 1)), lite: i === last || cost > HOPELESS_MS };
}

// Whether the picture waits while the page opens. Behind the loading screen a slow machine's time goes to the city, not to
// pictures nobody sees, and no machine stops the page for a shader the driver is still learning. Then the page opens
// first, its buttons with it: the first picture of the city can hold a slow machine for seconds.
// opened: frames since the page opened, -1 before; houses: tiles in; ready: their shader is; cost: ms per drawn frame;
// covered: the loading picture still stands in front of it, and nobody asked for a frame behind it.
export const holdsPicture = ({ opened, houses, ready, cost, covered = false }) => covered || (opened < 0 ? houses > 0 && (!ready || cost >= 25) : opened < 3);

// How long the map rests after a frame, in ms, by what still changes in it (web/app.js).
// While the city loads, a slow device draws a quarter of the time and loads for the rest; a fast one never notices. Before
// the map opens, and while its picture still covers it, nobody waits for a frame, only for the city: a tenth of the time then.
export const cityFirst = (cost, open) => (cost < 40 ? 0 : Math.min(60000, (open ? 4 : 10) * cost));
// fast: a hand, a flight or a ride moves the view, and nothing rests. arriving: a layer that just came in rises. weather,
// people, trams: they move of their own accord, and that never takes all of a slow device: two thirds of it stay for the
// cards and the buttons, also where one picture takes seconds, and as long as the city loads they wait like everything else. A still map changes nothing: the GPU idles.
export function restOf({ fast, loading, arriving, open, cost, steady, weather, people, trams }) {
  if (fast || (!loading && arriving)) return 0;
  if (loading) return arriving ? steady : open && (weather || people || trams()) ? Math.max(33, steady) : Infinity;
  const ambient = ms => (cost < 60 ? ms : Math.max(ms, Math.min(30000, 3 * cost)));
  return weather || people ? ambient(33) : trams() ? ambient(50) : Infinity;
}

// Asks the GPU when it is done with a frame, without ever waiting for the answer: `sent` right after the frame's
// draws (true if this is the frame that is timed), `back` at the start of every later one, which gives the frame's cost once and null otherwise.
export function makeStopwatch(gl) {
  let sync = null, from = 0;
  return {
    sent(started) {
      if (sync || !gl.fenceSync) return false;
      from = started;
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return true;
    },
    back(now) {
      if (!sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
      gl.deleteSync(sync);
      sync = null;
      return now - from;
    },
  };
}

// The page's owner. The loop tells it of every beat of the screen (`beat`) and, right before a frame is drawn, what kind it
// is (`frame`); it sets the pixel ratio itself and says so on the console. `start` is the step the moving picture opens at
// (one down on integrated chips); `locked` holds that step for good, for captures and posters.
export function makeQuality({ renderer, dpr = globalThis.devicePixelRatio || 1, start = 0, locked = false, onLite = () => {}, say = (...a) => console.info(...a) } = {}) {
  const steps = ladder(dpr), last = steps.length - 1, clamp = n => Math.max(0, Math.min(last, n));
  let step = clamp(start), ratio = -1, gaps = [], idle = [], costs = [];
  let movedFor = 0, before = 0;                                          // movement since the last change; the gap before the last step down
  let ceiling = 0, tryAt = 0, wait = RETRY_MS, climbedAt = -1e9;         // the finest step that held, and when to try beyond it
  let stuckUntil = 0, stuckFor = RETRY_MS;                               // steps down brought nothing: leave the pixels alone
  let fell = -1, fellAt = 0, fellFor = 1500;                             // the step it crawled down from, when, and how long at least
  let lite = '', bare = false, lastAt = 0, wasFree = false;

  function set(why) {
    const r = Math.round(steps[step] * (bare ? BARE : 1) * 1000) / 1000;
    if (r !== ratio) renderer.setPixelRatio(ratio = r);
    if (why) say(`quality: ${r.toFixed(2)} pixels a point, ${why}`);
  }
  function plain(cause) {
    if (lite) return;
    lite = cause;
    say('quality: drawing the plain way');
    onLite(true);
  }
  function move(to) { step = clamp(to); gaps = []; costs = []; movedFor = 0; }

  function recover() {
    const to = fell;
    fell = -1;
    bare = false;
    if (lite === 'crawl') { lite = ''; onLite(false); }
    move(to);
  }

  function judge(now, refresh) {
    const gap = median(gaps), v = verdict(gaps, refresh);
    // A step down that brought nothing: it is not the pixels this device labours at. The picture gets them back, and what is
    // drawn becomes less instead.
    const was = before;
    before = 0;
    if (was && v > 0 && gap > was * 0.92) {
      stuckUntil = now + stuckFor; stuckFor *= 2;
      plain('stuck');
      move(step - 1);
      return 'for fewer brought nothing';
    }
    if (v > 0 && steps[step] <= FINE && !lite) { plain('slow'); gaps = []; costs = []; movedFor = 0; return ''; }
    if (v > 0 && step < last && now >= stuckUntil) {
      if (now - climbedAt < 8000) { ceiling = step + 1; tryAt = now + wait; wait = Math.min(wait * 2, 480000); }
      before = gap;
      move(step + 1);
      return `at ${(1000 / gap).toFixed(0)} frames a second`;
    }
    if (v < 0 && fell >= 0) {                                            // it crawled for a moment, over a new shader, and does not any more
      recover();
      return 'the crawl is over';
    }
    if (v < 0 && movedFor >= COOLDOWN_MS) {
      if (step > 0 && (step > ceiling || now >= tryAt)) { climbedAt = now; move(step - 1); return 'with room to spare'; }
    }
    return '';
  }

  return {
    // Every beat of the screen: `dt` since the last one, and whether something was drawn in between.
    beat(dt, drew) {
      if (drew || !(dt > 2 && dt < 60)) return;
      idle.push(dt);
      if (idle.length > 40) idle.shift();
    },
    // Right before a frame is drawn. moving: the camera is; free: it follows the last one as soon as the device can, so the
    // time between them says what the device can do.
    frame(now, { moving = true, free = moving } = {}) {
      const gap = now - lastAt, counts = wasFree && free && moving && gap < 1000;
      lastAt = now; wasFree = free && moving;
      if (locked) { set(); return; }
      let why = '';
      if (counts) {
        movedFor += gap;
        gaps.push(gap);
        while (gaps.length > 12 && gaps.reduce((a, b) => a + b, 0) > WINDOW_MS) gaps.shift();
        if (movedFor >= WINDOW_MS) why = judge(now, refreshOf(idle));
      }
      set(why);
    },
    // What a drawn frame took (ms), from its start to the GPU's word that it is done.
    cost(ms, now) {
      if (locked) return;
      costs.push(ms);
      if (costs.length > CRAWL_RUN) costs.shift();
      const v = crawlStep(step, costs, last);
      if (lite && step === last && costs.length === CRAWL_RUN && Math.min(...costs) > HOPELESS_MS) bare = true;
      if (v.lite) plain('crawl');
      if (v.lite || v.step !== step) {
        if (fell < 0) { fell = step; fellFor = now - fellAt < 20000 ? fellFor * 2 : 1500; }      // soon again: it came back too early
        fellAt = now;
        if (v.step !== step) { move(v.step); before = 0; }
      } else if (fell >= 0 && costs.length === CRAWL_RUN && Math.max(...costs) < SLOW_MS && now - fellAt > fellFor) recover();
    },
    get lite() { return !!lite; },
    get bare() { return bare; },
    get step() { return step; },
    get steps() { return steps; },
    get ratio() { return ratio; },
    get locked() { return locked; },
  };
}
