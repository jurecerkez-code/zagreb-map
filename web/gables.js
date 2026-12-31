// The roofs of the houses past the centre, out of a few numbers a house (pipeline/s39_roofs.py). A wing is a ridge in plan
// with the height of its ridge and its eaves; a house whose outline is one plain block carries its one roof to every wall,
// any other gets a level cover at its eaves and the roofs of its wings on that. Decimetres throughout, and no three.js.

export const GABLE = 0, HIP = 1, LEAN = 2, WHOLE = 16;      // kinds of a wing; WHOLE: it covers the outline to its walls
export const WING = 8;                                     // numbers a wing: mx, mz, hx, hz, half, rise, eaves, kind

// Wing w of the tile's table, for a part whose outline has its middle at (x, z) and its walls `height` high: the ridge from
// a to b, half the wing's width, and its two heights.
export function wingOf(rows, w, x, z, height) {
  const o = w * WING, mx = x + rows[o], mz = z + rows[o + 1], hx = rows[o + 2], hz = rows[o + 3], eaves = height + rows[o + 6];
  return { ax: mx - hx, az: mz - hz, bx: mx + hx, bz: mz + hz, half: Math.max(1, rows[o + 4]), ridge: eaves + rows[o + 5], eaves, kind: rows[o + 7] & 15, whole: (rows[o + 7] & WHOLE) > 0 };
}

// The planes of a wing's roof, [gx, gz, y0] with y = gx x + gz z + y0; the roof is the lowest of them everywhere. A lean-to
// climbs to the left of its line, looking from a to b with z to the south.
export function planesOf(w) {
  const long = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, ux = (w.bx - w.ax) / long, uz = (w.bz - w.az) / long, nx = uz, nz = -ux;
  const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, rise = w.ridge - w.eaves;
  const plane = (dx, dz, slope, px, pz, y) => [dx * slope, dz * slope, y - slope * (dx * px + dz * pz)];
  if (w.kind === LEAN) return [plane(nx, nz, rise / (2 * w.half), mx - nx * w.half, mz - nz * w.half, w.eaves)];
  const slope = rise / w.half, out = [plane(nx, nz, slope, mx, mz, w.ridge), plane(-nx, -nz, slope, mx, mz, w.ridge)];
  if (w.kind === HIP) {
    const past = Math.max(0, long / 2 - w.half);
    out.push(plane(-ux, -uz, slope, mx + ux * past, mz + uz * past, w.ridge), plane(ux, uz, slope, mx - ux * past, mz - uz * past, w.ridge));
  }
  return out;
}
const over = (p, x, z) => p[0] * x + p[1] * z + p[2];
export const heightAt = (planes, x, z) => planes.reduce((y, p) => Math.min(y, over(p, x, z)), Infinity);

// What of a ring (a list of [x, z]) lies where a x + b z + c >= 0.
export function clip(ring, a, b, c) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], dp = a * p[0] + b * p[1] + c, dq = a * q[0] + b * q[1] + c;
    if (dp >= 0) out.push(p);
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}

// A whole roof over an outline: for every plane the piece of the outline it covers, [{ ring, plane }].
export function pieces(ring, planes) {
  const out = [];
  planes.forEach((p, i) => {
    let mine = ring;
    planes.forEach((q, j) => { if (j !== i && mine.length > 2) mine = clip(mine, q[0] - p[0], q[1] - p[1], q[2] - p[2]); });
    if (mine.length > 2) out.push({ ring: mine, plane: p });
  });
  return out;
}

// The top of a wall from a to c under those planes: [[x, y, z], ...], with a corner wherever the roof bends over it.
export function topOf(ax, az, cx, cz, planes, least = 0) {
  const at = [0, 1];
  for (let i = 0; i < planes.length; i++) {
    for (let j = i + 1; j < planes.length; j++) {
      const a = over(planes[i], ax, az) - over(planes[j], ax, az), c = over(planes[i], cx, cz) - over(planes[j], cx, cz);
      if ((a > 0 && c < 0) || (a < 0 && c > 0)) at.push(a / (a - c));
    }
  }
  const top = at.sort((p, q) => p - q).map(t => { const x = ax + (cx - ax) * t, z = az + (cz - az) * t; return [x, Math.max(least, heightAt(planes, x, z)), z]; });
  // Where two planes cross under a third nothing bends.
  return top.filter((p, i) => i === 0 || i === top.length - 1 || Math.abs(p[1] - (top[i - 1][1] + top[i + 1][1]) / 2) > 0.5 || Math.hypot(p[0] - top[i - 1][0], p[2] - top[i - 1][2]) > 1);
}

// A wing that stands on its house's level cover: its slopes and its gables, each a list of [x, y, z], those that stand
// upright turned to be seen from outside.
export function wingFaces(w) {
  const long = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, ux = (w.bx - w.ax) / long, uz = (w.bz - w.az) / long, nx = uz * w.half, nz = -ux * w.half, e = w.eaves, r = w.ridge;
  const a1 = [w.ax + nx, e, w.az + nz], a2 = [w.ax - nx, e, w.az - nz], b1 = [w.bx + nx, e, w.bz + nz], b2 = [w.bx - nx, e, w.bz - nz];
  if (w.kind === LEAN) {
    const ta = [a1[0], r, a1[2]], tb = [b1[0], r, b1[2]];
    return { slopes: [[a2, b2, tb, ta]], upright: [[b1, a1, ta, tb], [a1, a2, ta], [b2, b1, tb]] };
  }
  const cut = w.kind === HIP ? Math.min(long / 2, w.half) : 0, ra = [w.ax + ux * cut, r, w.az + uz * cut], rb = [w.bx - ux * cut, r, w.bz - uz * cut];
  const slopes = [[a2, b2, rb, ra], [b1, a1, ra, rb]], ends = [[a1, a2, ra], [b2, b1, rb]];
  return w.kind === HIP ? { slopes: [...slopes, ...ends], upright: [] } : { slopes, upright: ends };
}
