// The walls of the city as the map draws them: node scripts/drawn-walls.mjs OUT. Runs the page's own tile builder
// (web/worker.js) and its sums for a front (web/walls.js baysOf) over every tile, for whoever has to hang something on a
// wall and hit the board over a shop's window (pipeline/s35_signs.py).
// Out, little-endian: 'WAL1', the count, then for each wall that stands on the ground eighteen numbers as int32: the
// building, its two ends (x, z; decimetres), its height and the building's ground (decimetres), type, kind, bays, the bay
// that is the door (-1: none), the ground floor in centimetres, the board in a bay (left, foot, right, top) in 1/1000, the
// building's year (0: unknown), its footprint in square metres.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parse, readAttrs, ATTR_FLOATS } from '../web/tile.js';
import { undense } from '../web/dense.js';
import { readStreets } from '../web/openings.js';
import { readLooks, markLooks, markStoreys, baysOf, styleOf, share, DRAW, KIND_FLOAT } from '../web/walls.js';

globalThis.self ??= {};
const { build, openSquares, footprint } = await import('../web/worker.js');
const DATA = new URL('../web/data/', import.meta.url), json = u => JSON.parse(readFileSync(u, 'utf8'));
const current = json(new URL('current.json', DATA)), city = new URL(`${current.version}/`, DATA);
const config = json(new URL('zagreb.json', city)), streets = readStreets(json(new URL(`${current.streets_version}/streets.json`, DATA)));
const looks = readLooks(json(new URL('../web/models/wall-kinds.json', import.meta.url)));
const raw = gunzipSync(readFileSync(new URL('attrs.bin.gz', city)));
const known = new DataView(undense(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))), storeys = gid => { const a = readAttrs(known, gid, config.attrStride); return a.fsrc === 0 ? a : null; };

const packs = new Map(), rows = [];
let walls = 0;
for (const t of config.tiles) {
  if (!packs.has(t.pack)) packs.set(t.pack, gunzipSync(readFileSync(new URL(t.pack, city))));
  const p = packs.get(t.pack), b = p.buffer.slice(p.byteOffset + t.offset, p.byteOffset + t.offset + t.length);
  const tile = openSquares(parse(undense(b))), m = build(tile, streets), [ox, oz] = m.origin.map(v => Math.round(v * 10));
  markLooks(m.attr, m.nB, looks, ATTR_FLOATS); markStoreys(m.attr, m.nB, storeys, ATTR_FLOATS);
  // the walls that are drawn: every quad's first corner stands in the index
  const drawn = new Set(m.idx);
  for (let v = 0; v + 3 < m.wall.length; v++) {
    const L = m.wall[v + 1];
    if (!(L > 0 && L < 30500 && m.wall[v] === -L && m.wall[v + 2] === L && m.wall[v + 3] === -L)) continue;
    const [ax, ay, az, cx, cy, cz, , top] = m.pos.subarray(v * 3, v * 3 + 12), k = m.bld[v];
    if (ay === 0 && cy === 0 && drawn.has(v)) {
      const o = k * ATTR_FLOATS, gid = m.attr[o + 3], flag = m.attr[o + 1] >> 4, year = flag === 7 ? 0 : m.attr[o];
      const x = ox + ax, z = oz + az, style = styleOf({ year, top: top / 10, r: Math.hypot(ox + cx, oz + cz) / 10, seed: share(gid, DRAW.style) });
      const f = baysOf({ len: L / 10, top: top / 10, style, look: m.attr[o + KIND_FLOAT], gid });
      rows.push(gid, x, z, ox + cx, oz + cz, top, m.ground[k], f.st, f.kind, f.n, f.door, Math.round(f.g * 100), ...f.board.map(q => Math.round(q * 1000)), year, Math.round(footprint(tile, k)));
      walls++;
    }
    v += 3;
  }
}
const out = Buffer.alloc(8 + rows.length * 4);
out.write('WAL1', 0, 'latin1'); out.writeUInt32LE(walls, 4);
rows.forEach((v, i) => out.writeInt32LE(v, 8 + i * 4));
writeFileSync(process.argv[2], out);
console.log(`${walls.toLocaleString('en')} walls, ${(out.length / 1e6).toFixed(1)} MB`);
