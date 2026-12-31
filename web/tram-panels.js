// The printed things in the tram the visitor rides: the line's map over the doors with today's stops, the pictograms, the
// word about not talking to the driver. One canvas, laid out by web/tram-plan.js PICTURES, which the model's own texture
// coordinates (blender/tmk_inside.py) point into. No operator's sign or logo is copied: these are drawn here.
import { PICTURES } from './tram-plan.js';

export const SHEET = [1024, 512];
const SANS = '"Arial Narrow", "Roboto Condensed", Arial, sans-serif', INK = '#1d2126', PAPER = '#f4f5f3', BLUE = '#0c52a0';

// A stop's name as a map over a door has room for: the long words cut the way a printer cuts them.
export function shortName(name, most = 17) {
  let s = name.replace(/\s+/g, ' ').trim();
  for (const [a, b] of [[/\bTrg bana Josipa Jelačića\b/i, 'Trg bana Jelačića'], [/\bTrg bana J\. Jelačića\b/i, 'Trg bana Jelačića'], [/\bGlavni kolodvor\b/i, 'Gl. kolodvor'], [/\bAutobusni kolodvor\b/i, 'Aut. kolodvor'],
    [/\bBranimirova tržnica\b/i, 'Branim. tržnica'], [/\bRemetinec\b/i, 'Remetinec']]) s = s.replace(a, b);
  return s.length > most ? `${s.slice(0, most - 1).trimEnd()}.` : s;
}

// scale: canvas pixels for one step of the sheet.
export function makePanels({ THREE, scale = 1 }) {
  const c = document.createElement('canvas');
  c.width = SHEET[0] * scale; c.height = SHEET[1] * scale;
  const g = c.getContext('2d'), texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  // Draw in one picture's own steps, from its top left corner.
  function on(name, draw) {
    const [x, y, w, h] = PICTURES[name];
    g.save();
    g.scale(scale, scale); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineCap = g.lineJoin = 'round';
    draw(w, h);
    g.restore();
  }
  const fill = (colour, w, h) => { g.fillStyle = colour; g.fillRect(0, 0, w, h); };
  const disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const path = (d, w) => { g.lineWidth = w; g.stroke(new Path2D(d)); };
  g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
  on('driver', (w, h) => {
    fill(PAPER, w, h);
    g.strokeStyle = BLUE; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = BLUE; g.fillRect(3, 3, w - 6, 62);
    g.fillStyle = '#fff'; g.font = `700 34px ${SANS}`; g.fillText('MOLIMO PUTNIKE', 22, 47);
    g.fillStyle = INK; g.font = `600 33px ${SANS}`;
    ['ne razgovarajte s vozačem', 'za vrijeme vožnje.', 'Držite se za rukohvate.'].forEach((t, i) => g.fillText(t, 22, 112 + i * 45));
  });
  on('chair', (w, h) => {
    fill(BLUE, w, h);
    g.strokeStyle = g.fillStyle = '#fff';
    disc(84, 38, 14);
    path('M84 60 L88 108 L128 108 L146 150 L160 146 M86 80 L120 80', 13);
    path('M76 88 A46 46 0 1 0 130 146', 11);
  });
  on('pram', (w, h) => {
    fill(BLUE, w, h);
    g.strokeStyle = g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(98, 96); g.lineTo(98, 46); g.arc(98, 96, 50, -Math.PI / 2, 0); g.fill();
    g.beginPath(); g.moveTo(46, 104); g.lineTo(152, 104); g.quadraticCurveTo(148, 140, 118, 140); g.lineTo(80, 140); g.quadraticCurveTo(52, 138, 46, 104); g.fill();
    path('M46 104 L30 72 L22 72', 10);
    disc(74, 162, 13); disc(126, 162, 13);
  });
  on('camera', (w, h) => {
    fill('#f2c81d', w, h);
    g.fillStyle = g.strokeStyle = INK;
    g.beginPath(); g.roundRect(34, 52, 92, 56, 9); g.fill();
    g.beginPath(); g.moveTo(130, 68); g.lineTo(162, 50); g.lineTo(162, 110); g.lineTo(130, 92); g.fill();
    g.textAlign = 'center'; g.font = `700 25px ${SANS}`; g.fillText('VIDEONADZOR', w / 2, 152);
  });
  on('card', (w, h) => {
    fill('#15181c', w, h);
    g.fillStyle = '#0d2c4a'; g.fillRect(12, 14, w - 24, 66);
    g.fillStyle = '#9fd3ff'; g.textAlign = 'center'; g.font = `600 17px ${SANS}`; g.fillText('PRISLONITE', w / 2, 43); g.fillText('KARTU', w / 2, 64);
    g.fillStyle = '#f2c81d'; g.beginPath(); g.roundRect(22, 104, w - 44, 76, 12); g.fill();
    g.strokeStyle = INK;
    for (const r of [12, 22, 32]) { g.lineWidth = 4.5; g.beginPath(); g.arc(44, 142, r, -0.85, 0.85); g.stroke(); }
  });
  on('stop', (w, h) => { fill('#24272b', w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 60px ${SANS}`; g.fillText('STOP', w / 2, 68); });

  let drawn = '';
  // The line's map: { number, colour, stops: [names in the order the tram calls at them] }.
  function line({ number, colour, stops }) {
    const key = `${number}|${stops.join('|')}`;
    if (key === drawn) return false;
    drawn = key;
    on('line', (w, h) => {
      fill(PAPER, w, h);
      g.fillStyle = colour; g.beginPath(); g.roundRect(10, 14, 54, 52, 8); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 38px ${SANS}`; g.fillText(number, 37, 53);
      const x0 = 92, x1 = w - 74, y = 65, n = stops.length, at = i => x0 + (x1 - x0) * i / Math.max(1, n - 1);
      g.strokeStyle = colour; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      g.textAlign = 'left';
      const size = Math.min(12, 34 * 12 / Math.max(14, n));
      stops.forEach((name, i) => {
        const end = i === 0 || i === n - 1;
        g.fillStyle = '#fff'; disc(at(i), y, end ? 5.5 : 4);
        g.strokeStyle = colour; g.lineWidth = 2; g.beginPath(); g.arc(at(i), y, end ? 5.5 : 4, 0, Math.PI * 2); g.stroke();
        g.save();
        g.translate(at(i) + 1, y - 9); g.rotate(-0.72);
        g.fillStyle = INK; g.font = `${end ? 700 : 500} ${end ? size + 1 : size}px ${SANS}`;
        g.fillText(shortName(name), 0, 0);
        g.restore();
      });
    });
    texture.needsUpdate = true;
    return true;
  }
  return { texture, canvas: c, line, dispose() { texture.dispose(); } };
}

