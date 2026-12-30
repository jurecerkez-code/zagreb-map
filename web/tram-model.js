// The TMK 2200, Zagreb's own low-floor tram, as the map draws it: modelled in Blender (blender/tmk2200.py), five body
// sections on three bogies, 32 m long and 2.3 m wide, a cab at one end and doors on the right side only.
//
// This file places it and shades it. Placing: the bogies stand on the track and everything else hangs from them, so
// the cab swings out over the kerb in a bend and the two middle sections cut its corner, as they do in Draskoviceva.
// Shading: the paint, the steel and the seats take web/real.js's sun and sky; inside, the sun comes in through the
// windows only; the glass mirrors the street and carries the rain and the snow of the map's weather.
import { REAL_GLSL, SHADOWMAP_GLSL } from './real.js';
import { loadGlb } from './glb.js';

// Metres from the tram's middle, forward positive: the sections' centres and lengths, the bogies, the joints.
export const SECTIONS = [
  { mesh: 'front', at: 12.55, length: 6.9 }, { mesh: 'second', at: 5.45, length: 6.3 }, { mesh: 'middle', at: 0, length: 3.6 },
  { mesh: 'second', at: -5.45, length: 6.3 }, { mesh: 'rear', at: -12.55, length: 6.9 },
];
export const BOGIES = [11.75, 0, -11.75];
export const JOINTS = [8.85, 2.05, -2.05, -8.85];
export const LENGTH = 32, WIDTH = 2.3, HEIGHT = 3.4, FLOOR = 0.35;
const CHORD = 2.4;              // metres of track each side of a pivot its heading is read over: a rail's kinks smooth out

// One rigid piece: where its origin is and the way it faces (f forward, r to its right; up is their cross).
const frame = (x, y, z, fx, fy, fz) => { const l = Math.hypot(fx, fy, fz) || 1; return { x, y, z, fx: fx / l, fy: fy / l, fz: fz / l }; };
const along = (f, m) => [f.x + f.fx * m, f.y + f.fy * m, f.z + f.fz * m];

