// The passenger: where the eyes are inside a TMK 2200, how the head moves with the car, and where it looks.
//
// Nobody drives here. The tram goes where ZET's feed or the timetable says (web/trams-layer.js) and the visitor sits in
// it: by a window on either side, standing behind the driver, standing in the aisle, or out on the pavement's side of
// the car as it runs. The camera hangs from the very frame the car is drawn with (web/tram-model.js poseTram), so the
// cabin never swims against the eye. Pure but for the pointer; tested by web/test/passenger.test.mjs.
import { SEATS } from './street.js';

// x forward and y left of a section's middle, h over the rails; yaw left of forward and pitch up, as first looked.
// The seats are the single ones at the very back, the head turned to the window: the street runs past beside it and the
// whole car lies ahead, its roof, its straps and its people. Turned square to the pane, on a phone nothing of the tram was seen.
export const PLACES = {
  right: { s: 4, x: -1.08, y: -0.74, h: 1.66, yaw: -0.40, pitch: 0.02, fov: 62, seat: [4, -1.15, -0.84] },
  left: { s: 4, x: -1.08, y: 0.74, h: 1.66, yaw: 0.40, pitch: 0.02, fov: 62, seat: [4, -1.15, 0.84] },
  front: { s: 0, x: 1.05, y: -0.46, h: 1.82, yaw: 0.05, pitch: -0.05, fov: 60 },      // at the glass behind the driver
  aisle: { s: 3, x: -2.7, y: -0.06, h: 1.80, yaw: -0.10, pitch: -0.03, fov: 62 },
  outside: { s: 2, x: -9, y: -7.5, h: 3.1, yaw: 0.42, pitch: -0.05, fov: 46, out: true },
};
// Boarding one stands in the aisle: the car is 2.3 m wide, and only from there is it as roomy as it is, both rows of windows in view.
export const ORDER = ['aisle', 'right', 'front', 'left', 'outside'];
export const seatOf = place => (PLACES[place]?.seat ? SEATS.findIndex(s => s.s === PLACES[place].seat[0] && Math.abs(s.x - PLACES[place].seat[1]) < 0.01 && Math.abs(s.y - PLACES[place].seat[2]) < 0.01) : -1);
// The seats kept empty for the view from a place: one's own, and those just ahead whose heads would be all one saw.
export function freeFor(place) {
  const p = PLACES[place], own = SEATS[seatOf(place)];
  if (!p || p.out) return [];
  const ahead = own ? 1.8 : 1.1, mine = s => s.s === p.s && (own ? s === own || s.y * own.y > 0 && s.x > own.x && s.x < own.x + ahead : s.x > p.x - 0.2 && s.x < p.x + ahead);
  return SEATS.map((s, i) => i).filter(i => mine(SEATS[i]));
}

// The axes of a section's frame { x, y, z, fx, fy, fz }: forward, up and left.
export function axes(f) {
  const h = Math.hypot(f.fx, f.fz) || 1, lx = f.fz / h, lz = -f.fx / h;
  return { f: [f.fx, f.fy, f.fz], l: [lx, 0, lz], u: [lz * f.fy, f.fz * lx - f.fx * lz, -lx * f.fy] };
}

// A tall screen sees as much of the street sideways as a wide one does, within what a lens can carry.
export function fovFor(fov, aspect) {
  if (aspect >= 1.3) return fov;
  const across = Math.tan(fov * Math.PI / 360) * 1.3;
  return Math.min(88, Math.atan(across / Math.max(aspect, 0.3)) * 360 / Math.PI);
}

const noise = (t, k) => { const i = Math.floor(t), f = t - i, h = n => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; const u = f * f * (3 - 2 * f); return h(i) + (h(i + 1) - h(i)) * u; };

// How the head answers the car: it leans against the brakes and the bends, shakes with the wheels, and nods at the
// rails' joints; standing still it only breathes. All of it is a few millimetres, as it is in life. `still`: none of it.
export function makeHead() {
  let v = 0, a = 0, side = 0, heading = null, run = null, jolt = 0, jv = 0;
  return {
    step({ dt, now, speed, forward, along, still = false }) {
      const head = Math.atan2(forward[2], forward[0]);
      if (heading === null || dt <= 0 || dt > 0.5) { heading = head; v = speed; run = along; }
      else {
        const turn = Math.atan2(Math.sin(head - heading), Math.cos(head - heading)) / dt, k = 1 - Math.exp(-dt / 0.35);
        a += (Math.max(-2, Math.min(2, (speed - v) / dt)) - a) * k;
        side += (Math.max(-1.6, Math.min(1.6, turn * speed)) - side) * k;
        heading = head; v = speed;
        for (const axle of [0, 1.9]) if (Math.floor((along + axle) / 17.5) !== Math.floor((run + axle) / 17.5)) jv -= 0.05 * Math.min(1, speed / 9);
        run = along;
        jv += (-420 * jolt - 17 * jv) * dt; jolt += jv * dt;
        if (!Number.isFinite(jolt) || Math.abs(jolt) > 0.02) jolt = jv = 0;
      }
      if (still) return { fwd: 0, left: 0, up: 0, yaw: 0, pitch: 0, roll: 0 };
      const t = now / 1000, go = Math.min(1, speed / 11);
      const buzz = noise(t * 13, 1) * 0.0011 * go + noise(t * 6.1, 2) * 0.0022 * go, roll = noise(t * 1.15, 3) * 0.006 * go;
      return {
        fwd: -a * 0.014 + noise(t * 0.31, 4) * 0.004, left: -side * 0.012 + noise(t * 1.15, 3) * 0.009 * go + noise(t * 0.23, 5) * 0.005,
        up: buzz + jolt + noise(t * 0.27, 6) * 0.003,
        yaw: noise(t * 0.17, 7) * 0.006 + noise(t * 2.3, 8) * 0.0012 * go, pitch: a * 0.006 + jolt * 0.5 + noise(t * 0.21, 9) * 0.004,
        roll: side * 0.010 + roll,
      };
    },
  };
}

