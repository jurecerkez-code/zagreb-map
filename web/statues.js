// The city's statues in the real look (blender/statues.py): each in the pose and on the plinth its photograph shows, plain
// figures of a true size for those without one, busts on their pillars. The map by year keeps its small signs
// (web/monuments.js). Loaded once the map is up; nobody misses them before that.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { cast, pieceOf, parseMeshes } from './trg.js';
import { monumentVariant, monumentFront } from './monument-forms.js';
import { shownAt } from './monuments.js';

// The way they look where their photograph tells it (x east, z south); the others look to the nearest street.
export const FRONT = { 'way/580203365': [0, 1], 'way/779171589': [0, 1], 'way/587746675': [0, 1], 'node/2781030166': [1, 0.2], 'node/2779083163': [0.25, 1],
  'way/753689305': [1, -0.3], 'node/1549688783': [0, -1] };
// Where the data's point is a step beside what the City's photograph shows.
const SPOT = { 'node/2781030166': [-132.2, -328.3], 'node/1549688783': [-561.65, 336.6] };
// The ground at their feet, read off the City's photograph where no map has it: paving, and lawns to their own outline
// (web/carpet.js). Zagorka stands on the terrace beside her lawn, the horse in its paved yard with a flower bed behind.
const plot = (lawn, ...p) => {
  const ring = new Float32Array(p), side = k => ring.filter((_, i) => i % 2 === k);
  return { lawn, wood: false, rings: [ring], box: [Math.min(...side(0)), Math.min(...side(1)), Math.max(...side(0)), Math.max(...side(1))] };
};
export const PLOTS = [
  plot(true, -76, -236.9, -70.2, -236.9, -70, -230, -68.8, -224.4, -64.5, -223.2, -58.4, -225, -57.3, -223, -61.8, -213.8, -69.3, -205.8, -75.1, -208.9, -76.9, -210.7),
  plot(false, -69.6, -236.9, -57, -236.9, -57, -225.9, -58.4, -225.6, -64.5, -223.8, -68.3, -225, -69.4, -230),
  plot(true, -134.8, -325.4, -128.7, -325.4, -128.7, -319.2, -136.2, -319.2),
  plot(false, -137, -334, -127.6, -334, -127.6, -325.6, -136.4, -325.6),
  plot(false, -255, -140, -244.4, -137.4, -221, -132.6, -221, -122.4, -233.9, -125.4, -255, -131.2),
];
// The streets' furniture (web/furniture.js) set right by the photographs: OpenStreetMap's benches round the Well of Life are
// the stone ring itself, and behind Matoš iron ones stand with their backs to the wall: [east, south, turn].
const RING = [-561.65, 336.6, 8], BENCHES = [[-242.3, -134.4, Math.PI / 2], [-246.6, -135.3, Math.PI / 2], [-231.0, -132.3, Math.PI / 2]];
export function benchesRight(data) {
  const keep = Array.from({ length: data.n }, (_, i) => i).filter(i => data.kind[i] > 4 || Math.hypot(data.at[2 * i] - RING[0], data.at[2 * i + 1] - RING[1]) > RING[2]);
  const n = keep.length + BENCHES.length, with_ = (a, more) => Float32Array.from([...keep.map(i => a[i]), ...more]);
  return { ...data, n, at: Float32Array.from([...keep.flatMap(i => [data.at[2 * i], data.at[2 * i + 1]]), ...BENCHES.flatMap(b => b.slice(0, 2))]),
    turn: with_(data.turn, BENCHES.map(b => b[2])), kind: Uint8Array.from(with_(data.kind, BENCHES.map(() => 3))), number: Uint8Array.from(with_(data.number, BENCHES.map(() => 0))) };
}
// The city model's own box of Strossmayer's pedestal, gone while ours stands; the place in uGoneMore after web/venues.js.
const BOX = 53578, GONE = 7;
const BRONZE = 0, MARBLE = 20;
const WOMAN = /\b(marija|majka|žena|djevojka|kupačica|balerina|katarina|ivana|ana|terezija|mother|woman|girl|dora|eva|vila|nimfa)\b/i;
const SAINT = /\b(sv\.?|sveti|sveta|svetog|gospa|djevica|bogorodica|fra|kardinal|blaženi|biskup|papa|isus|krist|srce|saint|pope)(?=[\s.]|$)/i;

