// How sharp the picture is, on any machine. The visitor looks at a picture that stands still and steers one that moves, so
// the two are kept apart:
//   still     the camera rests: as sharp as the screen shows it, whatever the machine. People and trams may go on moving in
//             it; if that is too much, they move at fewer frames, and only then does the picture give a little.
//   moving    the camera moves: as sharp as the machine can at a steady rate, and never so coarse that the points show.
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
export const RETRY_MS = 30000;   // a finer step that proved too much is left alone this long, then twice as long
export const REST_MS = 160;      // the camera has stood this long: the picture sharpens
export const REST_SLOW_MS = 75;  // a still picture that takes longer leaves too little time for what moves in it

// The pixel ratios this screen may be drawn at, finest first. On a screen of fine points never under one pixel a point; on
// a plain one, not under 0.6 of it.
export function ladder(dpr) {
  const top = Math.min(dpr > 0 ? dpr : 1, SHARP), floor = top >= 1.5 ? 1 : 0.6 * top;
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
export function crawlStep(i, costs, last = STEPS.length - 1) {
  const run = costs.slice(-CRAWL_RUN);
  if (run.length < CRAWL_RUN || Math.min(...run) < CRAWL_MS) return { step: i, lite: false };
  const cost = median(run);
  return { step: Math.min(last, i + (cost > 440 ? last : cost > 220 ? 2 : 1)), lite: i === last || cost > 440 };
}

// Whether the picture waits while the page opens. Behind the loading screen a slow machine's time goes to the city, not to
// pictures nobody sees, and no machine stops the page for a shader the driver is still learning. Then the page opens
// first, its buttons with it: the first picture of the city can hold a slow machine for seconds.
// opened: frames since the page opened, -1 before; houses: tiles in; ready: their shader is; cost: ms per drawn frame.
export const holdsPicture = ({ opened, houses, ready, cost }) => (opened < 0 ? houses > 0 && (!ready || cost >= 25) : opened < 3);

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
  const steps = ladder(dpr), last = steps.length - 1, clamp = n => Math.max(0, Math.min(last, n)), soft = Math.min(2, last);
  let step = clamp(start), ratio = -1, gaps = [], idle = [], costs = [];
  let movedFor = 0, before = 0;                                          // movement since the last change; the gap before the last step down
  let ceiling = 0, tryAt = 0, wait = RETRY_MS, climbedAt = -1e9;         // the finest step that held, and when to try beyond it
  let stuckUntil = 0, stuckFor = RETRY_MS;                               // steps down brought nothing: leave the pixels alone
  let rest = 0, restCosts = [], restAt = -1e9, restWait = 1500;          // the still picture's own step, when it gave way and for how long
  let fell = -1;                                                         // the step it crawled down from
  let lite = '', lastAt = 0, wasFree = false;

  function set(r, why) {
    if (r !== ratio) renderer.setPixelRatio(ratio = r);
    if (why) say(`quality: ${steps[step].toFixed(2)} pixels a point while moving, ${why}`);
  }
  function plain(cause) {
    if (lite) return;
    lite = cause;
    say('quality: drawing the plain way');
    onLite(true);
  }
  function move(to) { step = clamp(to); gaps = []; costs = []; movedFor = 0; }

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
    if (v > 0 && step < last && now >= stuckUntil) {
      if (now - climbedAt < 8000) { ceiling = step + 1; tryAt = now + wait; wait = Math.min(wait * 2, 480000); }
      before = gap;
      move(step + 1);
      return `at ${(1000 / gap).toFixed(0)} frames a second`;
    }
    if (v < 0 && fell >= 0) {                                            // it crawled for a moment, over a new shader, and does not any more
      const to = fell;
      fell = -1;
      if (lite === 'crawl') { lite = ''; onLite(false); }
      move(to);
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
    // time between them says what the device can do; still: nothing moves, this is the picture that stays.
    frame(now, { moving = true, free = moving, still = false } = {}) {
      const gap = now - lastAt, counts = wasFree && free && moving && gap < 1000;
      lastAt = now; wasFree = free && moving;
      if (locked) { set(steps[step]); return; }
      let why = '';
      if (counts) {
        movedFor += gap;
        gaps.push(gap);
        while (gaps.length > 12 && gaps.reduce((a, b) => a + b, 0) > WINDOW_MS) gaps.shift();
        if (movedFor >= WINDOW_MS) why = judge(now, refreshOf(idle));
      }
      set(moving ? steps[step] : still ? steps[0] : steps[Math.min(rest, step)], why);
    },
    // What a drawn frame took (ms), from its start to the GPU's word that it is done.
    cost(ms, now, moving = true) {
      if (locked) return;
      const list = moving ? costs : restCosts;
      list.push(ms);
      if (list.length > CRAWL_RUN) list.shift();
      if (moving) {
        const v = crawlStep(step, list, last);
        if (v.lite) plain('crawl');
        if (fell < 0 && (v.lite || v.step !== step)) fell = step;
        if (v.step !== step) { move(v.step); before = 0; }
        return;
      }
      // At rest the picture gives way by two steps at most, unless the device is at its very end; and it comes back.
      const v = crawlStep(rest, list, last), hard = v.lite && median(list) > 440;
      if (hard) { plain('crawl'); if (fell < 0) fell = step; move(last); before = 0; }
      const slow = list.length === CRAWL_RUN && Math.min(...list) >= REST_SLOW_MS ? rest + 1 : rest;
      const to = Math.max(rest, Math.min(Math.max(v.step, slow), hard ? last : soft));
      if (to > rest) { restWait = now - restAt < 20000 ? restWait * 2 : 1500; rest = to; restAt = now; restCosts = []; }      // soon again: it came back too early
      else if (rest > 0 && list.length === CRAWL_RUN && Math.max(...list) < REST_SLOW_MS * 0.7 && now - restAt > restWait) { rest--; restAt = now; restCosts = []; }
    },
    get lite() { return !!lite; },
    get step() { return step; },
    get rest() { return Math.min(rest, step); },
    get steps() { return steps; },
    get ratio() { return ratio; },
    get locked() { return locked; },
  };
}