// Where the eye is and what it sees: { eye, dir, up } in the world, for a pose of the tram, a place in it (its name, or a
// place of another carriage's own, web/lifts.js), the look
// (yaw, pitch over the place's own) and the head's motion.
export function eyeOf(pose, place, look, head) {
  const p = PLACES[place] ?? place, f = pose.sections[p.s], { f: F, l: L, u: U } = axes(f);
  const x = p.x + head.fwd, y = p.y + head.left, z = p.h + head.up;
  const eye = [0, 1, 2].map(i => [f.x, f.y, f.z][i] + F[i] * x + L[i] * y + U[i] * z);
  const yaw = look.yaw + head.yaw, pitch = Math.max(-1.35, Math.min(1.35, look.pitch + head.pitch));
  const cp = Math.cos(pitch), dir = [0, 1, 2].map(i => (F[i] * Math.cos(yaw) + L[i] * Math.sin(yaw)) * cp + U[i] * Math.sin(pitch));
  const side = [0, 1, 2].map(i => -F[i] * Math.sin(yaw) + L[i] * Math.cos(yaw));
  const up = [0, 1, 2].map(i => U[i] * Math.cos(head.roll) + side[i] * Math.sin(head.roll));
  return { eye, dir, up };
}

// The look: a drag turns the head as if the street itself were pulled along, and lets go with a glide; the wheel or a
// pinch leans in; the arrows turn it too. Listens on the canvas only while on.
export function makeLook(canvas, { moved = () => {} } = {}) {
  const at = { yaw: 0, pitch: 0, zoom: 1 }, vel = { yaw: 0, pitch: 0 }, keys = new Set(), fingers = new Map();
  let on = false, travel = 0, pinch = 0, lastMove = 0;
  const perPx = () => 0.0032 * at.zoom * (900 / Math.max(500, canvas.clientHeight || 900));
  const limit = () => { at.pitch = Math.max(-1.25, Math.min(1.25, at.pitch)); at.yaw = Math.atan2(Math.sin(at.yaw), Math.cos(at.yaw)); };
  const down = e => {
    if (!on) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture?.(e.pointerId);
    if (fingers.size === 1) { travel = 0; vel.yaw = vel.pitch = 0; }
    pinch = 0;
  };
  const move = e => {
    const was = on && fingers.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was[0], dy = e.clientY - was[1], now = performance.now(), dt = Math.max(0.008, (now - lastMove) / 1000);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    lastMove = now;
    travel += Math.hypot(dx, dy);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) at.zoom = Math.max(0.42, Math.min(1.15, at.zoom * pinch / Math.max(1, d)));
      pinch = d;
    } else {
      const k = perPx();
      at.yaw += dx * k; at.pitch += dy * k;
      vel.yaw = vel.yaw * 0.6 + 0.4 * dx * k / dt; vel.pitch = vel.pitch * 0.6 + 0.4 * dy * k / dt;
    }
    limit(); moved();
  };
  const up = e => { fingers.delete(e.pointerId); pinch = 0; if (performance.now() - lastMove > 90) vel.yaw = vel.pitch = 0; };
  const wheel = e => { if (!on) return; e.preventDefault(); e.stopImmediatePropagation(); at.zoom = Math.max(0.42, Math.min(1.15, at.zoom * Math.exp(e.deltaY * 0.0011))); moved(); };
  const TURN = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  const typing = e => e.target instanceof Element && e.target.closest('input, select, textarea, dialog, [role="listbox"]');
  const keydown = e => { if (on && TURN[e.key] && !typing(e)) { keys.add(e.key); e.preventDefault(); e.stopImmediatePropagation(); moved(); } };
  const keyup = e => keys.delete(e.key);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false, capture: true });
  globalThis.addEventListener?.('keydown', keydown, true);
  globalThis.addEventListener?.('keyup', keyup);
  return {
    at,
    get on() { return on; },
    // Pixels the last press moved: a press that did not is a click on what is seen.
    get travel() { return travel; },
    start(yaw, pitch) { on = true; this.face(yaw, pitch); },
    face(yaw, pitch) { at.yaw = yaw; at.pitch = pitch; at.zoom = 1; vel.yaw = vel.pitch = 0; },
    stop() { on = false; fingers.clear(); keys.clear(); },
    step(dt) {
      for (const k of keys) { at.yaw += TURN[k][0] * 1.3 * dt; at.pitch += TURN[k][1] * 0.9 * dt; }
      if (!fingers.size) {
        const k = Math.exp(-dt / 0.22);
        at.yaw += vel.yaw * dt; at.pitch += vel.pitch * dt;
        vel.yaw *= k; vel.pitch *= k;
      }
      limit();
    },
  };
}
