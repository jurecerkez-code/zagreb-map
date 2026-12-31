// The two that go uphill, as a passenger has them: the cable car to Sljeme (web/ropeway.js) and the funicular to the Upper
// Town (web/funicular.js). A lift here is what app.js's ride asks of whatever carries it: where its floor is, the places to
// sit, what its panel says, how it sounds and when it has arrived. Nothing here draws. Tested by web/test/lifts.test.mjs.
export const LIFT_ORDER = ['city', 'side', 'peak', 'outside'];
export const PACES = [1, 4];
const SEA = 106;                                     // metres: the map's nought over the sea
const AWAY = { s: 0, x: -9, y: -7, h: 2.2, yaw: 0.5, pitch: 0.08, fov: 50, out: true };

// A place in a cabin that goes `way` (1 up, -1 down). x is the way it goes, y to the left, where the other rope is; one
// sits with one's back to what one does not look at. The city lies downhill, the peak uphill, whichever way it goes.
export function cabinPlace(name, way) {
  if (name === 'outside') return AWAY;
  if (name === 'side') return { s: 0, x: 0.24, y: -0.10, h: 1.44, yaw: -Math.PI / 2, pitch: -0.14, fov: 68 };
  const back = name === 'city' ? way > 0 : way < 0;            // it is behind the cabin: sit in front and look back
  return { s: 0, x: back ? 0.62 : -0.62, y: -0.26, h: 1.24, yaw: back ? Math.PI + 0.26 : -0.26, pitch: name === 'city' ? -0.12 : -0.02, fov: 62 };
}
// The funicular's cars always face the hill, and one stands in them: at the lower window for the town, at the upper one for
// the promenade. rise: how much higher a compartment's floor is than the one below it.
export function carPlace(name, rise) {
  if (name === 'outside') return { ...AWAY, x: -12, h: 2.6 };
  if (name === 'side') return { s: 0, x: 0.3, y: -0.20, h: 1.62, yaw: -Math.PI / 2, pitch: -0.04, fov: 66 };
  return name === 'city' ? { s: 0, x: -1.55, y: 0.30, h: 1.64 - rise, yaw: Math.PI, pitch: -0.10, fov: 66 } : { s: 0, x: 1.35, y: 0.30, h: 1.64 + rise, yaw: 0, pitch: 0.12, fov: 66 };
}

// The cable car, from the bottom or from the top. line: what the panel's badge says; T: web/i18n.
export function cabinLift(ropeway, data, { top = false, T }) {
  const k = ropeway.boards(top), names = data.stations.filter(h => h.name), goal = top ? names[0] : names.at(-1), towers = data.supports.filter(q => q[2]).map(q => q[0]);
  let pose = null, pace = 1, was = null, passed = 0, speed = 0;
  return {
    kind: 'cabin', k, order: LIFT_ORDER, colour: '#d9480f', badge: 'Ž', goal: goal.name,
    get pace() { return pace; },
    faster() { pace = PACES[(PACES.indexOf(pace) + 1) % PACES.length]; return pace; },
    // Once a frame, the cabins already where they are now.
    step(dt) {
      pose = ropeway.pose(k);
      if (pace > 1) ropeway.hurry(dt * (pace - 1));
      speed = ropeway.course.speed(pose.s) * pace;
      passed = was === null ? 0 : towers.filter(s => (s - was) * (s - pose.s) < 0).length;
      was = pose.s;
      return { pose, speed, d: pose.s, way: pose.way };
    },
    place: name => cabinPlace(name, pose?.way ?? (top ? -1 : 1)),
    arrived: () => pose !== null && pose.way === (top ? 1 : -1),
    panel() {
      const { station, sec } = ropeway.course.next(ropeway.course.u(ropeway.clock + k * ropeway.course.time / data.cabins));
      return { next: { name: station.name, sec: sec / pace }, standing: false, speedKmh: speed * 3.6, note: T('ui.lift.high', { m: T.num ? T.num(Math.round(pose.sections[0].y + SEA)) : Math.round(pose.sections[0].y + SEA) }), noteTitle: T('ui.lift.high.note') };
    },
    sound: () => ({ wind: Math.min(1, speed / 6), rollers: passed > 0 }),
  };
}
// The funicular: its own car, which leaves as soon as one is in.
export function carLift(funicular, { top = false, T }) {
  const run = funicular.call(top);
  let at = null;
  return {
    kind: 'car', order: LIFT_ORDER, colour: '#0b4ea2', badge: 'U', goal: T(top ? 'ui.lift.tomiceva' : 'ui.lift.stross'), pace: 1,
    step() { at = funicular.pose(run.car); return { pose: at, speed: at.speed, d: at.s, way: at.way }; },
    place: name => carPlace(name, funicular.rise),
    arrived: () => funicular.over(run),
    panel: () => ({ next: { name: T(top ? 'ui.lift.tomiceva' : 'ui.lift.stross'), sec: funicular.left(run) }, standing: false, speedKmh: at.speed * 3.6, note: T('ui.lift.since'), noteTitle: T('ui.lift.since.note') }),
    sound: () => ({ wind: 0.1, rollers: false, winch: Math.min(1, at.speed / 1.1) }),
  };
}
