// What a TMK 2200 sounds like from its own seat, made in the browser with no recording: the drives' whine climbing with
// the speed, steel on steel underneath, the joints of the rails, the air plant's breath, rain on the roof, and the
// three-note chime before the doors shut. One graph of a dozen nodes; web/app.js feeds it the car's speed and place.
export const pitchAt = v => 70 + 46 * v;             // hertz of the drives' first note at v m/s
export const jointsBetween = (a, b, every = 17.5) => Math.max(0, Math.floor(b / every) - Math.floor(a / every));

export function makeRideSound({ Context = globalThis.AudioContext || globalThis.webkitAudioContext, speech = globalThis.speechSynthesis } = {}) {
  let ctx = null, g = null, on = true, live = false, was = null, chimed = null, said = null;
  const loud = 0.5;
  function build() {
    if (ctx || !Context) return;
    ctx = new Context();
    const len = 2 * ctx.sampleRate, white = ctx.createBuffer(1, len, ctx.sampleRate), brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0), b = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.2; }
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const gain = (v, to = master) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const loop = (buffer, to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = buffer; n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(); return n; };
    const tone = (type, f, to) => { const n = ctx.createOscillator(); n.type = type; n.frequency.value = f; n.connect(to); n.start(); return n; };
    const drive = gain(0), driveF = filter('lowpass', 700, 0.7, drive), gear = gain(0), roll = gain(0), rollF = filter('bandpass', 220, 0.5, roll),
      hiss = gain(0), rain = gain(0), air = gain(0.030);
    loop(brown, rollF); loop(white, filter('bandpass', 2600, 0.8, hiss)); loop(white, filter('highpass', 3200, 0.4, rain), 0.8);
    loop(brown, filter('lowpass', 420, 0.3, air), 0.7);
    tone('sine', 100, gain(0.006));
    g = { white, master, drive, driveF, gear, roll, rollF, hiss, rain, a: tone('sawtooth', 70, driveF), b: tone('sawtooth', 70.7, driveF), c: tone('sine', 420, gear), d: tone('sine', 633, gear) };
  }
  const to = (p, v, s = 0.12) => p.setTargetAtTime(v, ctx.currentTime, s);
  function clack(v) {
    for (const [lag, k] of [[0, 1], [1.9 / Math.max(v, 2), 0.8]]) {
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(), t = ctx.currentTime + lag;
      n.buffer = g.white; f.type = 'bandpass'; f.frequency.value = 170 + 90 * Math.random(); f.Q.value = 1.4;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.34 * k * Math.min(1, v / 9), t + 0.004); e.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
      n.connect(f); f.connect(e); e.connect(g.master); n.start(t, Math.random()); n.stop(t + 0.16);
    }
  }
  function chime() {
    [880, 880, 880].forEach((f, i) => {
      const o = ctx.createOscillator(), e = ctx.createGain(), t = ctx.currentTime + i * 0.28;
      o.type = 'triangle'; o.frequency.value = f;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.10, t + 0.01); e.gain.setValueAtTime(0.10, t + 0.13); e.gain.linearRampToValueAtTime(0, t + 0.17);
      o.connect(e); e.connect(g.master); o.start(t); o.stop(t + 0.2);
    });
  }
  // The next stop, in a Croatian voice where the device has one; a foreign voice would mangle every name.
  function announce(text) {
    const voice = speech?.getVoices?.().find(v => /^hr\b/i.test(v.lang));
    if (!voice || !text) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.98; u.volume = 0.75;
    speech.speak(u);
  }
  return {
    get on() { return on; },
    set(v) { on = !!v; if (!on) speech?.cancel?.(); if (ctx && g) to(g.master.gain, on && live ? loud : 0, 0.08); },
    start() { live = true; was = chimed = said = null; build(); ctx?.resume?.().catch(() => {}); if (g) to(g.master.gain, on ? loud : 0, 0.5); },
    stop() { live = false; speech?.cancel?.(); if (g) { to(g.master.gain, 0, 0.15); setTimeout(() => { if (!live) ctx.suspend?.().catch(() => {}); }, 900); } },
    // v m/s; along: metres run; notch -1..1; wet 0..1; leaves: seconds to the doors, or null; stop: { id, words } next; low: the radio plays
    step({ v, along, notch = 0, wet = 0, outside = false, leaves = null, stop = null, low = false }) {
      if (!live || !g || ctx.state !== 'running') return;
      const f = pitchAt(v), pull = Math.abs(notch), k = Math.min(1, v / 14), far = outside ? 1.5 : 1;
      to(g.a.frequency, f); to(g.b.frequency, f * 1.009); to(g.c.frequency, f * 4.1); to(g.d.frequency, f * 6.17);
      to(g.driveF.frequency, 320 + 900 * k); to(g.drive.gain, v < 0.05 ? 0 : (0.012 + 0.045 * pull) * Math.min(1, v / 2) * far);
      to(g.gear.gain, v < 0.05 ? 0 : (0.004 + 0.012 * pull) * k);
      to(g.roll.gain, 0.62 * k * (0.6 + 0.4 * k) * far); to(g.rollF.frequency, 130 + 230 * k); to(g.hiss.gain, 0.012 * k * k * far); to(g.rain.gain, 0.030 * wet);
      if (on) to(g.master.gain, low ? loud * 0.5 : loud, 0.4);
      if (was !== null && jointsBetween(was, along) && along - was < 30 && v > 1.5) clack(v);
      was = along;
      if (on && leaves !== null && leaves < 3.2 && leaves > 1 && chimed !== stop?.id) { chimed = stop?.id; chime(); }
      if (on && stop?.words && said !== stop.id) { const first = said === null; said = stop.id; if (!first) announce(stop.words); }
    },
  };
}