// The whole tram with its middle at distance d. at(d) -> { x, z } on the track, defined past both ends; ground(x, z) -> y.
// Answers { sections: 5, bogies: 3, bellows: 4 } frames.
export function poseTram(at, ground, d) {
  const p3 = m => { const p = at(d + m); return [p.x, ground(p.x, p.z), p.z]; };
  const bogies = BOGIES.map(m => {
    const a = p3(m - CHORD), b = p3(m + CHORD), c = p3(m);
    return frame(c[0], c[1], c[2], b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  });
  const [front, middle, rear] = bogies;
  const j = [along(front, JOINTS[0] - BOGIES[0]), along(middle, JOINTS[1]), along(middle, JOINTS[2]), along(rear, JOINTS[3] - BOGIES[2])];
  const hung = (a, b) => frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const second = hung(j[0], j[1]), fourth = hung(j[2], j[3]);
  const sections = [frame(...along(front, SECTIONS[0].at - BOGIES[0]), front.fx, front.fy, front.fz), second, middle, fourth,
    frame(...along(rear, SECTIONS[4].at - BOGIES[2]), rear.fx, rear.fy, rear.fz)];
  const bellows = j.map((p, i) => {
    const a = sections[i], b = sections[i + 1];
    return frame(p[0], p[1], p[2], a.fx + b.fx, a.fy + b.fy, a.fz + b.fz);
  });
  return { sections, bogies, bellows };
}

// A frame as a column-major 4 x 4 matrix, written into `out` at `o`; `m` shifts the piece along its own x, y, z first.
export function writeFrame(out, o, f, mx = 0, my = 0, mz = 0) {
  const h = Math.hypot(f.fx, f.fz) || 1, rx = -f.fz / h, rz = f.fx / h;           // right: level, forward x up
  const ux = -rz * f.fy, uy = rz * f.fx - rx * f.fz, uz = rx * f.fy;               // up: right x forward
  out[o] = f.fx; out[o + 1] = f.fy; out[o + 2] = f.fz; out[o + 3] = 0;
  out[o + 4] = ux; out[o + 5] = uy; out[o + 6] = uz; out[o + 7] = 0;
  out[o + 8] = rx; out[o + 9] = 0; out[o + 10] = rz; out[o + 11] = 0;
  out[o + 12] = f.x + f.fx * mx + ux * my + rx * mz;
  out[o + 13] = f.y + f.fy * mx + uy * my;
  out[o + 14] = f.z + f.fz * mx + uz * my + rz * mz;
  out[o + 15] = 1;
}

// How far along a ray (origin o, unit direction v, both [x, y, z]) a tram's body is, or Infinity: five boxes.
export function hitTram(sections, o, v, grow = 0) {
  let best = Infinity;
  const m = new Float64Array(16);
  sections.forEach((f, i) => {
    writeFrame(m, 0, f);
    const px = o[0] - f.x, py = o[1] - f.y, pz = o[2] - f.z;
    const half = [SECTIONS[i].length / 2 + 0.25 + grow, HEIGHT / 2 + grow, WIDTH / 2 + grow], mid = [0, HEIGHT / 2, 0];
    let near = 0, far = Infinity;
    for (let a = 0; a < 3 && near <= far; a++) {
      const c = a * 4, p = px * m[c] + py * m[c + 1] + pz * m[c + 2] - mid[a], q = v[0] * m[c] + v[1] * m[c + 1] + v[2] * m[c + 2];
      if (Math.abs(q) < 1e-9) { if (Math.abs(p) > half[a]) near = Infinity; continue; }
      const t0 = (-half[a] - p) / q, t1 = (half[a] - p) / q;
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
    }
    if (near <= far) best = Math.min(best, near);
  });
  return best;
}

const KIND = { matte: 0, gloss: 1, lamp: 2, sign: 3, glass: 4, wind: 5 };

const VERT = /* glsl */`
  attribute vec3 aPos, aNor, aCol;
  attribute vec2 aAo, aUv;
  attribute vec4 aKind;      // the material, its weave, a pane's foot, and a door leaf's way (LEAVES): 128 and so many cm along the car
  attribute vec4 aTram;      // the sign's row and in its fraction how far the doors are open, 1 for the tram the visitor rides, metres run, speed m/s
  uniform float uScale;
  varying vec3 vWorld, vN, vCol, vL;
  varying vec2 vAo, vUv;
  flat varying vec4 vTram;
  flat varying vec3 vSunL, vEyeL;
  flat varying float vKind, vCloth;
  varying float vFoot;
  void main() {
    vec3 p = aPos * uScale;
    vL = p;
    if (aKind.w > 0.5) {                                          // a door leaf steps out of the wall, then slides along it
      float open = fract(aTram.x + 0.001) / 0.9;
      p.z += 0.085 * smoothstep(0.0, 0.26, open);
      p.x += (aKind.w - 128.0) * 0.01 * smoothstep(0.16, 1.0, open);
    }
    vec4 w = instanceMatrix * vec4(p, 1.0);
    mat3 r = mat3(instanceMatrix);
    vWorld = w.xyz; vN = r * aNor; vCol = aCol * aCol; vAo = aAo; vUv = aUv; vKind = aKind.x; vCloth = aKind.y; vFoot = aKind.z * 0.01; vTram = vec4(floor(aTram.x + 0.001), aTram.yzw);
    vSunL = uSun * r;
    vEyeL = (cameraPosition - instanceMatrix[3].xyz) * r;
    gl_Position = projectionMatrix * viewMatrix * w;
    if (aTram.y < -0.5 && projectionMatrix[3][3] < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // the sun's view alone is parallel
  }
`;
const HEAD = /* glsl */`
  precision highp float;
  uniform vec3 uSun;
  uniform float uNight, uWet, uSnow, uSkyT;
  ${SHADOWMAP_GLSL}
  ${REAL_GLSL}
  varying vec3 vWorld, vN, vCol, vL;
  varying vec2 vAo, vUv;
  flat varying vec4 vTram;
  flat varying vec3 vSunL, vEyeL;
  flat varying float vKind, vCloth;
  float t11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float t21(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float tNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(t21(i), t21(i + vec2(1, 0)), f.x), mix(t21(i + vec2(0, 1)), t21(i + vec2(1, 1)), f.x), f.y);
  }
  // What the paint and the glass mirror: the sky above, the street's walls below about fifteen degrees.
  vec3 around(vec3 r) {
    vec3 street = (uSkyE * 0.55 + uSunE * 0.13) * vec3(0.52, 0.48, 0.42);
    street = mix(uGrdE * 0.55, street, smoothstep(-0.25, 0.05, r.y));
    return mix(street, skyLin(r), smoothstep(0.18, 0.46, r.y));
  }
`;
const TAIL = /* glsl */`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;
const BODY = /* glsl */`
  ${HEAD}
  uniform sampler2D uAo, uSigns;
  uniform float uRows, uAoOn;
  void main() {
    vec3 n = normalize(vN), eye = vWorld - cameraPosition;
    float d = length(eye);
    vec3 dir = eye / max(d, 1e-3);
    if (vKind > 1.5) {
      vec3 c = vCol * 3.2;                                        // a lamp: its own light, by day and by night
      if (vCol.g > 0.9 && vCol.r < 0.1) c = vec3(0.93, 0.97, 1.0) * mix(0.62, 1.5, max(uNight, 0.5 * uOver));   // the ceiling's strips
      else if (vCol.b > 0.9 && vCol.r < 0.1) c = vec3(0.012, 0.030, 0.045);                                    // a screen, resting
      if (vKind > 2.5) {                                          // the amber display: line and destination
        vec4 s = texture2D(uSigns, vec2(vUv.x, (uRows - vTram.x - vUv.y) / uRows));
        c = vec3(0.012) + s.rgb * s.rgb * vec3(1.7, 0.86, 0.16) * 1.35;
      }
      gl_FragColor = vec4(aerial(c, eye), 1.0);
      ${TAIL}
      return;
    }
    float ao = uAoOn > 0.5 ? texture2D(uAo, vAo).r : 1.0;
    float gloss = step(0.5, vKind);
    // The lining, the floor, the seats: anything matte within the walls and under the ceiling.
    float inside = (1.0 - gloss) * step(abs(vL.z), 1.118) * step(0.33, vL.y) * step(vL.y, 2.96) * uAoOn;
    vec3 c = vCol, lit;
    if (inside > 0.5) {
      // Fabric, rubber and worn steel up close.
      float near = 1.0 - smoothstep(1.5, 7.0, d);
      if (vCloth > 0.5 && vCloth < 1.5) {
        // Moquette: a dark blue weave with short strokes of a lighter blue, and a few red and yellow ones.
        vec2 q = vec2(vL.z, vL.x + vL.y) * 14.0, id = floor(q), f = fract(q) - 0.5;
        float h = t21(id), a = h * 6.283;
        f = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f - 0.18 * vec2(t21(id + 3.1) - 0.5, t21(id + 9.7) - 0.5));
        float stroke = smoothstep(0.30, 0.24, abs(f.x)) * smoothstep(0.085, 0.045, abs(f.y + 0.9 * f.x * f.x)) * step(0.18, h);
        vec3 ink = h < 0.62 ? vec3(0.10, 0.26, 0.55) : h < 0.82 ? vec3(0.010, 0.030, 0.10) : h < 0.92 ? vec3(0.42, 0.06, 0.05) : vec3(0.55, 0.36, 0.05);
        float far = smoothstep(2.0, 6.0, d);
        c = mix(c * 0.62, mix(ink, c, 0.25 + 0.5 * far), stroke * (1.0 - 0.6 * far));
        c *= 1.0 + near * 0.16 * sin(vL.z * 2100.0) * sin((vL.x + vL.y) * 2100.0) * (1.0 - smoothstep(0.3, 1.0, d)) - 0.05 * tNoise(vL.xz * 9.0);
      } else if (vCloth < 2.5 && vCloth > 1.5) {
        // Rubber flooring: chips of grey in it, and the winter's grit and wet footprints on it.
        float chip = t21(floor(vL.xz * 210.0));
        c *= 1.0 + near * (step(0.86, chip) * 0.55 - step(chip, 0.10) * 0.35);
        float dirt = tNoise(vL.xz * 3.1) * 0.6 + tNoise(vL.xz * 11.0) * 0.4;
        c = mix(c, vec3(0.060, 0.054, 0.046), smoothstep(0.45, 0.85, dirt) * (0.35 + 0.4 * uWet + 0.3 * uSnow));
      } else if (vCloth > 3.5) {
        // Moulded panels: a leather grain you see only from the seat beside it, scuffs lower down.
        c *= 1.0 - 0.035 * (tNoise(vL.xy * 420.0 + vL.z * 420.0) - 0.5) * (1.0 - smoothstep(0.4, 1.6, d));
        c *= 1.0 - 0.10 * smoothstep(0.62, 0.9, tNoise(vec2(vL.x * 1.7, vL.y * 9.0) + vL.z)) * smoothstep(1.1, 0.5, vL.y);
      }
      // The sun through a window: from here towards it, does the ray leave by glass?
      vec3 s = vSunL;
      float side = s.z >= 0.0 ? 1.12 : -1.12, t = (side - vL.z) / (abs(s.z) < 0.02 ? 0.02 * sign(side) : s.z);
      vec2 hit = vL.xy + s.xy * t;
      float post = abs(fract(hit.x / 1.38 + 0.5) - 0.5) * 1.38;
      float win = smoothstep(1.03, 1.07, hit.y) * smoothstep(2.60, 2.54, hit.y) * smoothstep(0.045, 0.075, post);
      float sun = win * max(dot(n, uSun), 0.0);
      if (sun > 0.0) sun *= mapShadow(vWorld + uSun * min(t, 6.0) * 1.02, vec3(0.0)).x;
      // The day comes in by the windows and off the floor; the strips add their own at dusk and under cloud.
      float glow = smoothstep(0.35, 1.5, vL.y) * 0.35 + 0.65;
      vec3 day = (uSkyE * 0.80 + uGrdE * 0.42 + uSunE * 0.055) * glow * ao;
      vec3 lamps = vec3(0.92, 0.96, 1.0) * mix(0.10 + 0.14 * uOver, 0.55, uNight) * (0.60 + 0.40 * max(n.y, 0.0)) * (0.35 + 0.65 * ao);
      lit = c * (day + lamps + uSunE * sun * 0.92);
      // The cab's black is a worn, dusty black, and the windscreen's light lies on it.
      lit += (0.012 + 0.030 * smoothstep(0.3, 0.9, n.y) * smoothstep(1.4, 2.4, vL.x)) * day * (0.8 + 0.4 * tNoise(vL.xz * 23.0));
      vec3 r = reflect(dir, n);
      float sheen = pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 5.0);
      lit += (day + lamps) * sheen * 0.10 + uSunE * sun * pow(max(dot(r, uSun), 0.0), 40.0) * 0.35;
    } else {
      float vis = max(dot(n, uSun), 0.0) > 0.0 ? mapShadow(vWorld, n * 1.4).x : unlit(vWorld, n);
      if (vL.y < 0.55) vis *= smoothstep(0.05, 0.75, vL.y + 0.35);
      float grime = tNoise(vL.xy * vec2(1.1, 3.0) + vTram.x * 7.0);
      c *= mix(1.0, 0.72 + 0.28 * grime, (1.0 - smoothstep(0.3, 1.3, vL.y)) * 0.55);
      c *= 1.0 - 0.22 * uWet * (1.0 - gloss);
      if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * smoothstep(0.55, 0.9, n.y) * step(2.4, vL.y) * 0.95);
      lit = c * realLight(n, vis, ao);
      vec3 r = reflect(dir, n);
      float f = mix(0.012, 0.045, gloss) + (mix(0.25, 0.85, gloss)) * pow(1.0 - clamp(-dot(dir, n), 0.0, 1.0), 5.0);
      f = mix(f, f * 1.5 + 0.03, uWet) * ao;
      lit = mix(lit, around(r), f) + uSunE * vis * pow(max(dot(r, uSun), 0.0), mix(24.0, 420.0, gloss)) * mix(0.06, 2.6, gloss);
    }
    gl_FragColor = vec4(aerial(lit, eye), 1.0);
    ${TAIL}
  }
