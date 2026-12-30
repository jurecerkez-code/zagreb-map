// The houses in the order a frame needs them. A tile of 1.2 km holds up to 60,000 triangles, and most of them are drawn
// for nothing: they lie beside the view, or are smaller than a pixel. The worker sorts a tile's index list by place (a
// grid of cells, a house whole in one) and in each cell by size (graded, below); the page then draws, of each cell in
// view, only what is large enough at its distance (drawGraded). No list is made or sent again for it: a cell's part is a
// run of the same list.
//
// Size: a house's slivers, dormers, steps and short walls, count by their own area as long as all of them together are no
// more than SHARE of its surface and than HEAP of the largest: a wing whose roof the City drew in a hundred small pieces is
// no sliver. The rest is its body and goes as one, when the whole house is a speck. So no house gets holes, and a dome of
// small panes stays a dome.
export const CELLS = 3, SHARE = 0.15, HEAP = 6;
export const SIZES = [512, 128, 64, 32, 16, 8, 4, 2, 1];     // m²: a class holds what is at least this large; the last one, all that is less
const CLASSES = SIZES.length + 1, RUN = CLASSES + 1;    // of each cell: where its run starts, then where each class ends

// pos: a tile's corners (decimetres), bld: whose they are, idx: its triangles, ground: how high each house stands (decimetres).
// Sorts idx in place. runs: RUN numbers a cell; boxes: the cell's least and greatest x and z, its highest ground and its
// highest house over its ground (decimetres), an empty cell the wrong way round.
export function graded(pos, bld, idx, ground, size = 12000) {
  const nB = ground.length;
  const n = idx.length / 3, area = new Float32Array(n), total = new Float32Array(nB), cx = new Float32Array(nB), cz = new Float32Array(nB), many = new Uint32Array(nB);
  for (let i = 0; i < n; i++) {
    const a = 3 * idx[3 * i], b = 3 * idx[3 * i + 1], c = 3 * idx[3 * i + 2], own = bld[idx[3 * i]];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    area[i] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 200;
    total[own] += area[i]; many[own]++; cx[own] += pos[a]; cz[own] += pos[a + 2];
  }
  // How much of each house is in the classes from the smallest up, so that a class knows whether it may go by itself.
  const classOf = m2 => { let k = 0; while (k < SIZES.length && m2 < SIZES[k]) k++; return k; };
  const own = new Uint8Array(n), sum = new Float32Array(nB * CLASSES);
  for (let i = 0; i < n; i++) { own[i] = classOf(area[i]); sum[bld[idx[3 * i]] * CLASSES + own[i]] += area[i]; }
  const least = new Uint8Array(nB), body = new Uint8Array(nB);
  for (let b = 0; b < nB; b++) {
    let k = CLASSES, gone = 0;                     // from class `least` on, all that is smaller may go by itself
    while (k > 1 && gone + sum[b * CLASSES + k - 1] <= Math.min(SHARE * total[b], HEAP * SIZES[k - 2])) gone += sum[b * CLASSES + --k];
    least[b] = k; body[b] = classOf(1.5 * total[b]);      // a third of a pixel of it is left to see when it goes
  }
  const at = v => Math.min(CELLS - 1, Math.max(0, Math.floor(v / size * CELLS)));
  const key = new Uint16Array(n), count = new Uint32Array(CELLS * CELLS * CLASSES + 1), boxes = new Int16Array(CELLS * CELLS * 6);
  for (let c = 0; c < CELLS * CELLS; c++) boxes.set([32767, 32767, -32768, -32768, -32768, 0], 6 * c);
  for (let i = 0; i < n; i++) {
    const b = bld[idx[3 * i]], cell = at(cz[b] / many[b]) * CELLS + at(cx[b] / many[b]);
    key[i] = cell * CLASSES + (own[i] >= least[b] ? own[i] : Math.min(own[i], body[b]));
    count[key[i] + 1]++;
    const q = 6 * cell;
    if (ground[b] > boxes[q + 4]) boxes[q + 4] = ground[b];
    for (let k = 0; k < 3; k++) {
      const v = 3 * idx[3 * i + k], x = pos[v], y = pos[v + 1], z = pos[v + 2];
      if (x < boxes[q]) boxes[q] = x; if (z < boxes[q + 1]) boxes[q + 1] = z; if (x > boxes[q + 2]) boxes[q + 2] = x; if (z > boxes[q + 3]) boxes[q + 3] = z;
      if (y > boxes[q + 5]) boxes[q + 5] = y;
    }
  }
  for (let k = 0; k < count.length - 1; k++) count[k + 1] += count[k];
  const runs = new Uint32Array(CELLS * CELLS * RUN), old = idx.slice(), next = count.slice();
  for (let c = 0; c < CELLS * CELLS; c++) for (let k = 0; k < RUN; k++) runs[c * RUN + k] = 3 * count[c * CLASSES + k];
  for (let i = 0; i < n; i++) { const o = 3 * next[key[i]]++; idx[o] = old[3 * i]; idx[o + 1] = old[3 * i + 1]; idx[o + 2] = old[3 * i + 2]; }
  return { runs, boxes };
}

// What a camera sees, for runsIn: the planes of its frustum, where it is, and how many m² a pixel covers a metre away
// (or, for a camera without perspective, anywhere). m: projection times view, by columns; e5: the projection's sixth
// number, one over the tangent of half its field; high: how many pixels high the picture is.
export function viewFrom(m, [x, y, z], e5, high, flat = false) {
  const planes = new Float64Array(24);
  for (let p = 0; p < 6; p++) {
    const row = p >> 1, s = p & 1 ? -1 : 1;
    for (let k = 0; k < 4; k++) planes[4 * p + k] = m[4 * k + 3] + s * m[4 * k + row];
  }
  return { planes, x, y, z, eye: [x, y, z], flat, m2: (2 / (e5 * high)) ** 2 };
}