// The model for one monument: [its number, whether it is that very statue], or null: a stone, a column, a slab.
export function modelFor(m, head) {
  const name = m.name || '', by = k => head.findIndex(h => h.of.includes(k));
  const own = head.findIndex(h => h.of.some(k => k[0] !== '*' && (k === m.id || (!k.includes('/') && name.startsWith(k)))));
  if (own >= 0 && !(m.kind === 'bust' && !head[own].of.includes(m.id))) return [own, true];
  if (m.kind === 'bust') return [by({ beard: '*bust:beard', bob: '*bust:woman', updo: '*bust:woman' }[monumentVariant(m)] || (WOMAN.test(name) ? '*bust:woman' : '*bust')), false];
  if (m.kind !== 'statue') return null;
  return [by(monumentVariant(m) === 'seated' ? '*seated' : SAINT.test(name) ? '*saint' : WOMAN.test(name) ? '*woman' : '*man'), false];
}

export async function makeStatues({ THREE, uniforms, surfaceAt, yearMax, list, skip = [], streets = {}, base = 'models/' }) {
  const [bin, names] = await Promise.all(['statues.bin.gz', 'statues.json'].map(f => steady(base + f)));
  if (!bin.ok || !names.ok) throw new Error(`statues: ${bin.status}, ${names.status}`);
  const head = await names.json(), parts = parseMeshes(await gunzip(await bin.arrayBuffer()));
  if (head.length !== parts.length) throw new Error(`${parts.length} statues, ${head.length} names`);
  const material = cast({ THREE, uniforms }), group = new THREE.Group(), made = new Map(), all = [];
  group.name = 'statues';
  // One geometry for all that share a model; a stone figure has the bronze one's shape and its own kind.
  const shape = (i, stone) => {
    const key = `${i}${stone ? 's' : ''}`;
    if (!made.has(key)) {
      const p = parts[i], pos = stone ? p.pos.slice() : p.pos;
      if (stone) for (let k = 3; k < pos.length; k += 4) if (pos[k] === BRONZE) pos[k] = MARBLE;
      made.set(key, pieceOf(THREE, { ...p, pos }, material));
    }
    return made.get(key);
  };
  for (const m of list) {
    if (skip.includes(m.id)) continue;
    const found = modelFor(m, head);
    if (!found || found[0] < 0) continue;
    const [i, own] = found, one = shape(i, !own && m.mat === 'stone'), mesh = one.clone();
    const [fx, fz] = FRONT[m.id] || monumentFront(m, streets).vector;
    mesh.name = `statue-${head[i].name}`;
    mesh.rotation.y = Math.atan2(-fz, fx);
    const [x, z] = SPOT[m.id] || [m.x, m.z];
    mesh.position.set(x, 0, z);
    mesh.updateMatrixWorld();
    group.add(mesh);
    all.push({ m, x, z, mesh, own, tall: head[i].tall, y: NaN });
  }
  const eye = new THREE.Vector3();
  let relief = NaN, left = 0;
  return {
    group, all, stands: all.map(a => [a.m.id, a.own ? a.tall : null]),
    // Once a drawn frame: who is there in this year and near enough to be seen, and on what ground.
    step(camera, wanted = true) {
      const on = group.visible = wanted && uniforms.uReal.value === 1;
      uniforms.uGoneMore?.value[GONE].set(on ? BOX : -1, -1, -1, -1);
      if (!on) return;
      const year = uniforms.uYear.value, film = uniforms.uFilm?.value.x > 0.5, r = uniforms.uRelief.value;
      if (r !== relief) { relief = r; for (const a of all) a.y = NaN; }
      left = (left + 1) % 60;
      all.forEach((a, k) => {
        const { m, x, z, mesh } = a;
        const far = a.tall * 120;
        mesh.visible = shownAt(m, year, yearMax, film) && camera.position.distanceTo(eye.set(x, Number.isFinite(a.y) ? a.y : surfaceAt(x, z), z)) < far;
        if (!mesh.visible || (Number.isFinite(a.y) && k % 60 !== left)) return;       // the ground comes in tiles: looked at again now and then
        let y = Infinity;
        for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) y = Math.min(y, surfaceAt(x + dx, z + dz));
        if (Math.abs(y - a.y) < 0.004) return;
        a.y = mesh.position.y = y;
      });
    },
    get on() { return group.visible; },
  };
}
