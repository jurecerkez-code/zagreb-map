// The Croatian National Theatre (Fellner and Helmer, 1895), built in three.js in place of the city model's plain block
// (web/venues.js draws it). Its plan and the heights of its parts are the City's model; its fronts are read off photographs
// (Wikimedia Commons, credited on its card).
import { palace } from './palace.js';

export const HNK = { x: -559.7, z: 407, foot: [-560, 368], gids: [53482, 53479, 53540] };
export function hnkMesh(m, KIND) {
  const p = palace(m, KIND, -0.024), { P } = p;
  const OCHRE = [196, 158, 102], LIGHT = [208, 176, 124], PALE = [192, 186, 174], GREY = [150, 156, 160], COPPER = [118, 146, 130], SLATE = [104, 96, 98], WHITE = [228, 226, 218], GOLD = [222, 176, 72], DARK = [40, 36, 32];
  const BELT = 6.3, BEAM = 13.7, TOP = 16.4;
  const rect = p.rect, sash = WHITE;
  // The two storeys every wall has: dressed stone with round-headed windows below, tall ones between the columns above.
  function below(s, at, o = {}) {
    p.storey(s, 0, s.l, -1.5, 0.9, { kind: KIND.STONE, tone: PALE });
    p.storey(s, 0, s.l, 0.9, BELT - 0.5, { at, kind: KIND.STONE, tone: OCHRE, half: 0.62, sill: 2.1, head: 3.75, round: true, trim: 0.2, trimTone: LIGHT, key: true, sash, panes: [2, 3], ledge: 0.16, ...o });
    s.strip(-0.12, s.l + 0.12, BELT - 0.5, BELT - 0.32, 0.14, KIND.PLASTER, LIGHT); s.strip(-0.3, s.l + 0.3, BELT - 0.32, BELT, 0.32, KIND.PLASTER, LIGHT);
  }
  function above(s, at, top, { small = false, ...o } = {}) {
    const split = small ? 11.75 : top;
    p.storey(s, 0, s.l, BELT, split, { at, tone: OCHRE, half: 0.78, sill: BELT + 0.85, head: Math.min(9.75, top - 1.9), round: true, trim: 0.24, trimTone: LIGHT, key: true, sash, panes: [4, 5], ledge: 0.2, ...o });
    if (small) p.storey(s, 0, s.l, split, top, { at, tone: OCHRE, half: 0.62, sill: 12.05, head: 13.15, trim: 0.14, trimTone: LIGHT, sash, panes: [2, 1] });
  }
  const crown = (s, y, high, out = 0.12, tone = OCHRE) => p.entablature(s, 0, s.l, y, high, out, tone, { step: 0.8, reach: 0.62 });

  // ---- The house of the foyers, to the park: its flanks, its two towers, the loggia between them.
  const body = rect(-18.4, -25.6, 18.4, -14.3);
  p.each(body, (s, to) => {
    if (to === 's') return;
    const at = to === 'n' ? [] : p.bays(0.5, s.l - 0.5, 3);
    if (to !== 'n') {
      below(s, at, { half: 0.8, sill: 0.2, head: 3.4, glass: KIND.PAINT, sash: DARK, ledge: 0, deep: 0.7 }); above(s, at, BEAM, { small: true });
      for (const t of [0.5, ...at.slice(1).map((t, i) => (t + at[i]) / 2), s.l - 0.5]) p.column(s, t, 0.3, BELT, BEAM, 0.42, OCHRE, { half: true });
      crown(s, BEAM, TOP - BEAM, 0.6);
    } else {
      // Only the two ends show beside the towers.
      for (const [a, b] of [[0, 6.1], [s.l - 6.1, s.l]]) {
        const e = p.side(s.at(a), s.at(b)), c = e.l / 2;
        below(e, [c]); above(e, [c], BEAM, { small: true });
        for (const t of [1.0, e.l - 1.0]) p.column(e, t, 0.75, BELT, BEAM, 0.43, PALE);
        crown(e, BEAM, TOP - BEAM, 1.15);
      }
    }
    p.rail(s, 0.3, s.l - 0.3, TOP, 0.25, LIGHT, { post: 3.4 });
  });
  p.flat(body, TOP - 0.05, GREY);
  for (const e of [-1, 1]) {
    const tower = rect(Math.min(e * 7, e * 12.4), -30.7, Math.max(e * 7, e * 12.4), -25.4);
    p.each(tower, (s, to) => {
      if (to === 's') return;
      const inner = to === (e > 0 ? 'w' : 'e'), c = s.l / 2;
      if (!inner) { below(s, [c]); }
      above(s, [c], BEAM, { small: false });
      if (to === 'n') { s.disc(c, 12.35, 0.62, 0.1, KIND.PLASTER, PALE); s.disc(c, 12.35, 0.45, 0.14, KIND.PLASTER, [120, 110, 98]); }
      if (to === 'n') for (const t of [0.75, s.l - 0.75]) { p.column(s, t, 0.62, BELT, BEAM, 0.45, PALE); p.box(...s.at(t, 0.62), BELT - 6.3 + 5.8, BELT, 0.72, 0.72, KIND.STONE, OCHRE); }
      if (!inner) { p.rail(s, 1.4, s.l - 1.4, BELT, 0.5, PALE, { post: 9 }); }
      crown(s, BEAM, TOP - BEAM, to === 'n' ? 1.15 : 0.3);
      // The attic: a square block with a grey panel in each side, its cornice, and the ribbed dome.
      p.storey(s, 0, s.l, TOP, 20.2, { tone: OCHRE }); s.strip(-0.1, s.l + 0.1, TOP, TOP + 0.9, 0.35, KIND.PLASTER, LIGHT);
      s.pane(c - 0.95, c + 0.95, 17.75, 19.15, 0.05, KIND.PLASTER, LIGHT); s.pane(c - 0.78, c + 0.78, 17.9, 19.0, 0.08, KIND.PAINT, [120, 138, 136]);
      for (const t of [0.35, s.l - 0.35]) s.strip(t - 0.35, t + 0.35, TOP + 0.9, 20.2, 0.12, KIND.PLASTER, LIGHT);
    });
    p.band(tower, 0.22, 19.75, 19.95, LIGHT); p.band(tower, 0.55, 19.95, 20.35, LIGHT);
    const mid = [e * 9.7, -28.05], eight = (r, c) => [[-r, -c], [-c, -r], [c, -r], [r, -c], [r, c], [c, r], [-c, r], [-r, c]].map(([a, b]) => [mid[0] + a, mid[1] + b]);
    p.walls(p.wider(tower, 0.4), 20.35, 21.1, KIND.SHEET, [186, 192, 196], eight(2.4, 1.9)); p.lid(p.wider(tower, 0.5), 20.34, KIND.PAINT, GREY);
    p.dome(eight(2.4, 1.9), mid, 21.1, 2.75, KIND.TILES, SLATE, { sharp: true, end: 0.2, rows: 6 });
    for (const q of eight(2.45, 1.95)) for (let j = 0; j < 6; j++) { const at = k => { const a = k / 6 * Math.acos(0.2), h = Math.cos(a); return P(mid[0] + (q[0] - mid[0]) * h, mid[1] + (q[1] - mid[1]) * h, 21.16 + 2.75 * Math.sin(a) / Math.sin(Math.acos(0.2))); }, a = at(j), b = at(j + 1), n = [(q[1] - mid[1]) * 0.045, -(q[0] - mid[0]) * 0.045]; m.quad([a[0] - n[0], a[1], a[2] - n[1]], [a[0] + n[0], a[1], a[2] + n[1]], [b[0] + n[0], b[1], b[2] + n[1]], [b[0] - n[0], b[1], b[2] - n[1]], KIND.PAINT, null, [172, 178, 182]); }
    p.lathe(...mid, 23.8, [[0.62, 0], [0.5, 0.2], [0.22, 0.35], [0.3, 0.6], [0.34, 0.75], [0.12, 1.0], [0.2, 1.25], [0.07, 1.5], [0.05, 1.8], [0.045, 7.4], [0.12, 7.45], [0.1, 7.7], [0.02, 7.8]], KIND.PAINT, GREY, 10);
  }
  // The loggia: four columns, three doors behind them, the name on the beam.
  const front = p.side([-7, -30.7], [7, -30.7]), back = p.side([-7, -27], [7, -27]);
  p.lid(rect(-7, -31, 7, -26.9), BELT, KIND.STONE, PALE); p.lid(rect(-7, -31, 7, -26.9), BEAM, KIND.PLASTER, LIGHT);
  p.storey(back, 0, 14, BELT, BEAM, { at: [2.7, 7, 11.3], tone: OCHRE, half: 0.85, sill: BELT + 0.1, head: 9.7, round: true, trim: 0.26, trimTone: LIGHT, key: true, sash, panes: [4, 6] });
  for (const t of [0.8, 4.85, 9.15, 13.2]) { p.pilaster(back, t, 0.36, BELT, BEAM, 0.14, LIGHT); p.column(front, t + (t < 7 ? 0.25 : -0.25), -0.1, BELT, BEAM, 0.43, PALE); }
  p.entablature(front, 0, 14, BEAM, TOP - BEAM, 0.45, OCHRE, { step: 0.7, reach: 0.62 });
  p.letters(front, 'HRVATSKO NARODNO KAZALIŠTE', 7, BEAM + 1.08, 0.58, 0.47, DARK, { gap: 1.9, wide: 0.82 });
  p.rail(front, 0, 14, TOP, 0.35, LIGHT, { post: 3.5 });
  p.lid(rect(-7, -31, 7, -25.4), TOP, KIND.PAINT, GREY);
  // Below it the wall and the porch: a carriage way under three arches, a terrace on its roof.
  p.storey(front, 0, 14, -1.5, BELT, { at: [2.2, 7, 11.8], kind: KIND.STONE, tone: OCHRE, half: 1.0, sill: -1, head: 3.1, round: true, glass: KIND.PAINT, sash: DARK, deep: 0.8 });
  const porch = [[-6.6, -30.9], [-4.3, -34.6], [4.3, -34.6], [6.6, -30.9]];
  for (const [i, half] of [[0, 1.55], [1, 1.95], [2, 1.55]]) {
    const s = p.side(porch[i], porch[i + 1]), c = s.l / 2;
    p.storey(s, 0, s.l, -1.5, BELT - 0.6, { at: [c], kind: KIND.PLASTER, tone: OCHRE, half, sill: -1.4, head: 5.0 - half, round: true, glass: KIND.PAINT, sash: [66, 54, 40], deep: 0.75, trim: 0.32, trimTone: PALE, key: true });
    for (const t of [c - half - 0.42, c + half + 0.42]) p.column(s, t, 0.3, 0.1, 3.4, 0.3, PALE, { order: 'plain' });
    for (const t of [0.05, s.l - 0.05]) p.column(s, t, 0.35, 0.3, 5.5, 0.4, PALE, { order: 'plain' });
    s.strip(-0.35, s.l + 0.35, BELT - 0.6, BELT, 0.55, KIND.PLASTER, PALE); p.rail(s, 0, s.l, BELT, 0.35, PALE, { post: s.l });
  }
  p.lid(p.wider(porch, 0.5), BELT, KIND.STONE, PALE);
  for (const q of [porch[1], porch[2]]) { p.lathe(...q, BELT + 0.95, [[0.5, 0], [0.42, 0.3], [0.16, 0.6], [0.1, 1.0], [0.07, 2.6], [0.16, 2.7]], KIND.PAINT, [34, 34, 36], 8); p.lathe(...q, BELT + 3.6, [[0.05, 0], [0.24, 0.12], [0.31, 0.33], [0.24, 0.54], [0.03, 0.64]], KIND.LAMP, undefined, 10); }
  for (let k = 0; k < 4; k++) p.box(0, -30.4, -1, 0.14 + k * 0.14, 6.2 - k * 0.3, 5.6 - k * 0.3, KIND.STONE, PALE);
  // The arms of the kingdom between trumpeters, and figures along the balustrades.
  p.figure(-1.75, -31, TOP + 0.95, 2.1, GREY, { arm: 0.9 }); p.figure(1.75, -31, TOP + 0.95, 2.1, GREY, { arm: 0.9 }); p.box(0, -31, TOP + 0.6, TOP + 1.2, 2.4, 0.45, KIND.PLASTER, PALE);
  { const s = p.side([-1, -31.2], [1, -31.2]); s.disc(1, TOP + 2.3, 0.85, 0, KIND.PLASTER, GREY); s.disc(1, TOP + 3.25, 0.45, 0.02, KIND.PLASTER, GREY); }
  for (const e of [-1, 1]) for (const [u, w, a, b] of [[6.6, -31, 0, -1], [18, -25.3, 0, -1], [14, -25.7, 0, -1], [18.3, -15, 1, 0]]) p.figure(e * u, w, TOP + 1, 1.9, GREY, { a: a * e, b, arm: 0.4 });

  // ---- The low galleries beside the auditorium.
  for (const e of [-1, 1]) {
    const wing = rect(Math.min(e * 10, e * 16.6), -14.3, Math.max(e * 10, e * 16.6), 1.3);
    p.each(wing, (s, to) => {
      if (to !== (e > 0 ? 'e' : 'w')) return;
      const at = p.bays(0, s.l, 5);
      below(s, at); above(s, at, 10.1, { half: 0.7, head: 8.6 });
      for (const t of [0.3, ...at.slice(1).map((t, i) => (t + at[i]) / 2), s.l - 0.3]) p.pilaster(s, t, 0.27, BELT, 10.1, 0.13, LIGHT);
      crown(s, 10.1, 1.5, 0.15); p.rail(s, 0, s.l, 11.6, 0.2, LIGHT);
    });
    p.flat(wing, 11.6, GREY);
  }
  // ---- Two pavilions with paired columns on each flank, and the wing of the stage between them.
  for (const e of [-1, 1]) for (const [w0, w1] of [[1.3, 6.9], [21.9, 27.4]]) {
    const pav = rect(Math.min(e * 12, e * 20.5), w0, Math.max(e * 12, e * 20.5), w1);
    p.each(pav, (s, to) => {
      const outer = to === (e > 0 ? 'e' : 'w'), c = s.l / 2;
      if (!outer) { p.storey(s, 0, s.l, -1.5, TOP, { tone: OCHRE }); crown(s, BEAM, TOP - BEAM, 0.1); s.strip(0, s.l, TOP, TOP + 0.95, 0.25, KIND.PLASTER, LIGHT); return; }
      below(s, [c], { half: 0.85, sill: 0.3, head: 3.3, glass: KIND.PAINT, sash: [70, 52, 34], ledge: 0 }); above(s, [c], BEAM, { small: false, half: 0.7 });
      for (const t of [0.5, 1.55, s.l - 1.55, s.l - 0.5]) p.column(s, t, 0.62, BELT, BEAM, 0.38, PALE);
      for (const t of [1.02, s.l - 1.02]) s.strip(t - 1.0, t + 1.0, -1.5, BELT, 1.05, KIND.STONE, OCHRE);
      crown(s, BEAM, TOP - BEAM, 1.1); s.strip(0, s.l, TOP, TOP + 0.35, 0.6, KIND.PLASTER, LIGHT); p.rail(s, 0.2, s.l - 0.2, TOP + 0.3, 0.35, LIGHT, { post: 2.6 });
    });
    p.flat(pav, TOP, GREY);
  }
  for (const e of [-1, 1]) {
    const wing = rect(Math.min(e * 12, e * 19.9), 6.9, Math.max(e * 12, e * 19.9), 21.9);
    p.each(wing, (s, to) => {
      if (to !== (e > 0 ? 'e' : 'w')) return;
      const at = p.bays(0.3, s.l - 0.3, 5);
      below(s, at); above(s, at, 12.6, { half: 0.72, head: 9.2 });
      for (const t of [0.3, ...at.slice(1).map((t, i) => (t + at[i]) / 2), s.l - 0.3]) p.pilaster(s, t, 0.3, BELT, 12.6, 0.16, LIGHT);
      crown(s, 12.6, 2.3, 0.15); p.rail(s, 0, s.l, 14.9, 0.2, LIGHT);
    });
    p.flat(wing, 14.9, GREY);
  }
  // ---- The back, to the south: storeys of plain windows, its middle under a gable.
  const end = rect(-19.4, 27.4, 19.4, 33.5), gable = rect(-8, 27.4, 8, 34.5);
  for (const [ring, n, top] of [[end, 0, 15], [gable, 5, 15]]) p.each(ring, (s, to) => {
    if (to === 'n' || (ring === gable && to !== 's')) { if (ring === gable && to !== 'n') p.storey(s, 0, s.l, -1.5, top, { tone: OCHRE }); return; }
    const at = n ? p.bays(0.6, s.l - 0.6, n) : to === 's' ? [2, 5, 8.6, s.l - 8.6, s.l - 5, s.l - 2] : p.bays(0, s.l, 2);
    below(s, at); above(s, at, 12.7, { half: 0.66, head: 9.0 });
    for (const t of [0.4, s.l - 0.4]) p.pilaster(s, t, 0.36, BELT, 12.7, 0.16, LIGHT);
    crown(s, 12.7, 2.3, 0.15); if (ring === end) p.rail(s, 0, s.l, 15, 0.2, LIGHT);
  });
  p.flat(end, 15, GREY);
  p.hip(-8, 23, 8, 34.5, 15, 3.2, KIND.SHEET, COPPER, { over: 0.4, gable: [true, true], wall: OCHRE });

  // ---- The auditorium: a round wall behind the foyers, its copper dome and the lantern on it.
  const drum = [[-12.8, 5.5], [-12.8, -5.6], ...Array.from({ length: 13 }, (_, i) => { const a = (i + 1) / 14 * Math.PI; return [0.15 - 12.95 * Math.cos(a), -5.6 - 10.4 * Math.sin(a)]; }), [13.1, -5.6], [13.1, 5.5]];
  p.walls(drum, 10, 17, KIND.PLASTER, OCHRE); p.band(drum, 0.12, 14.4, 14.6, LIGHT); p.band(drum, 0.3, 16.6, 16.8, LIGHT); p.band(drum, 0.5, 16.8, 17.15, LIGHT);
  p.dome(p.wider(drum, 0.3), [0.15, -4], 17.15, 7.0, KIND.SHEET, COPPER, { rows: 8, end: 0.17 });
  const lantern = Array.from({ length: 8 }, (_, i) => [0.2 + 2.0 * Math.sin(i * Math.PI / 4 + 0.39), -4 - 2.0 * Math.cos(i * Math.PI / 4 + 0.39)]);
  p.walls(lantern, 23.8, 25.6, KIND.LIGHTS); p.band(lantern, 0.3, 25.5, 25.75, GREY); p.dome(p.wider(lantern, 0.15), [0.2, -4], 25.75, 1.35, KIND.PAINT, GREY, { sharp: true, end: 0.15, rows: 4 });
  p.lathe(0.2, -4, 27.05, [[0.28, 0], [0.12, 0.3], [0.2, 0.55], [0.03, 1.6]], KIND.PAINT, GREY, 8);
  // ---- The house of the stage over all of it, its roof of copper with a dark flat top.
  const stage = rect(-13.2, 5.5, 13.5, 23.3), over = rect(-7.9, 10.9, 8.2, 18), knee = rect(-10.9, 7.9, 11.2, 20.9);
  p.each(stage, (s, to) => {
    p.storey(s, 0, s.l, 11, 23, { tone: OCHRE, at: to === 'n' ? [] : p.bays(0.8, s.l - 0.8, to === 's' ? 7 : 4), half: 0.8, sill: 18.4, head: 20.4, round: true, trim: 0.25, trimTone: LIGHT, sash: [120, 112, 96], panes: [2, 3] });
    for (const t of [0.6, s.l / 2, s.l - 0.6]) if (to !== 'n') p.pilaster(s, t, 0.45, 17, 22.4, 0.16, LIGHT);
    s.strip(-0.15, s.l + 0.15, 22.4, 22.7, 0.25, KIND.PLASTER, LIGHT); s.strip(-0.5, s.l + 0.5, 22.7, 23.15, 0.6, KIND.PLASTER, LIGHT); p.under(s, -0.5, s.l + 0.5, 22.7, 0.6, LIGHT);
  });
  p.walls(p.wider(stage, 0.45), 23.15, 28.4, KIND.SHEET, COPPER, knee); p.walls(knee, 28.4, 30.7, KIND.SHEET, COPPER, over);
  p.band(over, 0.35, 30.6, 30.85, [70, 78, 80]); p.lid(over, 30.8, KIND.PAINT, [86, 92, 92]);
  p.each(over, s => { for (let t = 0.2; t < s.l; t += 0.8) s.strip(t - 0.04, t + 0.04, 30.8, 31.9, 0.05, KIND.PAINT, [70, 78, 80]); p.bar(s, 0, s.l, 31.85, 31.97, 0.05, 0.05, [70, 78, 80], KIND.PAINT); });
  for (const [u, w] of [[-12.9, 5.8], [13.2, 5.8], [-12.9, 23], [13.2, 23], [-4.6, 5.8], [4.9, 5.8]]) p.lathe(u, w, 23.1, [[0.62, 0], [0.62, 0.7], [0.45, 0.9], [0.4, 2.3], [0.56, 2.5], [0.46, 2.8], [0.2, 3.5], [0.26, 3.8], [0.03, 4.3]], KIND.PAINT, [146, 164, 168], 8);
}
