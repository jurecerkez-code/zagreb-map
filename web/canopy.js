// The woods from the air. OpenStreetMap maps 144,878 single trees and rows (web/veg.js); its woods, parks and orchards are
// only areas. Where the visitor looks, those areas are filled with crowns: a tree to a cell of the 16 m mask, none where a
// mapped tree stands already and none in a cell at the area's edge, where a house or a street may begin. A type, not a
// survey, as the facades are; farther off the ground itself is painted as crowns (app.js crowns).
// The gardens between the houses are on no map, but the City's orthophoto shows them: where its mean is green, a cell with
// no building and no street in it may take a small tree (gardenShare).
const PER = { forest: 1, wood: 1, scrub: 0.5, orchard: 0.8, park: 0.3, garden: 0.2 };        // the share of the cells with a tree
const TALL = { forest: 1.75, wood: 1.65, scrub: 0.6, orchard: 0.55, park: 1.25, garden: 0.7 };  // against a street tree
const CLOSE = 26, UNDER = 14;                  // cells: this near a wood has a second tree between every four, and bushes under them
export const GARDEN = 255;                     // the class of a cell no map calls green
const hash = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };

// The cells of the mask within `reach` of (x, z) that take a tree, nearest first, `cap` at most: [cell, class] pairs in one
// flat array. mask: a byte a cell, 0 or 1 + the class; m: { w, h, cell, x0, z0 }; taken(cell): a mapped tree is there; crown(cell): what the
// picture shows (parseCrowns), of which `share` are planted, the wide ones first, so that the cap reaches as far as the view.
// In a wood near by a cell given as w x h more than it is means the tree between it and the next ones east and south, and
// two and three times as much a bush in it: none in a cell a way runs through (lane).
export function woodCells({ mask, m, classes, x, z, reach, cap, taken = () => false, garden = null, crown = () => undefined, share = 1, lane = null }) {
  const per = classes.map(c => PER[c] ?? 0), dense = [false, ...classes.map(c => c === 'forest' || c === 'wood')], ci = Math.round((x - m.x0) / m.cell), cj = Math.round((z - m.z0) / m.cell), n = Math.ceil(reach / m.cell), out = [];
  const at = (i, j) => (i < 0 || j < 0 || i >= m.w || j >= m.h ? 0 : mask[j * m.w + i]);
  // ring by ring, so that a full house leaves out the farthest
  for (let r = 0; r <= n && out.length < cap * 2; r++) {
    for (let k = 0; k < Math.max(1, 8 * r) && out.length < cap * 2; k++) {
      const s = Math.floor(k / (2 * r || 1)), t = k % (2 * r || 1);
      const i = ci + (s === 0 ? -r + t : s === 1 ? r : s === 2 ? r - t : -r), j = cj + (s === 0 ? -r : s === 1 ? -r + t : s === 2 ? r : r - t);
      const v = at(i, j), cell = j * m.w + i;
      if (i < 0 || j < 0 || i >= m.w || j >= m.h) continue;
      const seen = crown(cell);
      if (seen !== undefined) {                            // the picture knows: a tree where it shows one, none where not
        if (seen && hash(cell, 1) < share * (0.5 + seen.r / 8)) out.push(cell, v ? v - 1 : GARDEN);
        if (seen && r <= CLOSE && dense[v] && at(i + 1, j) === v && at(i, j + 1) === v && at(i + 1, j + 1) === v
          && [1, m.w, m.w + 1].every(k => crown(cell + k))) out.push(cell + m.w * m.h, v - 1);
        if (seen && lane && r <= UNDER && dense[v] && !lane[cell]) out.push(cell + 2 * m.w * m.h, v - 1, cell + 3 * m.w * m.h, v - 1);
        continue;
      }
      if (!v && garden && i >= 0 && j >= 0 && i < m.w && j < m.h) {
        if (hash(cell, 1) < 0.62 * garden(cell) && !taken(cell)) out.push(cell, GARDEN);
        continue;
      }
      if (!v || !per[v - 1]) continue;
      if (hash(cell, 1) >= per[v - 1] || !at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1) || taken(cell)) continue;
      out.push(cell, v - 1);
      // A wood the picture was not read for, near by: a tree every eight metres.
      if (dense[v] && r <= CLOSE) for (const k of [4, 5, 6]) if (hash(cell, 20 + k) < 0.9) out.push(cell + k * m.w * m.h, v - 1);
    }
  }
  return out;
}