`;

// Water on a pane. p: metres on the glass (x along, y up); answers the drops' lens (xy) and how much of the pane they
// cover (z). Still beads that come and go, and heads that run down their own column and leave a broken trail; with the
// tram under way the air leans both back.
export const DROPS_GLSL = /* glsl */`
  vec3 beads(vec2 p, float cell, float keep, float t) {
    vec2 g = p / cell, id = floor(g), f = fract(g) - 0.5;
    float a = t21(id), b = t21(id + 37.1);
    if (a > keep) return vec3(0.0);
    vec2 c = (vec2(b, fract(b * 47.0)) - 0.5) * 0.55;
    float life = fract(t * (0.03 + 0.05 * b) + a * 9.0), r = (0.10 + 0.24 * b * b) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.7, life);
    vec2 q = (f - c) * vec2(1.0, 0.86 + 0.1 * a);
    float e = length(q) / max(r, 1e-3);
    return e < 1.0 ? vec3(q / max(r, 1e-3), smoothstep(1.0, 0.78, e)) : vec3(0.0);
  }
  vec3 runner(vec2 p, float w, float t, float lean) {
    p.x += p.y * lean;
    float col = floor(p.x / w), h = t11(col + 3.7), k = t11(col * 1.7 + 11.0);
    float x = (fract(p.x / w) - 0.5) * w, span = 1.5 + h;
    float s = t * (0.10 + 0.22 * k) + h * 9.0, whole = floor(s), run = fract(s);
    if (t11(col * 7.3 + whole) > 0.62) return vec3(0.0);
    run = run + 0.05 * sin(run * 37.0) * (1.0 - run);               // it sticks, then lets go
    float head = 1.75 - run * span * 1.25, sway = 0.006 * sin(p.y * 31.0 + h * 20.0) + 0.004 * sin(p.y * 83.0);
    vec2 q = vec2(x - sway, p.y - head);
    float r = 0.0042 + 0.0026 * k, e = length(q * vec2(1.0, q.y > 0.0 ? 0.55 : 1.0)) / r;
    if (e < 1.0) return vec3(q / r * vec2(1.0, 0.7), smoothstep(1.0, 0.75, e));
    if (q.y > 0.0 && q.y < 0.55) {                                  // the trail: beads that thin out behind it
      float cell = 0.017, i = floor(p.y / cell), b = t21(vec2(i, col));
      vec2 u = vec2(q.x + (b - 0.5) * 0.004, (fract(p.y / cell) - 0.5) * cell);
      float rr = 0.0032 * b * (1.0 - q.y / 0.55), ee = length(u) / max(rr, 1e-5);
      if (ee < 1.0) return vec3(u / rr, smoothstep(1.0, 0.7, ee));
      return vec3(0.0, 0.0, 0.10 * smoothstep(0.004, 0.0, abs(q.x)) * (1.0 - q.y / 0.55));
    }
    return vec3(0.0);
  }
  vec3 rainOn(vec2 p, float t, float speed) {
    float lean = clamp(speed / 14.0, 0.0, 1.1);
    vec3 a = runner(p, 0.085, t, lean);
    if (a.z < 0.2) a = runner(p + 5.3, 0.052, t * 0.8, lean * 0.9);
    if (a.z < 0.2) { vec3 b = beads(p, 0.021, 0.42, t); if (b.z > a.z) a = b; }
    if (a.z < 0.2) { vec3 b = beads(p + 0.37, 0.0095, 0.55, t * 1.4); if (b.z > a.z) a = b; }
    return a;
  }
