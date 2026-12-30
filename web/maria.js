// The column of the Virgin Mary before the cathedral, in the real look: Fernkorn's gilded figures on Bollé's column, its
// fountain and its steps, modelled in Blender (blender/maria.py) to the photograph on the monument's own card. The light
// mesh (60 KB) comes with the city, the full one (450 KB) once someone comes near. It faces the cathedral's door.
import { CATHEDRAL, loadStone, standing, stoneMaterial } from './cathedral.js';
import { STILL_LAYER } from './real.js';

export const COLUMN = { id: 'node/2779193633', x: 113.29, z: -173.96, year: 1873, r: 8.24, tall: 14.4 };
export const CLOSE = 150;           // metres from the eye: nearer than this every feather is there
const SETTS = 13, UNIT = 0.0005;                // as blender/maria.py has it

export async function makeColumn({ THREE, uniforms, surfaceAt, invalidate = () => {}, base = 'models/' }) {
  const material = stoneMaterial(THREE, uniforms, true), group = new THREE.Group(), middle = new THREE.Vector3(COLUMN.x, 0, COLUMN.z);
  const load = async name => {
    const mesh = await loadStone(THREE, material, `${base}${name}.bin.gz`, UNIT);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };
  // The steps stand level at the ground's mean height round them; the setts lie on the ground as it falls away.
  let relief = NaN, foot = 0;
  function settle() {
    if (relief === uniforms.uRelief.value) return;
    relief = uniforms.uRelief.value;
    foot = 0;
    for (let i = 0; i < 8; i++) foot += surfaceAt(COLUMN.x + 5.7 * Math.cos(i * Math.PI / 4), COLUMN.z + 5.7 * Math.sin(i * Math.PI / 4)) / 8;
    group.children.forEach(drape);
  }
  function drape(mesh) {
    const { position: at, aKind: kind } = mesh.geometry.attributes, c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    const own = mesh.userData.up ??= at.array.filter((_, i) => i % 3 === 1);
    for (let i = 0; i < kind.count; i++) if (kind.getX(i) === SETTS) {
      const x = at.getX(i), z = at.getZ(i);
      at.setY(i, own[i] + surfaceAt(COLUMN.x + c * x + s * z, COLUMN.z - s * x + c * z) - foot);
    }
    at.needsUpdate = true;
  }
  group.name = 'column';
  group.position.set(COLUMN.x, 0, COLUMN.z);
  group.rotation.y = Math.atan2(CATHEDRAL.front[1], -CATHEDRAL.front[0]);     // the cathedral looks this way, the column that
  const far = await load('maria');
  far.layers.enable(STILL_LAYER);
  let close = null, asked = false;
  return {
    group,
    // Once a drawn frame. `px`: how many pixels a metre is tall at a metre from the eye; under four pixels it is no draw.
    step(camera, px, fine = true) {
      const u = uniforms, s = u.uReal.value === 1 ? standing({ year: COLUMN.year, uYear: u.uYear.value, uRise: u.uRise.value, playing: u.uPlaying.value > 0.5, film: u.uFilm.value }) : null;
      settle();
      middle.y = foot;
      const d = camera.position.distanceTo(middle);
      group.visible = !!s && d < COLUMN.tall * px / 4;
      if (!group.visible) return;
      group.position.y = foot + s[0];
      group.scale.y = s[1];
      const by = fine && d < CLOSE;
      if (by && !asked) { asked = true; load('maria-near').then(m => { close = m; drape(m); invalidate(); }).catch(() => {}); }
      if (close) close.visible = by;
      if (by && close) far.layers.disable(0); else far.layers.enable(0);
    },
    get on() { return group.visible; },
    get near() { return !!close?.visible; },
  };
}