// The driver's three displays on one canvas of 512 x 128: the road behind on each side, for these trams have cameras where
// others have mirrors, and between them what the driver reads: the speed, the stop that comes next, the doors.
export function makeDesk({ THREE }) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d'), texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  for (const [x0, s] of [[0, 1], [384, -1]]) {      // the tram's own blue side running back, the pavement, the houses
    g.save(); g.beginPath(); g.rect(x0, 0, 128, 128); g.clip();
    g.translate(x0 + (s > 0 ? 0 : 128), 0); g.scale(s, 1);
    g.fillStyle = '#9fb3c4'; g.fillRect(0, 0, 128, 60);
    g.fillStyle = '#8c8674'; g.fillRect(0, 22, 62, 40); g.fillStyle = '#a49a83'; g.fillRect(0, 34, 40, 30);
    g.fillStyle = '#74787a'; g.fillRect(0, 60, 128, 68);
    g.fillStyle = '#2c4f86'; g.beginPath(); g.moveTo(128, 6); g.lineTo(78, 50); g.lineTo(78, 68); g.lineTo(128, 122); g.fill();
    g.fillStyle = '#10151b'; g.beginPath(); g.moveTo(128, 24); g.lineTo(78, 53); g.lineTo(78, 60); g.lineTo(128, 74); g.fill();
    g.strokeStyle = 'rgba(230,240,250,0.5)'; g.lineWidth = 1; g.strokeRect(1.5, 1.5, 125, 125);
    g.restore();
  }
  let shown = '';
  // { speed: km/h, stop, doors: open, line, clock: 'HH:MM' }
  function show({ speed = 0, stop = '', doors = false, line = '', clock = '' }) {
    const kmh = Math.max(0, Math.round(speed)), key = [kmh, stop, doors, line, clock].join('|');
    if (key === shown) return false;
    shown = key;
    g.save(); g.beginPath(); g.rect(128, 0, 256, 128); g.clip(); g.translate(128, 0);
    g.fillStyle = '#071019'; g.fillRect(0, 0, 256, 128);
    g.textBaseline = 'alphabetic'; g.lineCap = 'round';
    g.strokeStyle = '#1f3346'; g.lineWidth = 9; g.beginPath(); g.arc(62, 70, 44, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
    g.strokeStyle = '#58c4ff'; g.beginPath(); g.arc(62, 70, 44, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * Math.min(1, kmh / 70) + 0.002)); g.stroke();
    g.fillStyle = '#eef6ff'; g.textAlign = 'center'; g.font = `700 38px ${SANS}`; g.fillText(String(kmh), 62, 80);
    g.fillStyle = '#7d93a8'; g.font = `500 14px ${SANS}`; g.fillText('km/h', 62, 100);
    g.textAlign = 'left';
    // as large as fits: a line's end or a stop may have a long name
    const fit = (text, weight, size, y) => {
      do g.font = `${weight} ${size}px ${SANS}`; while (g.measureText(text).width > 122 && --size > 11);
      g.fillText(text, 124, y);
    };
    g.fillStyle = '#ffb347'; fit(line, 700, 24, 32);
    g.fillStyle = '#eef6ff'; fit(stop, 600, 21, 66);
    g.fillStyle = '#7d93a8'; g.font = `500 14px ${SANS}`; g.textAlign = 'center'; g.fillText(clock, 62, 122);
    g.fillStyle = doors ? '#f2c81d' : '#2f8f57'; g.beginPath(); g.roundRect(124, 84, 122, 28, 6); g.fill();
    g.fillStyle = '#071019'; g.textAlign = 'center'; g.font = `700 16px ${SANS}`; g.fillText(doors ? 'VRATA OTVORENA' : 'VRATA ZATVORENA', 185, 104);
    g.restore();
    texture.needsUpdate = true;
    return true;
  }
  show({});
  return { texture, canvas: c, show, dispose() { texture.dispose(); } };
}