// What the City's picture shows of single crowns round the centre (pipeline/s27_squares.py canopy.bin.gz). at(cell) of the
// mask: undefined where it was not read, null where no tree stands, else { x, z, r }, the crown's middle and radius.
export function parseCrowns(buf, m) {
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== 0x31504e43) throw new Error('not the crowns');        // 'CNP1'
  const [i0, j0, w, h] = [4, 8, 12, 16].map(o => v.getInt32(o, true));
  if (buf.byteLength !== 20 + 2 * w * h) throw new Error(`the crowns are ${buf.byteLength} bytes`);
  const wide = new Uint8Array(buf, 20, w * h), where = new Uint8Array(buf, 20 + w * h, w * h);
  return cell => {
    const i = cell % m.w - i0, j = Math.floor(cell / m.w) - j0;
    if (i < 0 || j < 0 || i >= w || j >= h) return undefined;
    const k = j * w + i, r = wide[k];
    if (r === 255) return undefined;
    if (!r) return null;
    return { x: m.x0 + (cell % m.w - 0.5 + ((where[k] & 15) + 0.5) / 16) * m.cell, z: m.z0 + (Math.floor(cell / m.w) - 0.5 + ((where[k] >> 4) + 0.5) / 16) * m.cell, r: r / 10 };
  };
}

// How much of the ground is garden where the photograph's 40 m mean is (r, g, b), roofs and streets mixed in: red where
// the town is dense, grey and bright over yards of concrete, dark and at least as green as red over gardens.
const ramp = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
export const gardenShare = (r, g, b) => { const top = Math.max(1, r, b); return ramp(0.95, 1.02, g / top) * ramp(104, 88, Math.max(top, g)); };

// The cells of the mask a street, a lane or a rail runs through. ways: { o, c } into pts, [x, z] a point.
export function streetCells(ways, pts, m) {
  const on = new Uint8Array(m.w * m.h);
  for (const w of ways) {
    for (let k = w.o; k < w.o + w.c - 1; k++) {
      const ax = pts[2 * k], az = pts[2 * k + 1], dx = pts[2 * k + 2] - ax, dz = pts[2 * k + 3] - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (m.cell / 2)));
      for (let i = 0; i <= n; i++) {
        const c = Math.round((ax + dx * i / n - m.x0) / m.cell), r = Math.round((az + dz * i / n - m.z0) / m.cell);
        if (c >= 0 && r >= 0 && c < m.w && r < m.h) on[r * m.w + c] = 1;
      }
    }
  }
  return on;
}

