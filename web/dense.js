// The city's files as they were before pipeline/dense.py packed them closer (the format is told there): columns of steps,
// low bytes apart from high ones, back into the very bytes every reader of the map knows. No DOM and no three.js: the tile
// workers undo a tile (web/worker.js) and web/gz.js whatever else comes this way.
export const DENSE = 0x31534e44;      // 'DNS1'

export const isDense = buf => buf.byteLength >= 12 && new DataView(buf).getUint32(0, true) === DENSE;

export function undense(buf) {
  if (!isDense(buf)) return buf;
  const v = new DataView(buf), src = new Uint8Array(buf), size = v.getUint32(4, true), sections = v.getUint32(8, true);
  const out = new Uint8Array(size), dv = new DataView(out.buffer);
  let at = 12 + 8 * sections, o = 0;
  const need = n => { if (at + n > src.length) throw new Error('a dense file ends too soon'); };
  // One column of n numbers of `bytes` bytes into out, from `to` on, `stride` bytes apart.
  function column(bytes, n, steps, to, stride) {
    need(bytes * n);
    if (n && to + (n - 1) * stride + bytes > size) throw new Error('a dense file says more than its length');
    const a = at, b = a + n, c = b + n, d = c + n;
    let last = 0;
    if (bytes === 1) {
      for (let i = 0; i < n; i++, to += stride) { const u = src[a + i]; out[to] = last = steps ? (steps === 1 ? last : 0) + ((u >> 1) ^ -(u & 1)) : u; }
    } else if (bytes === 2) {
      for (let i = 0; i < n; i++, to += stride) {
        const u = src[a + i] | src[b + i] << 8;
        last = steps ? (steps === 1 ? last : 0) + ((u >> 1) ^ -(u & 1)) : u;
        out[to] = last; out[to + 1] = last >> 8;
      }
    } else {
      for (let i = 0; i < n; i++, to += stride) {
        const u = src[a + i] | src[b + i] << 8 | src[c + i] << 16 | src[d + i] << 24;
        last = steps ? ((steps === 1 ? last : 0) + ((u >>> 1) ^ -(u & 1))) | 0 : u;
        out[to] = last; out[to + 1] = last >> 8; out[to + 2] = last >> 16; out[to + 3] = last >> 24;
      }
    }
    at += bytes * n;
  }
  const numbers = n => { need(4 * n); const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = (src[at + i] | src[at + n + i] << 8 | src[at + 2 * n + i] << 16 | src[at + 3 * n + i] << 24) >>> 0; at += 4 * n; return a; };
  for (let s = 0, field = 0; s < sections; s++) {
    const h = 12 + 8 * s, kind = src[h], bytes = src[h + 1], wide = src[h + 2], steps = src[h + 3], n = v.getUint32(h + 4, true);
    if (kind === 0) { need(n); if (o + n > size) throw new Error('a dense file says more than its length'); out.set(src.subarray(at, at + n), o); at += n; o += n; }
    else if (kind === 1) { for (let c = 0; c < wide; c++) column(bytes, n, steps, o + c * bytes, wide * bytes); o += n * wide * bytes; }
    else if (kind === 3) { column(bytes, n, steps, field, size / n); field += bytes; o = field === size / n ? size : 0; }   // a record's field
    else if (kind === 2) {
      const corners = numbers(n), tris = numbers(n), base = o + 4 * (n + 1);
      let nv = 0, nt = 0, end = 0;
      for (let i = 0; i < n; i++) {
        dv.setUint32(o + 4 * i, end, true);
        nv += corners[i]; nt += tris[i];
        end += corners[i] ? ((4 + 6 * corners[i] + 3) & ~3) + ((4 + 6 * tris[i] + 3) & ~3) : 4;
      }
      dv.setUint32(o + 4 * n, end, true);
      if (base + end > size) throw new Error('a dense file says more than its length');
      const x = at, z = x + 2 * nv, y = z + 2 * nv, t = y + 2 * nv;
      if (nv) need(6 * nv + 6 * nt);
      let i = 0, j = 0, lx = 0, lz = 0, ly = 0, lt = 0;
      const step = (from, all, k) => { const u = src[from + k] | src[from + all + k] << 8; return (u >> 1) ^ -(u & 1); };
      for (let b = 0, p = base; b < n; b++) {
        const c = corners[b];
        dv.setUint32(p, c, true); p += 4;
        if (!c) continue;
        for (let k = 0, q = p + 4 * c; k < c; k++, i++, p += 4, q += 2) {
          lx += step(x, nv, i); lz += step(z, nv, i); ly += step(y, nv, i);
          out[p] = lx; out[p + 1] = lx >> 8; out[p + 2] = lz; out[p + 3] = lz >> 8; out[q] = ly; out[q + 1] = ly >> 8;
        }
        p = (p + 2 * c + 3) & ~3;
        dv.setUint32(p, tris[b], true); p += 4;
        for (let k = 3 * tris[b]; k > 0; k--, j++, p += 2) { lt += step(t, 3 * nt, j); out[p] = lt; out[p + 1] = lt >> 8; }
        p = (p + 3) & ~3;
      }
      at += 6 * nv + 6 * nt;
      o = base + end;
    } else throw new Error(`a dense file has a section of kind ${kind}`);
  }
  if (at !== src.length || o !== size) throw new Error(`a dense file came out ${o} bytes of ${size}`);
  return out.buffer;
}
