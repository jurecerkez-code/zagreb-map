// The clock of the growth film in the real look (web/film.js its screen, web/fall.js its years, web/growth.js its houses).
// All that moves in it is a function of one number, its share from 0 to 1. So it opens by running backwards, from today's
// city to the two hills; a pause holds the houses where they hang; and any year of the line is there at once.
import { FALL_S, paceYear, paceTime } from './fall.js';

export const LENGTH_S = 42;       // the years, seconds
export const BACK_S = 3.4;        // the way back from today
export const BEAT_S = 0.7;        // and a breath, before the first year
const STILL = 1e4;                // falls the film is long where nothing may hang in the air
const smooth = k => k * k * (3 - 2 * k);

// calm: who asks for less motion gets the years alone, with every house in its place. end: the last year.
export function makeReel({ seconds = LENGTH_S, calm = false, end = 2026 } = {}) {
  const falls = seconds / FALL_S;
  // wait: today's city, until the film's own data are in; back; play; pause; end
  let mode = 'wait', t = 1, back = 0, beat = 0, loose = calm ? 0 : 1;
  const start = () => { back = beat = 0; mode = calm ? 'play' : 'back'; if (calm) t = 0; };
  return {
    get mode() { return mode; }, get t() { return t; }, get runs() { return mode === 'wait' || mode === 'back' || mode === 'play'; },
    get year() { return paceYear(t, end); },
    // Where the falling houses are: the breath before the first year is theirs as well, or its first houses would hang still.
    get fall() { return calm ? t : mode === 'back' ? t - BEAT_S / seconds * Math.min(1, back) ** 2 : mode === 'play' && t === 0 ? Math.min(0, beat - BEAT_S) / seconds : t; },
    // One fall takes this share of the film. On the way back they are few to the film, or the houses would flicker away.
    get falls() { return calm ? STILL : falls * (mode === 'back' ? 0.2 + 0.8 * (1 - t) ** 4 : 1) * (STILL / falls) ** (1 - loose); },
    begin() { if (mode === 'wait') start(); },
    // dt: seconds since the last frame. True as the film comes to its end.
    step(dt) {
      if (mode === 'back') { back += dt / BACK_S; t = 1 - smooth(Math.min(1, back)); if (back >= 1) mode = 'play'; return false; }
      if (mode !== 'play') return false;
      if (!calm && loose < 1) loose = Math.min(1, loose + dt / 0.6);
      if (t === 0 && !calm && (beat += dt) < BEAT_S) return false;
      t = Math.min(1, t + dt / seconds);
      if (t < 1) return false;
      mode = 'end';
      return true;
    },
    // For who films it frame by frame: this share of it, as it plays.
    jump(share) { t = Math.min(1, Math.max(0, share)); mode = 'play'; back = 1; beat = BEAT_S; loose = calm ? 0 : 1; },
    toggle() { if (mode === 'end' || (mode === 'pause' && t >= 1)) start(); else mode = mode === 'pause' ? 'play' : 'pause'; },
    // The whole of that year stands, and nothing is in the air.
    seek(year) { t = Math.min(paceTime(year + 0.97), 1 - 1e-6); if (mode === 'wait' || mode === 'back') mode = 'play'; else if (mode === 'end') mode = 'pause'; if (mode === 'pause') loose = 0; },
  };
}