// mapped: Float32Array of [x, y, z] a mapped tree; material: the one the mapped trees are drawn with, in the real look.
export function makeCanopy({ THREE, mask, m, classes, mapped, material, surfaceAt, cap = 16000, crown = () => undefined, scaleOf = null }) {
  const plane = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.getAttribute('position')); g.setAttribute('uv', plane.getAttribute('uv'));
  const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const off = attr('iOffset', 3), scale = attr('iScale', 1), colour = attr('iColor', 3), phase = attr('iPhase', 1);
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'canopy'; mesh.frustumCulled = false; mesh.visible = false;
  const cellOf = (x, z) => Math.round((z - m.z0) / m.cell) * m.w + Math.round((x - m.x0) / m.cell);
  const taken = new Set(), take = at => { for (let i = 0; i < at.length; i += 3) taken.add(cellOf(at[i], at[i + 2])); };
  take(mapped);
  const tall = classes.map(c => TALL[c] ?? 1);
  // Under a closed roof of leaves the picture shows no single crown: there the cells' own order would show, so they are strewn.
  const dense = classes.map(c => c === 'forest' || c === 'wood'), apart = v => (dense[v] ? 0.5 : 0.8);
  // Young woods are scrub or heath on the map: the same there, where a crown stands on every side.
  const wild = classes.map(c => c === 'scrub' || c === 'heath' || c === 'grassland'), closed = cell => [1, -1, m.w, -m.w].every(k => crown(cell + k));
  // The tree in the middle of four that the picture shows, with a crown a little less wide than theirs.
  const bush = (cell, k) => ({ x: m.x0 + (cell % m.w + hash(cell, 7 + k) - 0.5) * m.cell, z: m.z0 + (Math.floor(cell / m.w) + hash(cell, 9 + k) - 0.5) * m.cell, r: 0, s: 0.17 + 0.12 * hash(cell, 11 + k) });
  // The three more to a cell of a wood that was never read: a quarter on, east, south and both.
  const more = (cell, k) => ({ x: m.x0 + (cell % m.w + (k === 5 ? 0 : 0.5) + 0.5 * (hash(cell, 21 + k) - 0.5)) * m.cell, z: m.z0 + (Math.floor(cell / m.w) + (k === 4 ? 0 : 0.5) + 0.5 * (hash(cell, 24 + k) - 0.5)) * m.cell, r: 0, s: 1.7 * (0.72 + 0.45 * hash(cell, 27 + k)) });
  const between = cell => {
    const four = [0, 1, m.w, m.w + 1].map(k => crown(cell + k)), mean = f => four.reduce((n, t) => n + f(t), 0) / 4;
    return { x: mean(t => t.x), z: mean(t => t.z), r: 0.8 * mean(t => t.r) };
  };
  let last = null, garden = null, lane = null, planted = 0, bare = null;
  return {
    mesh,
    // How often it was planted, and what stands: x, y, z, the scale and the phase of tree k.
    get planted() { return planted; },
    tree: k => [off.array[3 * k], off.array[3 * k + 1], off.array[3 * k + 2], scale.array[k], phase.array[k]],
    get count() { return g.instanceCount; },
    // Look at (x, z) from `dist` metres: plant again once the view has moved by a good part of what it shows.
    look(x, z, dist, on) {
      mesh.visible = on && g.instanceCount > 0;
      if (!on) return;
      const reach = Math.min(3400, Math.max(700, dist * 1.7));
      if (last && Math.hypot(x - last.x, z - last.z) < last.reach * 0.22 && reach < last.reach * 1.35 && reach > last.reach * 0.55) return;
      last = { x, z, reach };
      const cells = woodCells({ mask, m, classes, x, z, reach, cap, taken: c => taken.has(c), garden, lane, crown, share: Math.max(1e-3, Math.min(2, cap / (0.55 * Math.PI * (reach / m.cell) ** 2))) });
      let n = 0;
      for (let i = 0; i < cells.length; i += 2) {
        const cell = cells[i], v = cells[i + 1], layer = Math.floor(cell / (m.w * m.h)), own = cell % (m.w * m.h), seen = !layer ? crown(cell) : layer < 2 ? between(own) : layer < 4 ? bush(own, layer) : more(own, layer), wood = seen && !layer && (dense[v] || (wild[v] && closed(cell))) ? 0.55 * m.cell : 0, px = seen ? seen.x + wood * (hash(cell, 2) - 0.5) : m.x0 + (cell % m.w + apart(v) * (hash(cell, 2) - 0.5)) * m.cell, pz = seen ? seen.z + wood * (hash(cell, 3) - 0.5) : m.z0 + (Math.floor(cell / m.w) + apart(v) * (hash(cell, 3) - 0.5)) * m.cell;
        if (bare?.(px, pz)) continue;
        const k = n++, s = seen?.s ?? (seen && scaleOf ? scaleOf(cell, seen.r * 10) : (v === GARDEN ? 0.62 : tall[v]) * (0.8 + 0.4 * hash(cell, 4))), h = 0.86 + 0.2 * hash(cell, 5);
        off.array[3 * k] = px; off.array[3 * k + 1] = surfaceAt(px, pz); off.array[3 * k + 2] = pz;
        scale.array[k] = s; phase.array[k] = hash(cell, 6);
        colour.array[3 * k] = h; colour.array[3 * k + 1] = h * 1.04; colour.array[3 * k + 2] = h * 0.92;
      }
      g.instanceCount = n;
      for (const a of [off, scale, colour, phase]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      planted++;
      mesh.visible = n > 0;
    },
    // Where nothing grows, whatever the mask or the photograph says: on(x, z), the pitches (web/sport.js).
    bare(on) { bare = on; last = null; },
    // The crowns of the towns past the centre, once somebody has gone there: at(cell) as parseCrowns gives it.
    beyond(at) { const near = crown; crown = cell => { const seen = near(cell); return seen === undefined ? at(cell) : seen; }; last = null; },
    // More trees of the map, x, y, z each: where one stands none is planted.
    taken(at) { take(at); last = null; },
    // The ground has moved: every tree is put on it anew at the next look.
    again() { last = null; },
    // What the gardens are read from, once it is all in: the photograph's means ({ w, h, rgba, x0, z0, cell }) and the streets.
    gardens({ photo, ways, pts }) {
      const street = lane = streetCells(ways, pts, m), known = new Map();
      garden = cell => {
        if (known.has(cell)) return known.get(cell);
        const x = m.x0 + (cell % m.w) * m.cell, z = m.z0 + Math.floor(cell / m.w) * m.cell;
        const i = Math.round((x - photo.x0) / photo.cell), j = Math.round((z - photo.z0) / photo.cell), o = 4 * (j * photo.w + i);
        let share = 0;
        if (i >= 0 && j >= 0 && i < photo.w && j < photo.h && !street[cell] && photo.rgba[o + 3] > 127) {
          share = gardenShare(photo.rgba[o], photo.rgba[o + 1], photo.rgba[o + 2]);
        }
        known.set(cell, share);
        return share;
      };
      last = null;
    },
  };
}