// What the houses round an eye in the street hide of the town behind them. top(x, z): how high (metres, as y) a house stands
// there; -Infinity where there is none and where nobody knows. Round the eye, a ray every 360/RAYS degrees: how steep
// (metres up a metre away) the highest house on it stands. Null for an eye inside a house, which sees through its walls.
const RAYS = 512;
export function horizonFrom(top, x, y, z, reach, out = new Float32Array(RAYS)) {
  if (top(x, z) > y) return null;
  for (let i = 0; i < RAYS; i++) {
    const a = (i + 0.5) / RAYS * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    let best = -1;
    for (let d = 1; d < reach; d += Math.max(0.6, 0.03 * d)) { const t = (top(x + c * d, z + s * d) - y) / d; if (t > best) best = t; }
    out[i] = best;
  }
  return out;
}
// Whether all of a box on the ground, up to `high`, lies under that horizon.
export function hides(horizon, [x, y, z], x0, z0, x1, z1, high) {
  const away = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));
  if (away < 1) return false;
  const steep = (high - y) / away + 0.01, mid = Math.atan2((z0 + z1) / 2 - z, (x0 + x1) / 2 - x);
  let from = 0, to = 0;
  for (let k = 0; k < 4; k++) {
    let a = Math.atan2((k & 1 ? z1 : z0) - z, (k & 2 ? x1 : x0) - x) - mid;
    a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
    if (a < from) from = a; if (a > to) to = a;
  }
  for (let i = Math.floor((mid + from) / (2 * Math.PI) * RAYS) - 1, e = Math.floor((mid + to) / (2 * Math.PI) * RAYS) + 1; i <= e; i++) if (horizon[(i % RAYS + RAYS) % RAYS] < steep) return false;
  return true;
}

// The runs [start, count, …] of a tile's list that the view needs. at: the tile's corner (x, z, metres); low: the least height
// of anything in it. The view says how high the relief is drawn, how far above its place a house may be (lift, the film),
// how many pixels a triangle has to cover (limit), and what the houses near by hide (horizon). Runs that touch are one.
export function runsIn({ runs, boxes }, view, at, low, out = []) {
  out.length = 0;
  const { planes, x, y, z } = view;
  for (let c = 0; c < CELLS * CELLS; c++) {
    const b = 6 * c, x0 = at[0] + boxes[b] / 10, x1 = at[0] + boxes[b + 2] / 10, z0 = at[1] + boxes[b + 1] / 10, z1 = at[1] + boxes[b + 3] / 10;
    if (x0 > x1) continue;
    const high = Math.max(0, boxes[b + 4] / 10 * view.relief) + boxes[b + 5] / 10 + view.lift + 2;
    let seen = true;
    for (let p = 0; p < 24 && seen; p += 4) seen = planes[p] * (planes[p] > 0 ? x1 : x0) + planes[p + 1] * (planes[p + 1] > 0 ? high : low) + planes[p + 2] * (planes[p + 2] > 0 ? z1 : z0) + planes[p + 3] >= 0;
    if (!seen || view.horizon && hides(view.horizon, view.eye, x0, z0, x1, z1, high)) continue;
    const dx = Math.max(x0 - x, x - x1, 0), dy = Math.max(low - y, y - high, 0), dz = Math.max(z0 - z, z - z1, 0);
    const least = view.limit * view.m2 * (view.flat ? 1 : dx * dx + dy * dy + dz * dz);
    let k = SIZES.length;                                  // every class down to the last one that holds anything as large
    while (k > 0 && SIZES[k - 1] <= least) k--;
    const s = runs[c * RUN], e = runs[c * RUN + 1 + k], n = out.length;
    if (e <= s) continue;
    if (n && out[n - 2] + out[n - 1] === s) out[n - 1] += e - s; else out.push(s, e - s);
  }
  return out;
}

// Has three.js draw only those runs of a tile's mesh. viewOf(renderer, camera): the view above. The first run is the
// geometry's own range; the rest follow with everything still bound, in one call where the browser can (WEBGL_multi_draw).
// After it the geometry is whole again, for the others that draw it. bytes: of one number of the list.
export function drawGraded(mesh, geometry, grade, at, bytes, viewOf) {
  const { boundingBox: box } = geometry, runs = [], many = new Int32Array(CELLS * CELLS), from = new Int32Array(CELLS * CELLS);
  mesh.onBeforeRender = (renderer, _, camera) => {
    runsIn(grade, viewOf(renderer, camera), at, box.min.y / 10, runs);
    geometry.setDrawRange(runs[0] ?? 0, runs[1] ?? -1);        // -1: not even a call, where 0 would be one
  };
  mesh.onAfterRender = renderer => {
    const gl = renderer.getContext(), type = bytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, multi = renderer.extensions.get('WEBGL_multi_draw');
    let n = 0, sum = 0;
    for (let k = 2; k < runs.length; k += 2) { from[n] = runs[k] * bytes; sum += many[n++] = runs[k + 1]; }
    if (n > 1 && multi) multi.multiDrawElementsWEBGL(gl.TRIANGLES, many, 0, type, from, 0, n);
    else for (let k = 0; k < n; k++) gl.drawElements(gl.TRIANGLES, many[k], type, from[k]);
    if (n) { renderer.info.update(sum, gl.TRIANGLES, 1); if (!multi) renderer.info.render.calls += n - 1; }
    geometry.setDrawRange(0, Infinity);
  };
}