`;
const GLASS = /* glsl */`
  ${HEAD}
  varying float vFoot;
  ${DROPS_GLSL}
  void main() {
    vec3 n = normalize(vN), eye = vWorld - cameraPosition;
    float d = length(eye);
    vec3 dir = eye / max(d, 1e-3);
    float inside = step(abs(vEyeL.z), 1.16) * step(abs(vEyeL.y - 1.7), 1.6) * step(abs(vEyeL.x), 20.0) * vTram.y;
    if (dot(n, dir) > 0.0) n = -n;
    float cosT = clamp(-dot(dir, n), 0.0, 1.0), fres = 0.055 + 0.90 * pow(1.0 - cosT, 5.0);
    float front = step(4.5, vKind);
    vec3 r = reflect(dir, n), c;
    float a;
    if (inside > 0.5) {
      // From a seat the pane is a faint grey film with the bright side of the car in it, and at night a mirror of it.
      vec3 room = vec3(0.90, 0.94, 1.0) * mix(0.035, 0.20, uNight) + uSkyE * 0.06;
      float strip = smoothstep(0.10, 0.0, abs(abs(r.x * 0.0 + (vL.z + r.z * ((2.7 - vL.y) / max(r.y, 0.05)))) - 0.42)) * step(0.05, r.y);
      c = room + vec3(0.9, 0.95, 1.0) * strip * mix(0.10, 0.60, uNight);
      a = clamp(fres * 0.75, 0.03, 0.55);
      // dust in the sun's way
      float dust = pow(max(dot(dir, uSun), 0.0), 6.0) * (1.0 - uOver) * (1.0 - uNight) * 0.16;
      c = mix(c, uSunE * 0.5, dust); a = max(a, dust);
    } else {
      float vis = mapShadow(vWorld, n).x;
      c = mix(vec3(0.010, 0.012, 0.014) + (uSkyE * 0.02 + vec3(0.30, 0.31, 0.30) * uNight), around(r), min(1.0, fres * 1.6 + 0.05));
      c += uSunE * vis * pow(max(dot(r, uSun), 0.0), 700.0) * 5.0;
      a = clamp(0.40 + fres, 0.0, 0.96);
    }
    float close = 1.0 - smoothstep(3.0, 9.0, d);
    vec2 pane = vec2(mix(vL.x, vL.z, front), vL.y - 1.02);
    float sill = vL.y - vFoot;                                     // a door's pane begins at the floor
    float weather = 1.0 - (1.0 - front) * step(abs(vL.z), 1.06);   // a screen inside the car stays dry
    close *= weather;
    if (uWet > 0.02 && close > 0.0) {
      vec3 w = rainOn(pane, uSkyT, vTram.w * (1.0 - front)) * vec3(1.0, 1.0, close * smoothstep(0.0, 0.5, uWet));
      if (w.z > 0.0) {
        // A drop is a lens: it shows the street upside down, so its foot is the sky and its brow the road.
        float up = -w.y * 0.9 + 0.12 * w.x;
        vec3 sky = skyLin(normalize(vec3(dir.x, 0.35, dir.z))) * 1.02 + vec3(0.10, 0.09, 0.07) * uNight;
        vec3 low = (uGrdE * 0.35 + uSkyE * 0.16) * vec3(0.9, 0.92, 0.95);
        vec3 drop = mix(low, sky, smoothstep(-0.35, 0.65, up));
        drop += (uSkyE * 0.9 + uSunE * 0.6 + 0.12 * uNight) * smoothstep(0.30, 0.0, length(w.xy - vec2(-0.32, 0.42))) * 0.55;
        float film = w.z * mix(0.55, 0.86, smoothstep(0.35, 1.0, length(w.xy)));
        c = mix(c, drop, film / max(film + a * (1.0 - film), 1e-3)); a = film + a * (1.0 - film);
      }
      // breath on a cold pane, thickest in its lower corners
      float mist = uWet * close * 0.20 * smoothstep(0.75, 0.0, pane.y) * (0.6 + 0.4 * tNoise(pane * 9.0));
      c = mix(c, uSkyE * 0.62 + vec3(0.12) * uNight, mist / max(mist + a, 1e-3)); a = mist + a * (1.0 - mist);
    }
    if (uSnow > 0.02 && weather > 0.5) {
      // Snow stuck to the glass: a crust from the sill and the frame up, single flakes that hold on and melt.
      float ragged = tNoise(pane * vec2(7.0, 11.0)) * 0.6 + tNoise(pane * 31.0) * 0.28 + tNoise(pane * 90.0) * 0.12;
      float crust = smoothstep(0.02, 0.14, (0.05 + 0.22 * ragged * (0.6 + 0.8 * tNoise(vec2(pane.x * 1.3, 2.0)))) - sill);
      crust = max(crust, smoothstep(0.02, 0.10, 0.02 + 0.10 * ragged - (1.60 - pane.y)) * 0.8);
      // Wet clumps of flakes, no two alike: ragged at the rim, thin in places, turning to water as they go.
      vec3 fl = beads(pane + 0.11, 0.034, 0.30, uSkyT * 0.45), f2 = beads(pane + 3.7, 0.013, 0.34, uSkyT * 0.7);
      float grain = tNoise(pane * 900.0), rag = tNoise(pane * 330.0) - 0.5;
      float flake = max(fl.z * smoothstep(0.98, 0.50, length(fl.xy * vec2(1.0, 1.25)) + 0.95 * rag + 0.30 * (grain - 0.5)) * (0.55 + 0.35 * grain),
        f2.z * smoothstep(0.95, 0.45, length(f2.xy) + 0.8 * rag) * 0.60) * close;
      float s = max(crust * (0.80 + 0.20 * tNoise(pane * 160.0)), flake) * smoothstep(0.0, 0.6, uSnow);
      float back = inside > 0.5 ? 0.80 : 1.0;                    // seen from the warm side the snow is lit from behind
      vec3 white = vec3(0.86, 0.90, 0.96) * (uSkyE * 1.05 + uSunE * 0.35 + vec3(0.16, 0.15, 0.13) * uNight) * back;
      white *= 0.86 + 0.20 * tNoise(pane * 70.0);
      c = mix(c, white, s / max(s + a * (1.0 - s), 1e-3)); a = s + a * (1.0 - s);
      // ice ferns creep in from the frame
      float ice = uSnow * close * 0.55 * smoothstep(0.55, 0.95, tNoise(pane * 5.0) * 0.5 + tNoise(pane * vec2(38.0, 60.0)) * 0.3 + smoothstep(0.5, 0.0, sill) * 0.45);
      c = mix(c, uSkyE * 0.95 + vec3(0.14) * uNight, ice / max(ice + a, 1e-3)); a = ice + a * (1.0 - ice);
    }
    gl_FragColor = vec4(mix(aerial(c, eye), c, inside), a);
    ${TAIL}
  }
