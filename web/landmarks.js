// The main station and the Hotel Esplanade as they stand (blender/landmarks.py), in place of the city model's boxes, in the
// real look. Their file is asked for once somebody comes within sight of either; in the film they fall in their year.
import { steady } from './net.js';
import { gunzip } from './gz.js';
import { cast, pieceOf, parseMeshes } from './trg.js';
import { standing } from './cathedral.js';

// Where the files' origins lie (x east, z south, metres), the year on record, the pieces of the file, how far their
// corners reach, and the city model's boxes they stand for: each by its middle and its height (the last three are the
// steps to the hotel's door: the bow's roof lies over them, and web/worker.js takes their walls up to it).
export const HOTEL = { x: -104.5, z: 871.45, from: 1925, pieces: [0], reach: [[-28, -21], [28, -21], [28, 21], [-28, 23]], boxes: [[-104.5, 872.3, 31.3], [-80.9, 848.9, 7.7], [-105.4, 846.8, 5.4], [-129.8, 850.5, 9.5], [-102.7, 849.1, 0.6], [-108.3, 849.2, 0.6], [-105.5, 849.6, 1.8]] };
export const STATION = { x: 115, z: 934, from: 1892, pieces: [1, 2], reach: [[-80, -2], [-10, -13], [10, -14], [80, -13], [80, 8], [-80, 19]], boxes: [[115.3, 937.4, 25.2]] };
export const UNIT = 300;                                     // steps a metre (blender/landmarks.py)
const ASK = 1500, SHOWN = 5200;                              // metres from the eye: when to fetch, until where to draw

// The numbers of those boxes, by house.
export function boxesFor(attrs, count, stride) {
  const out = [HOTEL, STATION].map(h => h.boxes.map(() => -1));
  for (let g = 0; g < count; g++) {
    const x = attrs.getFloat32(g * stride + 12, true), z = attrs.getFloat32(g * stride + 16, true);
    if (z < 840 || z > 945 || x < -140 || x > 130) continue;
    [HOTEL, STATION].forEach((h, i) => h.boxes.forEach(([bx, bz, tall], k) => { if (Math.hypot(x - bx, z - bz) < 1 && Math.abs(attrs.getUint16(g * stride, true) / 10 - tall) < 0.6) out[i][k] = g; }));
  }
  return out;
}

export function makeLandmarks({ THREE, uniforms, surfaceAt, ready = async () => {}, invalidate = () => {}, base = 'models/' }) {
  const group = new THREE.Group(), houses = [HOTEL, STATION], at = new THREE.Vector3();
  group.name = 'landmarks';
  let asked = false, laid = NaN, made = null;
  async function load() {
    asked = true;
    const res = await steady(`${base}landmarks.bin.gz`);
    if (!res.ok) throw new Error(`landmarks.bin.gz: ${res.status}`);
    const parts = parseMeshes(await gunzip(await res.arrayBuffer())), material = cast({ THREE, uniforms });
    const all = new THREE.Group();
    const sets = houses.map(h => h.pieces.map(i => {
      const mesh = pieceOf(THREE, parts[i], material, UNIT);
      mesh.name = h === HOTEL ? 'esplanade' : 'kolodvor';
      mesh.position.set(h.x, 0, h.z);
      all.add(mesh);
      return mesh;
    }));
    await ready(all);
    group.add(all);
    made = sets;
    invalidate();
  }
  // On the lowest ground under each; their walls go on below it.
  const footOf = h => Math.min(...h.reach.map(([x, z]) => surfaceAt(h.x + x, h.z + z)));
  let feet = [0, 0];
  return {
    group, load,
    // Once a drawn frame. boxes: what boxesFor found; each goes while its house stands.
    step(camera, boxes = null) {
      const u = uniforms, on = u.uReal.value === 1, gone = [-1, -1, -1, -1, -1, -1, -1, -1];
      group.visible = on;
      if (on) {
        const near = Math.min(...houses.map(h => camera.position.distanceTo(at.set(h.x, 0, h.z))));
        if (near < ASK && !asked && boxes) { asked = true; load().catch(e => { console.warn('The station and the hotel did not load.', e); }); }
        if (made && boxes) {
          const g = surfaceAt(HOTEL.x, HOTEL.z) + surfaceAt(STATION.x, STATION.z) + u.uRelief.value;
          if (!(Math.abs(g - laid) < 0.004)) { laid = g; feet = houses.map(footOf); }
          houses.forEach((h, i) => {
            const s = near < SHOWN ? standing({ year: h.from, uYear: u.uYear.value, uRise: u.uRise.value, playing: u.uPlaying.value > 0.5, film: u.uFilm.value }) : null;
            for (const m of made[i]) { m.visible = !!s; if (s) { m.position.y = feet[i] + s[0]; m.scale.y = s[1]; } }
            if (near < SHOWN) boxes[i].forEach((b, k) => { gone[i ? 7 : k] = b; });
          });
        }
      }
      u.uGoneMore.value[0].fromArray(gone); u.uGoneMore.value[1].fromArray(gone, 4);
    },
    get on() { return group.visible && !!made; },
  };
}
