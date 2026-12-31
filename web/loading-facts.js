// A quiet line under the loading bar that turns every few seconds while the city comes together: a fact about Zagreb,
// in the page's language. web/boot.js writes the .curtain-fact line into the curtain; web/app.js starts it here.
// (Not web/facts.js: that module draws the timeline's history markers on the map itself.)
import { curtain } from './curtain.js';

export const FACTS = [
  { hr: 'Slavoljub Penkala izumio je mehaničku olovku, penkalu, 1906. u Zagrebu.', en: "Slavoljub Penkala invented the mechanical pencil, the 'penkala', in Zagreb in 1906." },
  { hr: 'Zagrebačka uspinjača (66 m) najkraća je žičara za javni prijevoz na svijetu. Vozi od 1890.', en: "Zagreb's 66-metre funicular is the world's shortest public-transport funicular, running since 1890." },
  { hr: 'Zagrebački geofizičar Andrija Mohorovičić otkrio je 1910. granicu kore i plašta, Moho sloj.', en: 'In 1910 Zagreb geophysicist Andrija Mohorovičić found the boundary between crust and mantle, the Moho.' },
  { hr: "Posljednja 'vještica' progonjena u Zagrebu i Europi bila je Magda Logomer 1758. Spasila ju je Marija Terezija.", en: 'The last witch tried in Zagreb and Europe was Magda Logomer in 1758. Maria Theresa spared her.' },
  { hr: 'Igra kaladont dobila je ime po pasti za zube Kalodont, ne po Penkali.', en: 'The word game kaladont is named after the Kalodont toothpaste, not after Penkala.' },
  { hr: 'Prvi zagrebački tramvaj bio je konjski (1891.), električni je stigao tek 1910.', en: "Zagreb's first tram was horse-drawn (1891); the electric tram arrived only in 1910." },
  { hr: 'S kule Lotrščak svaki dan točno u podne puca Grički top, tradicija duga više od stoljeća.', en: 'From Lotrščak tower a cannon fires at noon every day, a century-old tradition.' },
  { hr: 'Zagrebačka katedrala sa svojih 108 metara bila je dugo najviša zgrada u Hrvatskoj.', en: 'Zagreb Cathedral, at 108 metres, was long the tallest building in Croatia.' },
  { hr: 'Muzej prekinutih veza osnovan je u Zagrebu i postao svjetski poznat.', en: 'The Museum of Broken Relationships was founded in Zagreb and became world-famous.' },
  { hr: 'Zagrebački Advent više je puta proglašen najboljim božićnim sajmom u Europi.', en: "Zagreb's Advent has repeatedly been voted Europe's best Christmas market." },
  { hr: 'Dolac, glavna zagrebačka tržnica, zove se i trbuh grada.', en: "Dolac, Zagreb's main market, is also called the city's belly." },
  { hr: 'Mirogoj s arkadama broji se među najljepša groblja Europe.', en: "Mirogoj, with its arcades, is among Europe's most beautiful cemeteries." },
];

const FACTS_EVERY_MS = 4000;

// Rotates FACTS on the curtain's .curtain-fact line, in the language getLang() says now, and stops when the curtain goes.
export function startFacts(getLang) {
  const el = document.querySelector('.curtain-fact');
  if (!el) return;
  let i = Math.floor(Math.random() * FACTS.length);
  const show = () => {
    const f = FACTS[i];
    el.textContent = f[getLang()] || f.en;
    i = (i + 1) % FACTS.length;
  };
  show();
  const timer = setInterval(show, FACTS_EVERY_MS);
  curtain.gone.then(() => clearInterval(timer));
}