`;

// What the shader weaves or grinds on a matte face, by the model's own colours (blender/tmk2200.py MATS): 1 upholstery,
// 2 the floor's rubber, 3 painted steel, 4 lining panels.
const CLOTHS = [[1, 0x24508c], [2, 0x4a4f55], [3, 0xe8b21c], [4, 0xd9dbdb], [4, 0x8b9299]].map(([k, hex]) => [k, [16, 8, 0].map(b => {
  const v = ((hex >> b) & 255) / 255;
  return Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
})]);
function clothOf(a, at, full) {
  for (const [k, c] of CLOTHS) if (c.every((v, j) => Math.abs(a[at + j] / full - v) < 0.012)) return k;
  return 0;
}

// The door leaves, as blender/tmk2200.py side_wall() hangs them in the right wall: [from, to] along the section and the way a
// leaf goes, in centimetres: a pair parts, a single one goes back along the car, or forward where it is the last.
const pair = c => [[c - 0.68, c, -64], [c, c + 0.68, 64]];
export const LEAVES = { front: [[0.44, 1.20, -72]], second: [...pair(-1.72), ...pair(1.72)], rear: [[2.12, 2.98, -82]] };
const SIDE = [[0.18, 1.07], [0.38, 1.13], [0.70, 1.148], [1.02, 1.15], [1.80, 1.142], [2.62, 1.115]];      // the wall: height, half the width
// Which vertices of a section's mesh are on a leaf: for each of its parts, the leaf's way or 0 a vertex. A leaf is what
// hangs together, wholly between its jambs, behind the wall's face and over the step.
export function leavesOf(mesh, name) {
  const on = mesh.parts.map(p => new Int8Array(p.attributes.POSITION.array.length / p.attributes.POSITION.size));
  if (!LEAVES[name]) return on;
  const ids = new Map(), up = [], top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const of = mesh.parts.map(p => { const { array: a, size: n } = p.attributes.POSITION; return Array.from({ length: a.length / n }, (_, i) => { const k = `${a[i * n]},${a[i * n + 1]},${a[i * n + 2]}`; let id = ids.get(k); if (id === undefined) { ids.set(k, id = up.length); up.push(id); } return id; }); });
  mesh.parts.forEach((p, k) => { for (let t = 0; t < p.index.length; t += 3) { const a = top(of[k][p.index[t]]); up[top(of[k][p.index[t + 1]])] = a; up[top(of[k][p.index[t + 2]])] = top(a); } });
  const ways = new Map();
  for (const [k, id] of ids) {
    const [x, y, z] = k.split(',').map(v => v * mesh.scale), r = top(id);
    let way = 0;
    if (z > 0.975 && y > 0.29 && y < 2.47) {
      const q = SIDE.findIndex(([h]) => y <= h), [h0, w0] = SIDE[q - 1], [h1, w1] = SIDE[q], deep = w0 + (w1 - w0) * (y - h0) / (h1 - h0) - z;
      if (deep > 0.0435) way = LEAVES[name].find(([a, b]) => x > a - 0.001 && x < b + 0.001)?.[2] ?? 0;
    }
    ways.set(r, !ways.has(r) || ways.get(r) === way ? way : 0);
  }
  mesh.parts.forEach((p, k) => of[k].forEach((id, i) => { on[k][i] = ways.get(top(id)); }));
  // The step's edge and the plate over the door lie between the jambs too, and stay.
  mesh.parts.forEach((p, k) => { const { array: a, size: n } = p.attributes.POSITION; on[k].forEach((w, i) => { const y = a[i * n + 1] * mesh.scale; if (w && y > 0.345 && y < 0.357) on[k][i] = 0; }); });
  return on;
}

// Join a mesh's primitives of the given materials into one geometry; `kind` tells the shader which each was.
function geometryOf(THREE, mesh, wanted, name) {
  const parts = mesh.parts.filter(p => wanted.includes(p.material));
  if (!parts.length) return null;
  const leaves = mesh.leaves ??= leavesOf(mesh, name);
  const count = parts.reduce((n, p) => n + p.attributes.POSITION.array.length / p.attributes.POSITION.size, 0);
  const pos = new Int16Array(count * 4), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4),
    ao = new Uint16Array(count * 2), uv = new Uint16Array(count * 2), kind = new Uint8Array(count * 4);
  const idx = new Uint16Array(parts.reduce((n, p) => n + p.index.length, 0));
  const whole = idx.length - parts.reduce((n, p) => n + (p.fittings ?? 0), 0);      // the seats and straps go last
  let v = 0, k = 0, last = whole;
  for (const p of parts) {
    const { POSITION: P, NORMAL: N, COLOR_0: C, TEXCOORD_0: U, TEXCOORD_1: A } = p.attributes, n = P.array.length / P.size;
    pos.set(P.array, v * 4);
    nor.set(N.array, v * 4);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) col[(v + i) * 4 + c] = C ? C.array[i * C.size + c] : 255;
      kind[(v + i) * 4] = KIND[p.material] ?? 0;
      if (C) kind[(v + i) * 4 + 1] = clothOf(C.array, i * C.size, C.array.BYTES_PER_ELEMENT === 2 ? 65535 : 255);
    }
    leaves[mesh.parts.indexOf(p)].forEach((way, i) => { if (way) kind[(v + i) * 4 + 3] = 128 + way; });
    if (A) ao.set(A.array, v * 2);
    if (U) uv.set(U.array, v * 2);
    const own = p.index.length - (p.fittings ?? 0);
    p.index.forEach((i, at) => { idx[at < own ? k++ : last++] = i + v; });
    // How high a pane begins, in centimetres: snow gathers at its foot.
    if (CLEAR.includes(p.material)) {
      const foot = new Float32Array(n).fill(Infinity), at = i => P.array[i * P.size + 1] * mesh.scale;
      for (let t = 0; t < p.index.length; t += 3) {
        const three = [p.index[t], p.index[t + 1], p.index[t + 2]], low = Math.min(...three.map(at));
        for (const i of three) foot[i] = Math.min(foot[i], low);
      }
      for (let i = 0; i < n; i++) kind[(v + i) * 4 + 2] = Math.max(0, Math.min(255, Math.round(foot[i] * 100)));
    }
    v += n;
  }
  const g = new THREE.BufferGeometry(), set = (name, a, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
  set('aPos', pos, 4, false); set('aNor', nor, 4, true); set('aCol', col, 4, true); set('aAo', ao, 2, true); set('aUv', uv, 2, true); set('aKind', kind, 4, false);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData.scale = mesh.scale;
  g.userData.whole = whole;
  return g;
}

const SOLID = ['matte', 'gloss', 'lamp', 'sign'], CLEAR = ['glass', 'wind'];
const ROW_W = 512, ROW_H = 64;

// A set of trams drawn from one model file: `cap` of them, every piece an instanced mesh. put() places one, end() says
// how many there are this frame.
// `like`: a detailed set whose buffers and materials this one borrows, to draw the same tram without its fittings, its
// bogies and its cab. That is a third of the triangles, for the trams too far off to look into.
export function makeTramSet({ THREE, uniforms, model, cap, name, detailed, like = null }) {
  const group = new THREE.Group();
  group.name = name;
  const shared = like ? like.shared : { ...uniforms, uAo: { value: null }, uAoOn: { value: detailed ? 1 : 0 }, uSigns: { value: null }, uRows: { value: cap }, uScale: { value: 1 / 2000 } };
  const solid = like ? like.materials[0] : new THREE.ShaderMaterial({ uniforms: shared, vertexShader: `uniform vec3 uSun;\n${VERT}`, fragmentShader: BODY });
  const clear = like ? like.materials[1] : detailed ? new THREE.ShaderMaterial({ uniforms: shared, vertexShader: `uniform vec3 uSun;\n${VERT}`, fragmentShader: GLASS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide }) : null;
  const pieces = [];                      // { meshes: [InstancedMesh], per: how many a tram has, from(pose) -> frames }
  const add = (key, per, from, shift = [0, 0, 0]) => {
    const mesh = model?.meshes.get(key);
    if (!mesh && !like) return;
    const list = [];
    for (const [wanted, material, order] of [[SOLID, solid, 0], [CLEAR, clear, 40]]) {
      const g = like ? like.without(key, order) : material && geometryOf(THREE, mesh, wanted, key);
      if (!g) continue;
      const m = new THREE.InstancedMesh(g, material, cap * per);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const tram = new THREE.InstancedBufferAttribute(new Float32Array(cap * per * 4), 4);
      tram.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aTram', tram);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = order;
      m.name = `${name}-${key}${order ? '-glass' : ''}`;
      group.add(m);
      list.push(m);
    }
    pieces.push({ key, meshes: list, per, from, shift });
  };
  add('front', 1, p => [p.sections[0]]);
  add('second', 2, p => [p.sections[1], p.sections[3]]);
  add('middle', 1, p => [p.sections[2]]);
  add('rear', 1, p => [p.sections[4]]);
  if (detailed || like) {
    add('bellows', 4, p => p.bellows);
    add('pantograph', 1, p => [p.sections[2]]);
  }
  if (detailed) {
    add('bogie', 3, p => p.bogies);
    add('cab', 1, p => [p.sections[0]]);
    add('handle', 1, p => [p.sections[0]], [3.45 - 1.22 + 0.30, 1.075, -0.66]);
  }
  let signs = null;
  if (detailed) {
    for (const im of model.images.slice(0, 1)) {
      createImageBitmap(im, { colorSpaceConversion: 'none' }).then(bmp => {
        const t = new THREE.Texture(bmp);
        t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true;
        shared.uAo.value = t;
      });
    }
    const c = document.createElement('canvas');
    c.width = ROW_W; c.height = ROW_H * cap;
    signs = { canvas: c, g: c.getContext('2d'), rows: new Array(cap).fill(''), texture: new THREE.CanvasTexture(c) };   // #24: data texture, not display colour: the lamps' coverage
    signs.texture.minFilter = THREE.LinearMipmapLinearFilter;
    signs.texture.anisotropy = 4;
    shared.uSigns.value = signs.texture;
  }
  if (!like) {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    shared.uAo.value ??= white;
    shared.uSigns.value ??= white;
  }

  // The destination display, as a dot matrix reads from the pavement: the line's number, then where it goes.
  function writeSign(row, line, to) {
    const text = `${line}|${to}`;
    if (!signs || signs.rows[row] === text) return;
    signs.rows[row] = text;
    const { g } = signs, y = row * ROW_H;
    g.fillStyle = '#000'; g.fillRect(0, y, ROW_W, ROW_H);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.font = `700 56px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
    g.fillText(line, 14, y + ROW_H / 2 + 3);
    const x = 30 + g.measureText(line).width;
    let size = 44;
    do g.font = `700 ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`; while (g.measureText(to).width > ROW_W - x - 12 && --size > 20);
    g.fillText(to, x, y + ROW_H / 2 + 3);
    g.fillStyle = 'rgba(0,0,0,0.42)';                          // the matrix's own grid
    for (let i = 0; i < ROW_W; i += 4) g.fillRect(i, y, 1, ROW_H);
    for (let j = 0; j < ROW_H; j += 4) g.fillRect(0, y + j, ROW_W, 1);
    signs.texture.needsUpdate = true;
  }

  return {
    group, cap, writeSign, shared, materials: [solid, clear].filter(Boolean),
    // A piece's geometry less its fittings, on the same buffers.
    without(key, order) {
      const m = pieces.find(p => p.key === key)?.meshes.find(x => x.renderOrder === order);
      if (!m) return null;
      const g = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(m.geometry.attributes)) if (n !== 'aTram') g.setAttribute(n, a);
      g.setIndex(m.geometry.index);
      g.setDrawRange(0, m.geometry.userData.whole);
      return g;
    },
    // Tram number k of this frame. row: its sign; ridden: the visitor sits in it; run, speed: metres and m/s; notch:
    // the driver's handle, -1 (brake) to 1.
    put(k, pose, { row = 0, ridden = false, run = 0, speed = 0, notch = 0, door = 0 } = {}) {
      for (const p of pieces) {
        p.from(pose).forEach((f, i) => {
          for (const m of p.meshes) {
            const at = k * p.per + i, a = m.instanceMatrix.array;
            writeFrame(a, at * 16, f, ...p.shift);
            if (p.shift[0]) {                                    // the handle turns about its pivot, across the tram
              const c = Math.cos(notch * 0.42), s = Math.sin(notch * 0.42), o = at * 16;
              for (let q = 0; q < 3; q++) { const x = a[o + q], y = a[o + 4 + q]; a[o + q] = x * c - y * s; a[o + 4 + q] = x * s + y * c; }
            }
            m.geometry.attributes.aTram.array.set([row + 0.9 * door, ridden ? 1 : 0, run, speed], at * 4);
          }
        });
      }
    },
    // The trams numbered in `set` are drawn by another set this frame: only the shadow pass (web/real.js) sees them here.
    hide(set) {
      for (const p of pieces) for (const m of p.meshes) {
        const a = m.geometry.attributes.aTram;
        for (const k of set) for (let i = 0; i < p.per; i++) a.array[(k * p.per + i) * 4 + 1] = -1;
        if (set.size) a.needsUpdate = true;
      }
    },
    end(n) {
      for (const p of pieces) {
        for (const m of p.meshes) {
          m.count = n * p.per;
          if (n) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aTram.needsUpdate = true; }
        }
      }
    },
  };
}

export const loadTram = (THREE, base, far = false) => loadGlb(`${base}tmk2200${far ? '-far' : ''}.glb.gz`);
