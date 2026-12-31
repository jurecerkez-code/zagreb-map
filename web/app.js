import * as THREE from './vendor/three.module.js';
import { MapControls } from './vendor/MapControls.js';
import { fetchGz, decoder, inflated as inflate } from './gz.js';
import { readAttrs, ATTR_FLOATS } from './tile.js';
import { liftBounds } from './bounds.js';
import { YFLAG, YSRC } from './codes.js';
import { yearLine, sourceLine, rebuildLine, floorsLine, heightLine, towerLine, ratingLine, protLine, photoCredit, extractFor, cardLinks, fillUrl,
  isEstimate, placeLine, whyAnchor, boundClass } from './card.js';
import { shareText, shareLink, parseAt, findLayer } from './share.js';
import { googleMapsUrl } from './geo.js';
import { withTry } from './features.js';
import { planWalk, walkMapsUrl, walkMinutes } from './walk.js';
import { latLonToLocal, localToLatLon } from './sweref.js';
import { makeT, legacy, pickLang } from './i18n.js';
import { plaquesByGid, plaqueSection } from './plaque.js';
import { makeFacts } from './facts.js';
import { FALL_GLSL, MEADOW_GLSL, LANDS, FALL_S, RISE_S, WAVE_S, LAND, paceYear, paceTime } from './fall.js';
import { parseGrowth, comes, standsBy, landTexture, comesAt, CLOCK, COMES_W, GROWS } from './growth.js';
import { makeFilm, pathAt, stillAt } from './film.js';
import { makeReel, LENGTH_S } from './reel.js';
import { makeDust } from './dust.js';
import { OPEN_GLSL } from './openings.js';
import { makeCafes } from './cafe.js';
import { makeDolac } from './dolac.js';
import { makeFurniture, parseFurniture, withParks } from './furniture.js';
import { makePosts } from './posts.js';
import { makeSigns } from './signs.js';
import { makeTrg, onSquare, BAN, WELL, PIT_GLSL } from './trg.js';
import { makeParks, boxesUnder, FOUNTAINS } from './parks.js';
import { makeFountains, plainOf } from './fountains.js';
import { makeStatues, PLOTS, benchesRight } from './statues.js';
import { makeLandmarks, boxesFor } from './landmarks.js';
import { makeStadium, boxesOf as boxesOfStadium, inside, BOWL } from './stadium.js';
import { makeSport } from './sport.js';
import { makeVenues, AIRFIELD, RING } from './venues.js';
import { makeGuide, stand } from './guide.js';
import { waiting, onYard, YARDS } from './sljeme.js';
import { roughly } from './lanes.js';
import { makeWood, woodField } from './wood.js';
import { makeAround } from './around.js';
import { makeGraves } from './graves.js';
import { makeCountry } from './country.js';
import { makeCathedral, CATHEDRAL } from './cathedral.js';
import { makeMarko, MARKO } from './marko.js';
import { makeColumn, COLUMN } from './maria.js';
import { makeEye, makeProbe } from './eye.js';
import { sunFor, sunVector, sunIsNight, shownHour } from './sun.js';
import { archaeologySection } from './archaeology.js';
import { photoSlides, photoFigure } from './photos.js';
import { metroOnFrom, metroHref, METRO_KEY, stationCard } from './metro.js';
import { makeMetroLayer } from './metro-layer.js';
import { BOATS_KEY, boatsOnFrom, boatsShown, parseFerries, boatInfo, boatHtml } from './ferries.js';
import { makeFerries } from './ferries-layer.js';
import { makeTrams } from './trams-layer.js';
import { makeStreet, SOLID_LAYER } from './street.js';
import { standing } from './square.js';
import { PLACES, ORDER, freeFor, fovFor, makeHead, eyeOf, makeLook } from './passenger.js';
import { makeRoads } from './roads-layer.js';
import { tramInfo, tramHtml, tramClock, tramsDataPath } from './trams.js';
import { makeRideHud } from './ride-hud.js';
import { makeRideSound } from './ride-sound.js';
import { makeRadio, STATIONS } from './radio.js';
import { makeBoarding } from './boarding.js';
import { mountBoatTip } from './boat-tip.js';
import { estimateTone, inkOn, rgba, luma, rgb, unknownFill } from './tone.js';
import { THEMES, SHADING, SUN_LIGHT } from './themes.js';
import { chromeKind, chromeTokens, labSpecification, mountLabChrome } from './zagreb-lab.js';
import { DEFAULT_LOOK, YEARS_LOOK, createLooks, opensReal as opensRealAt } from './look.js';
import { mountSwitcher } from './switcher.js';
import { initialCollapsed, LEGEND_KEY, photoOnlyFrom, photoOnlyHref, markPhotos, plaquesOnFrom, plaquesHref, PLAQUE_KEY,
  questsOnFrom, QUESTS_KEY } from './panel.js';
import { cityCount, layerCount, tallyTitle, tallyFromAttrs, periodCounts, boundCounts } from './count.js';
import { placeLabels, labelAt, stepYear, filmYear, filmTimeAtYear, filmOrbit, filmOrbitProgress, countDatedAt } from './timeline.js';
import { unknownShown, readPref, writePref, prefAfterClick, unknownHint, easeShown, UNKNOWN_IN_S } from './unknown.js';
import { makeGround, cutFactor, levelAt, wetOf, LOD_TOL, chunkVertices, fineIndices, fineOf, parsePolygons, fadeWidth, fadeAtGrid, askWorker, withTimeout,
  FETCH_TIMEOUT_MS } from './terrain.js';
import { RELIEF_KEY, RELIEF_MAX, RELIEF_STEP, initialRelief, reliefNote, reliefValue, ease } from './relief.js';
import { howto } from './howto.js';
import { makeNorth } from './north.js';
import { makeOpening, viewBetween, OPENING } from './opening.js';
import { poolKerbs } from './pools.js';
import { shed, sizesOf, valuesOf } from './shed.js';
import { drawGraded, viewFrom, horizonFrom } from './graded.js';
import { sightToGround } from './sight.js';
import { ahead, steady } from './net.js';
import { curtain, shareOf } from './curtain.js';
import { startFacts } from './loading-facts.js';
import { makeHand } from './hand.js';
import { comeBack, cameBackTo } from './comeback.js';
import { holdsPicture, makeQuality, makeStopwatch, REST_MS, cityFirst, restOf } from './quality.js';
import { makeFunicular } from './funicular.js';
import { makeRopeway } from './ropeway.js';
import { makeSkiLifts, underLift } from './skilifts.js';
import { cabinLift, carLift } from './lifts.js';
import { mountSearch } from './searchbox.js';
import { makeHighlight } from './highlight.js';
import { aboutHtml, aboutTarget } from './about.js';
import { tabsHtml, newsHtml, showDot, newestDate, nextTab, NEWS_KEY } from './news.js';
import { buildingRef } from './report.js';
import { reportDialog } from './report-form.js';
import { yearIssueUrl } from './crowd-year.js';
import { cornerHtml, cornerParts } from './credits.js';
import { mountScenePlayer } from './scene-player.js';
import { WEATHER, makeWeather, initialWeather, weatherHref, frameRate, WEATHER_KEY, NAMES as WEATHER_NAMES, SNOW, WET, SHIMMER,
  snowInk } from './weather.js';
import { mountPostcard } from './postcard.js';
import { makeRoofYears, roofYearsOnFrom, ROOF_YEARS_KEY } from './roofyears.js';
import { makeMonuments, monumentsOnFrom, monumentCard, MONUMENTS_KEY } from './monuments.js';
import { nextMonumentMediaTab } from './monument-preview.js';
import { makeVeg, parseCityTrees, PHOTO_MONTH } from './veg.js';
import { makeSkyDome } from './air.js';
import { ERA_GLSL, FACADE_GLSL, SKIN_GLSL } from './facade.js';
import { makePosterPass, posterInks, posterColours, posterYear, nearestIndex } from './poster.js';
import { DISPLAY_FOG_GLSL, syncDisplaySky } from './display-fog.js';
import { REAL_GLSL, SHADOWMAP_GLSL, realUniforms, setDaylight, daylight, makeSunShadows, makeSkyMap, STILL_LAYER, HOUSE_LAYER, MOVER_LAYER } from './real.js';
import { STREET_GLSL, UNDER_CARPET_GLSL, carpetUniforms, makeCarpet, parseSquares, loadStreet, withRails } from './carpet.js';
import { DRAW, STYLE_GLSL, WALLS_GLSL, wallUniforms, loadFacades, loadShops, markLooks, markStoreys, readLooks } from './walls.js';
import { makeStartupQueue, buildInfoAllowed } from './startup-load.js';
import { makeMapUpdateMonitor, makeMapUpdateChip } from './cache-update.js';
import { loadOrthoData, loadRoofs } from './ortho-img.js';
import { Clipmap, CLIPMAP_GLSL, FAR_GROUND_GLSL, LEVELS as CLIP_LEVELS, SIDE as CLIP_SIDE, PER_FRAME, TILE_PX, fadeLand, parseIndex, wholeCity } from './ortho-clipmap.js';
import { turnedAbout } from './names.js';

// #24: authored sRGB becomes the renderer's working space. Every texture the city photographs (the roof and ground
// bytes, the trees, the roads' taper, the labels) carries its space on the texture; every uniform colour is a
// THREE.Color, so management converts it; every custom fragment shader ends in the tone-mapping + colourspace tail.
// Nothing comes back: no convertSRGBToLinear, no manual conversions anywhere.
THREE.ColorManagement.enabled = true;

// The look (web/look.js): Foto, the city as it is, or Classic, the city by year (setReal). THEME owns the scene;
// zagreb-lab.js owns the page's chrome. The page's own colours and font are set here already, before the city loads, so the loading line is drawn in it;
// applyLook (see Looks below) gives it to everything drawn in the look's colours.
const OPENS_REAL = opensRealAt(location.search), opensReal = () => OPENS_REAL;
const looks = createLooks();
// The real city opens whole: everything it is made of is in and built before the picture goes, so that nothing arrives, or
// holds a frame, under the visitor. Measured without this (2026-12-31): 21 MB came after the opening, and the streets past the
// centre alone held the page for 4.3 s, 2.1 s of them at once. What comes with it, and why: the houses past the centre and
// their roofs (any turn of the view shows them), their streets and trees, the trams (the first thing the page offers), the
// monuments, facts, cable car and tour (all of them stand on the map), the attributes (a card opens at the first click) and
// the churches in full (the first thing people fly to). A visitor who saves data gets the first view, and the rest behind it.
const WHOLE = OPENS_REAL && !navigator.connection?.saveData;
// What that weighs. On a slow line the map opens after 45 s without it. Who has been here has it on the device: what still
// takes long then is the device itself, where one picture can take 20 s, so 30 s after the page began nobody waits for more.
const REST_BYTES = 21e6, BEEN_HERE = !!navigator.serviceWorker?.controller;
const restWait = () => (BEEN_HERE ? Math.max(0, 30000 - performance.now()) : 45000);
// Noncritical city work waits for the reveal, with each idle job registered once.
const afterReveal = makeStartupQueue({
  // Everything the first picture shows, at once: the picture of the city in front of it goes when they are all in.
  first: ['looksOfReal', 'foto', 'ortho', 'terrain', 'openingFacts', 'attributes', 'roads', 'trees'],
  // The trams come early: the first thing the page offers is a ride on one. Then the city's edge, which nobody sees yet.
  order: ['trams', 'restPacks', 'restStreets', 'restTrees', 'restFacts', 'monuments', 'facts', 'lifts', 'tour'],
  // Neither the line nor the processor has anything else to do until the map is open.
  until: WHOLE ? null : curtain.gone,
  onFirst: part => { net.layers = part; showProgress(); },
  idle: () => new Promise(resolve => {
    if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 1500 });
    else setTimeout(resolve, 0);
  }),
});
let THEME_NAME, THEME, FONT, labChrome;
function applyPageLook(name) {
  THEME_NAME = name;
  THEME = THEMES[name];
  FONT = `"${THEME.font}"`;
  const ui = chromeTokens(name);
  for (const [k, v] of Object.entries(ui)) document.documentElement.style.setProperty(k, v);
  document.documentElement.style.setProperty('--sky', THEME.sky);
  // Map lettering keeps the scene font; the chrome has its own.
  document.documentElement.style.setProperty('--font', `"${THEMES[chromeKind(name)].font}"`);
  document.documentElement.dataset.theme = name;
  document.documentElement.dataset.ui = chromeKind(name);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME.sky);
  // Native surfaces (scrollbars, form controls, the dialog's own surface) follow the shared chrome tokens.
  document.documentElement.style.colorScheme = luma(rgb(ui['--bg'])) < 0.5 ? 'dark' : 'light';
  labChrome?.sync(chromeKind(name));
}
applyPageLook(looks.current);
labChrome = mountLabChrome(document);
labChrome.sync(chromeKind(looks.current));
const GROUP_COLORS = ['#ec0000', '#1f4e8c', '#d99a12', '#2e8b57', '#7b3fa0', '#00909a', '#8c5a2b', '#d6336c'];
const MAX_GROUPS = GROUP_COLORS.length;
const ATTR_W = 256;
// The "Year unknown" hatch: stripes HATCH_M metres apart, measured across them, each line HATCH_W of that.
// Seen from further away they go to twice that apart, then fade into their mean tone (FRAG).
const HATCH_M = 4, HATCH_W = 0.25;
const WORKERS = Math.min(4, navigator.hardwareConcurrency || 2);
const MODE = { period: 0, floors: 1, layers: 3 }; // 2 was Energy, removed

// Data lives in web/data/<version>/ (pipeline/s03_tiles.py); data/current.json names the version.
const CITY = 'zagreb';   // pipeline/city.py SLUG (Zagreb port)
const getJson = (url, init, how) => steady(url, init, how).then(r => {
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
});
// What the map cannot open without is asked for until it is here (web/net.js); the loading line says when the line is weak.
const needed = { tries: Infinity, missed: n => { if (n === 3) weakLine(true); } };
// UI strings come from web/i18n by stable id through T (see Language below), which exists once the strings are in.
// Until then the page speaks the language it is about to open in (web/i18n.js pickLang, the switch assumed on), from
// the one built-in line a failed start needs (boot.js has the same pair).
const QUERY = new URLSearchParams(location.search);
const savedLang = () => { try { return localStorage.getItem('hfh-lang'); } catch { return null; } };
let LANG = pickLang({ param: QUERY.get('lang'), saved: savedLang(), languages: navigator.languages || [navigator.language] });
startFacts(() => LANG);
let T = null;
const FAILED = { en: 'Could not load the city data. Reload the page to try again.',
  hr: 'Podatke grada nije bilo moguće učitati. Ponovno učitajte stranicu.' };
// The loading line in Swedish from the first moment: ?lang=, a saved choice, or a Swedish browser
// (decided 2026-10-17: city.LANG_FROM_BROWSER).
{
  const early = pickLang({ param: QUERY.get('lang'), saved: savedLang(), languages: navigator.languages || [navigator.language] });
  const ld = document.getElementById('loading');
  if (early === 'hr' && ld.querySelector('#progress') && ld.firstChild) ld.firstChild.textContent = 'Gradim grad ';
}
// A weak line is no failure: the page says that it goes on trying, and takes it back with the first byte.
const WEAK = { en: 'The connection is weak. Still trying…', hr: 'Veza je slaba. Pokušavam dalje…' };
let weak = false;
function weakLine(on) {
  const line = document.getElementById('loading');
  if (weak === on || failedId || line.hidden) return;
  weak = on;
  line.dataset.weak = on ? (T ? T('ui.weakline') : WEAK[LANG] || WEAK.en) : '';
  document.getElementById('ready').textContent = line.dataset.weak;
  if (on) curtain.say(line.dataset.weak);
}
let failedId = null;   // the message a failed start shows, redrawn by a language switch (applyStaticText)
// t(text): the English text the pure modules hand over (count.js, unknown.js, howto.js, the switcher), by its id
// (web/i18n.js LEGACY), the quests and layers included.
const t = s => (T ? legacy(T)(s) : s);
function loadFailed(e, id = 'ui.failed') {
  console.error(e);
  curtain.lift();
  failedId = id;
  const el = document.getElementById('loading');
  el.hidden = false;
  el.setAttribute('role', 'alert');      // the audit's finding 7: a failure is announced at once
  el.removeAttribute('aria-live');
  el.textContent = T ? T(id) : FAILED[LANG] || FAILED.en;
}
// A file the map can do without (the street names, the land, the water, the terrain): a warning in the console, never
// the fatal message over a map that works (the audit's finding 3).
const optional = what => e => console.warn(`${what} did not load; the map goes on without it.`, e);
// A failed start (a missing file, a dropped connection, bad JSON, no WebGL) shows loadFailed's message and stops
// the module here, on a promise that never settles: everything below needs the config.
const halt = (e, id) => { loadFailed(e, id); return new Promise(() => {}); };
// The Look button works from the start, while the city loads and after a failed start.
// The Hills slider sits in the Look panel; it appears once the city's terrain is known
// (applyStaticText), and is disabled if the terrain does not load. Its value reads "Flat" or the factor, and its line
// says what the map shows now (web/relief.js reliefValue, reliefNote). Read only once available (after the config).
const reliefUi = { available: false, step: RELIEF_STEP, get value() { return relief; }, get max() { return reliefMax; },
  get disabled() { return terrainState === 'failed'; }, choose: v => chooseRelief(v), label: v => reliefValue(v, LANG),
  note: () => reliefNote(relief, LANG, terrainState) };
// The map's layer switches sit in the Look panel under "Show on the map"; the list is empty until the data says
// which layers this build has (layerUi.ready, below). The boats' switch is on by default (`default`, so the Look
// button's dot stays off until it is switched off) and appears once their routes are in (loadFerries). On, it lets
// them show only at Today, and its hint says so, since at an earlier year it reads on over a map without boats.
const layerUi = { ready: false, title: () => T('ui.layers.title'), items: () => !layerUi.ready ? [] : [
  metroData && { id: 'metro-on', label: T('ui.metro'), on: metroOn, set: setMetro },
  ferryRoutes.length && { id: 'boats-on', label: T('ui.boats'), on: boatsOn, set: setBoats, default: true,
    hint: { id: 'boats-hint', cls: 'boats-hint', text: T('ui.boats.hint') } },
  plaqueList.length && { id: 'plaques-on', label: T('ui.plaques'), on: plaquesOn, set: setPlaques,
    hint: { id: 'plaques-hint', cls: 'plaques-hint', text: T('ui.plaques.hint') } },
  { id: 'roof-years-on', label: T('ui.roofYears'), on: roofYearsOn, set: setRoofYears, default: true },
  monuments && { id: 'monuments-on', label: T('ui.monuments'), on: monumentsOn, set: setMonuments, default: true },
  facts && { id: 'facts-on', label: T('ui.facts'), on: factsOn, set: setFacts,
    hint: { id: 'facts-hint', cls: 'facts-hint', text: T('ui.facts.hint') } },
  { id: 'photo-only', label: T('ui.photoOnly'), on: photoOnly, set: setPhotoOnly,
    hint: { id: 'photo-hint', cls: 'photo-hint', text: T('ui.photoOnly.hint') } }].filter(Boolean) };
// Under its own heading, the "Quests and walks" switch: shows or hides their buttons (see Walks below), when the build has them.
const extraUi = { title: () => T('ui.explore.title'), items: () => !layerUi.ready || !(FEATURES.quests || FEATURES.walks) ? [] : [
  { id: 'quests-walks-on', label: T('ui.questsWalks'), on: questsWalksOn, set: setQuestsWalks }] };
let pickLook = null;   // setReal, once the map stands
const switcher = mountSwitcher({ button: document.querySelector('.look-open'), panel: document.getElementById('look'), looks, t, pick: id => pickLook?.(id),
  relief: reliefUi, layers: layerUi, extras: extraUi });
const current = await getJson('data/current.json', { cache: 'no-cache' }, needed).catch(halt);
const { version } = current;
// The streets and the houses brought into agreement (pipeline/s21_streets.py): the streets' own lines and widths, and which
// houses stand open, are cut through or are gone. A small version of its own; without it the city is drawn as surveyed.
const STREETS = current.streets_version ? `data/${current.streets_version}/` : null;
const streetsIn = STREETS ? getJson(`${STREETS}streets.json`).catch(error => { console.warn('The streets\' own version did not load.', error); return null; }) : Promise.resolve(null);
// Which commit the page was built from (pages.yml stamps it). Console log and __dbg.__build, so "is it live?"
// answers itself: a stale tab names its stale build instead of impersonating today's deploy.
if (buildInfoAllowed(location.hostname)) getJson('build.json', { cache: 'no-store' }).then(b => {
  window.__build = b;
  if (b?.sha) console.info(`build ${String(b.sha).slice(0, 7)} · ${b.date}`);
}).catch(() => {});
const DATA = `data/${version}/`;
const TRAMS_DATA = tramsDataPath(current);
// The update offer is passive: nothing reloads until the visitor clicks it.
const offerMapUpdate = makeMapUpdateChip({ document, reload: () => location.reload() });
const mapUpdates = makeMapUpdateMonitor({
  currentVersion: version, serviceWorker: navigator.serviceWorker, fetchJson: getJson,
  onNewVersion: offerMapUpdate,
});
function startMapUpdates() { mapUpdates.start().catch(e => console.warn('Map updates are unavailable.', e)); }
// Load order: config, then pack0 (see Tiles). The other packs follow the first tile; land, water and labels follow the
// first frame with buildings. The hot attributes come last, once the map stands: nothing on the first screen reads them.
// The strings (web/i18n): both languages, a few KB, so the language switches without a reload.
// What's new (web/news.json, About's second tab) is optional: without it the tab is empty, the map starts as before.
const [config, I18N_EN, I18N_HR, NEWS] = await Promise.all([getJson(`${DATA}${CITY}.json`, undefined, needed),
  getJson('i18n/en.json', undefined, needed), getJson('i18n/hr.json', undefined, needed),
  getJson('news.json').catch(() => [])]).catch(halt);
streetsIn.then(doc => { if (doc?.credit) config.attribution = [...config.attribution || [], ...[doc.credit].flat()]; });   // the streets' own sources, in About's list
// Two languages, the city's and the world's: Croatian and English. Swedish, the language of the engine this map was
// built on, is gone from the page; its texts survive only in web/test/fixtures/sv.json, for the engine's own tests.
const I18N = { en: I18N_EN, hr: I18N_HR };
// The hot attributes (attrs.bin.gz, 2.85 MB) are not on the boot path any more: a picked building, the years on the
// roofs and the count read them, and none of those is in the first view. loadAttrs asks for them once the map stands.
// The count's own tally comes with them: the years the shader draws, a private house at its decade start
// (web/count.js tallyFromAttrs). config's spread histograms stay for drawHist.
let attrs = null, attrTally = null;
// What the opening view needs of them comes first, by itself (openingFacts): the same records, all 0xff where none is known yet.
let known = null;
// Features for v1.1 (Quests, Context layers, the language switch) stay in the code, switched off by
// config.features (pipeline/city.py FEATURES); their buttons are hidden, never removed.
// ?try=stories,plaques (web/features.js) switches one on for this visit only, to try it on the live site.
const FEATURES = withTry(config.features || {}, location.search);
// index.html starts the count at 0 and the reveal walks it up; on slow machines a visitor reads "0 zgrada" for a
// while, an empty city. Seed it with the known total for the day view — the reveal and the timeline still own it
// after this (the same span is rewritten whenever the visible set changes). fmt() below is a const in the temporal
// dead zone here, so format inline with the browser's own locale pick, which is how the page chooses too.
document.getElementById('count').textContent = (config.stats?.buildings ?? 0)
  .toLocaleString((navigator.language || '').toLowerCase().startsWith('hr') ? 'hr-HR' : 'en');
// Quests and walks: on for everyone since 2026-10-18; the Look panel's switch hides their buttons, remembered per
// device (web/panel.js questsOnFrom).
let questsWalksOn = questsOnFrom((() => { try { return localStorage.getItem(QUESTS_KEY); } catch { return null; } })());
const layers = FEATURES.layers ? await getJson(`${DATA}layers.json`).catch(halt) : [];
// Samfundet S:t Erik's blue plaques (web/plaque.js), with features.plaques (or the layers): optional, so a build without
// them still starts. The legend's switch shows them (markers and the card's section); off by default (web/panel.js).
const plaqueList = FEATURES.layers || FEATURES.plaques ? await getJson(`${DATA}plaques.json`).catch(() => []) : [];
const plaquesOf = plaquesByGid(plaqueList);
let plaquesOn = !!plaqueList.length && plaquesOnFrom(location.search, (() => { try { return localStorage.getItem(PLAQUE_KEY); } catch { return null; } })());
if (plaquesOn) history.replaceState(history.state, '', plaquesHref(location.href, true));
// Tunnelbanan (s16_metro's metro.json, web/metro.js), with features.metro: optional, so a build without it still
// starts. The legend's switch shows it, off by default, remembered and kept in the URL (?metro=1) like the plaques.
const metroData = FEATURES.metro ? await getJson(`${DATA}metro.json`).catch(() => null) : null;
let metroOn = !!metroData && metroOnFrom(location.search, (() => { try { return localStorage.getItem(METRO_KEY); } catch { return null; } })());
if (metroOn) history.replaceState(history.state, '', metroHref(location.href, true));
// Boats (web/ferries.js; s17_ferries' ferries.json), with features.ferries: the city's ferries and the Baltic ships on
// their real routes, as illustration. On by default, shown only at Today (not for an earlier year, while the film plays
// or during a story); the Look panel's switch turns them off, remembered per device. The file is optional and loads
// after the first frame with buildings (loadFerries), so it never holds up the city.
let ferryRoutes = [];
let boatsOn = boatsOnFrom((() => { try { return localStorage.getItem(BOATS_KEY); } catch { return null; } })());
// Years on the roofs (web/roofyears.js): on by default, the Look panel's switch turns them off, remembered per device.
let roofYearsOn = roofYearsOnFrom((() => { try { return localStorage.getItem(ROOF_YEARS_KEY); } catch { return null; } })());
let roofYears = null;   // made once the shared uniforms exist (see Tiles)
// Monuments (web/monuments.js): statues, busts, columns, fountains; on by default, remembered per device.
let monumentsOn = monumentsOnFrom((() => { try { return localStorage.getItem(MONUMENTS_KEY); } catch { return null; } })());
let monuments = null;  // made once monuments.json is in (loadMonuments)
layerUi.ready = true;

// ---------- Language ----------
// English and Swedish (features.lang turns the switch on). ?lang= sets this visit only; the switch's
// choice is remembered (hfh-lang); otherwise English, or the browser's language when it is Swedish once
// the build says so (config.langFromBrowser, off until then; web/i18n.js pickLang). The messages of a start
// that fails before the config is in follow the browser (above). Data may carry `<field>_sv` next to each English
// text (tr). T(id, vars): web/i18n's string in LANG; setLang renews it.
LANG = pickLang({ param: QUERY.get('lang'), saved: savedLang(), languages: navigator.languages || [navigator.language],
  fromBrowser: config.langFromBrowser === true, enabled: !!FEATURES.lang });   // a build without the key: English
// A data field's translation. The Zagreb build writes the Croatian of its own data (a period's label, a monument's
// name) into the _sv slot, since the engine's second field has always been that one; _hr is preferred where a file has it.
const tr = (o, k) => (LANG === 'hr' && (o?.[k + '_hr'] || o?.[k + '_sv'])) || (LANG === 'sv' && o?.[k + '_sv']) || o?.[k];
T = makeT(I18N, LANG);
const fmtLocale = () => (LANG === 'hr' ? 'hr-HR' : 'en');
document.querySelector('.quests-open').hidden = !(FEATURES.quests && questsWalksOn);
document.querySelector('.modes [data-mode="3"]').hidden = !FEATURES.layers;
document.querySelectorAll('.lang [data-lang]').forEach(b => { b.hidden = !FEATURES.lang; });
const periods = config.periods.map((p, i) => ({ ...p, color: THEME.periods[i] || p.color }));
const estColors = periods.map(p => estimateTone(p.color, THEME.estimateTo));
// The hide-estimates switch: area, estimate and period-only buildings leave the map, the count, the
// legend's totals and the histogram while the city is coloured by period. Remembered per device.
const EST_KEY = 'hfh-estimates';
let hideEst = false;
try { hideEst = localStorage.getItem(EST_KEY) === 'hidden'; } catch {}
// The "Highlight buildings with a photo" switch: the rest fade to the maquette, as the timeline's range fade does. On in the
// URL (?photos=1, web/panel.js). photoGids (photo-gids.json, s03_tiles) loads on first use.
let photoOnly = photoOnlyFrom(location.search);
let photoGids = null;
// Terrain. What the map draws is uRelief * t - uCutK * cut (true metres t and the terrace cut, web/terrain.js),
// in every shader and in surfaceAt, the CPU's copy: flat until the terrain is in.
const uRelief = { value: 0 }, uCutK = { value: 0 };
let ground = makeGround(null);
const surfaceAt = (x, z) => ground.surfaceAt(x, z, uRelief.value, uCutK.value);
// stockholm.json's terrain block and the Hills slider (web/relief.js), plus the M4 review's comparison levers,
// none offered to visitors: ?terrace=full|true|none (how much of the terrace cut to use), ?fade=<metres> (the edge
// fade's width) and ?edgebuildings=1 (buildings fade at the edge too).
const TERRAIN = config.terrain || null;
const PARAMS = new URLSearchParams(location.search);
// relief: the relief asked for, from 0 (flat) to reliefMax (the slider's top, 2.5), 1 being the true heights
const reliefMax = TERRAIN?.reliefMax ?? RELIEF_MAX;
let relief = initialRelief(location.search, (() => { try { return localStorage.getItem(RELIEF_KEY); } catch { return null; } })(),
  TERRAIN?.relief ?? 0, reliefMax);
let terrainState = 'flat'; // 'flat' (none yet, or none in this build), 'loading', 'ready' or 'failed' (still flat)
let terrainRoadGrid = null; // The worker-fitted terrain grid; FLAT_GRID is the fallback for the roads.
const TERRACE = ['full', 'true', 'none'].includes(PARAMS.get('terrace')) ? PARAMS.get('terrace') : TERRAIN?.terrace || 'full';
const FADE_M = fadeWidth(PARAMS.get('fade'), TERRAIN?.fadeM ?? 400);
// ?labels=top: names drawn over everything, as first specified (for comparison)
const LABELS_ON_TOP = PARAMS.get('labels') === 'top';
reliefUi.available = !!TERRAIN;
// The level of the water under a point (true metres; 0 until the terrain is in): where a water name lies.
let waterAt = () => 0;
let isWet = () => false;

// ---------- Scene ----------
const canvas = document.getElementById('scene');
let renderer;
// No WebGL: say so in the page's language, not that the data failed.
// Smooth edges: on plain screens, and on every phone and tablet, whose chips draw in small tiles and smooth those almost
// for free. Without it a roof's edge on a phone is a staircase at any sharpness the phone can draw.
const handheld = matchMedia('(hover: none) and (pointer: coarse)').matches;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { await halt(e, 'ui.nowebgl'); }
// #24: filmic output. The renderer owns the display transform: the neutral curve (Khronos PBR Neutral) at unit
// exposure. The light model already lands a lit surface on its own albedo, so exposure only has to place the
// highlight roll-off; the curve leaves the midtones and the shade alone instead of lifting them. The pick pass
// renders into a target and so stays raw and tone-mapping-free.
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
// The GPU's own name, read once: integrated chips (Intel, Mali, Adreno, Apple, ...) open the quality ladder one
// notch down instead of learning the lesson at 13 fps.
let gpuName = '';
try {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
} catch (_) { /* a redacted name is fine — the ladder starts at full and adapts on evidence */ }
// How sharp the picture is (web/quality.js), the same moving and standing. It opens where such a machine usually ends up:
// phones and tablets of Apple's one step under the finest, other handhelds and the fine screens of computers two, a plain
// screen at its own pixels.
// ?quality=<step> pins it there (0 = the finest) for captures and posters, where a screenshot must not depend on how fast
// the runner happened to draw the first frame. Without it the picture adapts as before.
const QUALITY_PIN = PARAMS.has('quality') ? Math.max(0, Number.parseInt(PARAMS.get('quality'), 10) || 0) : null;
const quality = makeQuality({ renderer, locked: QUALITY_PIN !== null, onLite: () => goLite(),
  start: QUALITY_PIN ?? (devicePixelRatio >= 1.5 ? (handheld && /Apple/i.test(gpuName) ? 1 : 2) : 0) });
const stopwatch = makeStopwatch(renderer.getContext());
// A device that crawls even at the smallest picture: smaller shadow maps, none for what moves (quality.lite, where each is
// decided). What has been drawn stays until it is drawn again.
function goLite() { document.documentElement.toggleAttribute('data-lite', quality.lite); arrive(); }
// A lost context (a GPU reset, a phone short of memory) leaves a blank map. The walls and streets were only on the chip
// (web/shed.js), so the page opens itself again over the same place (web/comeback.js); where it just did, it says so.
function viewNow() {
  const seen = ride ? ride.from : { pos: camera.position, target: controls.target };
  return { at: seen.pos.toArray(), to: seen.target.toArray() };
}
canvas.addEventListener('webglcontextlost', e => { if (!comeBack(viewNow())) loadFailed(e, 'ui.contextlost'); });
// The chip is back, and empty.
canvas.addEventListener('webglcontextrestored', () => { if (failedId === 'ui.contextlost') comeBack(viewNow(), { again: true }); });
renderer.setPixelRatio(quality.steps[quality.step]);
// Nearest first. three.js sorts by material before distance, and every tile has a material of its own, so the city was
// drawn in the order it arrived and a street's far side was shaded before the houses that hide it.
renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
renderer.setClearColor(THEME.sky);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 5, 60000);
// The view wants 0 and 1 and no more: the layers above belong to the sun's, the sky's and the street's own looks, and what
// has stepped aside for a finer model (web/cathedral.js) stays on them. The pick pass narrows it to 1 (tiles and terrain).
camera.layers.set(0); camera.layers.enable(1);
const controls = new MapControls(camera, canvas);
controls.enableDamping = true;
// The hand on the map (web/hand.js): the city follows it in the same frame and stands when it lets go.
const handRay = new THREE.Raycaster();
let flight = null;             // a flight to a place that was asked for: flyTo below
const hand = makeHand({ controls, camera, moved: () => invalidate(150), under(px, py) {
  const box = canvas.getBoundingClientRect();
  handRay.setFromCamera(new THREE.Vector2((px - box.left) / box.width * 2 - 1, 1 - (py - box.top) / box.height * 2), camera);
  const { origin: o, direction: d } = handRay.ray, t = d.y < -1e-3 ? (controls.target.y - o.y) / d.y : 1e6;
  return { x: o.x + d.x * t, z: o.z + d.z * t };
} });
const landNow = () => { const f = flight; flight = null; f?.done?.(); };   // the hand takes the map from a flight: what was to follow it follows now
canvas.addEventListener('pointerdown', e => { landNow(); hand.down(e); });
for (const e of ['pointerup', 'pointercancel']) canvas.addEventListener(e, ev => hand.up(ev));
canvas.addEventListener('wheel', landNow, { passive: true });
// Whether the camera moves: by more than half a point of the screen since the last beat, or a moment ago.
const cameraWas = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
let movedAt = -1e9, crawled = 0;
function cameraMoves(now) {
  if (camera.position.distanceTo(cameraWas.at) > 4e-4 * camera.position.distanceTo(controls.target) || 1 - Math.abs(camera.quaternion.dot(cameraWas.turn)) > 2e-8) movedAt = now;
  cameraWas.at.copy(camera.position); cameraWas.turn.copy(camera.quaternion);
  return now - movedAt < REST_MS;
}
// The invalidation clock (#23): what changes what is drawn asks for frames through __dbg.invalidate; the loop's
// restart note is in doWhatLetsItIdle below. A controls change (a drag, a key) also clears the pick's rest cache,
// since a moved camera answers a different building for the same resting pointer.
let dirtyUntil = 0;
let frameDue = -1;   // when the next frame is drawn; Infinity while nothing on the map moves (#23)
let pickKey = '';   // the resting pointer + tile count the last hover pick answered (see the pick block)
let pickGid = -1, pickRestAt = 0, pickBusy = false, pickReq = 0;   // rest state for the async hover pick (#23)
const invalidate = (ms = 0) => { dirtyUntil = Math.max(dirtyUntil, performance.now() + ms); frameDue = -1; };   // it wakes a sleeping map too
// Something has come in from the network: it wants frames too, but while the city is loading no more than the device
// can spare (`steady` in the loop), or on a slow one every layer would hold up the next. The visitor's own hand asks
// through invalidate and always gets the full rate.
let arrivedUntil = 0, settled = false, drew = false, drewAt = -Infinity, drawnMs = 16, pace = 0;   // pace: ms between two frames nobody's hand asked for, while the city loads
const arrive = (ms = 0) => { arrivedUntil = Math.max(arrivedUntil, performance.now() + ms); if (frameDue === Infinity) frameDue = pace ? drewAt + pace : -1; };
controls.addEventListener('change', () => { invalidate(150); pickKey = ''; pickReq++; });
addEventListener('resize', () => invalidate(200));
// Like a web map: drag moves the city; Ctrl/Cmd with the left button, or the right button, turns and tilts it.
// (OrbitControls swaps PAN for ROTATE itself while Ctrl, Cmd or Shift is held.) Shift works too but is not advertised
// (web/howto.js): a real Shift-drag is unreliable, since the browser takes a Shift-press for selection-extend and some
// browser shells take Shift-drag for themselves. One finger moves, two zoom and turn.
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.rotateSpeed = 0.6;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 18;            // near enough to look a statue in the face
controls.maxDistance = 30000;
// Arrow keys move the map (Shift/Ctrl/Cmd with them turns it), but not while a text field, a slider (input matches
// every type: the Look panel's Hills slider, a range, moves with them; the timeline's handles, role="slider")
// or a dialog (the pinned card too) has the keys. The N key (see Facing north) waits the same way.
const MAP_KEYS = { ...controls.keys };
// A code no key has: '' would match the empty code a phone's soft keyboard sends, and pan the map while
// someone types in the search field.
const NO_KEYS = { LEFT: 'NoKey', UP: 'NoKey', RIGHT: 'NoKey', BOTTOM: 'NoKey' };
controls.keyPanSpeed = 40;
controls.listenToKeyEvents(window);
const typingIn = el => el instanceof Element && Boolean(el.closest('input, textarea, select, dialog, [role="dialog"], [role="slider"]') || el.isContentEditable);
// Runs before the controls' own listener on window (capture phase), so each key press picks the key map to use.
addEventListener('keydown', e => { controls.keys = typingIn(e.target) ? NO_KEYS : MAP_KEYS; }, true);

// The hero view (city.HOME). A portrait screen sees a narrower slice, so the camera steps back until the
// same width fits, up to 2.2 times as far.
// Zagreb opens on what everybody knows it by, the cathedral, the Upper Town and the square, with the light on the side the
// camera sees (the data's own view looks south, into the shade).
const HOME = config.city === 'zagreb' ? { azimuth: 20, elevation: 32, span: 1100, x: 150, z: -190 } : config.home;
function goHome(h = HOME) {
  const az = THREE.MathUtils.degToRad(h.azimuth), el = THREE.MathUtils.degToRad(h.elevation);
  const d = h.span * 0.9 * Math.min(2.2, Math.max(1, 0.95 * innerHeight / innerWidth));
  const y = h.y ?? surfaceAt(h.x, h.z);
  controls.target.set(h.x, y, h.z);
  camera.position.set(h.x + d * Math.cos(el) * Math.sin(az), y + d * Math.sin(el), h.z + d * Math.cos(el) * Math.cos(az));
  controls.update();
}
goHome();
// Same direction, another distance: the overview for draw-call measurements is viewAt(20000).
function viewAt(distance) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, distance);
  controls.update();
}

// Land and water: flat polygons in the local frame (see pipeline/s04_base.py). With the terrain in, the land is drawn
// by the terrain and the water at its levels (loadTerrain). The flat land is fetched only for a build without terrain
// or when the terrain fails, and the flat water is drawn only with it (showFlat): drawn alone while the terrain
// loaded, it left the land in the sky's colour for 22 s on a slow line (the final review's VIEWER-4).
function polygonGeometry(buf) {
  const [nPoly, nRing, nVert] = new Uint32Array(buf, 0, 3);
  const ringStart = new Uint32Array(buf, 12, nPoly + 1);
  const vertStart = new Uint32Array(buf, 12 + 4 * (nPoly + 1), nRing + 1);
  const xz = new Float32Array(buf, 12 + 4 * (nPoly + 1) + 4 * (nRing + 1), 2 * nVert);
  const ring = r => {
    const pts = [];
    for (let v = vertStart[r]; v < vertStart[r + 1]; v++) pts.push(new THREE.Vector2(xz[2 * v], -xz[2 * v + 1]));
    return pts;
  };
  const shapes = [];
  for (let p = 0; p < nPoly; p++) {
    const shape = new THREE.Shape(ring(ringStart[p]));
    for (let r = ringStart[p] + 1; r < ringStart[p + 1]; r++) shape.holes.push(new THREE.Path(ring(r)));
    shapes.push(shape);
  }
  const g = new THREE.ShapeGeometry(shapes);
  g.rotateX(-Math.PI / 2);
  return g;
}
const flat = new THREE.Group();
scene.add(flat);
const land = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: THEME.land }));
const water = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: THEME.water }));
land.position.y = -0.05;
// Until the land is in the first houses stand on a plain sheet of its colour, not in the sky.
const sheet = new THREE.Mesh(new THREE.CircleGeometry(14000, 48).rotateX(-Math.PI / 2), land.material);
sheet.position.y = -0.5;
flat.add(sheet);
water.position.y = -0.4;
// Whether the water's polygons are in: showFlat adds the water mesh even when water.bin failed, as an empty mesh, and
// the boats sail only on water that is drawn (boatsNow).
let waterDrawn = false;
// Requested after the first frame with buildings (see the loop), so they never compete with pack0. Resolves with
// water.bin, which the terrain worker needs too.
async function loadBase() {
  const waterBuf = await fetchGz(`${DATA}water.bin.gz`);
  water.geometry = polygonGeometry(waterBuf);
  waterDrawn = true;
  if (!TERRAIN) await showFlat();
  return waterBuf;
}
async function loadLand() {
  land.geometry = polygonGeometry(await fetchGz(`${DATA}land.bin.gz`));
  flat.add(land);
}
// The flat map: the land, then the water with it (its geometry arrives with loadBase, before or after).
async function showFlat() {
  await loadLand();
  sheet.visible = false;
  flat.add(water);
}

// ---------- Street and canal names ----------
// Flat on the ground, turned along the street (pipeline/s07_labels.py). Textures are drawn on first use, and drawn
// again in the new look's colours and font after a switch (redrawLabels).
const labelGroup = new THREE.Group();
scene.add(labelGroup);
const labelTex = new Map();
const LABEL_PX = 64;
function textureFor(L) {
  let t = labelTex.get(L.name + L.water);
  if (t) return t;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = `${L.water ? 'italic 500' : '500'} ${LABEL_PX * 0.62}px ${FONT}, sans-serif`;
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(L.name).width + LABEL_PX * 0.4);
  c.height = LABEL_PX;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = LABEL_PX * 0.12;
  ctx.strokeStyle = L.water ? rgba(THEME.water, 0.85) : THEME.labelHalo;
  ctx.fillStyle = L.water ? THEME.waterInk : THEME.labelInk;
  ctx.strokeText(L.name, LABEL_PX * 0.2, LABEL_PX / 2);
  ctx.fillText(L.name, LABEL_PX * 0.2, LABEL_PX / 2);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;   // #24: canvas pixels are authored sRGB
  t.anisotropy = 4;
  t.userData = { aspect: c.width / c.height };
  labelTex.set(L.name + L.water, t);
  return t;
}
// Sixteen segments along a name and two across, so it can follow the ground (labelMaterial). Its bounding sphere
// (radius 1, a name's whole length once scaled) holds a name on a slope of up to 60° along it: the mesh stands at the
// name's lifted height (labelY), and three.js culls it like everything else.
const labelPlane = new THREE.PlaneGeometry(1, 1, 16, 2);
labelPlane.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
// Names lie on the ground: the vertex shader sets each vertex's height from the terrain (hEff, like everything
// else) plus 0.6 m, or a water name's on its water's level plus 0.4 m (uOnWater, uLevel: a canal's banks are carried
// two nodes into it), then moves it towards the camera along its own ray by how far the drawn ground may stand above
// hEff there (the cell's twist, doubled for the name's own straight spans, and LOD_TOL at the relief), so the pixel
// stays where it is but the name never sinks into a slope; a water name, flat at its level, moves 0.5 m. Hills and
// buildings in front still hide them (depth test on). ?labels=top turns the depth test off, as first specified,
// for the M4 comparison. A name fades into the fog (uFog) as the ground under it does, so in the weather's Fog the far
// names go grey with the city rather than lying crisp over it.
const TERRAIN_UNIFORMS = ['uTerrain', 'uGridO', 'uGridN', 'uCell', 'uRelief', 'uCutK'];
function labelMaterial(map, onWater) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: !LABELS_ON_TOP });
  m.toneMapped = false;   // #24: labels are interface, not film: crisp ink, no tone curve over them
  m.userData.level = { value: 0 };
  m.onBeforeCompile = s => {
    for (const k of TERRAIN_UNIFORMS) s.uniforms[k] = uniforms[k];
    s.uniforms.uLevel = m.userData.level;
    s.uniforms.uOnWater = { value: onWater ? 1 : 0 };
    s.uniforms.uFog = uniforms.uFog;
    s.vertexShader = GRID_GLSL + TERRAIN_GLSL + `
      uniform float uLevel, uOnWater;
      varying float vDEye;
      float hTwist(vec2 w) {
        ivec2 i = ivec2(floor((w - uGridO) / uCell));
        return 0.25 * abs(hNode(i) - hNode(i + ivec2(1, 0)) - hNode(i + ivec2(0, 1)) + hNode(i + ivec2(1, 1)));
      }
` + s.vertexShader.replace('#include <project_vertex>', `
      vec4 wpos = modelMatrix * vec4(transformed, 1.0);
      wpos.y = uOnWater > 0.5 ? uLevel * uRelief + 0.4 : hEff(wpos.xz) + 0.6;
      vec4 mvPosition = viewMatrix * wpos;
      float dEye = length(mvPosition.xyz);
      vDEye = dEye;
      float bias = 0.5 + ${LOD_TOL.toFixed(1)} * uRelief + 2.0 * hTwist(wpos.xz);
      bias = uOnWater > 0.5 ? 0.5 : bias;   // water is flat at its level: the ground's error is not its own
      mvPosition.xyz *= max(dEye - bias, 1.0) / dEye;
      gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = `
      uniform vec2 uFog;
      varying float vDEye;
` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.a *= 1.0 - smoothstep(uFog.x, uFog.y, vDEye);`);
  };
  m.customProgramCacheKey = () => 'hfh-label';
  return m;
}
// The height labelMaterial lifts a name to at its middle: where its mesh stands, so three.js culls it where it is drawn
// (updateLabels follows the relief as it changes). A water name's level is its material's uLevel, read once.
const labelY = l => (l.L.water ? l.mesh.material.userData.level.value * uRelief.value + 0.4 : surfaceAt(l.x, l.z) + 0.6);
// Each visible name is one draw call: at most this many at once, most important first (tier, then length).
const MAX_LABELS = 120;
let labelsShown = 0;
// Set once the look's font has loaded or failed to (loadLabelFont); a switch unsets it until the new font is in, so
// no name is drawn in a fallback face. A failed load (a missing or corrupt woff2) must not stall the labels for good:
// it only logs, and the labels draw in the fallback font. Only the latest switch's font counts.
let fontReady = false, fontAsked = 0;
function loadLabelFont() {
  fontReady = false;
  const ask = ++fontAsked, font = FONT;
  (document.fonts?.load(`500 16px ${font}`) ?? Promise.resolve())
    .catch(e => console.warn(`The font ${font} did not load; labels use the fallback`, e))
    .then(() => { if (ask === fontAsked) { fontReady = true; drawHist(); } });
}
// A switch disposes every name's mesh material and texture; updateLabels makes new ones once the font is in.
function redrawLabels() {
  invalidate(700);   // names are re-laid over the next update ticks (#23)
  for (const l of labels) if (l.mesh) { labelGroup.remove(l.mesh); l.mesh.material.dispose(); l.mesh = null; }
  for (const tex of labelTex.values()) tex.dispose();
  labelTex.clear();
  labelsShown = 0;
  loadLabelFont();
  roofYears?.retheme();
  monuments?.retheme();
}
// The plaques' markers: a blue disc above each plaque's building, the same size on screen at any distance. A click
// on one picks the building under it, whose pinned card shows the plaque.
const plaqueGroup = new THREE.Group();
plaqueGroup.visible = plaquesOn;
scene.add(plaqueGroup);
if (plaqueList.length) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f4e9c'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(32, 32, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false });
  for (const p of plaqueList) {
    const s = new THREE.Sprite(mat);
    s.scale.set(0.022, 0.022, 1);
    s.renderOrder = 3;
    s.userData = { x: p.x, z: p.z, gid: p.gid, h: 0 };   // the attributes (loadAttrs) give the height, after the map
    plaqueGroup.add(s);
  }
}
// Each marker follows the relief as it changes.
function updatePlaqueMarkers() {
  for (const s of plaqueGroup.children) s.position.set(s.userData.x, surfaceAt(s.userData.x, s.userData.z) + s.userData.h + 4, s.userData.z);
}
// The metro's lines and stations (web/metro-layer.js); the timeline's year drives them, at Today what is open today.
const metroLayer = metroData ? makeMetroLayer(THREE, { metro: metroData, surfaceAt, camera, theme: () => THEME, T }) : null;
if (metroLayer) { metroLayer.group.visible = metroOn; scene.add(metroLayer.group); }
const todayIso = () => new Date().toISOString().slice(0, 10);
let storyLayers = new Set();   // the layers a playing story shows whatever the legend says (web/scene-player.js)
const metroShown = () => metroOn || storyLayers.has('metro');
function updateMetro(dist) {
  if (!metroShown() || !metroLayer) return;
  const y = uniforms.uYear.value;
  metroLayer.update(Math.floor(y), y >= config.yearMax ? todayIso() : null, dist);
}
// The boats (web/ferries-layer.js), once ferries.json is in; step() moves them every frame while they show.
let ferries = null;
// The trams (web/trams-layer.js), once trams.json and the binaries are in; step() places them every frame while they
// show. Declared here, with the boats: the pick pass reads it, and it is emptied and refilled after the city stands.
let trams = null;
let roads = null;
// The vegetation (web/veg.js), loaded after the map stands. Declared here too: the pick pass hides it.
let veg = null;
async function loadFerries() {
  ferryRoutes = parseFerries(await getJson(`${DATA}ferries.json`));
  if (!ferryRoutes.length) return;
  ferries = makeFerries(THREE, { routes: ferryRoutes, uniforms, fadeGlsl: GRID_GLSL + FADE_GLSL, look: () => THEME_NAME, calm,
    camera, fadeAt: (x, z) => fadeAtGrid(uniforms.uFade.value.image?.data, { x0: uniforms.uGridO.value.x,
      z0: uniforms.uGridO.value.y, cell: uniforms.uCell.value, nx: uniforms.uGridN.value.x, nz: uniforms.uGridN.value.y }, x, z) });
  scene.add(ferries.group);
  // The switch and About's line on the boats appear now, but a panel the visitor has open is never rebuilt under them
  // (its focus and its rows stay put): the Look panel shows the switch when it next opens (switcher open() renders),
  // and an open About gains its line once it closes.
  switcher.markLayers();
  if (about.open) about.addEventListener('close', renderAbout, { once: true });
  else renderAbout();
}
// Boats float on drawn water: the terrain's levels, or the flat water (a build without terrain, or a failed one) once
// its polygons are in.
const boatsNow = () => boatsShown({ on: boatsOn, year: uniforms.uYear.value, yearMax: config.yearMax, playing,
  story: document.body.classList.contains('scene-on') }) && (terrainState === 'ready' || (waterDrawn && water.parent === flat));
let labels = [];
// Requested after the first frame with buildings, like land and water.
async function loadLabels() {
  const data = await getJson(`${DATA}labels.json`);
  labels = data.flatMap(L => L.pts.map(([x, z, ang, len, wid]) => ({ L, x, z, ang, len, wid: wid || 20, mesh: null })))
    .sort((a, b) => a.L.tier - b.L.tier || b.len - a.len);
}
function updateLabels(dist) {
  if (!fontReady) return;
  // Label height in metres, roughly constant on screen; the canals and main streets read larger.
  const h1 = THREE.MathUtils.clamp(dist * 0.014, 4, 44), h2 = THREE.MathUtils.clamp(dist * 0.01, 3, 15);
  // Names appear only when the camera comes close: canals and main streets first, the rest closer still.
  const near = dist * 1.2, far = dist * 2;
  // Greedy collision: canals and main streets first, then the longest stretches; a label is dropped
  // when an accepted one already sits within a few label heights of it.
  const taken = new Map(), C = h1 * 5; // one grid, cells as wide as the largest separation
  const cellOf = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  const clear = (l, sep) => {
    const cx = Math.floor(l.x / C), cz = Math.floor(l.z / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const q of taken.get(`${cx + i},${cz + j}`) || []) if ((q.x - l.x) ** 2 + (q.z - l.z) ** 2 < sep * sep) return false;
    }
    return true;
  };
  let shown = 0;
  for (const l of labels) {
    const d = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    let show = shown < MAX_LABELS && d < (l.L.tier === 1 ? far : near) && dist < (l.L.tier === 1 ? 3200 : uniforms.uReal.value > 0.5 ? 800 : 1300);
    const sep = (l.L.tier === 1 ? h1 : h2) * 5;
    if (show && !clear(l, sep)) show = false;
    if (show) {
      const key = cellOf(l.x, l.z);
      if (!taken.has(key)) taken.set(key, []);
      taken.get(key).push(l);
    }
    if (show && !l.mesh) {
      const tex = textureFor(l.L);
      l.mesh = new THREE.Mesh(labelPlane, labelMaterial(tex, l.L.water));
      l.mesh.material.userData.level.value = l.L.water ? waterAt(l.x, l.z) : 0;
      // Turn about the vertical first, then lay the plane flat; its height comes from the ground (labelMaterial).
      l.mesh.rotation.set(-Math.PI / 2, THREE.MathUtils.degToRad(-l.ang), 0, "YXZ"); // ang is measured towards +z, Y turns towards -z
      l.mesh.position.set(l.x, labelY(l), l.z);
      l.mesh.renderOrder = 2;
      labelGroup.add(l.mesh);
    }
    if (l.mesh) {
      // Never taller than the street or canal is wide, so a name stays off the buildings.
      const h = Math.min(l.L.tier === 1 ? h1 : h2, l.wid * 0.55);
      const w = h * l.mesh.material.map.userData.aspect;
      // A name much longer than its stretch of street would spill over the buildings.
      if (show && (w > l.len * 1.1 || h < 2.5)) show = false;
      l.mesh.visible = show;
      if (show) { l.mesh.scale.set(w, h, 1); l.mesh.position.y = labelY(l); shown++; }
      if (show) {
        l.turned = turnedAbout(l.ang, [camera.matrixWorld.elements[0], camera.matrixWorld.elements[2]], l.turned);
        l.mesh.rotation.y = (l.turned ? Math.PI : 0) - THREE.MathUtils.degToRad(l.ang);
      }
    }
  }
  labelsShown = shown;
}

// ---------- Shared uniforms ----------
const col = c => new THREE.Color(c);
// A number written into GLSL as a float literal (1 -> 1.0), for constants shared with JavaScript (themes.js SHADING).
const glf = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));
function dataTexture(data, w, h, format, type) {
  const t = new THREE.DataTexture(data, w, h, format, type);
  t.unpackAlignment = 1;   // a one-byte texel row of odd width is not 4-byte aligned
  t.needsUpdate = true;
  return t;
}
const uniforms = {
  uYear: { value: config.yearMax },
  uYearFrom: { value: config.yearMin - 1 },
  uMode: { value: MODE.period },
  uPalette: { value: periods.map(p => col(p.color)) },
  uMask: { value: periods.map(() => 1) },
  uNow: { value: 0 },                              // seconds, for tiles dropping in as they load
  uRoofless: { value: 0 },                         // 1 while the houses are looked at from above: without the roofs on posts
  uPlaying: { value: 0 },                          // while the film plays buildings fall into place (web/fall.js)
  uRise: { value: 0.01 },
  uLayerAt: { value: -10 },                        // seconds; when a context layer opened, its buildings rise                          // years a building's entrance spans; only the film widens it
  uGroupBit: { value: Array(MAX_GROUPS).fill(-1) },
  uGroupColor: { value: GROUP_COLORS.map(col) },
  uMaquette: { value: col(THEME.maquette) },
  uUnknown: { value: col(THEME.unknown) },
  uEstimateTo: { value: col(THEME.estimateTo) },   // estimates mix towards this; hover towards uHoverTo (web/themes.js)
  uHoverTo: { value: col(THEME.hoverTo) },
  uShowUnknown: { value: 1 },                      // how far buildings without a year stand, 1 to 0 (stepUnknown)
  uHideEst: { value: hideEst ? 1 : 0 },            // 1 while the legend's switch hides the estimated years
  uPhotoOnly: { value: 0 },                        // 1 while the legend's photo switch fades buildings without one
  uHatch: { value: THEME.unknownHatch ? 1 : 0 },   // 1 on a look that hatches "Year unknown", in uHatchInk
  uHatchInk: { value: col(THEME.unknownHatch || THEME.unknown) },
  uFloors: { value: THEME.floors.map(col) },       // the look's Floors ramp (web/themes.js)
  uHover: { value: -1 },
  uSelected: { value: -1 },
  uForce: { value: -1 },                           // the building picked from search: drawn whatever hides it
  uLast: { value: new THREE.Vector3() },           // the film's last wave: where it starts, and 1 while it runs (web/fall.js)
  // The film in the real look: 1 while it is on, its share, how many falls it is long, how high they start (web/fall.js
  // falling is 1); the share at which each house comes (web/growth.js); the open land and when it ends (web/fall.js).
  uFilm: { value: new THREE.Vector4(0, 1, 1, 1) }, uComes: { value: null },
  uTown: { value: new THREE.Vector4() }, uTownMap: { value: null }, uFields: { value: null },
  // the boxes and the ground that the modelled square and churches replace (web/trg.js, web/cathedral.js, web/marko.js)
  uGone: { value: new THREE.Vector3(-1, -1, -1) }, uGoneToo: { value: new THREE.Vector3(-1, -1, -1) }, uGoneMore: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(-1, -1, -1, -1)) }, uBuilt: { value: null }, uPit: { value: new THREE.Vector3() },
  uBlind: { value: 0 },
  uFogColor: { value: col(THEME.sky) },
  // #24: display-space partner to the working colour. syncDisplaySky updates both sky paths.
  uFogDisplay: { value: new THREE.Vector3() },
  uFog: { value: new THREE.Vector2(9000, 26000) },
  // Terrain: one texture of (true metres, terrace cut) per grid node, read with texelFetch, and the edge fade;
  // 1 x 1 placeholders until loadTerrain replaces them. uSun is the one sun buildings and ground share (themes.js
  // SHADING, which the looks' colour checks use too).
  uRelief, uCutK,
  uTerrain: { value: dataTexture(new Float32Array(2), 1, 1, THREE.RGFormat, THREE.FloatType) },
  uFade: { value: dataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType) },
  uGridO: { value: new THREE.Vector2(0, 0) }, uGridN: { value: new THREE.Vector2(1, 1) }, uCell: { value: 1 },
  uEdgeBuildings: { value: 0 },
  // The country past the border (web/country.js): how far it has come, its picture, and where a place lies in that.
  uCountry: { value: 0 }, uCountryTex: { value: null }, uCountryAt: { value: new THREE.Vector4() },
  uSun: { value: new THREE.Vector3(...SHADING.sun).normalize() },
  // #24: the scene's one light, a near-white warm sun against a cool sky (#24). The walls' and roofs' shading
  // (SHADING.wallMin/wallLit) is gone: lighting is the model below, sunAzimuth/sunAmt handled by their colours.
  uSunCol: { value: new THREE.Color('#ffdcae') },
  uSkyCol: { value: new THREE.Color('#b3c7dd') },
  // The Foto look (themes.js foto): the real photographed roof and ground colours from data/<version>/roof_rgb.bin
  // and ground_rgb.bin (pipeline/s06_zagreb_ortho.py, sampled by scripts/sample_ortho.py). uFoto 1 only in that look
  // and only once the files loaded; alpha 0 on a texel means "not sampled", so the period colour stays honest.
  // Vegetation ground cover (web/veg.js): the mapped green classes painted into the terrain as one RGBA texture,
  // rebuilt per look. uVegN/uVegOrigin/uVegCell place it in world xz; alpha 0 means "no mapped green here".
  uVegTex: { value: null }, uVegN: { value: new THREE.Vector2(1, 1) }, uVegOrigin: { value: new THREE.Vector2(0, 0) },
  uVegCell: { value: 16 }, uVegOn: { value: 0 }, uLeafy: { value: 1 },   // uLeafy: how green the woods are, by the season
  // The hills that cast the sun's shadows (terrain-worker.js), and the night flag.
  uHgt: { value: null }, uHgtN: { value: new THREE.Vector2(1, 1) }, uHgtO: { value: new THREE.Vector2(0, 0) },
  uHgtCell: { value: 40 }, uHgtOn: { value: 0 }, uNight: { value: 0 },
  uHgtShow: { value: QUERY.get('hgtshow') === '1' ? 1 : 0 },   // ?hgtshow=1 paints the height field itself
  uFoto: { value: 0 },
  uFotoGround: { value: 0 },      // Foto's ground too, or the look's land (?fotoground=0)
  uRoof: { value: null },
  uGround: { value: null },
  // The orthophoto clipmap (web/ortho-clipmap.js, issue #36): five levels of real tiles in one texture's layers, sampled
  // by plan position in FRAG (roofs) and TERRAIN_FRAG (ground). uClipOn stays 0 until the tiles are there and the look
  // is Foto, so every other look and every city without tiles draws exactly what it did before (the sampled means).
  uClip: { value: null }, uClipAt: { value: CLIP_LEVELS.map(() => new THREE.Vector3()) }, uClipTrue: { value: new THREE.Vector4() },
  uClipOn: { value: 0 }, uClipLand: { value: 1 },
  uFaint: { value: 0.13 },                         // today's city during a story: its opacity (setFaint)
  uFaintColor: { value: col(THEME.ui['--ink']) },
  // The weather (web/weather.js makeWeather sets them; WEATHER_GLSL and WAVE_GLSL read them): how far snow lies and
  // the rain has wetted roofs and ground, 0 to 1, the look's snow colour, the water's ripple phase (0 to 1, wrapped)
  // and the ripples' strength (1, more in the rain). uSnowEven lays the snow evenly, at its deepest, instead of in drifts:
  // the poster's frame only (drawShot), where drifts would print as blotches of two inks.
  uSnow: { value: 0 }, uWet: { value: 0 }, uSnowInk: { value: col(snowInk(THEME)) }, uSnowEven: { value: 0 },
  uWave: { value: 0 }, uRipple: { value: 1 },
  // The real look (web/real.js, web/walls.js): plaster, stone and glass under one sun with one sky and true shadows.
  ...realUniforms(THREE), ...wallUniforms(), ...carpetUniforms(THREE),
};

// The terrain grid's uniforms: every shader stage that reads the grid includes this once, before TERRAIN_GLSL,
// FADE_GLSL or both (GLSL ES 3.00 refuses a uniform declared twice in one stage).
const GRID_GLSL = /* glsl */`
  uniform vec2 uGridO, uGridN;
  uniform float uCell;
`;
// The terrain's height in every shader that needs it (buildings, ground, walls, names): bilinear over the nodes, each
// clamped on its own, exactly as web/terrain.js makeGround and pipeline/terrain.py bilinear do. Needs GRID_GLSL.
const TERRAIN_GLSL = /* glsl */`
  uniform sampler2D uTerrain;
  uniform float uRelief, uCutK;
  float hNode(ivec2 i) {
    vec2 v = texelFetch(uTerrain, clamp(i, ivec2(0), ivec2(uGridN) - 1), 0).rg;
    return uRelief * v.r - uCutK * v.g;
  }
  float hEff(vec2 w) {
    vec2 g = (w - uGridO) / uCell, f = floor(g), t = g - f;
    ivec2 i = ivec2(f);
    return mix(mix(hNode(i), hNode(i + ivec2(1, 0)), t.x), mix(hNode(i + ivec2(0, 1)), hNode(i + ivec2(1, 1)), t.x), t.y);
  }
  vec2 hEffGrad(vec2 w) {
    vec2 g = (w - uGridO) / uCell, f = floor(g), t = g - f;
    ivec2 i = ivec2(f);
    float a = hNode(i), b = hNode(i + ivec2(1, 0)), c = hNode(i + ivec2(0, 1)), d = hNode(i + ivec2(1, 1));
    return vec2((b - a) * (1.0 - t.y) + (d - c) * t.y,
      (c - a) * (1.0 - t.x) + (d - b) * t.x) / uCell;
  }
  // how much the drawn ground varies over the cell under w: a wall's skirt reaches half of it further down
  float hRange(vec2 w) {
    ivec2 i = ivec2(floor((w - uGridO) / uCell));
    float a = hNode(i), b = hNode(i + ivec2(1, 0)), c = hNode(i + ivec2(0, 1)), d = hNode(i + ivec2(1, 1));
    return max(max(a, b), max(c, d)) - min(min(a, b), min(c, d));
  }
`;
// The edge fade: 1 inside, 0 at the municipality's edge, linear between nodes. Needs GRID_GLSL. Once the country past the
// border is there (web/country.js), nothing pales into the sky any more: the ground goes over into its picture (TERRAIN_FRAG).
const FADE_GLSL = /* glsl */`
  uniform sampler2D uFade;
  uniform float uCountry;
  float edgeAt(vec2 w) { return texture(uFade, ((w - uGridO) / uCell + 0.5) / uGridN).r; }
  float fadeAt(vec2 w) { return max(edgeAt(w), uCountry); }
`;
// Snow and rain on the roofs (FRAG) and the ground (TERRAIN_FRAG), web/weather.js SNOW and WET: uSnow and uWet ease
// from 0 to 1 as the weather switches. drift(w) is how deep the snow lies at w (world metres), 0 to 1: value noise in
// cells of 5 m and 1.7 m, so a roof has thin patches rather than a flat white; each layer fades to its mean where its cells come
// under about 3 px, so far roofs never shimmer. The hash has no sin(), so it stays exact 17 km from the origin. Only
// computed while there is snow (uSnow is a uniform, so the derivatives keep their neighbours). uSnowEven (the poster's
// frame) takes the drifts away.
const WEATHER_GLSL = /* glsl */`
  uniform float uSnow, uWet, uSnowEven;
  uniform vec3 uSnowInk;
  float wHash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float wNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float drift(vec2 w) {
    vec2 a = w / 5.0, b = w / 1.7;
    float na = mix(wNoise(a), 0.5, smoothstep(0.15, 0.4, length(fwidth(a))));
    float nb = mix(wNoise(b), 0.5, smoothstep(0.15, 0.4, length(fwidth(b))));
    return mix(smoothstep(0.25, 0.65, 0.7 * na + 0.3 * nb), 1.0, uSnowEven);   // mostly deep, thinner patches, soft edges
  }
  // The ground's weather: about half the roofs' snow, and darker when wet.
  vec3 weatherGround(vec3 c, vec2 w) {
    if (uSnow > 0.0) c = mix(c, uSnowInk, uSnow * ${glf(SNOW.ground)} * mix(${glf(SNOW.patch)}, 1.0, drift(w)));
    return c * (1.0 - ${glf(WET.ground)} * uWet);
  }
`;
// The water's shimmer (web/weather.js SHIMMER): two fields of soft ripples drifting slowly across each other in world
// metres, lightening the water towards white where they rise together and darkening it where they sink, by a few
// percent, more in the rain (uRipple). Each field is value noise (WEATHER_GLSL's hash, included before this) in cells
// stretched four times across its drift, as wind ripples run, tiled every 32 cells and moved a whole number of tiles
// per turn of uWave (0 to 1, wrapped; frozen under reduced motion), so the wrap moves nothing; the cell index stays
// small, so the noise is exact 17 km from the origin. A field fades to flat where its cells come under about 3 px, and
// all of it from 1.5 to 2.5 km away, as the hatch does (FRAG): the far water is calm, never moiré, and from the home
// view it lies still; close up it moves.
const WAVE_GLSL = /* glsl */`
  uniform float uWave, uRipple;
  float rippleField(vec2 w, vec2 dir, float cell, float tiles) {
    vec2 p = vec2(dot(w, dir), dot(w, vec2(-dir.y, dir.x)) / 4.0) / cell;
    float still = smoothstep(0.25, 0.45, length(fwidth(p)));
    p.x -= 32.0 * tiles * uWave;
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n = mix(mix(wHash(mod(i, 32.0)), wHash(mod(i + vec2(1.0, 0.0), 32.0)), f.x),
      mix(wHash(mod(i + vec2(0.0, 1.0), 32.0)), wHash(mod(i + vec2(1.0, 1.0), 32.0)), f.x), f.y);
    return (1.0 - still) * (2.0 * n - 1.0);
  }
  vec3 shimmer(vec3 c, vec2 w, float d) {
    float v = rippleField(w, vec2(0.8, 0.6), 4.5, 1.0) + rippleField(w, vec2(0.6, 0.8), 2.8, 2.0);
    v *= 1.0 - smoothstep(1500.0, 2500.0, d);
    c = mix(c, vec3(1.0), ${glf(SHIMMER.light)} * uRipple * smoothstep(0.15, 0.8, v));
    return c * (1.0 - ${glf(SHIMMER.dark)} * uRipple * smoothstep(0.15, 0.8, -v));
  }
`;

const VERT = /* glsl */`
  uniform float uReal;
  uniform vec3 uGone, uGoneToo;
  uniform vec4 uGoneMore[4];
  uniform sampler2D uBuilt;
  in float bld;
  in float wall;         // half-signed length of this vertex's wall in decimetres: -L at its left end, +L at its right
  uniform sampler2D uAttr;
  uniform float uYear, uYearFrom, uMode, uHover, uSelected, uForce, uBlind, uNow, uBorn, uPlaying, uRise, uLayerAt, uRoofless;
  uniform vec3 uPalette[${periods.length}];
  uniform float uMask[${periods.length}];
  uniform int uGroupBit[${MAX_GROUPS}];
  uniform vec3 uGroupColor[${MAX_GROUPS}];
  uniform vec3 uMaquette, uUnknown, uEstimateTo, uHoverTo, uHatchInk;
  uniform vec3 uFloors[4];
  uniform float uShowUnknown, uHatch, uHideEst, uPhotoOnly;
  uniform highp sampler2D uComes;
  uniform vec4 uFilm;
  ${GRID_GLSL}
  ${TERRAIN_GLSL}
  ${ERA_GLSL}
  ${FALL_GLSL}
  out vec3 vColor;
  out vec3 vWorld;
  out float vRel;        // metres above the building's own base (its foot and hatch use this, not world height)
  out float vEra;        // #33: the facade's era, 0 historic to 3 contemporary (web/facade.js)
  flat out float vGid;   // flat: the pick pass reads it as an exact integer, never interpolated
  flat out vec3 vHatchInk;
  flat out float vHatch; // 1: the fragment shader hatches this building in vHatchInk ("Year unknown")
  flat out float vStipple; // 1: BOUND, its own pattern (not the unknown hatch)
  flat out float vLit;   // 1 hovered or selected, -1 the quest's red building, else 0: what snow on its roof does (FRAG)
  // The real look's wall (web/walls.js): metres along it, its length, its height and its type. The flat ones take the
  // triangle's last vertex, which web/worker.js always puts on the wall's top edge.
  out float vWallS, vFoot;   // vFoot: where the street meets the wall here, metres from the building's own ground
  flat out vec4 vWall;
  flat out float vPaint;   // the colour a photograph shows (web/walls.js PAINT)
  flat out float vFresh;   // 1 just landed in the film, 0 a moment later: it lands in its period's colour, then is itself; under 0 it only catches the light
  out vec3 vEye;           // from the eye: small numbers near it, so the wall's own direction reads clean
  ${STYLE_GLSL}

  // 1 floor to 40 and more on a log scale, through the look's four colours (uFloors; the legend draws the same).
  vec3 floorsRamp(float f) {
    float t = clamp(log(max(f, 1.0)) / log(40.0), 0.0, 1.0);
    return t < 0.33 ? mix(uFloors[0], uFloors[1], t / 0.33)
      : t < 0.66 ? mix(uFloors[1], uFloors[2], (t - 0.33) / 0.33) : mix(uFloors[2], uFloors[3], (t - 0.66) / 0.34);
  }

  bool hasBit(vec4 words, int bit) {
    int w = bit / 16;
    float v = w == 0 ? words.x : w == 1 ? words.y : w == 2 ? words.z : words.w;
    return ((int(v + 0.5) >> (bit - w * 16)) & 1) == 1;
  }

  void main() {
    int i = int(bld + 0.5);
    ivec2 tc = ivec2(${ATTR_FLOATS / 4} * (i % ${ATTR_W}), i / ${ATTR_W});
    vec4 a = texelFetch(uAttr, tc, 0);
    vec4 lay = texelFetch(uAttr, tc + ivec2(1, 0), 0);
    float groundDm = texelFetch(uAttr, tc + ivec2(2, 0), 0).x;   // web/worker.js: the building's ground
    float year = a.x;
    vEra = eraIn(year);   // #33: walls take their era's bays (web/facade.js), the roofs stay the map's colour
    int pf = int(a.y + 0.5);
    int period = pf % 16;
    int yflag = pf / 16;   // 3/4/6 estimates, 7 UNKNOWN, 8 BOUND (one-sided latest-year limit)
    vGid = a.w;
    vHatch = 0.0;
    vStipple = 0.0;
    vec3 h = uHatchInk;
    float seed = seedOf(a.w);
    // Estimated years (3 AREA, 4 ESTIMATE, 6 PERIOD; web/count.js EST_FLAGS) are drawn in estimate style below.
    bool est = yflag == 3 || yflag == 4 || yflag == 6;
    bool bounded = yflag == 8;
    // Buildings without a year stand at "Today" and leave when the map shows the past, or when one period is
    // shown alone. uShowUnknown (stepUnknown) is how far they stand, 1 to 0; each one rises out of the ground or
    // sinks into it in turn, by its seed, with the same stagger and overshoot as a context layer's (uLayerAt below).
    float vis = uMode < 1.5 ? (yflag == 7 ? clamp(uShowUnknown * 1.6 - seed * 0.6, 0.0, 1.0) : uMask[period]) : 1.0;
    // The legend's switch hides the estimated years in the period view: moved off screen like a masked period, so a
    // hidden one cannot be picked either.
    if (uMode < 0.5 && est && uHideEst > 0.5) vis = 0.0;
    float turn = (uYear - year + 1.0) / uRise, g = clamp(turn, 0.0, 1.0);
    bool last = yflag == 7 && uLast.z > 0.5;
    if (last) { turn = waved((modelMatrix * vec4(position, 1.0)).xz, seed, uShowUnknown); vis = turn > 0.0 ? 1.0 : 0.0; }
    // The film in the real look has a moment for every house, whether anyone knows its year or not.
    bool reel = uFilm.x > 0.5, grows = false;
    if (reel) {
      int gid = int(a.w + 0.5);
      float at = texelFetch(uComes, ivec2(gid % ${COMES_W}, gid / ${COMES_W}), 0).r;
      grows = at >= ${glf(GROWS)};
      turn = grows ? (uFilm.y - at + ${glf(GROWS)}) * uFilm.z * ${glf(FALL_S / RISE_S)} : ${glf(LANDS)} + (uFilm.y - at) * uFilm.z;
      vis = 1.0; g = turn > 0.0 ? 1.0 : 0.0; last = false;
    }
    // The building picked from search stands whatever the timeline, a period shown alone or a switch says.
    if (abs(a.w - uForce) < 0.5) { vis = 1.0; g = 1.0; }
    bool gone = abs(a.w - uGone.x) < 0.5;
    #ifndef PICK
      gone = gone || abs(a.w - uGone.y) < 0.5 || abs(a.w - uGone.z) < 0.5;       // a click still finds the block a church's model stands for,
      for (int i = 0; i < 4; i++) gone = gone || any(lessThan(abs(uGoneMore[i] - a.w), vec4(0.5)));       // and the station's, the hotel's, the stadium's
      int own = int(a.w + 0.5);
      gone = gone || texelFetch(uBuilt, ivec2(own % ${COMES_W}, own / ${COMES_W}), 0).r > 0.5;             // and every house of web/venues.js
    #endif
    gone = gone || any(lessThan(abs(uGoneToo - a.w), vec3(0.5)));
    if (uRoofless > 0.5 && texelFetch(uAttr, tc + ivec2(2, 0), 0).z > 4.5) gone = true;                    // one walks under it, and sees under it
    if (uReal > 0.5 && gone) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    #ifdef FAINT
      // During a story (web/scene-player.js): only what the story's year hides (built later, or "Year unknown"), at
      // full height, as today's city drawn faint and flat (FRAG).
      if (!(g <= 0.003 || (yflag == 7 && vis <= 0.003))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      g = 1.0; vis = 1.0;
    #else
      if (g <= 0.003 || vis <= 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    #endif

    // Entrances (web/fall.js). In the film a dated building falls into its place, leaning a little, always to the same side
    // (seeded by its id). One without a year, at the film's end, and any that comes while tiles load grows out of the ground. Filters and scrubbing change the dated city at once.
    vec3 p = position;
    if (yflag == 7 && vis < 1.0) { float q = vis - 1.0; p.y *= 1.0 + 2.70158 * q * q * q + 1.70158 * q * q; }
    float down = reel ? (grows ? 1.0 : min(1.0, turn)) : uPlaying > 0.5 && yflag != 7 ? min(1.0, turn) : 1.0, up = min(1.0, (uNow - uBorn) / 0.9 - seed * 0.35);
    if (last || grows) up = min(up, turn);
    #ifdef FAINT
      down = 1.0; up = 1.0;
    #endif
    p.y *= risen(up);
    float above = 0.0;       // metres still to fall
    if (down < 1.0) {
      vec2 f = falling(max(down, 0.0), fract(seed * 3.71));
      above = f.x * uFilm.w;
      p.y *= f.y * smoothstep(0.0, 0.14, down);      // it takes its shape up there, and is not there at a stroke
      p.xz += vec2(cos(seed * 6.2831853), sin(seed * 6.2831853)) * p.y * min(0.10, above * 0.0011);
    }
    vFresh = reel ? (smoothstep(0.9, 2.6, turn) - 1.0) * (grows ? 0.30 : 0.55) : uPlaying > 0.5 && yflag != 7 ? 1.0 - smoothstep(1.1, 3.4, turn) : 0.0;
    vec3 c;
    if (uMode < 0.5) {
      c = uPalette[period];
      if (est) {
        // Estimate style (web/tone.js estimateTone, ESTIMATE_MIX): 40% towards its own luminance, then 25% towards
        // the look's estimate colour (black in every look). Duller and darker than the period colour, unlike the
        // range fade below (towards the pale maquette) and unlike the hatched "Year unknown".
        c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), 0.4);
        c = mix(c, uEstimateTo, 0.25);
      }
      if (bounded) { c *= 0.5; vStipple = float(bounded) * uHatch; }
      if (yflag == 7) { c = uUnknown; vHatch = uHatch; }
    } else if (uMode < 1.5) {
      c = floorsRamp(a.z);
    } else {
      c = uMaquette;
      for (int g = 0; g < ${MAX_GROUPS}; g++) {
        if (uGroupBit[g] >= 0 && hasBit(lay, uGroupBit[g])) {
          c = uGroupColor[g];
          // Opening a layer: its buildings rise out of the ground in a quick wave, overshoot a little, settle.
          float k = clamp((uNow - uLayerAt) / 0.55 - seed * 0.6, 0.0, 1.0);
          float q = k - 1.0;
          p.y *= 1.0 + 2.70158 * q * q * q + 1.70158 * q * q;
          break;
        }
      }
    }
    if (yflag != 7 && year <= uYearFrom) c = mix(c, uMaquette, 0.8);
    // The photo switch: a building whose card has no photo (float 9, web/panel.js markPhotos) fades the same way.
    float photo = texelFetch(uAttr, tc + ivec2(2, 0), 0).y;
    if (uMode < 0.5 && uPhotoOnly > 0.5 && photo < 0.5) { c = mix(c, uMaquette, 0.8); vHatch = 0.0; vStipple = 0.0; }
    // A quest's question about one building turns it red; a year riddle also hides every other age.
    if (uBlind > 0.5 && vGid == uSelected) c = vec3(0.925, 0.0, 0.0);
    else if (uBlind > 0.5 && uBlind < 1.5) c = uMaquette;
    if (uBlind > 0.5 && (vGid == uSelected || uBlind < 1.5)) { vHatch = 0.0; vStipple = 0.0; }
    vLit = 0.0;
    // Hover and selection mix towards the theme's hover colour: black on light looks, white on the dark one.
    if (vGid == uHover || (vGid == uSelected && uBlind < 0.5)) {
      c = mix(c, uHoverTo, 0.35);
      h = mix(h, uHoverTo, 0.35);
      vLit = 1.0;
    }
    // After the hover, so the quest's red building keeps a bare red roof under the pointer too (FRAG: no snow on it).
    if (uBlind > 0.5 && vGid == uSelected) vLit = -1.0;
    // Street truth: two same-era neighbours were not plastered on the same afternoon. A few percent of per-building
    // luminance, from the id that already seeds the entrance — invisible up close, but from two streets away the
    // block stops reading as one poured slab, which is where the toy-city look came from. Roofs carry the same
    // factor: a repainted tile roof is its own shade too (the Foto look's measured colour overrides it anyway).
    vColor = c * (0.94 + 0.12 * fract(seed * 5.31));
    vHatchInk = h;
    // On the terrain: the building stands on its own ground, lifted by ground * uRelief. Its wall bottoms
    // (position.y 0) reach down to the terrain under each corner and 2 m further, plus half of how much the ground
    // varies over that corner's cell (the skirt), so a slope never shows a gap under the uphill or downhill wall, even
    // where the ground dips between two corners; the skirt flies in with the building. Positions are decimetres.
    float lift = groundDm * uRelief;
    vRel = p.y * 0.1;
    vWallS = wall * 0.1;
    vWall = vec4(abs(wall) * 0.1, position.y * 0.1, styleOf(yflag == 7 ? 0.0 : year, max(position.y, texelFetch(uAttr, tc + ivec2(2, 0), 0).y) * 0.1,   // a house on steps is one house
      length((modelMatrix * vec4(position, 1.0)).xz), share(uint(a.w + 0.5), ${DRAW.style}u)), texelFetch(uAttr, tc + ivec2(2, 0), 0).z);
    vPaint = texelFetch(uAttr, tc + ivec2(2, 0), 0).w;
    vFoot = uReal > 0.0 && wall != 0.0 && uRelief > 0.0 ? hEff((modelMatrix * vec4(position, 1.0)).xz) - lift * 0.1 : 0.0;
    if (position.y == 0.0 && uRelief > 0.0) {
      vec2 xz = (modelMatrix * vec4(position, 1.0)).xz;
      float skirt = min(hEff(xz) * 10.0 - lift, 0.0) - 20.0 - 5.0 * hRange(xz);
      p.y += skirt;
      vRel += skirt * 0.1;   // below the base by the skirt, keeping a fly-in's offset as the wall's top does
    }
    p.y += lift;
    vec4 w = modelMatrix * vec4(p, 1.0);
    w.y += above;
    vWorld = w.xyz;
    vEye = w.xyz - cameraPosition;
    vec4 mv = viewMatrix * w;
    // Two footprints often share a wall to the centimetre, and two facades in one plane flicker. Each wall steps towards
    // the eye along its own sight line by a hair of its own, which moves nothing on the screen (not in the sun's view).
    if (uReal > 0.0 && wall != 0.0 && projectionMatrix[3][3] < 0.5) {
      float hair = fract(seed * 11.3 + abs(wall) * 0.0137);
      mv.xyz *= 1.0 - hair * (0.03 / max(length(mv.xyz), 1.0) + 0.0004);
    }
    gl_Position = projectionMatrix * mv;
  }
`;

// #24: the hills cast shadows on every lit surface, not just on the ground; the houses' own are the shadow map's.
const SHADOW_GLSL = /* glsl */`
  ${SHADOWMAP_GLSL}
  uniform sampler2D uHgt;
  uniform vec2 uHgtN, uHgtO;
  uniform float uHgtCell, uHgtOn;
  float hillAt(vec2 xz) {
    vec2 uv = (xz - uHgtO) / (uHgtCell * uHgtN);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -500.0;
    return texture(uHgt, uv).r;
  }
  float fieldShadow(vec3 p) {
    if (uHgtOn < 0.5 || uNight > 0.5) return 1.0;
    float horizontal = length(uSun.xz);
    if (horizontal < 0.06) return 1.0;
    vec2 dir = uSun.xz / horizontal;
    float rise = uSun.y / horizontal;
    float t = 10.0;
    for (int i = 0; i < 20; i++) {
      if (hillAt(p.xz + dir * t) > p.y + t * rise + 1.5) return 0.0;
      t += 14.0 + float(i) * 6.0;
    }
    return 1.0;
  }
  // The sun that reaches p on a surface facing n: the true shadow map near the eye, the height field past its edge.
  float sunShadow(vec3 p, vec3 n) {
    if (uNight > 0.5) { unlit(p, n); return 1.0; }       // no sun, but the lamps
    vec2 m = mapShadow(p, n);
    return m.y > 0.999 ? m.x : mix(fieldShadow(p), m.x, m.y);
  }
`;

// #24: one light model for buildings, terrain and boats, with the same measured
// SUN_LIGHT pair. Shadow_GLSL occludes only the direct sun, never the sky's diffuse fill.
// The photographed ground is the one surface that arrives as an appearance rather than reflectance
// (pipeline/s06_zagreb_ortho.py stores the orthophoto's mean colour per node), so its sun has to be
// divided back out before the model re-lights it. Measured against the picture gate's reference:
// at GROUND_SUN the ground keeps the tonal register of the reference city while walls and roofs,
// which are reflectance, sit where the light model puts them.
const GROUND_SUN = 2.58;
const LIGHT_GLSL = /* glsl */`
  vec3 lighting(vec3 n, float visibility) {
    vec3 direct = uSunCol * (max(dot(n, uSun), 0.0) * ${glf(SUN_LIGHT.direct)} * visibility);
    vec3 ambient = uSkyCol * (mix(0.6, 1.0, n.y * 0.5 + 0.5) * ${glf(SUN_LIGHT.skyFill)});
    return direct + ambient;
  }`;

const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uFogColor, uSun, uHoverTo;
  uniform vec3 uSunCol, uSkyCol;
  uniform float uNight;                     // 1 in the Night mode: the walls lose the light with the ground
  uniform vec2 uFog;
  uniform sampler2D uRoof;
  uniform float uFoto;
  uniform float uEdgeBuildings, uFaint;
  uniform vec3 uFaintColor;
  ${GRID_GLSL}
  ${FADE_GLSL}
  ${WEATHER_GLSL}
  ${LIGHT_GLSL}
  ${SHADOW_GLSL}
  ${CLIPMAP_GLSL}
  ${DISPLAY_FOG_GLSL}
  ${FACADE_GLSL}
  ${SKIN_GLSL}
  ${REAL_GLSL}
  ${WALLS_GLSL}
  ${OPEN_GLSL}
  in float vWallS, vFoot;
  flat in vec4 vWall;
  flat in float vPaint;
  flat in float vFresh;
  in vec3 vEye;
  in vec3 vColor;
  in vec3 vWorld;
  in float vRel;
  in float vEra;
  flat in float vGid;
  flat in vec3 vHatchInk;
  flat in float vHatch;
  flat in float vStipple;
  flat in float vLit;
  out vec4 outColor;
  // The share of a pixel a hatch line covers: lines HATCH_W of a period wide around every whole s, anti-aliased over
  // one pixel (fw: periods per pixel).
  float hatchLine(float s, float fw) {
    return clamp((${(HATCH_W / 2).toFixed(6)} - (0.5 - abs(fract(s) - 0.5))) / fw + 0.5, 0.0, 1.0);
  }
  void main() {
    #ifdef PICK
      float id = vGid + 1.0;
      outColor = vec4(mod(id, 256.0), mod(floor(id / 256.0), 256.0), floor(id / 65536.0), 255.0) / 255.0;
    #elif defined(FAINT)
      outColor = vec4(uFaintColor, uFaint);   // flat: no light, hatch or outline
      #define gl_FragColor outColor
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    #else
      // n faces the camera (screen-space derivatives), so on every wall seen from outside it is the outward normal.
      vec3 n = normalize(cross(dFdx(vEye), dFdy(vEye)));
      float d = length(vWorld - cameraPosition);
      // "Year unknown" on a hatched look: diagonal stripes fixed in the world (metres), ${HATCH_M} m apart. Roofs
      // take them from x - z (diagonal on screen from the hero view); walls from the distance along the wall plus
      // the height, so they slant the same way on every wall seen face on. Where those stripes would come closer than
      // about 5 px, every other one goes and the rest widen (${2 * HATCH_M} m apart, the same share of ink). As those
      // come from 6 to 3 px apart (lines 1.5 to 0.75 px wide), or the building from 2.6 to 3.6 km away, the hatch fades
      // into its own mean tone. So it shows at the home view, even on a 1x screen, never shimmers or moirés, and the
      // tone is the same at every distance. Computed for every fragment, outside any branch: the derivatives need
      // their neighbours.
      float roof = step(0.5, n.y);
      vec2 along = vec2(-n.z, n.x) / max(length(n.xz), 1e-4);
      float s = mix(dot(vWorld.xz, along) + vRel, vWorld.x - vWorld.z, roof) / ${(HATCH_M * Math.SQRT2).toFixed(6)};
      float fw = max(length(vec2(dFdx(s), dFdy(s))), 1e-6);   // stripe periods per pixel, across the stripes
      float line = mix(hatchLine(0.5 * s, 0.5 * fw), hatchLine(s, fw), smoothstep(4.0, 6.0, 1.0 / fw));
      float fade = smoothstep(3.0, 6.0, 2.0 / fw) * (1.0 - smoothstep(2600.0, 3600.0, d));
      // BOUND: its own fine screen-space stipple. This is neither the estimate darkening nor unknown hatching.
      float stipple = 1.0 - smoothstep(0.16, 0.27, length(fract(gl_FragCoord.xy / 6.0) - 0.5));
      float uxWall = dot(vWorld.xz, along);
      vec2 cellPx = vec2(fwidth(uxWall), fwidth(vRel)) + 1e-5;
      float sunlit = sunShadow(vWorld, n);
      vec2 planX = dFdx(vWorld.xz), planY = dFdy(vWorld.xz);      // for the photograph (orthoAt), measured outside any branch
      vec3 c = vec3(0.0);
      // The look by year, worked out only where it shows: in the real look alone it would cost as much as the wall does.
      if (uReal < 1.0 || vFresh > 0.0) {
      vec3 base = mix(mix(vColor, vHatchInk, vHatch * mix(0.250000, line, fade)), vHatchInk, vStipple * stipple * 0.5);
      // The skin (#33, web/facade.js): windows, a plinth and a little plaster grain on the walls, in metres along the
      // wall and above its own foot, so they are the same real size on every building. No texture: a grid, softened by
      // one pixel and gone before it would alias (past a few hundred metres the cells fall under a pixel) or add cost to
      // the far city. Roofs keep the period colour the map is made of; only the walls get the facade. The grid's own
      // proportions come from the building's era: 19c bays stand close and tall, the socialist blocks run in bands, the
      // last thirty years glaze wide. The pixel's size in metres is measured here, outside any branch (a derivative
      // inside one is undefined), for every fragment.
      if (roof < 0.5) {
        float skin = facadeSkin(max(cellPx.x, cellPx.y) / 3.3, d);
        if (skin > 0.0) base = mix(base, eraFacade(base, uxWall, vRel, vGid, d, uNight, vEra, cellPx), skin);
      }
      // Foto: a sampled roof takes its photographed colour (the mean of its own pixels in the City's orthophoto);
      // a building with no samples keeps the period colour (alpha 0). Up close a flat mean reads as paint, not as
      // the tiles it was measured from, so give clay roofs their courses and flat roofs their felt: a few percent
      // of chip pattern inside the measured tone, stable per tile cell, softened out by 300 m so the far city
      // never shimmers on a uniform texture the phone sees anyway.
      // With the orthophoto clipmap in (issue #36) the roof is read where it actually stands: the photographed tiles
      // replace the mean at their own coverage, which is 0 past 8 km, over water and outside the city.
      if (uFoto > 0.5 && roof > 0.5) {
        vec4 pc = texelFetch(uRoof, ivec2(int(vGid) % 512, int(vGid) / 512), 0);
        if (uClipOn > 0.5) {
          vec4 ph = orthoAt(vWorld.xz, planX, planY);
          ph.a *= roofTrue(vWorld.xz, vRel);
          pc = mix(pc, vec4(ph.rgb, 1.0), ph.a);
        }
        if (pc.a > 0.0) {
          vec3 col = pc.rgb;
          float rfade = 1.0 - smoothstep(60.0, 300.0, d);
          // Biber tiles run ~0.8 m; cell noise at that scale with row shading between them. Measured against a
          // screenshot A/B (rfade forced 0): under ~±0.2 the effect drowns in per-roof shading, so amplitude is
          // chosen to be plainly seen through the compression of a PNG.
          float chip = fract(sin(dot(floor(vWorld.xz * 1.25), vec2(12.9898, 78.233))) * 43758.5453);
          float courses = abs(fract((vWorld.x + vWorld.z) * 1.5) - 0.5);
          col *= 1.0 + rfade * ((col.r - col.b > 0.10)
            ? ((0.30 - courses) * 0.12 + (chip - 0.5) * 0.32)              // clay: varied tiles + faint courses
            : ((chip - 0.5) * 0.10));                                      // felt/membrane: visible speckle
          base = col;
        }
      }
      // The shared light (LIGHT_GLSL) and city shadows (SHADOW_GLSL): warm sun, cool sky, every surface occluded.
      // The foot darkens the first 12 m above the building's own base, and the skirt under it.
      float foot = mix(0.82, 1.0, clamp(vRel / 12.0, 0.0, 1.0));
      c = base * lighting(n, sunlit) * foot;
      // The weather (WEATHER_GLSL) on the roofs, the walls keeping their colour: darker in the rain; in the snow white in
      // drifts, at most SNOW.roof of the way. A hovered or selected roof's snow takes the same tint as the building
      // (vLit 1), so the hover reads on a snowy roof as on a wall; the quest's red building stays red (vLit -1).
      float flatTop = smoothstep(0.85, 0.95, n.y);
      c *= 1.0 - ${glf(WET.roof)} * uWet * flatTop;
      if (uSnow > 0.0) {
        float lie = uSnow * ${glf(SNOW.roof)} * flatTop * step(-0.5, vLit) * mix(${glf(SNOW.patch)}, 1.0, drift(vWorld.xz));
        c = mix(c, mix(uSnowInk, uHoverTo, 0.35 * max(vLit, 0.0)), lie);
      }
      }
      // The real look: the same wall in plaster and glass, the same roof in clay, under the light over Zagreb now.
      float wallAt = 0.5 * (vWallS + vWall.x);
      vec2 wallPx = vec2(fwidth(wallAt), fwidth(vRel)) + 1e-5;
      if (uReal > 0.0) {
        vec3 eye = vEye, r;
        // A dome's flank and a mansard are roof too, however steep: only what a wall was hung for, or stands upright, is wall.
        if (openKind(vWall.xy, vWall.w)) {
          r = realOpen(vec2(vWall.x, vWallS), vec2(vWall.w, vPaint), vWorld, vRel, n, vGid, sunlit, d);
          r *= 1.0 - 0.25 * uWet * roof;
          if (uSnow > 0.0) r = mix(r, vec3(0.86, 0.89, 0.94) * realLight(n, sunlit, 1.0), uSnow * smoothstep(0.55, 0.85, n.y) * mix(0.55, 1.0, drift(vWorld.xz)));
        } else if (roof > 0.5 || (vWall.x == 0.0 && n.y > 0.05)) {
          vec4 photo = uFoto > 0.5 ? texelFetch(uRoof, ivec2(int(vGid) % 512, int(vGid) / 512), 0) : vec4(0.0);
          // From the air it is the roof itself, chimneys and skylights and all; near by, tiles to the photograph's colour.
          vec4 seen = vec4(0.0);
          if (uFoto > 0.5 && uClipOn > 0.5) {
            seen = orthoAt(vWorld.xz, planX, planY);
            seen.a *= roofTrue(vWorld.xz, vRel) * smoothstep(0.18, 0.42, n.y) * smoothstep(50.0, 300.0, d);
          }
          r = realRoof(photo.rgb, photo.a > 0.0, seen, vWorld, n, vGid, vWall.w, d, sunlit, wallPx);
          r *= 1.0 - 0.35 * uWet;
          if (uSnow > 0.0) r = mix(r, vec3(0.86, 0.89, 0.94) * realLight(n, sunlit, 1.0), uSnow * smoothstep(0.55, 0.85, n.y) * mix(0.55, 1.0, drift(vWorld.xz)));
        } else {
          n = normalize(vec3(n.x, 0.0, n.z));   // every wall is upright
          r = realWall(wallAt, vWall.x, vRel, vFoot, vWall.y, vGid, vWall.z, vec2(vWall.w, vPaint), n, eye, sunlit, wallPx);
        }
        if (vLit > 0.5) r = mix(r, uHoverTo * 0.8 + 0.12, 0.35);
        r = vFresh < 0.0 ? r * (1.0 - vFresh) : mix(r, c * 1.15, 0.7 * vFresh);
        r = mix(skyLin(normalize(vec3(eye.x, 0.0, eye.z))), aerial(r, eye), mix(1.0, fadeAt(vWorld.xz), uEdgeBuildings));
        c = mix(c, r, uReal);
      }
      outColor = vec4(c, 1.0);
      // #24: filmic output, the renderer's own curve; GLSL3 names its out, so the chunks' gl_FragColor is this one.
      #define gl_FragColor outColor
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Only the material takes the night tint. The dimmed sRGB background must not be darkened again.
      outColor.rgb = mix(outColor.rgb, outColor.rgb * vec3(0.30, 0.36, 0.56), uNight * (1.0 - uReal));
      // The background is unlit sRGB. Join it here, not in the pre-film working colour. The real look joined its own air.
      outColor.rgb = mix(displayFog(outColor.rgb, d, mix(1.0, fadeAt(vWorld.xz), uEdgeBuildings)), outColor.rgb, uReal);
    #endif
  }
`;

// The tile as the sun sees it: the same vertices, so a building the timeline hides casts no shadow either.
function makeDepthMaterial(tex, born) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uAttr: { value: tex }, uBorn: born }, vertexShader: VERT,
    fragmentShader: 'precision mediump float; out vec4 c; void main() { c = vec4(1.0); }',
    side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4,
  });
}
// faint: 'depth' or 'colour', the two passes of today's city drawn faint during a story: the nearest surface's depth
// first, then its colour over it, so each pixel is tinted once however many walls lie behind it.
function makeMaterial(tex, pick, born, faint = null) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...uniforms, uAttr: { value: tex }, uBorn: born },
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: pick ? { PICK: 1 } : faint ? { FAINT: 1 } : {},
    side: THREE.FrontSide,   // #27: the worker's rings are normalised, so the back faces of walls and roofs are noise
    ...(faint && { transparent: true, depthWrite: faint === 'depth', colorWrite: faint === 'colour' }),
  });
}
// The houses' shader is the largest on the page. The driver starts on it now, off the main thread where it can, while the
// first houses are still on the line; the picture that needs it then finds it ready instead of stopping the page.
const PARALLEL = !!renderer.getContext().getExtension('KHR_parallel_shader_compile');   // without it nothing is gained by starting early
// Everything under root compiled off the main thread, all of it at once; whoever adds root to the scene awaits this, or
// the first picture with it stops the page once for each program. passes: 'screen', 'map' (drawn into the sky's and the
// shadows' maps or the pick pass, where three.js wants the same source as a second program) or 'both'. Never longer than
// `most`: a slow driver gets its pause.
const aside = new THREE.WebGLRenderTarget(1, 1);
function compiled(root, passes = 'screen', most = 6000) {
  if (!PARALLEL) return Promise.resolve();
  const old = renderer.getRenderTarget(), work = [];
  for (const target of passes === 'both' ? [null, aside] : [passes === 'map' ? aside : null]) {
    renderer.setRenderTarget(target);
    work.push(renderer.compileAsync(root, camera, scene).catch(e => console.warn('[shaders] compiled with their first picture instead', e)));
  }
  renderer.setRenderTarget(old);
  return Promise.race([Promise.all(work), new Promise(go => setTimeout(go, most))]);
}
// Materials nothing wears yet: they stay, so that whatever comes with the same source finds its program made.
const stages = [];
function stageOf(materials) {
  const corner = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), stage = new THREE.Scene();
  for (const m of materials) stage.add(new THREE.Mesh(corner, m));
  stages.push(stage);
  return stage;
}
let housesReady = !PARALLEL;
if (PARALLEL) compiled(stageOf([makeMaterial(new THREE.DataTexture(new Uint8Array(4), 1, 1), false, { value: null })]), 'screen', 60000).then(() => { housesReady = true; });
// Today's city, faint, under a story (scene-player.js opts.faint): uniforms.uFaint (13%) of the look's ink. Each tile carries
// the two passes as children, hidden outside a story and in the pick pass, so they are never hovered or clicked.
const faints = [];
let faintOn = false;
function setFaint(on) {
  invalidate();   // one frame: the faints swap visibility (#23)
  faintOn = on;
  for (const f of faints) f.visible = on;
}

// ---------- Years on the roofs ----------
// The card's year line over each dated roof near the camera (web/roofyears.js). Hidden where the map hides the
// building (the timeline, a period shown alone, the estimates switch), unless it is the search's pick; the pinned and
// picked buildings come first. Off during a quest (a year riddle must not print its answer) and a story.
function makeRoofYearsLayer() {
  roofYears = makeRoofYears(THREE, { attrs, stride: config.attrStride, count: config.stats.buildings, camera, renderer, uniforms,
    textOf: g => { const b = building(g); return b.yflag === YFLAG.UNKNOWN || b.yflag === YFLAG.PERIOD ? '' : boundClass(b) ? T(`roof.bound.${boundClass(b)}`) : yearLine(b, '', T); },
    hidden: g => g !== forcedGid && hiddenByMap(building(g)),
    blocked: () => uniforms.uBlind.value > 0 || (!!quest && !questEl.hidden) || faintOn || document.body.classList.contains('scene-on'),
    priority: () => [pinnedGid, forcedGid], theme: () => THEME, font: () => FONT, fontReady: () => fontReady,
    quiet: () => realWant > 0.5 && !film?.open, floor: surfaceAt });
  roofYears.setOn(roofYearsOn);
  roofYears.retheme();
  scene.add(roofYears.group);
  for (const m of tileMsgs) roofYears.addTile(m);   // the tiles that were in before the attributes were
}
function setRoofYears(v) {
  roofYearsOn = !!v;
  roofYears?.setOn(roofYearsOn);
  switcher.markLayers();
  try { localStorage.setItem(ROOF_YEARS_KEY, roofYearsOn ? 'on' : 'off'); } catch {}
}
// The attributes, at last (2.85 MB): behind mapRevealed, so the loader does not wait for them. Then their three
// readers: a picked building's card, the years on the roofs, the timeline's count.
// Asked for as soon as the terrain is off the line (loadTerrain) and once: a building can be pressed from the first
// moment, and its card has nothing to say before this file is in.
let attrsAsked = null;
const askAttrs = () => (attrsAsked ??= loadAttrs());
// The houses of the opening view, their facts and the colours of their roofs (pipeline/s32_dense.py): rows of u32 gid, a
// record of attrs.bin, four bytes of colour. The other 280,000 are read once the map stands open.
let factsAsked = null;
const openingFacts = () => (factsAsked ??= fetchGz(`${DATA}${config.opening}`).then(buf => {
  const n = config.stats.buildings, size = config.attrStride, row = 8 + size, src = new Uint8Array(buf), v = new DataView(buf);
  const all = new Uint8Array(n * size).fill(255), roof = new Uint8Array(4 * 512 * Math.ceil(n / 512));
  for (let o = 0; o < src.length; o += row) {
    const g = v.getUint32(o, true);
    all.set(src.subarray(o + 4, o + 4 + size), g * size);
    roof.set(src.subarray(o + 4 + size, o + row), 4 * g);
  }
  known ??= new DataView(all.buffer);
  return { w: 512, h: roof.length / 2048, rgba: roof };
}));
async function loadOpeningFacts() {
  await openingFacts();
  if (seenLooks) dressTiles();
}
async function loadAttrs() {
  performance.mark('attrs-start');
  attrs = known = new DataView(await fetchGz(`${DATA}attrs.bin.gz`));
  landmarkBoxes = parkBoxes = stadiumBoxes = null;       // whatever stands beyond the opening view is known from now on
  if (banBox === 1e9) banBox = -1;
  if (seenLooks) dressTiles();
  attrTally = tallyFromAttrs(attrs, config.stats.buildings, config.attrStride,
    { periods: config.periods, yearMin: config.yearMin, yearMax: config.yearMax });
  makeRoofYearsLayer();
  for (const s of plaqueGroup.children) s.userData.h = readAttrs(attrs, s.userData.gid, config.attrStride).height || 0;
  drawHist();
  syncLegendCounts();
  if (pinSoon) pinCard(...pinSoon);
  performance.measure('attrs', 'attrs-start');
}
// ---------- Monuments ----------
// The statues and memorials the city model lacks (web/monuments.js), from the build's monuments.json: optional, so a
// build without it starts as before. Hidden during a story; the timeline drives them in their shader.
async function loadMonuments() {
  const list = await getJson(`${DATA}monuments.json`);
  if (!Array.isArray(list) || !list.length) return;
  monuments = makeMonuments(THREE, { list, uniforms, surfaceAt, camera, renderer, look: () => THEME_NAME, yearMax: config.yearMax,
    streets: { nearestStreet: (x, z) => roads?.nearestStreet?.(x, z) } });
  monuments.setOn(monumentsOn);
  if (trg) monuments.cede(trg.stands);
  if (parks) monuments.cede(parks.stands);
  if (column) monuments.cede([COLUMN.id], COLUMN.tall);
  monuments.place();
  await compiled(monuments.group);
  scene.add(monuments.group);
  arrive(300);
  switcher.markLayers();
  wantStatues();
}
// The same ones as their photographs show them (web/statues.js), in the real look only.
const wantStatues = () => { if (monuments && realWant && !statuesAsked) { statuesAsked = true; loadStatues().catch(optional('The statues')); } };
async function loadStatues() {
  statues = await makeStatues({ THREE, uniforms, surfaceAt, yearMax: config.yearMax, list: monuments.list, skip: [...(trg?.stands || []), ...(parks?.stands || []), COLUMN.id],
    streets: { nearestStreet: (x, z) => roads?.nearestStreet?.(x, z) } });
  statues.group.traverse(m => m.layers.enable(SOLID_LAYER));
  await compiled(statues.group, 'both');
  scene.add(statues.group);
  for (const [id, tall] of statues.stands) monuments.cede([id], tall);
  arrive(300);
}
// Registration is grouped near the reveal gate, after every loader has been declared.

// ---------- The sun ----------
// The map is lit by the sun that is actually over Zagreb at the date and hour asked for (web/sun.js, NOAA's solar
// position), not by a fixed afternoon from the south-west: ?date=2026-06-21 and ?sun=07:30 set it, otherwise it is the
// moment the visitor arrives. #24: below six degrees there is no sun to shade with: the Night look takes over
// (applySunMode), so the floor here only keeps the 6-degree band itself believable.
const SUN_MODE = ['golden', 'live', 'day', 'night'].includes(QUERY.get('sunmode')) ? QUERY.get('sunmode') : 'golden';
let sunState = null;
function setSun({ date = null, clock = null } = {}) {
  const s = sunFor({ date, clock });
  const [x, y, z] = s.vector;
  const low = y < 0.105;
  uniforms.uSun.value.set(x, low ? 0.105 : y, z).normalize();
  sunState = { ...s, clamped: low };
  return sunState;
}
// The mode's direction at boot, not the visitor's actual clock: otherwise the first frame is lit by the moment the
// page opened and the deferred applySunMode moves the sun afterwards, so a slow first frame and a fast one show
// different light (the picture gate caught exactly that as two stable, unrelated home means).
function setSunModeDirection(mode) {
  if (mode === 'golden') {
    uniforms.uSun.value.set(...sunVector({ elevation: 38, azimuth: 225 })).normalize();
    sunState = { ...sunState, elevation: 38, azimuth: 225, clamped: false, mode };
  } else {
    setSun({ date: QUERY.get('date'), clock: mode === 'day' ? '12:00' : QUERY.get('sun') });
    sunState.mode = mode;
  }
  return sunState;
}
setSunModeDirection(SUN_MODE);

// The gardens between the houses (web/canopy.js) are read from four things that come in at different times.
const landIn = { photo: null };
function plantGardens() {
  if (!veg || !roads?.ways || !landIn.photo) return;
  veg.gardens({ photo: landIn.photo, ways: roads.ways, pts: roads.points });
  arrive(300);
}

// The sun's mode: golden (a fixed golden hour, 38° up, azimuth 225° — the default city most visitors see), live (the
// moment they arrive, refreshed every minute), day (noon on the current date) or night (the sun down, the city lit
// only by its own colours, cooled towards blue). #24: golden is the default; live under 6° is the Night look, the
// exposure walks a little above its base at noon towards 5° so the low sun keeps its light.
// Golden and day sit at unit exposure; the Night gets the same base, its own dimming comes after the tone curve.
const SUN_EXPOSURE = { golden: 1, day: 1, night: 1 };   // live walks its own ramp by the elevation
let sunMode = SUN_MODE;
function applySunMode(mode = sunMode) {
  invalidate(600);   // the day's light (or the Night) lands on walls, roofs, sky (#23)
  sunMode = mode;
  setSunModeDirection(mode);
  const night = sunIsNight(mode, sunState.elevation);
  if (night) {
    // Explicit Night and a live sun below six degrees share this vector, not the clamped grazing light.
    uniforms.uSun.value.set(0.0, 0.62, -0.78).normalize();
    sunState = { ...sunState, elevation: -6, azimuth: 0, clamped: true, mode };
  }
  uniforms.uNight.value = night ? 1 : 0;
  // The mode's exposure: unit from golden hour to noon, up to 1.2 as the live sun touches 5°; the Night keeps the
  // same base, and its cool dim lands after the tone curve, where it belongs.
  renderer.toneMappingExposure = (mode === 'live' && !night)
    ? 1 + 0.2 * Math.max(0, Math.min(60 - Math.max(sunState.elevation, 5), 55)) / 55
    : SUN_EXPOSURE[night ? 'night' : mode];
  syncVegNight();        // the trees are unlit too: without this they would glow at night
  // The sky goes with the mode (skyNow reads uNight and applySky carries it to the clear colour and the fog). Both are
  // defined further down the file, so the call is guarded and the first look switch settles it.
  try { applySky(); applyNightSky(night); syncDaylight(); } catch { /* defined further down: the first look switch settles it */ }
  if (sunButton) {
    sunButton.classList.toggle('night', night);
    sunButton.firstChild.textContent = night ? '☾\uFE0E' : '☀\uFE0E';   // the plain sign, not the phone's emoji
  }
  if (sunButton) sunButton.setAttribute('aria-pressed', String(mode !== 'live'));
  if (sunButton) sunButton.title = sunLabel(mode);
  return sunState;
}
const sunLabel = mode => T(`ui.sun.${mode}`);
// Live: the light moves with the day. One recompute a minute is far finer than anyone can see, and nothing else runs.
setInterval(() => { if (sunMode === 'live' && !document.hidden) applySunMode('live'); }, 60000);

// The trees are unlit materials, so the Night mode darkens them by hand. `veg` is created further down the file: the
// guard keeps the call harmless while it is not there yet, and the loader applies the mode once it is.
function syncVegNight() {
  try {
    veg.setNight(!!uniforms.uNight.value, THEME_NAME);
  } catch { /* not built yet */ }
  trams?.setNight(!!uniforms.uNight.value);   // the trams are unlit too
  roads?.setNight(!!uniforms.uNight.value);   // live below six degrees lights the lamps too
}

// ---------- The sun's button ----------
// One button cycling Live, Day, Night, beside the Look button, with the sun (or moon) drawn on it. Live is the
// map's default, so the light a visitor sees is the light over Zagreb at that moment.
const sunButton = (() => {
  const bar = document.querySelector('.look-open')?.parentElement;
  if (!bar) return null;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sun-mode';
  b.innerHTML = '<span aria-hidden="true">☀&#xFE0E;</span><span class="lab-control-label" data-i18n="ui.lab.sun">Sun</span>';
  b.addEventListener('click', () => {
    applySunMode(sunMode === 'live' ? 'day' : sunMode === 'day' ? 'night' : 'live');
  });
  const look = bar.querySelector('.look-open');
  if (look) look.after(b); else bar.append(b);
  return b;
})();
// ?sunmode=night or day takes effect once the rest of the file is defined (the sky is settled near the end, and the
// button lives in this block): a task, not a line, so the first paint is already the right light.
setTimeout(() => applySunMode(sunMode), 0);

// ---------- History facts ----------
// The 24 verified events (web/facts.js) at their places: a gold disc on the map, a card with the story, its photo and
// its sources. The timeline drives them, so scrubbing the years tells the story in order.
let facts = null;
let factsOn = true;      // the discs, on by default; the Look panel's switch remembers nothing across visits yet
async function loadFacts() {
  const list = await getJson('data/facts.json');
  if (!Array.isArray(list) || !list.length) return;
  facts = makeFacts({ THREE, list, surfaceAt, camera, renderer, quiet: () => realWant > 0.5 });
  facts.setYear(uniforms.uYear.value);
  scene.add(facts.group);
}

// ---------- The two that go uphill ----------
// The cable car to Sljeme (web/ropeway.js) and the funicular to the Upper Town (web/funicular.js): both run by the city's
// own clock, and one can get into either (web/lifts.js).
let ropeway = null, funicular = null, skilifts = null, ropewayData = null, underSeats = () => false, maybeRope = () => false;
// The lane that is kept clear under the cable car's ropes, metres to either side, and the yards of its stations.
const LANE = 9;
const underRope = (x, z) => {
  if (!maybeRope(x, z)) return false;                          // nearly everywhere, and asked for every cell of wood
  const line = ropewayData?.line ?? [];
  if (line.length && (onYard(x, z) || underSeats(x, z))) return true;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], [c, d] = line[i], t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
    if (Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t) < LANE) return true;
  }
  return false;
};
// The woods' closed roof (web/wood.js), once the map of the woods is in.
let wood = null;
function growWood() {
  if (wood || QUERY.get('wood') === '0') return;
  wood = makeWood({ THREE, uniforms, field: woodField({ ...veg, bare: underRope }), m: veg.m, surfaceAt, small: phone.matches, glsl: { grid: GRID_GLSL, terrain: TERRAIN_GLSL, fade: FADE_GLSL } });
  compiled(wood.mesh, 'both').then(() => { scene.add(wood.mesh); arrive(1400); });
}
let liftsAsked = null;
const loadLifts = () => (liftsAsked ??= bringLifts().catch(e => { liftsAsked = null; throw e; }));
async function bringLifts() {
  const [cable, rails] = await Promise.all([getJson('data/ropeway.json'), getJson('data/funicular.json')]);
  const f = makeFunicular({ THREE, uniforms, data: rails, surfaceAt }), w = makeRopeway({ THREE, uniforms, data: cable, surfaceAt, small: phone.matches }), k = makeSkiLifts({ THREE, uniforms, lifts: cable.lifts, surfaceAt });
  await Promise.all([compiled(f.group, 'both'), compiled(w.group, 'both')]);
  scene.add(f.group, w.group, k.group);
  funicular = f; ropeway = w; skilifts = k; ropewayData = cable; underSeats = underLift(cable.lifts);
  const lanes = [...cable.line.slice(1).map((b, i) => [cable.line[i][0], cable.line[i][1], b[0], b[1], LANE]), ...YARDS, ...cable.lifts.map(l => { const a = l.line[0], b = l.line.at(-1); return [a[0], a[1], b[0], b[1], 13 + 0.02 * Math.hypot(b[0] - a[0], b[1] - a[1])]; })];
  maybeRope = roughly(lanes);
  veg?.bare(bareOf()); wood?.clear(woodField({ ...veg, bare: underRope }));
  arrive(300);
}
function stepLifts() {
  const t = Date.now() / 1000;
  ropeway?.step(t, camera, renderer.domElement.height);
  funicular?.step(t, camera);
  skilifts?.step(t, camera, renderer.domElement.height, weather.kind === 'snow');
}


// ---------- The sightseeing walk ----------
// Ten of the map's own facts in walking order (data/tour.json, scripts/build_tour.py): a visitor's list with each stop's
// photograph, its year and the walk to the next one. Every distance is an estimate and says so. A click flies there and
// opens the fact's card.
let tour = null;
let tourOpen = false;
const tourButton = (() => {
  const corner = document.querySelector('.stories-open')?.parentElement;
  if (!corner) return null;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tour-open';
  b.setAttribute('aria-expanded', 'false');
  b.hidden = true;                       // shows once data/tour.json is in
  b.onclick = () => setTourOpen(!tourOpen);
  const after = document.querySelector('.stories-open');
  if (after) after.after(b); else corner.append(b);
  return b;
})();
const tourPanel = (() => {
  const d = document.createElement('div');
  d.className = 'tour-panel';
  d.hidden = true;
  d.setAttribute('role', 'dialog');
  tourButton?.parentElement?.append(d);
  return d;
})();
// The walk's file, loaded once its button and panel exist (loadFacts runs before them, so it must not touch them).
async function loadTour() {
  tour = await getJson('data/tour.json').catch(() => null);
  if (!tour) return;
  if (tourButton) {
    tourButton.hidden = false;
    tourButton.textContent = T ? T('ui.tour.open') : 'Sightseeing';
  }
  if (tourOpen) renderTour();
}


function setTourOpen(on) {
  tourOpen = !!on && !!tour;
  tourPanel.hidden = !tourOpen;
  tourButton?.setAttribute('aria-expanded', String(tourOpen));
  if (tourOpen) renderTour();
}
function renderTour() {
  const hr = LANG === 'hr';
  const stops = tour.stops.map(s => {
    const f = factById(s.fact);
    if (!f) return '';
    const shot = f.photo && !failedPhotos.has(f.photo.url) ? `<img class="tour-thumb" src="${f.photo.url}" alt="" loading="lazy">` : '';
    const leg = s.leg_min ? `<span class="tour-leg">${T('ui.tour.next', { m: s.leg_m, min: s.leg_min })}</span>` : '';
    return `<li><button data-stop="${s.n}">${shot}<span class="tour-n">${s.n}</span>
      <span class="tour-title">${esc(hr ? f.title_hr : f.title_en)}</span>
      <span class="tour-where">${esc(String(f.year))}${f.place_hr ? ' · ' + esc(f.place_hr) : ''}</span>${leg}</button></li>`;
  }).join('');
  const lede = (hr ? tour.lede.hr : tour.lede.en).replace('{km}', T.num(tour.km, 1)).replace('{min}', T.num(tour.min));
  tourPanel.innerHTML = `<h3 class="tour-head">${esc(hr ? tour.title.hr : tour.title.en)}</h3>
    <p class="tour-lede">${esc(lede)}</p><ol class="tour-list">${stops}</ol>`;
  tourPanel.querySelectorAll('[data-stop]').forEach(b => {
    b.onclick = () => {
      const s = tour.stops.find(x => String(x.n) === b.dataset.stop);
      const f = s && factById(s.fact);
      if (!f) return;
      setTourOpen(false);
      // The card goes to the right of the frame, so the place it describes stays in view: a description beside a thing,
      // not over it.
      flyTo(f.x, f.z, () => pinFact(f, innerWidth - 24, innerHeight * 0.42), 220);
    };
  });
}
const factList = () => (facts ? facts.list : []);
function factById(id) {
  return factList().find(f => f.id === id) || null;
}

// The layer switch: off hides the discs (the cards already open stay readable).
function setFacts(v) {
  factsOn = !!v;
  facts?.setOn(factsOn);
  if (!v && card.classList.contains('fact')) pinCard(-1);
  switcher.markLayers();
}
function setMonuments(v) {
  monumentsOn = !!v;
  monuments?.setOn(monumentsOn);
  if (!monumentsOn && card.classList.contains('monument')) pinCard(-1);
  switcher.markLayers();
  try { localStorage.setItem(MONUMENTS_KEY, monumentsOn ? 'on' : 'off'); } catch {}
}

// ---------- Tiles ----------
const meshes = [];
const FILM_REACH = 3200;                        // metres round the square where a landing raises dust
let seenLooks = null;  // what is known of single buildings' looks (web/walls.js), once the real look has asked for it
const cafeTables = [];   // the tables under the awnings (web/openings.js), as the tiles bring them
const tileMsgs = [];   // what stays of every tile (web/shed.js sizesOf), for the roof years: built when the attributes land, they need them all
let loaded = 0;
const progressEl = document.getElementById('progress');
const pool = Array.from({ length: WORKERS }, () => new Worker(new URL('worker.js', import.meta.url), { type: 'module' }));

// Floats 10 and 11 of every building in a tile: what is known of its looks and of its storeys, as far as it has come.
function dressTile(data, nB) {
  if (seenLooks) markLooks(data, nB, seenLooks, ATTR_FLOATS);
  if (known) markStoreys(data, nB, gid => { const a = readAttrs(known, gid, config.attrStride); return a.fsrc === 0 ? a : null; }, ATTR_FLOATS);
}
const dressTiles = () => { for (const m of meshes) { const t = m.material.uniforms?.uAttr?.value; if (t && m.userData.nB) { dressTile(t.image.data, m.userData.nB); t.needsUpdate = true; } } arrive(300); };
// What of a tile a camera needs (web/graded.js), worked out once a pass. Two pixels are the least a triangle has to cover;
// the maps of the shadows and of the sky over the streets keep nearly all. For an eye among the houses, those round it hide
// the town: how high they stand is read from the picture of the roofs that keeps the people out of them (web/street.js),
// as long as the city is still as it was then (cityNow).
const tileViews = new WeakMap(), viewM = new THREE.Matrix4(), viewSize = new THREE.Vector2();
const FEWEST = Number(QUERY.get('fewest') ?? 2);
const cityNow = () => ['uYear', 'uForce', 'uMode', 'uRelief', 'uHideEst', 'uShowUnknown', 'uPlaying', 'uCutK'].map(k => uniforms[k].value).join() + uniforms.uMask.value.join('');
let horizon = null;                                  // { x, y, z, solid, rays }: where it was read, and from which picture
function horizonHere(x, y, z) {
  const solid = life?.solid;
  if (!FEWEST || !solid?.ready || solid.how !== cityNow() || y - surfaceAt(x, z) > 40) return null;
  if (!horizon || horizon.solid !== solid.taken || Math.hypot(horizon.x - x, horizon.y - y, horizon.z - z) > 0.75) horizon = { x, y, z, solid: solid.taken, rays: horizonFrom(solid.top, x, y, z, 280) };
  return horizon.rays;
}
function tileView(r, cam) {
  const pass = r.info.render.frame, known = tileViews.get(cam);
  if (known?.pass === pass) return known;
  const e = cam.projectionMatrix.elements, target = r.getRenderTarget(), flat = e[11] === 0, [x, y, z] = cam.matrixWorld.elements.slice(12);
  const view = viewFrom(viewM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, [x, y, z], e[5], target ? target.height : r.getDrawingBufferSize(viewSize).y, flat);
  view.pass = pass; view.relief = uniforms.uRelief.value; view.lift = uniforms.uFilm.value.x > 0.5 ? 440 * uniforms.uFilm.value.w : uniforms.uPlaying.value > 0.5 ? 440 : 0;
  view.limit = flat ? FEWEST / 8 : FEWEST; view.horizon = cam === camera ? horizonHere(x, y, z) : null;
  tileViews.set(cam, view);
  return view;
}
function addTile(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('bld', new THREE.BufferAttribute(m.bld, 1));
  g.setAttribute('wall', new THREE.BufferAttribute(m.wall, 1));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  const gl = renderer.getContext(), size = sizesOf(m, Math.hypot(Math.max(m.origin[0], -m.origin[0] - config.tileSize, 0), Math.max(m.origin[1], -m.origin[1] - config.tileSize, 0)) <= FILM_REACH);
  for (const a of Object.values(g.attributes)) shed(a, gl);
  shed(g.index, gl, true);
  const rows = Math.ceil(m.nB / ATTR_W);
  const data = new Float32Array(ATTR_W * ATTR_FLOATS * rows);
  data.set(m.attr);
  if (photoGids) markPhotos(data, m.nB, photoGids, ATTR_FLOATS);
  dressTile(data, m.nB);
  const tex = new THREE.DataTexture(data, ATTR_W * ATTR_FLOATS / 4, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  // Bounds that hold the shader's lift and skirts at the most relief the viewer offers (web/bounds.js): three.js's own
  // would leave a tile on a hill culled at the screen's edge and missed by the pick pass.
  liftBounds(g, m, config.terrain);
  const born = { value: performance.now() / 1000 - (mapRevealed ? 10 : 0) };   // what comes later stands there at once
  const mesh = new THREE.Mesh(g, makeMaterial(tex, false, born));
  mesh.userData = { draw: mesh.material, pick: makeMaterial(tex, true, born), depth: makeDepthMaterial(tex, born), attr: data, nB: m.nB };   // attr, nB: the pick's outline
  mesh.layers.set(1);   // the pick pass renders layer 1 only (#23); the story's faints stay on 0 with everyone else
  mesh.layers.enable(STILL_LAYER); mesh.layers.enable(HOUSE_LAYER); mesh.layers.enable(SOLID_LAYER);   // it casts a shadow (web/real.js), and nobody walks through it (web/street.js)
  arrive(1300);     // the tile's drop-in weighs in at about a second: frames until the dust settles (#23)
  mesh.scale.setScalar(0.1);
  mesh.position.set(m.origin[0], 0, m.origin[1]);
  if (m.grade) drawGraded(mesh, g, m.grade, m.origin, m.idx.BYTES_PER_ELEMENT, tileView);
  if (m.flatIdx) {
    // Issue #32: the v2 tile carries the near roof and the v1 flat roof. The far switch keeps the same vertices and
    // materials and swaps only the index list, so a pitched roof disappears below a pixel without a second texture.
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', g.attributes.position);
    fg.setAttribute('bld', g.attributes.bld);
    fg.setAttribute('wall', g.attributes.wall);
    fg.setIndex(shed(new THREE.BufferAttribute(m.flatIdx, 1), gl, true));
    liftBounds(fg, m, config.terrain);
    const flat = new THREE.Mesh(fg, mesh.material);
    flat.userData = { draw: mesh.material, pick: mesh.userData.pick, depth: mesh.userData.depth, flat: true };
    flat.layers.set(1);
    flat.layers.enable(STILL_LAYER); flat.layers.enable(HOUSE_LAYER); flat.layers.enable(SOLID_LAYER);
    flat.scale.setScalar(0.1);
    flat.position.copy(mesh.position);
    if (m.flatGrade) drawGraded(flat, fg, m.flatGrade, m.origin, m.flatIdx.BYTES_PER_ELEMENT, tileView);
    flat.visible = false;
    scene.add(flat);
    mesh.userData.flat = flat;
  }
  mesh.userData.centre = new THREE.Vector3(m.origin[0] + 600, 0, m.origin[1] + 600);
  for (const [k, pass] of ['depth', 'colour'].entries()) {
    const f = new THREE.Mesh(g, makeMaterial(tex, false, born, pass));
    f.renderOrder = 1 + k;
    f.visible = faintOn;
    mesh.add(f);
    faints.push(f);
  }
  scene.add(mesh);
  meshes.push(mesh);
  setTimeout(() => { houseMoved(mesh.position); arrive(100); }, 1300);   // its houses have landed: now they throw their shadows
  if (m.tables) cafeTables.push(m.tables);
  const known = { origin: m.origin, nB: m.nB, attr: data, floats: ATTR_FLOATS, ...size };
  roofYears?.addTile(known);
  tileMsgs.push(known);
}

// Tiles come in gzip packs (see pipeline/s03_tiles.py); offsets refer to the unpacked pack. pack0 is requested
// at once; the other reveal packs when a worker needs one, the rest of the city only after the map has opened.
// config.packs holds file names ("pack0.bin.gz"); a tile's `pack` names its pack (an index also works).
const packs = {};
const packName = p => (typeof p === 'string' ? p : p.file);
const packOf = t => packName(typeof t.pack === 'number' ? config.packs[t.pack] : t.pack);
// The loader's bar counts what the visitor waits for: the bytes on the wire (a pack is over a megabyte and on a slow line
// the first tile is a minute away, a minute of 0%), then the houses built of them. It never goes back: a pack whose length
// turns up late makes the share smaller, not the bar. And it never says 100 over a page that still waits.
const revealNames = new Set(config.packs.slice(0, config.revealPacks > 0 && config.revealPacks < config.packs.length
  ? config.revealPacks : config.packs.length).map(packName));
const net = { files: new Map(), pct: 0, far: { got: 0, all: 0, pct: 0 }, layers: 0 };
function showProgress() {
  let got = 0, all = 0;
  for (const [n, size] of net.files.values()) { got += n; all += Math.max(n, size); }
  net.pct = Math.max(net.pct, Math.min(99, Math.floor(70 * got / Math.max(1, all) + 30 * loaded / revealAt)));
  progressEl.textContent = net.pct;
  document.documentElement.style.setProperty('--came', net.pct / 100);
  net.far = shareOf({ files: net.files.values(), houses: loaded / revealAt, layers: net.layers });
  curtain.show(net.far, LANG, weak ? null : T(net.far.got < net.far.all ? 'ui.loading.files' : 'ui.loading.build'));
}
// What a visitor who comes nearer will want next: the churches in full, there before they are flown to.
const nearAhead = () => { if (opensReal() && !navigator.connection?.saveData) ahead(['cathedral-near', 'marko-near', 'maria-near'].map(n => `models/${n}.bin.gz`)); };
// Everything the first view is made of, on the line at once.
function sendAhead() {
  if (WHOLE) net.files.set('rest', [0, REST_BYTES]);
  const D = DATA, M = 'models/', real = opensReal(), foto = looks.current === 'foto';
  const files = [...[...revealNames].map(n => D + n), `${D}${config.opening ?? 'attrs.bin.gz'}`, `${D}water.bin.gz`, `${D}labels.json`, `${D}veg_trees.bin${config.treesGz ? '.gz' : ''}`, `${D}veg_mask.bin.gz`,
    ...(foto ? [...(config.opening ? [] : [`${D}roof_rgb.bin.gz`]), `${D}ground_rgb.${config.groundWebp ? 'webp' : 'bin.gz'}`] : []),
    ...(STREETS ? ['terrain.bin.gz', 'lamps.bin.gz', 'trees.bin.gz', ...(real ? ['squares.bin.gz'] : [])].map(n => STREETS + n) : []),
    'data/city_trees.bin.gz', 'data/canopy.bin.gz', 'data/clearings.bin.gz',
    ...(real ? ['trg.bin.gz', 'cathedral.bin.gz', 'marko.bin.gz', 'maria.bin.gz', 'parks.bin.gz', 'landmarks.bin.gz', 'wall-kinds.json', 'street-colour.webp', 'street-relief.webp',
      'shops.webp', 'shops-alpha.webp', 'facade-colour.webp', 'facade-normal.webp', 'facade-mask.webp'].map(n => M + n) : [])];
  const send = list => {
    for (const url of list) net.files.set(url, [0, 0]);
    ahead(list,
    (url, n, size) => { if (mapRevealed && !curtain.up) return; net.files.set(url, [n, size]); if (n) weakLine(false); showProgress(); });
  };
  send(files);
  if (STREETS) streetsIn.then(doc => { if (doc && !roadsStarted) send([STREETS + (doc.roads2?.near ?? 'roads2.bin.gz')]); });
}
// The bar counts the rest of the city by what the browser says has come.
function countRest() {
  const told = new Set([...net.files.keys()].map(k => new URL(k, location.href).href));
  let got = 0;
  const seen = new PerformanceObserver(list => {
    if (!curtain.up) { seen.disconnect(); return; }
    for (const e of list.getEntries()) if (!told.has(e.name)) got += e.encodedBodySize || 0;
    net.files.set('rest', [Math.min(got, REST_BYTES), REST_BYTES]);
    showProgress();
  });
  seen.observe({ type: 'resource' });
}
async function fetchPacked(name) {
  const waited = !mapRevealed && revealNames.has(name);
  const r = await steady(DATA + name, undefined, { ...needed, got: waited ? (n, size) => { net.files.set(DATA + name, [n, size]); if (n) weakLine(false); showProgress(); } : null });
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return inflate(await r.arrayBuffer());
}
// A pack is let go of with its last tile: unpacked they are tens of megabytes.
const packTiles = {};
for (const t of config.tiles) packTiles[packOf(t)] = (packTiles[packOf(t)] ?? 0) + 1;
async function takeTile(t) {
  const name = packOf(t), all = await fetchPack(name);
  if (--packTiles[name] === 0) delete packs[name];
  const on = restOpen && restQueue.length && packOf(restQueue[0]);
  if (on && on !== name) fetchPack(on).catch(() => {});
  return all.slice(t.offset, t.offset + t.length);
}
const fetchPack = name => (packs[name] ??= fetchPacked(name));
// Zagreb port: the whole city is ~300k buildings in 400+ tiles. The map opens once the centre's tiles (the first
// config.revealPacks packs, centre-out) are drawn; the rest stream in behind it. Without revealPacks, after all.
const revealAt = (() => {
  const k = config.revealPacks;
  if (!k || k >= config.packs.length) return config.tiles.length;
  const first = new Set(config.packs.slice(0, k).map(packName));
  return config.tiles.filter(t => first.has(packOf(t))).length;
})();
let mapRevealed = false, openedAt = 0;
// The picture in front of the opening map goes once the map behind it is whole: its layers in, and a few frames of it drawn.
function liftCurtain(first, rest) {
  first.then(async () => {
    await compiled.idle?.();
    if (!curtain.up) return;
    // The first picture asks for the last of it (the squares' paving), and what it asked for comes in before anyone looks.
    // Two are all that is drawn behind the bar: where the processor draws, each costs seconds.
    const drawn = async n => { for (peeking = n; peeking > 0;) { invalidate(400); await new Promise(requestAnimationFrame); } };
    await drawn(1);
    await Promise.all(alsoFirst);
    // And the photograph of the ground it stands on, or it would sharpen square by square under the visitor's eyes.
    for (const from = performance.now(); clipmap?.busy && performance.now() - from < TILES_WAIT_MS;) { stepClipmap(); await new Promise(requestAnimationFrame); }
    if (WHOLE) await Promise.race([Promise.all([rest, everyTile.promise]), new Promise(done => setTimeout(done, restWait()))]);
    await compiled.idle?.();
    await drawn(1);
    curtain.lift();
  });
}
const TILES_WAIT_MS = 10000;
let peeking = 0;    // so many frames are wanted although the loading picture covers them
const alsoFirst = [];   // what the first view needs besides the layers of the queue
// What the wait costs, and what it does not: until the map opens, a lane takes only the reveal packs' tiles, so the
// periphery's packs are not on the wire before the first frame. The rest of the city starts at the reveal (below).
const queue = config.tiles.filter(t => revealNames.has(packOf(t)));
const restQueue = config.tiles.filter(t => !revealNames.has(packOf(t)));
const pumpers = [];
// A tile the map cannot have. Before the map opens there is no city without it, and the page says so; afterwards one square
// at the edge stays empty, and nobody is told that the city, which stands in front of them, could not be loaded.
let tilesLost = 0;
const everyTile = Promise.withResolvers();   // every tile of the city stands, or cannot be had
const tilesOver = () => { if (loaded + tilesLost >= config.tiles.length) everyTile.resolve(); };
const tileLost = e => { tilesLost++; tilesOver(); if (mapRevealed) console.warn('A part of the city did not load.', e); else loadFailed(e); };
let restOpen = false;
// The rest of the city, centre-out: every lane takes a tile at a time, and the next pack is on its way while one is built.
function fetchRestPacks() {
  if (restOpen) return;
  restOpen = true;
  for (const pump of pumpers) pump();     // the lanes stopped at the reveal's edge
}
sendAhead();
fetchPack(packName(config.packs[0]));
const streetsTold = streetsIn.then(doc => { if (doc) for (const w of pool) w.postMessage({ streets: { open: doc.open, gone: doc.gone, arches: doc.arches } }); });
for (const w of pool) {
  const next = async () => {
    await streetsTold;
    const t = queue.shift() ?? (restOpen ? restQueue.shift() : undefined);
    if (!t) return;
    try {
      const buf = await takeTile(t);
      w.postMessage({ buf, id: t.file }, [buf]);
    } catch (e) { tileLost(e); next(); }
  };
  // A tile that fails to parse throws inside the worker; without this its lane would stop.
  w.onerror = e => { tileLost(e); next(); };
  w.onmessage = ({ data }) => {
    addTile(data);
    loaded++;
    tilesOver();
    if (!mapRevealed) showProgress();
    if (loaded === config.tiles.length) for (const done of pool) done.terminate();   // each kept its last tile's megabytes
    if (!mapRevealed && loaded >= revealAt && !failedId) {   // a failure stays
      mapRevealed = true;
      performance.mark('city-in');         // the city itself stands, still behind the loading bar (scripts/load-probe.mjs)
      openedAt = frame;
      invalidate();
      arrive(900);
      // Nothing stands in front of the map any more: at once without the bar, else when it goes.
      curtain.gone.then(() => { if (!failedId) document.getElementById('loading').hidden = true; });
      if (WHOLE) { countRest(); nearAhead(); }
      const rest = afterReveal.release();
      rest.then(() => { settled = true; if (!WHOLE) nearAhead(); districtOf(0); });      // the first card names its district at once
      startMapUpdates();
      document.getElementById('ready').textContent = T('ui.ready');   // the live region's "done" (finding 7)
      foldCreditSoon();
      curtain.opened();
      liftCurtain(afterReveal.firstIn, rest);
    }
    next();
  };
  pumpers.push(next);
  next();
}

// ---------- Terrain ----------
// terrain.bin.gz (pipeline/s04_base.py) and water.bin go to web/terrain-worker.js after the first frame.
// It returns the land in chunks of terrain.chunk metres (each at 20 m, or beyond LOD_FAR at 40 m where that stays
// within web/terrain.js LOD_TOL of the 20 m grid), the exact cut along the shores and the municipality's edge and the
// quay walls (both in groups of two by two chunks, so they cull), and the water at its levels. Everything takes its
// height from one texture (uTerrain) as uRelief * t - uCutK * cut, so the Hills slider moves two uniforms and nothing
// is rebuilt. A failure leaves the flat land and water: the map stays usable, with a console warning.
const terrainGroup = new THREE.Group();
scene.add(terrainGroup);
const terrainMeshes = [];   // chunks, edge cells and walls: drawn as nothing (id 0) in the pick pass, hiding what is behind
const chunkMeshes = [];
let waterLevels = null;     // the water at its levels, which replaces the flat water once the terrain is in
const LOD_FAR = 4000;       // metres from the camera to a chunk's nearest corner, give or take 10%
const LOD_NEAR = 900;       // and to its nearest edge, for the ground as fine as what stands on it needs
Object.assign(uniforms, {
  uLand: { value: col(THEME.land) }, uWater: { value: col(THEME.water) }, uQuay: { value: col(THEME.quay) },
  uShade: { value: THEME.reliefShade },
});
uniforms.uEdgeBuildings.value = PARAMS.get('edgebuildings') === '1' ? 1 : 0;   // the M4 review's lever (Decision 4)
// Ground: the vertex's height and normal from the texture. The chunks' positions are decimetres from their corner
// (modelMatrix scales and places them); the edge cells' are metres (identity): the same shader serves both.
const GROUND_VERT = /* glsl */`
  ${GRID_GLSL}
  ${TERRAIN_GLSL}
  out vec3 vWorld;
  out vec3 vNormal;
  out float vWallH;
  void main() {
    vec4 w = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);
    w.y = hEff(w.xz);
    vec2 g = hEffGrad(w.xz);
    vNormal = normalize(vec3(-g.x, 1.0, -g.y));
    vWorld = w.xyz;
    vWallH = 0.0;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// Quay walls: from the terrain's height at the shore (never under the water) down to the water's level. vWallH is the
// wall's true height there: a low bank keeps the ground's colour, a real quay (over 3 m) the look's stone.
const WALL_VERT = /* glsl */`
  ${GRID_GLSL}
  ${TERRAIN_GLSL}
  in float aTop;
  in float aLevel;
  out vec3 vWorld;
  out vec3 vNormal;
  out float vWallH;
  void main() {
    vec4 w = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);
    float water = aLevel * uRelief, top = max(hEff(w.xz), water);
    w.y = aTop > 0.5 ? top : water;
    vNormal = vec3(0.0, 1.0, 0.0);   // unused: walls light from their own facing (TERRAIN_FRAG)
    vWorld = w.xyz;
    vWallH = (top - water) / max(uRelief, 0.001);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// A fountain's stone rim (web/pools.js): on the ground as drawn, never under its own water.
const KERB_VERT = /* glsl */`
  ${GRID_GLSL}
  ${TERRAIN_GLSL}
  in float aUp;
  in float aLevel;
  out vec3 vWorld;
  out vec3 vNormal;
  out float vWallH;
  void main() {
    vec4 w = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);
    w.y = max(hEff(w.xz), aLevel * uRelief) + aUp;
    vNormal = vec3(0.0, 1.0, 0.0);
    vWorld = w.xyz;
    vWallH = 9.0;   // stone all through
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const WATER_VERT = /* glsl */`
  uniform float uRelief;
  in float aLevel;
  out vec3 vWorld;
  out vec3 vNormal;
  out float vWallH;
  void main() {
    vec4 w = modelMatrix * vec4(position.x, aLevel * uRelief, position.z, 1.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vWorld = w.xyz;
    vWallH = 0.0;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// Ground in the look's land colour, lit once by LIGHT_GLSL: the photographed colour is not multiplied by
// the legacy directional term as well. Low banks keep the land colour; quays over 3 m turn to stone; water is
// flat but for a slow shimmer (WAVE_GLSL); snow and rain affect the ground and low banks (WEATHER_GLSL).
// Fog and the Night's one dim happen after the shared tone and output stage. All fade into the sky at the municipality's edge
// and into the fog like the buildings. In the pick pass they write id 0 (nothing) with depth, so a hill hides what is
// behind it.
// The real look's ground and water (web/real.js): the photographed mean with grass blades and grit near the eye, snow and
// rain on it, and a river that mirrors the sky.
const GROUND_GLSL = /* glsl */`
  vec3 crowns(vec3 c, vec3 p, float d) {
    // A wood: the ground is crowns, each with a lit and a shaded side; bare oak and beech in winter, a fir among them here
    // and there, green the rest of the year.
    float wood = woodsHere * smoothstep(60.0, 400.0, d);
    // Near by one stands under them: last year's leaves, and something green where the light comes through.
    float under = wNoise(p.xz / 3.7) * 0.58 + wNoise(p.xz / 0.8 + 5.0) * 0.42;
    c = mix(c, mix(vec3(0.062, 0.043, 0.026), vec3(0.034, 0.046, 0.017), smoothstep(0.42, 0.68, under)) * (0.72 + 0.56 * wNoise(p.xz * 6.0)), woodsHere);
    vec2 q = p.xz / 8.5, l = normalize(uSun.xz + 1e-4) * 0.42;
    float h0 = wNoise(q) + 0.5 * wNoise(q * 2.3 + 4.0), h1 = wNoise(q + l) + 0.5 * wNoise((q + l) * 2.3 + 4.0), stand = wNoise(p.xz / 160.0) * 0.6 + wNoise(p.xz / 47.0) * 0.4;
    vec3 bare = mix(vec3(0.088, 0.066, 0.050), vec3(0.128, 0.100, 0.076), stand), leaf = mix(vec3(0.034, 0.058, 0.020), vec3(0.060, 0.088, 0.030), stand);
    vec3 crown = mix(mix(bare, leaf, uLeafy), vec3(0.020, 0.036, 0.022), smoothstep(0.60, 0.74, wNoise(p.xz / 71.0 + 9.0)) * 0.8);
    crown *= mix(1.0, clamp(1.05 + 1.5 * (h0 - h1), 0.35, 1.9), 1.0 - smoothstep(3500.0, 9000.0, d));
    return mix(c, crown, wood);
  }
  vec3 realGround(vec3 c, vec3 p, vec3 n, float vis, float d) {
    float green = max(turfHere, smoothstep(0.0, 0.05, c.g - max(c.r, c.b)));
    float near = 1.0 - smoothstep(40.0, 420.0, d), close = 1.0 - smoothstep(8.0, 60.0, d);
    float patchy = wNoise(p.xz / 9.0) * 0.6 + wNoise(p.xz / 2.3) * 0.4;
    c *= mix(1.0, mix(0.84, 1.14, patchy), near);
    c *= mix(1.0, mix(0.80, 1.20, wHash(floor(p.xz * mix(9.0, 22.0, green)))), close * 0.6);
    c *= 1.0 - 0.38 * uWet;
    if (uSnow > 0.0) c = mix(c, vec3(0.84, 0.87, 0.92), uSnow * mix(0.55, 0.96, drift(p.xz)));
    return c * realLight(n, vis, 1.0);
  }
  vec3 realWater(vec3 p, vec3 eye, float vis) {
    float d = length(eye);
    vec3 dir = eye / max(d, 1e-3);
    float calm = 1.0 - smoothstep(300.0, 2200.0, d);
    vec2 w = vec2(wNoise(p.xz / 2.7 + uWave * 60.0) - 0.5, wNoise(p.zx / 3.9 - uWave * 44.0) - 0.5) * 0.10 * calm;
    vec3 r = reflect(dir, normalize(vec3(w.x, 1.0, w.y)));
    float fres = 0.03 + 0.97 * pow(1.0 - clamp(-dir.y, 0.0, 1.0), 5.0);
    vec3 deep = vec3(0.045, 0.075, 0.065) * realLight(vec3(0.0, 1.0, 0.0), vis, 1.0);
    vec3 up = vec3(r.x, abs(r.y), r.z), seen = skyLin(up);
    // Between houses a basin mirrors their fronts low down, and the sky only over the eaves.
    float town = 1.0 - smoothstep(1400.0, 2400.0, length(p.xz));
    if (town > 0.0) {
      float way = atan(up.x, up.z) * 7.0, eaves = 0.24 + 0.16 * wNoise(vec2(way, floor(p.x / 60.0) + 0.5));
      vec3 fronts = mix(vec3(0.26, 0.23, 0.19), vec3(0.42, 0.36, 0.28), wNoise(vec2(way * 1.7, 4.0))) * realLight(normalize(vec3(-up.x, 0.15, -up.z)), 0.4, 0.8);
      seen = mix(seen, fronts * (1.0 - 0.45 * step(0.55, fract(way * 3.0)) * step(0.4, fract(up.y * 22.0))), town * (1.0 - smoothstep(eaves - 0.02, eaves + 0.02, up.y)));
    }
    return mix(deep, seen, fres) + uSunE * pow(max(dot(r, uSun), 0.0), 260.0) * vis * 2.0;
  }
`;
const TERRAIN_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uFogColor, uSun, uColour, uLand;
  uniform vec3 uSunCol, uSkyCol;
  uniform vec2 uFog;
  uniform sampler2D uGround;
  uniform float uFoto, uFotoGround;
  uniform sampler2D uVegTex;
  uniform vec2 uVegN, uVegOrigin;
  uniform float uVegCell, uVegOn;
  uniform float uNight, uHgtShow;
  float woodsHere = 0.0;                                        // how much of a wood the mapped green is here
  // uHgt and the shadow walk are shared with FRAG by SHADOW_GLSL, included below.
  uniform float uShade, uKind;   // uKind: 0 ground, 1 wall, 2 water
  ${GRID_GLSL}
  ${FADE_GLSL}
  ${WEATHER_GLSL}
  ${LIGHT_GLSL}
  ${SHADOW_GLSL}
  ${DISPLAY_FOG_GLSL}
  ${WAVE_GLSL}
  ${CLIPMAP_GLSL}
  ${FAR_GROUND_GLSL}
  ${REAL_GLSL}
  ${MEADOW_GLSL}
  ${UNDER_CARPET_GLSL}
  ${STREET_GLSL}
  ${GROUND_GLSL}
  #ifdef PIT
    ${PIT_GLSL}
  #endif
  uniform sampler2D uCountryTex;
  uniform vec4 uCountryAt;
  in vec3 vWorld;
  in vec3 vNormal;
  in float vWallH;
  out vec4 outColor;
  void main() {
    #ifdef PICK
      outColor = vec4(0.0);
    #else
      #ifdef PIT
        if (uReal > 0.5 && overPit(vWorld.xz)) discard;
      #endif
      vec3 c = uColour, real = vec3(0.0);
      vec3 eye = vWorld - cameraPosition;
      vec2 planX = dFdx(vWorld.xz), planY = dFdy(vWorld.xz);
      if (uKind < 0.5) {
        // Foto: the ground in its photographed colour, one mean per terrain node (linear-filtered between nodes),
        // unless the Foto look is being judged with the look's own land (?fotoground=0).
        vec4 photoGround = vec4(0.0);
        vec4 clip = vec4(0.0);
        // The film: open land where the town has not come yet. The woods of today were woods then.
        vec3 then_ = thenAt(vWorld.xz);
        float open_ = then_.x * uReal, paved = mix(1.0, then_.y, uReal), stood = 0.0;
        if (uTown.x > 0.5 && uVegOn > 0.5) {
          vec4 vg = texture(uVegTex, ((vWorld.xz - uVegOrigin) / uVegCell + 0.5) / uVegN);
          stood = vg.a * (1.0 - smoothstep(0.13, 0.22, dot(vg.rgb, vec3(0.2126, 0.7152, 0.0722))));
        }
        vec3 land = vec3(0.0);
        if (paved < 1.0) { land = landAt(vWorld.xz, vWorld.y, planX, planY); if (open_ < 1.0) land = mix(yardAt(vWorld.xz, land, then_.z), land, open_); }
        if (uFoto > 0.5 && uFotoGround > 0.5) {
          photoGround = texture(uGround, ((vWorld.xz - uGridO) / uCell + 0.5) / uGridN);
          // The orthophoto clipmap (issue #36): the real photograph where the tiles reach, over the node's mean colour.
          // Its coverage is 0 past 8 km, over water and outside the city, and the mean shows through there.
          if (uClipOn > 0.5) {
            clip = orthoAt(vWorld.xz, planX, planY);
            clip.a *= uClipLand;
            // of the woods what the picture shows green: the roofs and yards at their edges are of today
            clip = mix(vec4(land, 1.0), clip, max(paved, stood * smoothstep(0.0, 0.07, (clip.g - max(clip.r, clip.b)) / max(dot(clip.rgb, vec3(0.299, 0.587, 0.114)), 1e-3))));
            photoGround = mix(photoGround, vec4(clip.rgb, 1.0), clip.a);
          }
          c = mix(c, photoGround.rgb, photoGround.a);
        } else if (uReal > 0.0 && uFotoGround < 0.5) {
          c = mix(c, vec3(0.102, 0.107, 0.096), uReal);   // while the photograph is on the line: its own mean, not the drawing's paper
        }
        // The mapped green cover (parks, meadows, the Medvednica forest) painted over the ground: a texture, not
        // geometry, so it follows the hills by construction and can never sink under them.
        // Foto keeps real coverage. Default mapped green only where there is no usable photograph.
        if (uVegOn > 0.5 && (uFotoGround < 0.5 || photoGround.a < 0.5)) {
          vec2 muv = ((vWorld.xz - uVegOrigin) / uVegCell + 0.5) / uVegN;
          vec4 vg = texture(uVegTex, muv);
          c = mix(c, vg.rgb, vg.a);
        } else if (uReal > 0.0 && uVegOn > 0.5) {
          // The photograph's means are blocks wide and a square's lawn drowns in them: near the eye the mapped green tells.
          vec4 vg = texture(uVegTex, ((vWorld.xz - uVegOrigin) / uVegCell + 0.5) / uVegN);
          // A town's grass: worn and dry in patches, never one green.
          float worn = 0.45 * wNoise(vWorld.xz / 23.0) + 0.35 * wNoise(vWorld.xz / 5.3 + 3.0) + 0.20 * wNoise(vWorld.xz / 1.1);
          vec3 turf = mix(vec3(0.044, 0.064, 0.020), vec3(0.098, 0.099, 0.046), smoothstep(0.25, 0.80, worn));
          turf *= mix(0.95, clamp(dot(vg.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.27, 0.55, 1.15), vg.a);
          turfHere = vg.a * uReal;
          c = mix(c, turf, turfHere);
          // Gardens between the houses, on no map: where the photograph's mean is green, in patches (web/canopy.js gardenShare).
          vec3 seen = pow(photoGround.rgb, vec3(1.0 / 2.2));
          float top = max(0.01, max(seen.r, seen.b)), share = clamp((seen.g / top - 0.95) / 0.07, 0.0, 1.0) * clamp((0.408 - max(top, seen.g)) / 0.063, 0.0, 1.0);
          float plot = 0.85 * wNoise(vWorld.xz / 19.0) + 0.15 * wNoise(vWorld.xz / 6.5 + 7.0);
          float garden = (1.0 - vg.a) * uReal * smoothstep(-0.05, 0.05, share * 1.1 - 0.02 - plot * 0.8 - 0.62 * (1.0 - smoothstep(900.0, 1700.0, length(vWorld.xz))));   // in the middle of the town a little green is a tree's crown over its paving
          c = mix(c, turf, garden);
          turfHere = max(turfHere, garden);
          c = mix(trodden(c), c, turfHere);
          if (paved < 1.0) { c = mix(land, c, max(paved, stood)); turfHere = mix(max(open_, 1.0 - then_.z), turfHere, max(paved, stood)); }
          woodsHere = vg.a * (1.0 - smoothstep(0.13, 0.22, dot(vg.rgb, vec3(0.2126, 0.7152, 0.0722)))) * uReal;
        }
        if (woodsHere > 0.01) { c = crowns(c, vWorld, length(eye)); turfHere *= 1.0 - woodsHere; }
        vec3 nG = normalize(vNormal);
        float lit = sunShadow(vWorld, nG);
        if (uReal > 0.0) real = underCarpet(vWorld.xz) ? realStreet(c, vWorld, nG, lit, eye) : realGround(c, vWorld, nG, lit, length(eye));
        // From the air: the photograph itself, in today's light, season and weather.
        if (uReal > 0.0 && clip.a > 0.0) real = mix(real, groundPhoto(clip.rgb) * realLight(nG, lit, 1.0), clip.a * farGround(length(eye)));
        // At the border it goes over into the picture of the country beyond.
        float own = edgeAt(vWorld.xz);
        if (uReal * uCountry > 0.0 && own < 1.0) real = mix(real, mix(groundPhoto(texture(uCountryTex, vWorld.xz * uCountryAt.xy + uCountryAt.zw).rgb) * realLight(nG, 1.0, 1.0), real, own), uCountry);
        // #24: one directional light, with sky fill. Only direct sunlight is occluded.
        // The ground's stored means are the orthophoto's own colours, i.e. an appearance taken under the orthophoto's
        // sun, while walls and roofs carry reflectance. Re-lighting an appearance double counts the sun, so divide it
        // out first: GROUND_SUN is the orthophoto's sun measured in the light model's units.
        c *= lighting(nG, lit) / ${glf(GROUND_SUN)};
        c = weatherGround(c, vWorld.xz);
        if (uHgtShow > 0.5) c = vec3(clamp(hillAt(vWorld.xz) / 120.0, 0.0, 1.0), clamp(hillAt(vWorld.xz) / 40.0, 0.0, 1.0), 0.15);
      } else if (uKind < 1.5) {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        #ifdef KERB
          if (uReal > 0.0) c = mix(c, mix(vec3(0.27, 0.26, 0.24), vec3(0.40, 0.385, 0.35), wNoise(vWorld.xz / 1.3) * 0.72 + 0.28 * wHash(floor(vWorld.xz * 14.0))), uReal);
        #endif
        c = mix(uLand, c, smoothstep(1.0, 3.0, vWallH));   // low banks keep the land, quays turn to stone
        float lit = sunShadow(vWorld, n);
        if (uReal > 0.0) real = c * 0.8 * realLight(n, lit, 1.0);
        c *= lighting(n, lit);
        c = mix(weatherGround(c, vWorld.xz), c, smoothstep(1.0, 3.0, vWallH));   // a low bank takes the ground's weather
      } else {
        c = shimmer(c, vWorld.xz, length(vWorld - cameraPosition));   // the water's ripples (WAVE_GLSL)
        float lit = sunShadow(vWorld, vec3(0.0, 1.0, 0.0));
        if (uReal > 0.0) real = realWater(vWorld, eye, lit);
        c *= lighting(vec3(0.0, 1.0, 0.0), lit);   // #24: flat water in the same light as flat ground
      }
      if (uReal > 0.0) {
        real = mix(skyLin(normalize(vec3(eye.x, 0.0, eye.z))), aerial(real, eye), fadeAt(vWorld.xz));
        c = mix(c, real, uReal);
      }
      outColor = vec4(c, 1.0);
      // #24: filmic output; the pick pass renders to a target and stays raw on its own.
      #define gl_FragColor outColor
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Only the material takes the night tint. The city's separately dimmed sky stays exact.
      outColor.rgb = mix(outColor.rgb, outColor.rgb * vec3(0.30, 0.36, 0.56), uNight * (1.0 - uReal));
      outColor.rgb = mix(displayFog(outColor.rgb, length(vWorld - cameraPosition), fadeAt(vWorld.xz)), outColor.rgb, uReal);
    #endif
  }
`;
function terrainMaterial(vert, colour, kind, pick, side = THREE.FrontSide, more = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: TERRAIN_FRAG, defines: pick ? { PICK: 1 } : more, side,
    uniforms: { ...uniforms, uColour: uniforms[colour], uKind: { value: kind } },
  });
}

// The ground's programs are the next largest: they start while its heights are on the line (loadTerrain awaits them).
const groundReady = PARALLEL ? Promise.all([compiled(stageOf([terrainMaterial(GROUND_VERT, 'uLand', 0, false), terrainMaterial(WALL_VERT, 'uQuay', 1, false, THREE.DoubleSide),
  terrainMaterial(KERB_VERT, 'uQuay', 1, false, THREE.DoubleSide, { KERB: 1 }), terrainMaterial(WATER_VERT, 'uWater', 2, false)])),
  compiled(stageOf([terrainMaterial(GROUND_VERT, 'uLand', 0, true), terrainMaterial(WALL_VERT, 'uQuay', 1, true, THREE.DoubleSide)]), 'map')]) : null;

// The Foto look's real colours. Each file starts with two little-endian uint32 (width, height), then RGBA8 rows.
// Loaded once, on first use; a missing file leaves the look on the period colours (uFoto stays 0).
// Foto paints the ground from the photograph; ?fotoground=0 keeps the look's own light land when a viewer
// finds the photo ground competing with the period colours.
const fotoGroundOn = () => new URLSearchParams(location.search).get('fotoground') !== '0';
let photoTried = false;
// The roofs beyond the opening view get their colours before the houses themselves come.
async function loadRoofColours() {
  if (!config.opening || !uniforms.uRoof.value) return;
  const { rgba } = await loadRoofs(DATA, config, steady), t = uniforms.uRoof.value;
  t.image.data.set(rgba);
  t.needsUpdate = true;
  arrive(300);
}
async function loadPhotoColours() {
  if (photoTried) return;
  photoTried = true;
  try {
    const photos = await loadOrthoData(DATA, config, steady, config.opening ? openingFacts : null);
    const mk = ({ rgba, w, h }) => {
      const t = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    uniforms.uRoof.value = mk(photos.roof);
    uniforms.uGround.value = mk(photos.ground);
    if (TERRAIN) { landIn.photo = { ...photos.ground, x0: TERRAIN.x0, z0: TERRAIN.z0, cell: TERRAIN.cell }; plantGardens(); }
    uniforms.uFoto.value = looks.current === 'foto' ? 1 : 0;
    uniforms.uFotoGround.value = uniforms.uFoto.value && fotoGroundOn() ? 1 : 0;
  } catch (e) {
    uniforms.uFoto.value = 0;   // no files: the look's own colours, never a broken shader
  }
}

// ---------- The orthophoto clipmap (issue #36) ----------
// The City's orthophoto, made true and cut into tiles by pipeline/s18_zagreb_ortho_tiles.py: fetched and decoded in
// web/ortho-worker.js, kept round the view in five layers of one texture array by web/ortho-clipmap.js, and laid on
// roofs (FRAG), the ground (TERRAIN_FRAG) and the streets (roads-layer.js) in place of the mean colours above. data/current.json
// names their folder (`ortho: {base}`, scripts/ortho_on.py). A site without them asks for nothing and keeps the mean colours.
let clipmap = null, clipTried = false, clipAt = 0;
const clipWanted = () => looks.current === 'foto' && uniforms.uFoto.value > 0.5;
async function loadClipmap() {
  // ?ortho=/data/ortho/ points a probe at tiles of this site that are not published, ?ortho=off leaves them out (the
  // picture gate); data/current.json's ortho.base is the deploy
  const asked = new URLSearchParams(location.search).get('ortho'), base = asked === 'off' ? null : /^\/[^/\\]/.test(asked ?? '') ? asked : current.ortho?.base;
  // about a megabyte a view, and the map is whole without it: not for a visitor who asked their browser to save data
  if (clipTried || !base || (navigator.connection?.saveData && !asked)) return;
  clipTried = true;
  try {
    const at = new URL(base, document.baseURI).href, index = parseIndex(await getJson(`${at}index.json`, { cache: 'no-cache' }), at);
    const worker = new Worker(new URL('ortho-worker.js', import.meta.url)), waiting = new Map();
    const small = phone.matches || quality.lite, side = small ? TILE_PX / 2 : TILE_PX, px = side * CLIP_SIDE;
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.url);
      waiting.delete(data.url);
      if (data.error) job?.reject(new Error(data.error)); else job?.resolve(data);
      invalidate();   // a tile that arrives has to wake an idle map, or it never reaches the card
    };
    worker.onerror = e => { for (const job of waiting.values()) job.reject(new Error(e.message || 'the tile worker failed')); waiting.clear(); };
    const load = url => new Promise((resolve, reject) => { waiting.set(url, { resolve, reject }); worker.postMessage({ url, side: side < TILE_PX ? side : 0 }); });
    const tex = new THREE.DataArrayTexture(null, px, px, CLIP_LEVELS.length);
    tex.format = THREE.RGBAFormat;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;     // each layer is a torus (ortho-clipmap.js)
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = small ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.source.dataReady = false;                       // only its room: the tiles write into it
    tex.needsUpdate = true;
    const none = new THREE.DataTexture(new Uint8Array(side * side * 4), side, side), from = new THREE.Texture(), to = new THREE.Vector3();
    from.flipY = none.flipY = false;
    const put = (at, x, z, bmp) => {
      if (bmp) from.image = bmp;
      // the mipmaps once a frame, with the last tile of it (stepClipmap)
      tex.generateMipmaps = false;
      renderer.copyTextureToTexture(bmp ? from : none, tex, null, to.set(x * side, z * side, at));
    };
    renderer.initTexture(tex);
    uniforms.uClip.value = tex;
    uniforms.uClipTrue.value.set(...index.true);
    clipmap = new Clipmap({ index, load, put });
    clipmap.tex = tex;
    invalidate();   // one frame places the levels and asks for their tiles; an idle map would otherwise wait for a click
  } catch (e) {
    clipmap = null;
    console.warn('The orthophoto tiles are unavailable; the ground and roofs keep their mean colours.', e);
  }
}
// Per frame: follow the point the map is looking at and hand the card the tiles that came in, a few at a time.
function stepClipmap() {
  if (!clipmap) return;
  const at = ride ? camera.position : controls.target, away = Math.max(1, camera.position.distanceTo(at) - 150);
  // The finest texel the view can tell: a pixel's width where the camera is nearest the ground it looks at. From a tram
  // the photograph begins only past the drawn street, and lies nearly flat: a metre will do.
  clipmap.update(at.x, at.z, ride ? 1.5 : away * 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, renderer.domElement.height));
  // Where a frame is slow it is the city in it that costs, not the tiles: a few more in each, and fewer frames.
  if (clipmap.step(curtain.up ? 16 : drawnMs > 60 ? 8 : PER_FRAME)) {
    const gl = renderer.getContext();
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(clipmap.tex).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    renderer.state.unbindTexture();
    if (clipmap.ready.length) invalidate();
  }
  uniforms.uClipAt.value.forEach((v, i) => v.set(...clipmap.place(i)));
  const u = uniforms, now = performance.now(), whole = wholeCity({ from: u.uYearFrom.value, to: u.uYear.value, first: FROM_REST, last: config.yearMax,
    unknown: u.uShowUnknown.value, playing: playing || u.uLast.value.z > 0.5 }) || u.uTown.value.x > 0.5;   // the film's ground knows its years itself
  u.uClipLand.value = calm.matches ? +whole : fadeLand(u.uClipLand.value, whole, (now - clipAt) / 1000);
  clipAt = now;
  if (u.uClipLand.value !== +whole) invalidate();
  uniforms.uClipOn.value = clipWanted() && clipmap.stats.loaded > 0 ? 1 : 0;
}

// The fountains: a kerb around each basin, and its water up to it (the terrain's file has every water at least a metre down).
function rimPools(polys, m, geometryOf) {
  // Zrinjevac's have kerbs of their own in the real look (web/parks.js): theirs here are a mesh apart.
  const modelled = (x, z) => FOUNTAINS.some(f => Math.hypot(x - f.x, z - f.z) < 3), at = (x, z) => ground.surfaceAt(x, z, 1, uCutK.value);
  // So do the others of web/fountains.js; theirs lie as level with the paving as they do there.
  const whose = (x, z) => (modelled(x, z) ? 'parks' : plainOf(x, z) ? 'fountains' : 'all');
  for (const own of ['all', 'parks', 'fountains']) rimSome(poolKerbs(polys, m.levels, { ground: at, like: plainOf, skip: (x, z) => whose(x, z) !== own || Math.hypot(x - COLUMN.x, z - COLUMN.z) < COLUMN.r }), own, geometryOf);
}
const plainKerbs = {};      // hidden while web/parks.js and web/fountains.js draw theirs
function rimSome(rim, own, geometryOf) {
  if (!rim.pools) return;
  const water = waterLevels.geometry, at = water.attributes.position, level = water.attributes.aLevel;
  for (let k = 0; k < at.count; k++) level.array[k] = rim.raised.get(`${at.getX(k)},${at.getZ(k)}`) ?? level.array[k];
  level.needsUpdate = true;
  const kerbs = new THREE.Mesh(geometryOf(rim.xz, rim.idx, { aUp: rim.up, aLevel: rim.level }), terrainMaterial(KERB_VERT, 'uQuay', 1, false, THREE.DoubleSide, { KERB: 1 }));
  kerbs.name = 'kerbs';
  kerbs.geometry.boundingBox = water.boundingBox;
  kerbs.geometry.boundingSphere = water.boundingSphere;
  waterLevels.add(kerbs);   // drawn, and hidden in the pick pass, with their water
  plainKerbs[own] = kerbs;
}
async function loadTerrain(base) {
  performance.mark('terrain-start');
  if (!TERRAIN) return;
  terrainState = 'loading';
  // a download that stalls (no answer, or no chunk of it, for FETCH_TIMEOUT_MS) is stopped, and the caller then loads
  // the flat land; a slow one that keeps arriving goes on
  const own = (await streetsIn)?.ground, from = own ? `${STREETS}${own}` : `${DATA}${TERRAIN.file}`;   // the ground through every house's own foot (pipeline/s22_ground.py)
  const file = withTimeout((signal, alive) => fetchGz(from, 2, signal, alive), FETCH_TIMEOUT_MS,
    TERRAIN.file);
  const [buf, waterBuf] = await Promise.all([file, base]);
  if (!config.opening) askAttrs().catch(() => {});   // the line is free; the attributes' own step waits for the answer, and tells of a failure
  // a worker that errs, refuses the file or hangs (WORKER_TIMEOUT_MS) rejects: the caller then loads the flat land
  const m = await askWorker(new Worker(new URL('terrain-worker.js', import.meta.url), { type: 'module' }), { terrain: buf, water: waterBuf.slice(0),
    chunkCells: Math.round(TERRAIN.chunk / TERRAIN.cell), fadeM: FADE_M }, [buf]);
  await groundReady;
  const g = m.grid, RMAX = reliefMax;
  uniforms.uTerrain.value.dispose();
  uniforms.uTerrain.value = dataTexture(m.tex, g.nx, g.nz, THREE.RGFormat, THREE.FloatType);
  const fade = dataTexture(m.fade, g.nx, g.nz, THREE.RedFormat, THREE.UnsignedByteType);
  fade.magFilter = fade.minFilter = THREE.LinearFilter;
  uniforms.uFade.value.dispose();
  uniforms.uFade.value = fade;
  uniforms.uGridO.value.set(g.x0, g.z0);
  uniforms.uGridN.value.set(g.nx, g.nz);
  uniforms.uCell.value = g.cell;
  // What the shadow walk reads: one height a node, blended by the sampler itself.
  const hills = dataTexture(m.hills, g.nx, g.nz, THREE.RedFormat, THREE.HalfFloatType);
  hills.magFilter = hills.minFilter = THREE.LinearFilter;
  uniforms.uHgt.value?.dispose();
  uniforms.uHgt.value = hills;
  uniforms.uHgtN.value.set(g.nx, g.nz);
  uniforms.uHgtO.value.set(g.x0 - g.cell / 2, g.z0 - g.cell / 2);
  uniforms.uHgtCell.value = g.cell;
  uniforms.uHgtOn.value = QUERY.get('shadows') === '0' ? 0 : 1;
  ground = makeGround({ ...g, tex: m.tex });   // the CPU reads the texture's own data: one copy of the grid
  const ground0 = terrainMaterial(GROUND_VERT, 'uLand', 0, false), ground1 = terrainMaterial(GROUND_VERT, 'uLand', 0, true);
  const add = (mesh, draw, pick, order) => {
    mesh.userData = { ...mesh.userData, draw, pick };
    mesh.renderOrder = order;   // after the buildings, so early depth rejects the ground they cover
    mesh.layers.set(1);         // #23: the pick pass renders layer 1 only (tiles and terrain)
    mesh.layers.enable(HOUSE_LAYER);
    terrainGroup.add(mesh);
    terrainMeshes.push(mesh);
  };
  // The chunks: one shared vertex grid (decimetres from a chunk's corner), two index lists each, a box for culling
  // (the most relief the viewer offers over the chunk's highest node; 30 m under sea level for the walls' feet).
  const pos = new THREE.BufferAttribute(m.verts, 3);
  const span = Math.round(TERRAIN.chunk / g.cell);
  const nearCells = fineOf(span), twist = (o, k) => Math.abs(m.tex[2 * k + o] - m.tex[2 * k + 2 + o] - m.tex[2 * (k + g.nx) + o] + m.tex[2 * (k + g.nx) + 2 + o]) / 4;
  let finePos = null;
  // The chunk as it is drawn close by (web/terrain.js fineIndices), made when the eye first comes that near.
  nearGround = c => {
    const at = (i, j) => (c.j0 + j) * g.nx + c.i0 + i, idx = fineIndices(c.lod0, span, (i, j) => { const k = at(i, j); return Math.max(twist(0, k), twist(0, k) + twist(1, k)); });
    if (!idx) return null;
    finePos ??= new THREE.BufferAttribute(chunkVertices(g, span, nearCells), 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', finePos);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  };
  for (const c of m.chunks) {
    const box = new THREE.Box3(new THREE.Vector3(0, -300, 0),
      new THREE.Vector3(c.cells[0] * g.cell * 10, Math.max(0, c.hMax) * RMAX * 10 + 10, c.cells[1] * g.cell * 10));
    const geos = [c.lod0, c.lod1].map(idx => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', pos);
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.boundingBox = box;
      geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      return geo;
    });
    const mesh = new THREE.Mesh(geos[0], ground0);
    mesh.scale.setScalar(0.1);
    mesh.position.set(g.x0 + c.i0 * g.cell, 0, g.z0 + c.j0 * g.cell);
    const half = span * g.cell / 2;
    mesh.userData = { geos, chunk: c, lod: 0, centre: new THREE.Vector3(mesh.position.x + half, 0, mesh.position.z + half),
      radius: Math.SQRT2 * half };
    add(mesh, ground0, ground1, 1);
    chunkMeshes.push(mesh);
  }
  // Edge cells and walls: positions in metres, one buffer each, a mesh per group (its own index range and box) sharing
  // it; the leveled water is one mesh (it is hidden in the pick pass anyway).
  const geometryOf = (xz, idx, attrs) => {
    const p = new Float32Array(xz.length / 2 * 3);
    for (let k = 0; k < xz.length / 2; k++) { p[3 * k] = xz[2 * k]; p[3 * k + 2] = xz[2 * k + 1]; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    for (const [name, a] of Object.entries(attrs)) geo.setAttribute(name, new THREE.BufferAttribute(a, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  };
  const grouped = (geo, groups, draw, pick) => {
    for (const grp of groups) {
      const part = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) part.setAttribute(name, a);
      part.setIndex(geo.index);
      part.setDrawRange(grp.start, grp.count);
      const [x0, z0, x1, z1] = grp.box;
      part.boundingBox = new THREE.Box3(new THREE.Vector3(x0, -30, z0), new THREE.Vector3(x1, Math.max(0, grp.hMax) * RMAX + 1, z1));
      part.boundingSphere = part.boundingBox.getBoundingSphere(new THREE.Sphere());
      add(new THREE.Mesh(part, draw), draw, pick, 1);
    }
  };
  grouped(geometryOf(m.edge.xz, m.edge.idx, {}), m.edge.groups, ground0, ground1);
  const wallDraw = terrainMaterial(WALL_VERT, 'uQuay', 1, false, THREE.DoubleSide);
  grouped(geometryOf(m.walls.xz, m.walls.idx, { aTop: m.walls.top, aLevel: m.walls.level }), m.walls.groups, wallDraw,
    terrainMaterial(WALL_VERT, 'uQuay', 1, true, THREE.DoubleSide));
  waterLevels = new THREE.Mesh(geometryOf(m.water.xz, m.water.idx, { aLevel: m.water.level }),
    terrainMaterial(WATER_VERT, 'uWater', 2, false));
  waterLevels.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(g.x0, -1, g.z0),
    new THREE.Vector3(g.x0 + (g.nx - 1) * g.cell, Math.max(0, ...m.levels) * RMAX + 1, g.z0 + (g.nz - 1) * g.cell));
  waterLevels.geometry.boundingSphere = waterLevels.geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  waterLevels.renderOrder = 2;
  flat.add(waterLevels);            // hidden in the pick pass, as the flat water is
  land.visible = water.visible = sheet.visible = false;
  const waterPolys = parsePolygons(waterBuf);
  waterAt = (x, z) => levelAt(waterPolys, m.levels, x, z);
  for (const l of labels) if (l.mesh && l.L.water) l.mesh.material.userData.level.value = waterAt(l.x, l.z);
  isWet = wetOf(waterPolys);
  rimPools(waterPolys, m, geometryOf);
  terrainState = 'ready';
  performance.measure('terrain', 'terrain-start');
  setRelief(relief, true);          // the city rises (at once for a visitor who asked for less motion)
  terrainRoadGrid = { tex: m.tex, x0: g.x0, z0: g.z0, cell: g.cell, nx: g.nx, nz: g.nz };
  openGround();
}

// The relief: uRelief eases to the slider's value, 1.2 s when the terrain first rises, 0.6 s on a move (from where it
// is, so a drag or a run of key presses follows smoothly), at once for reduced motion; uCutK follows (web/terrain.js
// cutFactor), and so does the camera (followGround). Flat until the terrain is ready.
let reliefTween = null, reliefRisen = false;
function applyRelief(R) {
  uRelief.value = R;
  uCutK.value = cutFactor(TERRACE, R);
}
function setRelief(value, animate = true) {
  relief = Math.min(reliefMax, Math.max(0, Number(value) || 0));
  const to = terrainState === 'ready' ? relief : 0, from = uRelief.value;
  // The ground rises once, at the start; a device that needs a fifth of a second for a frame would show four of them.
  const dur = reliefRisen ? 600 : 1200, slow = !reliefRisen && drawnMs > 200;
  if (terrainState === 'ready') reliefRisen = true;
  reliefTween = animate && !slow && !calm.matches && from !== to ? { from, to, t0: performance.now(), dur } : null;
  if (reliefTween) invalidate(dur + 200); else arrive(150);   // (#23)
  if (!reliefTween) { applyRelief(to); roads?.relift?.(); veg?.replant(); }   // the streets ride uRelief; the lamps re-seat themselves
  switcher.markRelief();
}
function stepRelief(now) {
  if (!reliefTween) return;
  const k = (now - reliefTween.t0) / reliefTween.dur;
  applyRelief(ease(reliefTween.from, reliefTween.to, k));
  if (k >= 1) { reliefTween = null; roads?.relift?.(); veg?.replant(); }     // what was planted before the hills rose stands under them
}
// A move of the slider is the visitor's choice: remembered (the number), and ?relief= leaves the address (as look.js
// keeps ?theme= current), so a reload keeps the move instead of the link it was made on.
function chooseRelief(value) {
  setRelief(value);
  try { localStorage.setItem(RELIEF_KEY, String(relief)); } catch {}
  const u = new URL(location.href);
  if (u.searchParams.has('relief')) {
    u.searchParams.delete('relief');
    history.replaceState(null, '', u);
  }
}
// A chunk further than LOD_FAR (10% either way, so it does not flicker at the line) draws its 40 m level.
// Within LOD_NEAR of the eye it is cut finer where it bends, so that what stands on it neither sinks nor floats.
let nearGround = null;
function lodNear(u, { boundingBox, boundingSphere }) {
  const half = u.radius / Math.SQRT2, dx = Math.max(0, Math.abs(camera.position.x - u.centre.x) - half), dz = Math.max(0, Math.abs(camera.position.z - u.centre.z) - half);
  if (Math.hypot(dx, dz, Math.max(0, camera.position.y - 0.1 * boundingBox.max.y)) > LOD_NEAR * (u.lod === 2 ? 1.1 : 0.9)) return false;
  if (u.geos[2] === undefined) { u.geos[2] = nearGround?.(u.chunk) ?? null; if (u.geos[2]) Object.assign(u.geos[2], { boundingBox, boundingSphere }); }
  return !!u.geos[2];
}
// From a cabin over the hills the whole city lies in the window. What is a pixel high there is on the photograph of the
// ground already: a ride draws the houses and the roads only this far, in metres.
const SIGHT = { houses: 9000, roads: 4200 };
const sightEnd = m => (ride && uniforms.uReal.value > 0.5 && uniforms.uFotoGround.value > 0.5 ? m : Infinity);
function updateLods() {
  for (const mesh of chunkMeshes) {
    const u = mesh.userData;
    const d = Math.max(0, camera.position.distanceTo(u.centre) - u.radius);
    const lod = d > LOD_FAR * (u.lod === 1 ? 0.9 : 1.1) ? 1 : lodNear(u, mesh.geometry) ? 2 : 0;
    if (lod !== u.lod) { u.lod = lod; mesh.geometry = u.geos[lod]; }
  }
  // Issue #32: past 3 km a pitched roof is below a pixel; the flat v1 roof is the cheaper index list. Where the processor
  // draws, it is taken from 1.1 km on.
  const pitched = quality.bare ? 1100 : 3000, end = sightEnd(SIGHT.houses);
  for (const mesh of meshes) {
    const flat = mesh.userData.flat, d = camera.position.distanceTo(mesh.userData.centre), out = d > end;
    if (!flat) { mesh.visible = !out; continue; }
    const far = d > pitched;
    if (mesh.visible === far) houseMoved(mesh.position);
    mesh.visible = !far;
    flat.visible = far && !out;
  }
  roads?.update(camera, sightEnd(SIGHT.roads));        // far tiles keep only their tertiary-and-up range
}
// After the controls each frame. A hand that moves the map moves it level: the camera does not climb and fall with every
// rise under the finger, which shook the whole picture. Only the target looks for the ground, along the line of sight, so
// nothing on the screen moves by it; a zoom and a turn then have the ground in the middle of the screen as their centre.
// The camera itself rises only where the ground comes near it (a ring of max(30 m, 5% of the distance) round it: beside a
// cliff at 2.5x the ground rises within metres, and the ground's back faces are not drawn), softly, and at once where it
// would touch. When the Hills slider lifts the land, target and camera ride up together.
// The near and far planes follow the distance, which keeps depth precise enough for wall bottoms, quays and water from
// 60 m to 30 km (a fixed near of 5 m flickered at 20 km). On hills the floor may lift the camera, but a press of the north
// button lands exactly north (faceNorth ends the ride first). dt: seconds since the last frame, so that the pace is the
// same at any frame rate; a viewer who asks for less motion gets all of it at once. The far plane stays at 60 km until the
// terrain is in: the flat land and water have no fog, so a nearer far plane would cut them off in plain view.
const RIDE_S = 0.1, SIGHT_S = 0.25;
let landWas = NaN;                                               // how high the hills were drawn a frame ago
function followGround(dist, dt) {
  const t = controls.target, eased = s => (calm.matches ? 1 : 1 - Math.exp(-dt / s));
  // A ride (stepRide, below) sets the target and the camera itself, in a seat of the tram: the target's gap and the
  // floor would move both. Its near plane is a hand's breadth from the eye, for the rail and the pane beside it.
  if (!flight && !ride && !guide?.leads) {
    const gap = surfaceAt(t.x, t.z) - t.y, lifted = uniforms.uRelief.value !== landWas;
    if (lifted && Math.abs(gap) > 1e-3) {
      const dy = gap * eased(RIDE_S);
      t.y += dy; camera.position.y += dy;
    } else if (Math.abs(gap) > 0.01) {
      const to = sightToGround({ gap, rise: (camera.position.y - t.y) / dist, dist, share: eased(SIGHT_S) }) / dist;
      t.set(t.x + (camera.position.x - t.x) * to, t.y + (camera.position.y - t.y) * to, t.z + (camera.position.z - t.z) * to);
    }
  }
  if (Math.abs(surfaceAt(t.x, t.z) - t.y) < 0.02) landWas = uniforms.uRelief.value;
  const { x, z } = camera.position, r = Math.max(30, 0.05 * dist);
  let under = surfaceAt(x, z);
  for (let k = 0; k < 8; k++) under = Math.max(under, surfaceAt(x + r * Math.cos(k * Math.PI / 4), z + r * Math.sin(k * Math.PI / 4)));
  // A ride has no floor but the tram's: it sits under the one a map view keeps off the ground.
  const clear = Math.max(Math.min(20, dist / 3), 0.05 * dist), floor = ride ? -Infinity : under + clear;
  if (camera.position.y < floor) {
    camera.position.y = Math.max(under + clear * 0.6, camera.position.y + (floor - camera.position.y) * eased(RIDE_S * 2));
    camera.lookAt(t);
  }
  const near = ride ? (ride.inside && !placeIn(ride.place)?.out ? (ride.lift ? 0.24 : 0.09) : 0.6) : THREE.MathUtils.clamp(dist * 0.02, Math.min(2, dist / 30), 400);
  // As far as the clear day's haze (web/weather.js) reaches: what the plane cuts has paled before.
  const far = ride && !ride.lift ? 20000 : country?.mesh.visible ? 62000 : terrainState === 'ready' ? THREE.MathUtils.clamp(dist * WEATHER.none.fog[1], 26000, 60000) : 60000;
  if (Math.abs(near - camera.near) > 0.1 * camera.near || Math.abs(far - camera.far) > 0.1 * camera.far) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

// ---------- Picking ----------
const pickTarget = new THREE.WebGLRenderTarget(1, 1);
// A story's own shapes (route, lost buildings) in their own group, left out of the pick pass.
const storyGroup = new THREE.Group();
scene.add(storyGroup);
const pickPixel = new Uint8Array(4);
// Issue #23: the pass renders only layer 1 (tile meshes and terrain pieces): a camera layer mask replaces the old
// twelve-group hide-and-restore dance. The trees (web/veg.js) are drawn with their own colours, so the pick would
// read a tree as a building; falling snow or rain would cover the building under the pointer; none of them is on
// layer 1, so they simply do not exist here (only what survived the pick's own masks ever moved to the mask list:
// veg, labels, monuments, stories, faints, plaques, the metro, the weather, boats, trams and the highlight).
let pickMask = -1;
// A tile's far twin (flat roofs) wears the pick's paint too: left in its own, its colour would be read as a building.
function pickDress(as) {
  for (const m of meshes) { m.material = m.userData[as]; if (m.userData.flat) m.userData.flat.material = m.userData.flat.userData[as]; }
  for (const m of terrainMeshes) m.material = m.userData[as];
}
function pickSetup(x, y) {
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  camera.setViewOffset(w, h, x, y, 1, 1);
  pickDress('pick');
  pickMask = camera.layers.mask;
  camera.layers.set(1);
  renderer.setRenderTarget(pickTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
}
function pickRestore() {
  renderer.setRenderTarget(null);
  renderer.setClearColor(skyNow(), 1);
  pickDress('draw');
  camera.layers.mask = pickMask;
  camera.clearViewOffset();
}
function pick(x, y) {
  if (x === undefined) return -1;
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  if (x < 0 || y < 0 || x >= w || y >= h) return -1;
  pickSetup(x, y);
  renderer.readRenderTargetPixels(pickTarget, 0, 0, 1, 1, pickPixel);
  pickRestore();
  return pickPixel[0] + pickPixel[1] * 256 + pickPixel[2] * 65536 - 1;
}
// The hover's pick: same one-pixel pass, and the read carries three's fence — the CPU schedules the frame and asks
// for its pixel when the GPU says it is drawn, instead of parking every other frame on a full pipeline flush.
async function pickAsync(x, y) {
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  if (x < 0 || y < 0 || x >= w || y >= h) return -1;
  pickSetup(x, y);
  // The read is on its way when the call returns; the map's own target, camera and materials go back at once, or a
  // frame drawn before the answer would land in the one-pixel target and be lost.
  const read = renderer.readRenderTargetPixelsAsync(pickTarget, 0, 0, 1, 1, pickPixel);
  pickRestore();
  await read;
  return pickPixel[0] + pickPixel[1] * 256 + pickPixel[2] * 65536 - 1;
}

// ---------- Building lookup ----------
const residentsLayer = layers.find(L => L.id === 'residents');
const contextLayers = layers;
// The card shows residents in their own section, so they are left out of its list of layers.
const groupsByBit = layers.filter(L => L !== residentsLayer).flatMap(L => L.groups.map(g => ({ ...g, layer: L })));

// The hot attributes: one fixed record per gid (decoded by tile.js).
const building = gid => ({ ...readAttrs(attrs ?? known, gid, config.attrStride), groups: [] });

// ---------- Building card ----------
// Hover shows a light card that follows the pointer: the band with the year and how it is known. A click pins it, and
// the pinned card adds the photo, the facts, the excerpt and the links (text first, so it looks finished
// without a photo). Names, architects, links and photo credits come from 64 lazy shards, cards/NN.json with
// NN = gid % 64; Wikipedia excerpts from wiki/NN.json (CC BY-SA 4.0, their own files), fetched only for a pinned card;
// photos from data/photos/<key> (s06_wiki), loaded only when a card that has one is pinned.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The pinned card's pin at the end of its place line: Google Maps at the building's position (web/geo.js). Never on a
// private house: the map shows where it stands, but does not hand out a street-level view of someone's home.
const mapsPin = b => `<a class="gmaps" href="${esc(googleMapsUrl(b.x, b.z, config.origin))}" target="_blank" rel="noopener" title="${esc(T('card.gmaps'))}" aria-label="${esc(T('card.gmaps'))}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 15s5-4.6 5-8.6A5 5 0 0 0 3 6.4C3 10.4 8 15 8 15z"/><circle cx="8" cy="6.4" r="1.8"/></svg></a>`;
const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
// The self-hosted latin font subsets lack "≈" (U+2248); the span gives it the system font on purpose (W7). The card
// and the legend's note use it.
const approx = s => esc(s).replace(/≈/g, '<span class="approx">≈</span>');
// One lazy family of shards (cards/ or wiki/): a shard that fails is forgotten, so the next card asks again, and the
// card shows what it has meanwhile (optional fetches fail soft). `failed(gid)`: its shard's last fetch
// failed, so the card says so instead of reading as a building with no details (the audit's finding 6).
function shardCache(dir, pick) {
  const cache = {}, failedAt = new Set();
  const of = gid => {
    const n = String(gid % 64).padStart(2, '0');
    // a failed shard is asked again only when a card is opened anew (of.retry), never by the redraw its failure asks for
    if (cache[n] === undefined && !failedAt.has(n)) {
      cache[n] = null;
      // Somebody is looking at the card: once more at once, and then it says that it could not (web/net.js would try on for 15 s).
      getJson(`${DATA}${dir}/${n}.json`, undefined, { tries: 2 }).then(d => { cache[n] = d; failedAt.delete(n); refreshCard(); })
        .catch(() => { delete cache[n]; failedAt.add(n); refreshCard(); });
    }
    return pick(cache[n], gid) || {};
  };
  of.retry = () => failedAt.clear();
  of.failed = gid => failedAt.has(String(gid % 64).padStart(2, '0')) && !cache[String(gid % 64).padStart(2, '0')];
  return of;
}
const cardOf = shardCache('cards', (d, gid) => d?.[gid]);
// Each building's stadsdel: districts.bin.gz, one byte per gid naming config.districts (0: none), fetched
// once the map stands (half a kilobyte), or with a card or a poster before that, and kept. A failed fetch is asked again by the next card or poster frame
// once DISTRICT_RETRY_MS have passed: the Poster's preview asks on every frame, so without the wait a file the server
// fails would be fetched again once a frame for as long as the preview shows.
const DISTRICT_RETRY_MS = 15_000;
let districtBytes = null, districtAsked = false, districtRetryAt = 0;
function districtOf(gid) {
  if (!districtAsked && config.districts && performance.now() >= districtRetryAt) {
    districtAsked = true;
    fetchGz(`${DATA}districts.bin.gz`).then(b => { districtBytes = new Uint8Array(b); refreshCard(); })
      .catch(() => { districtAsked = false; districtRetryAt = performance.now() + DISTRICT_RETRY_MS; });
  }
  const c = districtBytes?.[gid];
  return c ? config.districts[c - 1] : '';
}
const wikiOf = shardCache('wiki', (d, gid) => d?.items?.[gid]);
// A shard that arrives after the card is drawn redraws it.
function refreshCard() {
  if (card.hidden || !attrs) return;
  if (pinnedGid >= 0) pinCard(pinnedGid, ...lastPin);
  else if (hoverGid >= 0) { const g = hoverGid; hoverGid = -1; showCard(g, ...(pointer || lastPin)); }
}

function cardHtml(gid, pinned) {
  const b = building(gid), more = cardOf(gid), p = periods[b.period] || periods[0];
  const unknown = b.yflag === YFLAG.UNKNOWN;
  // A period-only building's big line is its period's name (web/card.js yearLine), never empty: an empty one would
  // read "Year unknown" (every period city.py ships has both labels, web/test/card.test.mjs; the years are a guard).
  const label = tr(p, 'label') || `${p.from}–${p.to}`;
  // The band is drawn as the map draws the building: its period colour, the estimate tone for an area, estimated or
  // period-only year, and "Year unknown" like the legend chip.
  const band = unknown ? THEME.unknown : isEstimate(b) ? estColors[b.period] : p.color;
  const place = placeLine({ ...more, dist: districtOf(gid) }, T);   // the first address and the stadsdel
  const head = `
    <div class="card-head" style="--band:${unknown ? unknownFill(THEME) : band};--band-ink:${inkOn(band)}">
      <p class="lab-kicker" aria-hidden="true">${esc(T('ui.lab.record'))}</p>
      ${place || (pinned && !b.private) ? `<p class="place" id="card-place">${place ? `<span>${esc(place)}</span>` : ''}${pinned && !b.private ? mapsPin(b) : ''}</p>` : ''}
      ${more.name ? `<h3 id="card-title">${esc(more.name)}</h3>` : ''}
      ${more.en && LANG === 'en' ? `<p class="en">${esc(more.en)}</p>` : ''}
      <div class="when"><span class="y" ${more.name ? '' : 'id="card-title"'}>${approx(yearLine(b, label, T))}</span>
        ${unknown || b.yflag === YFLAG.PERIOD ? '' : `<span class="period">${esc(label)}</span>`}</div>
    </div>`;
  const why = pinned && whyAnchor(b);   // the pinned card links About's explanation of its year
  // A shard that failed: say so, in place of "No open record dates this building yet", which it cannot tell
  const failed = pinned && cardOf.failed(gid);
  const dating = failed && unknown ? `<p class="dating card-failed">${esc(T('card.failed'))}</p>`
    : `<p class="dating">${more?.yrd?.url && b.ysrc === YSRC.READER ? link(more.yrd.url, sourceLine(b, T, more)) : approx(sourceLine(b, T, more))}${why ? ` <a class="why" href="#about/${why}">${esc(T('card.why'))}</a>` : ''}</p>${
      failed ? `<p class="dating card-failed">${esc(T('card.failed'))}</p>` : ''}`;
  if (!pinned) return `${head}${dating}<p class="hint">${esc(T('card.hint'))}</p>`;
  // A curated building's rebuilds, raised storeys and extensions, on a second line under the dating line;
  // never on the hover card. Its class is its own (an e2e's `.dating` stays one line); its rules are the dating
  // line's, inline, with no top padding so it reads as that line's second (its rules are inline too).
  const rebuilt = rebuildLine(more, T);
  const rebuiltStyle = 'margin:0;padding:0 16px 8px;color:var(--muted);font-size:12px;line-height:1.45';
  const rebuiltHtml = rebuilt ? `<p class="rebuilt" style="${rebuiltStyle}">${esc(rebuilt)}</p>` : '';
  const architects = more.architects || [];
  const floors = floorsLine(b, T, more);
  const facts = [
    [`<span title="${esc(T('card.height.note'))}">${esc(T('card.height'))}</span>`, esc(heightLine(b, T))],
    more.tower && [`<span title="${esc(T('card.tower.note'))}">${esc(T('card.tower'))}</span>`, esc(towerLine(more, T))],
    floors && [esc(T('card.floors')), approx(floors)],
    architects.length && [esc(T(architects.length > 1 ? 'card.architects' : 'card.architect')), architects.map(esc).join(', ')],
    b.rating && [esc(T('card.rating')), `<i class="rating r${b.rating}"></i>${esc(ratingLine(b.rating, T))}`],
    more.prot && [esc(T('card.prot')), esc(protLine(more, T))],
  ].filter(Boolean);
  // Photos through the years (web/photos.js): today's, then the archive's, oldest first; a photo that failed to load
  // stays off this card's redraws; its width and height (when known) keep its room.
  // The photo's alt names the building as the card's title does: its name, else its address; an archive photo its title.
  const what = more.name || placeLine(more, T);
  const alt = s => (!s.today && s.t) || (what ? T('card.photo.alt', { name: what }) : T('card.photo.alt.none'));
  const photo = photoFigure(photoSlides(more, failedPhotos), slideAt, T, esc, link, alt);
  const ex = more.wp ? extractFor(wikiOf(gid), LANG) : null;
  const excerpt = ex && `
    <section class="extract" lang="${ex.lang}"><p>${esc(ex.text)}</p>
      <p class="credit">${T('card.extract.credit', {
        wikipedia: link(fillUrl(config.links.wikipedia_rev, { lang: ex.lang, rev: ex.rev }), 'Wikipedia'),
        licence: link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0') })}</p></section>`;
  // The RAÄ record, a Wikidata item or an article would give a private house's exact years, so its card links none
  //. s03 already leaves them out of the card of every non-curated building in PRIVATE_HOUSE_KATEGORI;
  // cardLinks is a second guard for the RAÄ link.
  const links = cardLinks(more, b, T, config.links);
  // Undated includes a one-sided cadastre bound: it names a latest year, not a construction year, so a reader can
  // still supply evidence.
  const yearCta = (unknown || boundClass(b)) && pinned ? `<section class="year-cta"><h2>${esc(T('card.year.cta'))}</h2><p>${yearIssueUrl(gid, more.addr || '')
    ? `<a href="${esc(yearIssueUrl(gid, more.addr || ''))}" target="_blank" rel="noopener">${esc(T('card.year.link'))}</a>` : ''}</p></section>` : '';
  const picked = gid === forcedGid && hiddenByMap(b) ? `<p class="picked">${esc(T('card.picked'))}</p>` : '';
  return `
    <button class="card-close" aria-label="${esc(T('card.close'))}">×</button>
    ${photo || ''}${head}${dating}${yearCta}${rebuiltHtml}${picked}
    <section><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      ${b.rating ? `<p class="why">${esc(T('card.rating.why'))}</p>` : ''}</section>
    ${plaquesOn ? plaqueSection(plaquesOf.get(gid), T, esc) : ''}
    ${archaeologySection(more.br, T, esc, b.private)}
    ${excerpt || ''}
    ${links.length ? `<section class="sources"><h4>${esc(T('card.readmore'))}</h4><p>${links.map(l => link(l.href, l.text)).join(' · ')}</p></section>` : ''}
    <p class="share"><button class="card-share">${esc(T('card.share'))}</button></p>
    <p class="wrong"><button type="button" class="card-wrong">${esc(T('card.wrong'))}</button></p>`;
}

const card = document.getElementById('card');
card.setAttribute('aria-label', T('card.label'));
// A boat's tooltip (web/boat-tip.js; when it shows: Boat tooltips, below). Mounted here, as a card pinned any way
// (a click, search, a walk's stop, a landmark) hides it: on a phone both are sheets, and the card's would lie under it.
const boatTip = mountBoatTip(document.getElementById('boat-tip'),
  { html: b => boatHtml(boatInfo(b.route, b.toward, T), esc) });
// A tram's tooltip, the boat's mounted a second time: which line, where it is headed, its next stop, and whether the
// place is ZET's live feed or the timetable (web/trams.js tramInfo). app.js's loop finds the tram (trams-layer.js
// hitAt) and calls hover and hide; a tap on a phone opens the same sheet. The sheet's Vozim se rides the tram it was
// drawn for, so the tram it last drew is kept (tipTram, Riding a tram, below).
const tramTipEl = document.getElementById('tram-tip');
let tipTram = null;
const tramTip = mountBoatTip(tramTipEl,
  { html: h => { tipTram = h; return trams ? trams.html(h, T, esc) : ''; } });
tramTipEl.addEventListener('click', e => {
  if (e.target.closest('.tram-ride-btn') && tipTram) startRide(tipTram);
});
// A statue's hover tip (monTipShow below): its photo, name and year under the pointer, no click needed. Mouse only;
// on a touch screen the click card is the way in. Pointer events never reach it (pointer-events: none in styles.css).
const monTip = document.createElement('div');
monTip.className = 'card mon-tip';
monTip.hidden = true;
document.body.appendChild(monTip);
let monTipId = '', monTipAt = 0;
let pinnedGid = -1;
let lastPin = [0, 0];
let focusBack = null;     // where the keyboard focus goes when a pinned card closes
let pinnedStation = null; // a metro station's card is pinned (pinStation)
const failedPhotos = new Set();   // photo keys that failed to load: not asked for again on a redraw
let slideAt = 0;                  // the pinned card's photo in the year strip (web/photos.js); a new pin starts at 0
// A pinned card on a wide screen stays between the corner (the title, the count and its buttons) and the timeline, so
// a tall card (a photo and an excerpt) never covers them or a timeline handle; it scrolls inside when it is taller
// than that room. The hover card follows the pointer anywhere; on a phone the card is a sheet (styles.css).
function placeCard(x, y) {
  // As it is has no timeline; the two things to do there take its place.
  const foot = [hist, document.querySelector('.home-acts')].map(e => e.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.top);
  const room = card.classList.contains('pinned') && !phone.matches
    ? [document.querySelector('.corner').getBoundingClientRect().bottom + 8, Math.min(innerHeight, ...foot) - 8]
    : [12, innerHeight - 12];
  card.style.maxHeight = card.classList.contains('pinned') && !phone.matches ? `${Math.max(160, room[1] - room[0])}px` : '';
  const r = card.getBoundingClientRect();
  card.style.left = Math.max(12, Math.min(x + 18, innerWidth - r.width - 12)) + 'px';
  card.style.top = Math.max(room[0], Math.min(y + 18, room[1] - r.height)) + 'px';
}
let hoverGid = -1;
function showCard(gid, x, y) {
  invalidate();   // a hover tint (or its absence) is a drawn change (#23)
  if (pinnedGid >= 0 || pinnedStation || phone.matches) return;
  if (cardsLocked()) { card.hidden = true; return; }
  if (gid < 0) { card.hidden = true; hoverGid = -1; return; }
  if (!attrs) return;   // the attributes (loadAttrs) are what a card is made of
  if (gid !== hoverGid || card.hidden) {
    // Re-render only when the building changes.
    hoverGid = gid;
    card.innerHTML = cardHtml(gid, false);
    card.classList.remove('pinned');
    card.removeAttribute('role');
    card.hidden = false;
  }
  placeCard(x, y);
}
// A pinned card is a non-modal dialog: it takes the keyboard focus (its close button) when it opens, and gives it
// back when it closes, by its button or Escape.
let pinSoon = null;      // a building picked before the attributes are in: its card opens when they are (loadAttrs)
function pinCard(gid, x, y) {
  invalidate();
  pinSoon = gid >= 0 && !attrs ? [gid, x, y] : null;
  if (pinSoon) { uniforms.uSelected.value = gid; return; }
  if (gid >= 0) boatTip.hide();
  if (gid >= 0 && gid !== pinnedGid) { pickSeq++; slideAt = 0; }   // a new pin (not a redraw): a street's numbers
                                                         // still coming no longer move the camera; today's photo first
  if (gid !== forcedGid && forcedGid >= 0) force(-1);   // another building or none: the search pick is let go
  const was = pinnedGid;
  pinnedGid = gid;
  hoverGid = -1;
  uniforms.uSelected.value = gid;
  document.getElementById('walk')?.classList.toggle('under-card', phone.matches && gid >= 0);   // the card's sheet over the walk's bar
  const wasStation = !!pinnedStation;
  pinnedStation = null;
  card.classList.remove('station', 'monument');
  if (gid < 0) {
    const hadFocus = (was >= 0 || wasStation) && card.contains(document.activeElement);     // read before the card hides
    card.hidden = true;
    card.classList.remove('pinned');
    card.removeAttribute('role');
    if (hadFocus) (focusBack?.isConnected ? focusBack : canvas).focus?.({ preventScroll: true });
    return;
  }
  if (was < 0) focusBack = document.activeElement;
  if (gid !== was) { cardOf.retry(); wikiOf.retry(); }    // a card opened anew asks a failed shard again
  // The same card drawn again (a shard arrived): keep where the reader was, its scroll and the link or button that
  // had the keyboard, instead of sending the focus back to the close button.
  const redraw = was === gid, scroll = card.scrollTop;
  // The focused link is found again by what it is (an excerpt arriving puts links before it), else by its place.
  const focusable = () => [...card.querySelectorAll('a[href], button')];
  const focusKey = el => `${el.tagName} ${el.getAttribute('href') || el.className} ${el.textContent}`;
  const focusAt = redraw ? focusable().indexOf(document.activeElement) : -1;
  const focusWas = focusAt >= 0 ? focusKey(document.activeElement) : '';
  card.innerHTML = cardHtml(gid, true);
  card.classList.add('pinned');
  card.setAttribute('role', 'dialog');
  // A building without a name is announced by its address and its year, not by the year alone.
  card.setAttribute('aria-labelledby', card.querySelector('h3#card-title') ? 'card-title'
    : ['card-place', 'card-title'].filter(id => card.querySelector(`#${id}`)).join(' '));
  lastPin = [x, y];
  collapsePanelOnPhone();
  card.hidden = false;
  const close = card.querySelector('.card-close');
  close.onclick = () => pinCard(-1);
  card.querySelector('.card-share').onclick = e => shareCard(gid, e.currentTarget);
  card.querySelector('.card-wrong').onclick = () => openReport(reportRefOf(gid));
  card.querySelector('.photo img')?.addEventListener('error', e => {
    failedPhotos.add(e.target.dataset.key);
    if (!e.target.isConnected || pinnedGid !== gid) return;    // a late error from a card drawn over since
    pinCard(gid, ...lastPin);                                  // drawn again without it (the next photo, or none)
  });
  // The year strip: a tab shows its photo, the card drawn again on the same building
  card.querySelectorAll('.photo .years button').forEach(btn => btn.onclick = () => {
    slideAt = +btn.dataset.slide;
    pinCard(gid, ...lastPin);
  });
  placeCard(x, y);
  if (!redraw) close.focus({ preventScroll: true });
  else {
    card.scrollTop = scroll;
    if (focusAt >= 0) {
      const now = focusable();
      (now.find(el => focusKey(el) === focusWas) || now[focusAt] || close).focus({ preventScroll: true });
    }
  }
}
// A station's small card (web/metro.js stationCard), pinned like a building's: its close button or Escape closes it.
function pinStation(s, x, y) {
  pinCard(-1);
  boatTip.hide();
  document.getElementById('walk')?.classList.toggle('under-card', phone.matches);
  focusBack = document.activeElement;
  card.innerHTML = stationCard(s, T, esc);
  card.classList.add('pinned', 'station');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'card-title');
  pinnedStation = s;
  collapsePanelOnPhone();
  card.hidden = false;
  const close = card.querySelector('.card-close');
  close.onclick = () => pinCard(-1);
  lastPin = [x, y];
  placeCard(x, y);
  close.focus({ preventScroll: true });
}
// A monument's card (web/monuments.js monumentCard), pinned like a station's; its photo from data/photos/.
// The statue under the pointer as a small tip. Rebuilt only when the monument changes; the position follows the
// pointer, clamped into the window.
function monTipHide() {
  monTip.hidden = true;
  monTipId = '';
}
function monTipShow(m, x, y) {
  if (m.id !== monTipId) {
    monTipId = m.id;
    const photo = m.photo && !failedPhotos.has(m.photo.key)
      ? `<img src="data/photos/${encodeURIComponent(m.photo.key)}" alt="" loading="lazy">` : '';
    const year = m.year ? String(m.year) : esc(T('monument.noYear'));
    monTip.innerHTML = `${photo}<div class="txt"><b>${esc(m.name || T(`monument.type.${m.kind}`))}</b>
      <span>${year} · ${esc(T(`monument.type.${m.kind}`))}</span></div>`;
  }
  monTip.hidden = false;
  const w = monTip.offsetWidth || 240, h = monTip.offsetHeight || 62;
  // Beside the pointer, never off either edge: on a phone the window is narrower than a long name's tip.
  monTip.style.left = `${Math.max(8, Math.min(innerWidth - w - 12, x + 16))}px`;
  monTip.style.top = `${Math.max(12, y - h - 12)}px`;
}

// A fact's card: the year and the place as the label, the story in the reader's language, the licensed photo and the
// numbered sources (every fact carries at least two).
// A fact's card: the app's own card structure (the one web/styles.css draws for buildings and monuments), so a fact reads
// like everything else on the map. The photo first if the fact has one, then the head band with the year and the place,
// the story, and the sources as named links.
function pinFact(f, x, y) {
  pinCard(-1);
  boatTip.hide();
  monTipHide();
  focusBack = document.activeElement;
  const hr = LANG === 'hr';
  const title = esc(hr ? f.title_hr : f.title_en);
  const text = esc(hr ? f.text_hr : f.text_en);
  const photo = f.photo && !failedPhotos.has(f.photo.url)
    ? `<figure class="photo"><img src="${f.photo.url}" alt="${title}" data-key="${f.photo.url}">`
      + `<figcaption>${esc(f.photo.author || '')}${f.photo.licence ? ' · ' + esc(f.photo.licence) : ''}</figcaption></figure>`
    : '';
  const names = (f.sources || []).map(s => {
    try { return new URL(s.url).hostname.replace(/^www\./, ''); } catch { return 'izvor'; }
  });
  const links = (f.sources || []).map((s, i) => link(s.url, names[i])).join(' · ');
  card.classList.remove('monument', 'station');
  card.innerHTML = `
    <button class="card-close" aria-label="${esc(T('card.close'))}">×</button>
    ${photo}
    <div class="card-head" style="--band:var(--panel);--band-ink:var(--ink)">
      <h3 id="card-title">${title}</h3>
      <div class="when"><span class="y">${esc(String(f.year))}</span><span class="period">${esc(f.place_hr || '')}</span></div>
    </div>
    <section><p>${text}</p></section>
    ${links ? `<section class="sources"><h4>${esc(T('credit.sources'))}</h4><p>${links}</p></section>` : ''}`;
  card.classList.add('pinned', 'fact');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'card-title');
  pinnedStation = f;
  collapsePanelOnPhone();
  card.hidden = false;
  const close = card.querySelector('.card-close');
  close.onclick = () => pinCard(-1);
  card.querySelector('.photo img')?.addEventListener('error', e => {
    failedPhotos.add(e.target.dataset.key);
    if (pinnedStation === f) pinFact(f, ...lastPin);
  });
  lastPin = [x, y];
  placeCard(x, y);
  close.focus({ preventScroll: true });
}

function pinMonument(m, x, y) {
  pinCard(-1);
  boatTip.hide();
  monTipHide();
  focusBack = document.activeElement;
  const slides = m.photo && !failedPhotos.has(m.photo.key) ? [{ ...m.photo, today: true }] : [];
  const photoHtml = photoFigure(slides, 0, T, esc, link, () => T('card.photo.alt', { name: m.name || T(`monument.type.${m.kind}`) }));
  card.innerHTML = monumentCard(m, { T, esc, link, lang: LANG, photoHtml });
  // Both media use the same card. The rendered view is generated even when the photo is the first tab.
  const selectMonumentTab = tab => {
    for (const b of card.querySelectorAll('[data-monument-tab]')) {
      const selected = b.dataset.monumentTab === tab;
      b.setAttribute('aria-selected', String(selected)); b.tabIndex = selected ? 0 : -1;
    }
    for (const panel of card.querySelectorAll('[data-monument-panel]')) panel.hidden = panel.dataset.monumentPanel !== tab;
  };
  for (const b of card.querySelectorAll('[data-monument-tab]')) {
    b.onclick = () => selectMonumentTab(b.dataset.monumentTab);
    b.onkeydown = e => {
      const current = card.querySelector('[data-monument-tab][aria-selected="true"]')?.dataset.monumentTab || 'photo';
      const next = nextMonumentMediaTab(e.key, current);
      if (!next) return;
      e.preventDefault(); selectMonumentTab(next);
      card.querySelector(`[data-monument-tab="${next}"]`)?.focus();
    };
  }
  const renderMount = card.querySelector('.monument-render-mount');
  if (renderMount) try {
    const preview = monuments.renderCard(m);   // synchronous offscreen target + readback, only once per monument id
    preview.canvas.setAttribute('aria-label', T('monument.render'));
    preview.canvas.title = `${m.name || T(`monument.type.${m.kind}`)} · ${T('monument.render')}`;
    renderMount.replaceChildren(preview.canvas);
  } catch (e) {
    console.warn('The monument card render failed; no image is substituted.', e);
    renderMount.textContent = T('monument.render.failed');
  }
  card.classList.add('pinned', 'monument');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'card-title');
  pinnedStation = m;
  collapsePanelOnPhone();
  card.hidden = false;
  const close = card.querySelector('.card-close');
  close.onclick = () => pinCard(-1);
  card.querySelector('.photo img')?.addEventListener('error', e => {
    failedPhotos.add(e.target.dataset.key);
    if (pinnedStation === m) pinMonument(m, ...lastPin);
  });
  lastPin = [x, y];
  placeCard(x, y);
  close.focus({ preventScroll: true });
}
// "Share": a phone opens the system share sheet; elsewhere the link is copied and the button says so for 2 s.
// "Something wrong?": the report dialog (web/report-form.js) with the building as its card shows it, read-only. A form
// only when a server takes reports (features.reports); otherwise it names the contact and sends nothing.
const openReport = reportDialog(document.getElementById('report'), () => T,
  () => ({ on: FEATURES.reports === true, contact: config.about?.contact }));
function reportRefOf(gid) {
  const b = building(gid), more = cardOf(gid) || {}, p = periods[b.period] || periods[0];
  return buildingRef({ gid, b, card: more, district: districtOf(gid), version: config.version,
    year: yearLine(b, tr(p, 'label') || `${p.from}–${p.to}`, T), source: sourceLine(b, T, more),
    link: shareLink({ text: '', resolves: false, x: b.x, z: b.z, zoom: 400 }),
    hideAddress: !!b.private && config.about?.privateAddresses === false });
}
async function shareCard(gid, button) {
  const b = building(gid), text = shareText(cardOf(gid), b);
  const resolves = !!text && !!searchBox && await searchBox.topGid(text).then(g => g === gid, () => false);
  const url = shareLink({ text, resolves, x: b.x, z: b.z, zoom: camera.position.distanceTo(controls.target) });
  if (phone.matches && navigator.share) {
    navigator.share({ title: text || T('card.label'), url }).catch(() => {});
    return;
  }
  try { await navigator.clipboard.writeText(url); } catch { return; }
  button.textContent = T('card.share.copied');
  setTimeout(() => { if (button.isConnected) button.textContent = T('card.share'); }, 2000);
}
// Escape closes the pinned card, unless it is closing another dialog (About, Look), which keeps the card.
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !(e.target instanceof Element && e.target.closest('dialog'))) pinCard(-1);
});

// A click (not a drag) pins the building under the pointer, or clears the pin on empty ground. A metro station's ring
// takes it first, as before the boats (the rings are drawn over everything); then a boat under it, unless the building
// there stands in front of it (boatOver): a tap on a touch screen shows the boat's tooltip (boatTap), and no building
// card opens behind it.
let pointer = null, pointerType = '', dragging = false, downAt = null;
canvas.addEventListener('pointermove', e => {
  pointer = [e.clientX, e.clientY]; pointerType = e.pointerType;
  pickRestAt = performance.now();   // the hover pick asks only after 60 resting ms (#23)
  // a drag moves the map from under a hovered boat's tooltip (a click on the boat keeps it)
  if (dragging && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) {
    boatTip.hide('hover'); monTipHide();
  }
  // a statue under the pointer shows its tip: mouse only, not while dragging, not over an open card or a quest
  if (e.pointerType !== 'mouse' || dragging || quest || cardsLocked() || pickingStart || postcard.on) return;
  const now = performance.now();
  if (now - monTipAt < 110) return;
  monTipAt = now;
  const mon = monuments?.under(e.clientX, e.clientY);
  if (mon && pinnedStation !== mon) monTipShow(mon, e.clientX, e.clientY);
  else if (monTipId) monTipHide();
});
canvas.addEventListener('pointerdown', e => {
  dragging = true; downAt = [e.clientX, e.clientY];
  monTipHide();
  if (pinnedGid < 0 && !pinnedStation) card.hidden = true;
});
canvas.addEventListener('pointerup', e => {
  dragging = false;
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  if (postcard.on) return;   // while a postcard is framed a click opens nothing: the cards are out of the picture
  if (ride) {   // from a seat a click asks what house that is, and nothing else; a drag was a look round
    if (rideLook.travel > 8 || !ride.inside) return;
    const g = pick(e.clientX, e.clientY);
    pinCard(g === pinnedGid ? -1 : g, e.clientX, e.clientY);
    return;
  }
  const station = stationUnder(e.clientX, e.clientY);
  if (station) { pinStation(station, e.clientX, e.clientY); return; }
  const fact = facts?.under(e.clientX, e.clientY);
  if (fact) { pinFact(fact, e.clientX, e.clientY); return; }
  const mon = !quest && !cardsLocked() && !pickingStart ? monuments?.under(e.clientX, e.clientY) : null;
  if (mon) { pinMonument(mon, e.clientX, e.clientY); return; }
  if (pickingStart) { walkStartClick(e.clientX, e.clientY); return; }
  const gid = pick(e.clientX, e.clientY);
  const tram = tramOver(e.clientX, e.clientY, gid);
  // a click opens a tram's sheet as a phone's tap does (the mouse's hover keeps it only while the pointer is there)
  if (tram) { tramTap(tram, e.clientX, e.clientY); return; }
  const boat = boatOver(e.clientX, e.clientY, gid);
  if (boat) { if (e.pointerType !== 'mouse') boatTap(boat, e.clientX, e.clientY); return; }
  boatTip.hide('tap');       // a tap anywhere else lets a tapped boat's tooltip go
  tramTip.hide('tap');       // and a tapped tram's
  if (quest && !solved && qStep().kind === 'find') { questClick(gid); return; }
  if (cardsLocked()) return;
  pinCard(gid === pinnedGid ? -1 : gid, e.clientX, e.clientY);
});
canvas.addEventListener('pointerleave', () => {
  pointer = null; if (pinnedGid < 0 && !pinnedStation) card.hidden = true; uniforms.uHover.value = -1;
  boatTip.hide('hover');
  tramTip.hide('hover');
  monTipHide();
});

// ---------- Flying to a building ----------
function flyTo(x, z, done, distance = 520, up = 0) {
  if (ride) endRide();   // the ride has the camera: a flight to a place takes it back first
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < 0.45) { dir.y = 0.45; dir.normalize(); }
  // a phone's search pick looks down at least this steeply (flyAbove); the direction it faces is kept
  if (dir.y < up) dir.setY(0).setLength(Math.sqrt(1 - up * up)).setY(up);
  const target = new THREE.Vector3(x, surfaceAt(x, z), z);
  const toP = target.clone().add(dir.multiplyScalar(distance));
  if (calm.matches) {             // reduced motion: no sweep, the camera is there at once
    flight = null;
    controls.target.copy(target);
    camera.position.copy(toP);
    done?.();
    return;
  }
  flight = { t0: performance.now(), dur: 750, fromT: controls.target.clone(), toT: target,
    fromP: camera.position.clone(), toP, done };
}

// ---------- Search ----------
// The field and its list are web/searchbox.js over web/search.js; the index (search/index.json) loads on the first
// focus. A pick flies there: an address or a building opens its card, drawn even where the map's settings would hide
// it (uForce) and with a note saying so; a street fits its buildings in view; a stadsdel its bounds. Nothing about a
// search is stored or written into the address.
let forcedGid = -1;
// The picked building is outlined along its edges in the look's accent colour (web/highlight.js; a look change decided
// 2026-10-17 in place of a red ring on the ground), so it can be found among neighbours that look the same (a hatched
// "Year unknown" block among others, where the selection tint alone barely shows); it goes when the pick is let go.
let pickSeq = 0;   // a newer pick or pinned card: a street's numbers arriving late leave the camera alone (final review F5)
const highlight = makeHighlight(THREE, { uRelief, attrFloats: ATTR_FLOATS, renderer, reduced: () => calm.matches });
function force(gid) {
  forcedGid = gid; uniforms.uForce.value = gid;
  highlight.show(gid, meshes);
  invalidate();
}
// The card's "Picked from search" note follows the map's settings: shown exactly while they would hide the building.
// (The outline follows the ground itself: the terrain may arrive, or the Hills slider move, after the pick.)
function stepPick() {
  if (forcedGid < 0) return;
  const b = building(forcedGid);
  if (pinnedGid === forcedGid && !card.hidden && hiddenByMap(b) !== Boolean(card.querySelector('.picked'))) refreshCard();
}
// Would the map hide this building now? The shader's own tests: the timeline, a period shown alone, the unknown and
// estimate switches.
function hiddenByMap(b) {
  const legend = uniforms.uMode.value < 1.5;
  if (b.yflag === YFLAG.UNKNOWN) return legend && uniforms.uShowUnknown.value < 0.5;
  if (b.year > uniforms.uYear.value) return true;
  if (legend && !maskTarget[b.period]) return true;
  return uniforms.uMode.value === MODE.period && hideEst && isEstimate(b);
}
// On a phone the card is a sheet over up to 72% of the screen (styles.css), so the building must land in the band
// between the corner's buttons and the sheet's highest top. The camera looks down at least PHONE_UP (about 55°) and
// aims short of the building by s, which puts it n (in clip space) above the middle: s = n·t·D / (sin θ − n·t·cos θ),
// t = tan(fov / 2). At the flyTo's usual 25° the aim would have to be about a whole distance short.
const PHONE_UP = 0.82, PHONE_SHEET = 0.72;
function flyAbove(x, z, distance, done) {
  if (!phone.matches) return flyTo(x, z, done, distance);
  const up = Math.max(PHONE_UP, camera.position.clone().sub(controls.target).normalize().y);
  const f = controls.target.clone().sub(camera.position).setY(0);
  if (f.lengthSq() < 1e-6) f.set(0, 0, -1);
  f.normalize();
  const top = document.querySelector('.corner').getBoundingClientRect().bottom / innerHeight;
  const n = 1 - (top + 1 - PHONE_SHEET);              // the band's middle, from the top: (top + (1 − sheet)) / 2
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const s = n * t * distance / (up - n * t * Math.sqrt(1 - up * up));
  flyTo(x - f.x * s, z - f.z * s, done, distance, up);
}
async function pickResult(row, loadShard, loadRef) {
  stopPlay();
  const my = ++pickSeq;
  if (row.gid !== undefined) {
    const b = building(row.gid);
    // The open card goes now: a shard of it arriving during the flight would pin it again and let this pick go.
    pinCard(-1);
    force(row.gid);
    // docked top right on a desktop, under the title and its buttons (placeCard adds 18 px); not when the visitor has
    // pinned another building or closed the pick during the flight
    flyAbove(b.x, b.z, 420, () => {
      if (forcedGid !== row.gid) return;
      pinCard(row.gid, innerWidth, document.querySelector('.corner').getBoundingClientRect().bottom - 8);
      highlight.pulse(performance.now());
      invalidate(1700);   // two pulses of the outline, PULSE_MS and a breath (#23)
    });
    return;
  }
  let box = row.box;
  if (row.kind === 'street') {
    const pairs = (await loadShard(row.shard).catch(() => ({})))[row.street] || [];
    // a street with no house number at all: its shard holds [gid, stadsdel], and the pick still frames its buildings
    const refs = pairs.length || !loadRef ? [] : (await loadRef(row.shard).catch(() => ({})))[row.street] || [];
    if (my !== pickSeq) return;            // the visitor picked or pinned something else meanwhile
    const bs = [...pairs.map(p => building(p[1])), ...refs.map(p => building(p[0]))];
    if (!bs.length) return;
    box = [Math.min(...bs.map(b => b.x)), Math.min(...bs.map(b => b.z)), Math.max(...bs.map(b => b.x)), Math.max(...bs.map(b => b.z))];
  }
  if (!box) return;
  const [x0, z0, x1, z1] = box;
  pinCard(-1);
  flyTo((x0 + x1) / 2, (z0 + z1) / 2, undefined, Math.min(5200, Math.max(500, 1.3 * Math.hypot(x1 - x0, z1 - z0))));
}
const searchRoot = document.querySelector('.search');
const searchOpen = document.querySelector('.search-open');
searchRoot.hidden = !FEATURES.search;
searchOpen.hidden = !FEATURES.search;
const searchBox = FEATURES.search ? mountSearch({
  root: searchRoot, openButton: searchOpen, getJson, base: `${DATA}search/`, T: () => T, onPick: pickResult,
  buildings: config.stats.buildings, isPhone: () => phone.matches || chromeKind(THEME_NAME) === 'lab', focusMap: () => canvas.focus?.({ preventScroll: true }),
  swatch: gid => { const b = building(gid); return b.yflag === YFLAG.UNKNOWN ? unknownFill(THEME) : isEstimate(b) ? estColors[b.period] : periods[b.period].color; },
}) : null;
// On a wide desktop the pill sits just right of the modes, whose width changes with the language.
// It never reaches under the title and the count: the pill narrows when the corner is wide, and where less than
// 180 px is left (a range or a long period widens the title) it moves under the modes. The corner's ResizeObserver
// calls this too (the final review's F6).
function placeSearch() {
  searchRoot.style.top = '';
  if (searchRoot.hidden || chromeKind(THEME_NAME) === 'lab' || innerWidth <= 1100) {
    searchRoot.style.left = searchRoot.style.maxWidth = '';
    return;
  }
  const modes = document.querySelector('.modes').getBoundingClientRect();
  const left = modes.right + 10, room = document.querySelector('.corner').getBoundingClientRect().left - 10 - left;
  if (room >= 180) {
    searchRoot.style.left = `${left}px`;
    searchRoot.style.maxWidth = `${room}px`;
  } else {
    searchRoot.style.left = `${modes.left}px`;
    searchRoot.style.top = `${modes.bottom + 8}px`;
    searchRoot.style.maxWidth = `${Math.max(180, modes.width)}px`;
  }
}
function stepOpening(now) {
  if (opening.state === 'over' || !mapRevealed) return;
  if (flight || ride || playing || postcard.on || realWant < 0.5) { opening.stop(); return; }
  if (curtain.up) return;                            // the glide starts from the very view of the picture that goes
  const k = opening.step(now, { cost: drawnMs, ready: uniforms.uFotoGround.value > 0.5 && terrainState === 'ready' && document.visibilityState === 'visible' });
  if (k === null) return;
  goHome(viewBetween({ ...HOME, y: surfaceAt(HOME.x, HOME.z) }, { ...OPENING, y: surfaceAt(OPENING.x, OPENING.z) }, k));
  invalidate(200);
}
function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / flight.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  controls.target.lerpVectors(flight.fromT, flight.toT, e);
  camera.position.lerpVectors(flight.fromP, flight.toP, e);
  if (k >= 1) { const d = flight.done; flight = null; d?.(); }
}

// ---------- Quests ----------
// Short walks through the city as riddles (pipeline/quests.py, checked by s13_quests): find a building on the map,
// guess a building's year with the colours hidden, or pick one of three answers. Each step is worth three crosses,
// the X of the city's arms; a hint or a wrong answer costs one. Progress stays in this browser.
let quests = [];
if (FEATURES.quests) getJson(`${DATA}quests.json`).then(q => { quests = q; }).catch(() => {});
const questEl = document.getElementById('quest');
const questsDlg = document.getElementById('quests');
const L10 = o => o?.[LANG] || o?.en || '';
const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
const qStore = () => { try { return JSON.parse(localStorage.getItem('hfh-quests') || '{}'); } catch { return {}; } };
function qSave(id, patch) {
  try { const p = qStore(); p[id] = { ...(p[id] || {}), ...patch }; localStorage.setItem('hfh-quests', JSON.stringify(p)); } catch {}
}
const crosses = (n, of = 3) => `<span class="q-x" aria-label="${n} / ${of}">${Array.from({ length: of }, (_, i) =>
  `<i class="${i < n ? 'on' : ''}">×</i>`).join('')}</span>`;
const levelMark = lv => `<span class="q-level">${crosses(lv)}${t(LEVEL[lv])}</span>`;
// A small seeded generator: the same circle offset and answer order every time a step is played.
function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

function renderQuestList() {
  const p = qStore();
  const total = quests.reduce((n, q) => n + (p[q.id]?.best || 0), 0), max = quests.reduce((n, q) => n + q.steps.length * 3, 0);
  const tile = (q, st) => {
    const n = q.steps.length, done = Math.min(st.step || 0, n), complete = done >= n;
    return `<li class="q-tile l${q.level}${complete ? ' complete' : ''}">
      ${levelMark(q.level)}
      <h3>${esc(L10(q.title))}</h3><p>${esc(L10(q.intro))}</p>
      <footer><span class="q-progress">${complete ? `${st.score || 0} / ${n * 3}` : `${done} / ${n}`}</span>
        <button class="q-start" data-q="${q.id}">${complete ? t('Play again') : done ? t('Continue') : t('Start')}</button></footer></li>`;
  };
  document.getElementById('quests-body').innerHTML = `
    <h2 id="quests-title">${t('Quests')}</h2>
    <p class="q-lede">${t('Find buildings from riddles and old photos, guess their age with the colours switched off. Every answer is worth three crosses; hints and wrong answers cost one.')}</p>
    <p class="q-score">${t('Your crosses')}: <b>${total}</b> / ${max}</p>
    <ul class="q-grid">${quests.map(q => tile(q, p[q.id] || {})).join('')}</ul>`;
  questsDlg.querySelectorAll('.q-start').forEach(b => b.onclick = () => {
    const q = quests.find(q => q.id === b.dataset.q), st = qStore()[q.id] || {};
    questsDlg.close();
    const fresh = !st.step || st.step >= q.steps.length;
    startQuest(q, fresh ? 0 : st.step, fresh ? 0 : st.score || 0, fresh ? [] : st.marks || []);
  });
}
function openQuests() { renderQuestList(); questsDlg.showModal(); }
document.querySelector('.quests-open').onclick = openQuests;
questsDlg.querySelector('.about-close').onclick = () => questsDlg.close();
questsDlg.addEventListener('click', e => { if (e.target === questsDlg) questsDlg.close(); });

// The search circle: a red ring on the ground around (not centred on) the answer.
const ring = new THREE.Group();
ring.add(new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 128), new THREE.MeshBasicMaterial({ color: 0xec0000, depthTest: false, transparent: true, opacity: 0.95 })));
ring.add(new THREE.Mesh(new THREE.CircleGeometry(0.97, 128), new THREE.MeshBasicMaterial({ color: 0xec0000, depthTest: false, transparent: true, opacity: 0.06 })));
ring.children.forEach(m => { m.rotation.x = -Math.PI / 2; m.renderOrder = 20; });
ring.visible = false;
scene.add(ring);

let quest = null, step = 0, score = 0, marks = [], hintsShown = 0, tries = 0, solved = false, revealed = false, lastDist = null;
let folded = false, guess = 1800;
const qStep = () => quest.steps[step];
const stepGids = s => (s.gids || []).filter(g => g >= 0 && g < config.stats.buildings);
function centre(gids) {
  const bs = gids.map(building);
  return [bs.reduce((a, b) => a + b.x, 0) / bs.length, bs.reduce((a, b) => a + b.z, 0) / bs.length];
}
// The map's state while a step asks about one building: its card locked, its colours hidden for a year riddle.
let quizGid = -1;
function setQuiz(gid, blind) {
  quizGid = gid;
  uniforms.uSelected.value = gid;
  uniforms.uBlind.value = gid < 0 ? 0 : blind ? 1 : 2;
  if (gid >= 0) { pinCard(-1); uniforms.uSelected.value = gid; }
}
const cardsLocked = () => quest && !solved && quizGid >= 0;

function startQuest(q, n, sc = 0, mk = []) {
  if (walkRoute) closeWalk();
  quest = q; step = n; score = sc; marks = mk;
  document.body.classList.add('questing');
  if (phone.matches && !creditKept) foldCredit(true);   // the corner steps aside: the credit would sit on the title
  pinCard(-1);
  enterStep(true);
}
function enterStep(first) {
  hintsShown = 0; tries = 0; solved = false; revealed = false; lastDist = null; folded = false; guess = 1800;
  ring.visible = false;
  const s = qStep(), gids = stepGids(s);
  if (s.kind === 'find') {
    setQuiz(-1, false);
    if (first) {
      // Open on the whole quest: every building it visits in view.
      const all = quest.steps.flatMap(stepGids), [x, z] = centre(all);
      const spread = Math.max(...all.map(g => { const b = building(g); return Math.hypot(b.x - x, b.z - z); }));
      flyTo(x, z, null, Math.min(5200, Math.max(900, spread * 2.2)));
    }
  } else if (gids.length) {
    const b = building(gids[0]);
    setQuiz(gids[0], s.kind === 'year');
    questFly(b.x, b.z, questDist(b, s.kind === 'year' ? 300 : 380));
  }
  renderQuest();
}
// How far a quest stands back from a building: dist for an ordinary one, more for a tall one (Globen, Kaknästornet, a
// church), and more again on a portrait screen, whose narrow view showed only Globen's near wall from 420 m (2026-10-18).
const questDist = (b, dist) => Math.max(dist, (b.height || 0) * 8) * (innerWidth < innerHeight ? 1.4 : 1);
// On a phone the quest sits over the top half of the map: aim past the building so it lands in the lower half.
function questFly(x, z, dist, done = null) {
  if (phone.matches) {
    const f = controls.target.clone().sub(camera.position).setY(0).normalize();
    x += f.x * dist * 0.2; z += f.z * dist * 0.2;
  }
  flyTo(x, z, done, dist);
}
function closeQuest() {
  document.body.classList.remove('questing');
  quest = null; questEl.hidden = true; ring.visible = false; setQuiz(-1, false);
}
function setModeNamed(name) {
  document.querySelector(`.modes button[data-mode="${MODE[name]}"]`)?.click();
}
function showRing() {
  const s = qStep(), [x, z] = centre(stepGids(s));
  const r = { 1: 220, 2: 300, 3: 380 }[quest.level] || 300;
  const k = rng(quest.id + step), a = k() * Math.PI * 2, d = r * 0.55 * Math.sqrt(k());
  const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
  ring.position.set(cx, surfaceAt(cx, cz) + 2, cz); ring.scale.setScalar(r); ring.visible = true;
  questFly(cx, cz, r * 5);
}

function photoOf(s) {
  if (s.clue?.thumb) return { src: s.clue.thumb, credit: link(s.clue.page || s.clue.thumb, [s.clue.artist, s.clue.license].filter(Boolean).join(', ') || 'Wikimedia Commons') };
  return null;
}
const progress = () => `<div class="q-steps">${quest.steps.map((_, i) => `<i class="${i < step || (i === step && solved) ? 'done' : i === step ? 'now' : ''}"></i>`).join('')}
  <span>${step + 1} / ${quest.steps.length}</span></div>`;
const worth = () => {
  const s = qStep();
  if (s.kind === 'find') return revealed ? 0 : Math.max(1, 3 - hintsShown);
  if (s.kind === 'choice') return [3, 1, 0][Math.min(tries, 2)];
  return 3;
};
function yearPoints(d) { return d <= 5 ? 3 : d <= 20 ? 2 : d <= 50 ? 1 : 0; }

function renderQuest() {
  if (!quest) return;
  const s = qStep(), ph = photoOf(s);
  const title = esc(L10(quest.title));
  questEl.className = `quest k-${s.kind}${solved ? ' solved' : ''}${folded ? ' folded' : ''}`;
  let body = '';
  if (s.kind === 'find') {
    const hints = Array.from({ length: hintsShown }, (_, i) => i === 0 ? t('Look inside the red circle.') : L10(s.hints[i - 1]));
    const more = hintsShown < s.hints.length + 1;
    body = `
      ${ph && !solved ? `<figure class="q-photo${s.clue?.id ? ' old' : ''}"><img src="${esc(ph.src)}" alt="${t('A photo of the building to find')}">${ph.year ? `<span class="year">${ph.year}</span>` : ''}</figure><p class="q-credit">${ph.credit}</p>` : ''}
      <p class="q-riddle">${esc(L10(s.riddle))}</p>
      ${hints.length ? `<ul class="q-hints">${hints.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${solved ? '' : `<p class="q-feedback">${t('Find it on the map and click it.')}</p>`}
      ${solved ? '' : `<div class="q-actions">
        ${more ? `<button class="q-hint">${t('Hint')} <small>−×</small></button>` : ''}
        ${s.mode ? `<button class="q-mode">${t(s.mode === 'floors' ? 'Colour by floors' : 'Colour by period')}</button>` : ''}
        <button class="q-reveal">${t('Show me')}</button>
        <span class="q-worth">${crosses(worth())}</span></div>`}`;
  } else if (s.kind === 'year') {
    body = `
      ${ph ? `<figure class="q-photo"><img src="${esc(ph.src)}" alt=""></figure><p class="q-credit">${ph.credit}</p>` : ''}
      <p class="q-riddle">${esc(L10(s.ask))}</p>
      ${solved ? '' : `<div class="q-year"><output>${guess}</output>
        <input type="range" min="1250" max="2025" step="1" value="${guess}" aria-label="${t('Your guess')}">
        <div class="q-scale"><span>1250</span><span>1500</span><span>1750</span><span>2000</span></div></div>
        <div class="q-actions"><button class="primary q-guess">${t('Guess')}</button><span class="q-worth">${crosses(3)}</span></div>`}`;
  } else {
    const order = s.options.map((o, i) => i).sort((a, b) => rng(quest.id + step + a)() - rng(quest.id + step + b)());
    body = `
      <p class="q-riddle">${esc(L10(s.ask))}</p>
      <div class="q-options">${order.map(i => `<button data-i="${i}" ${solved ? 'disabled' : ''} class="${solved && i === 0 ? 'right' : ''}">${esc(L10(s.options[i]))}</button>`).join('')}</div>
      ${solved ? '' : `<div class="q-actions"><span class="q-feedback"></span><span class="q-worth">${crosses(worth())}</span></div>`}`;
  }
  questEl.innerHTML = `
    <button class="q-close" aria-label="${t('Close')}">×</button>
    <header><b>${title}</b>${levelMark(quest.level)}</header>
    ${progress()}${body}${solved ? revealHtml(s) : ''}`;
  questEl.hidden = false;
  wireQuest(s);
}
function revealHtml(s) {
  const got = marks[step] ?? 0, last = step === quest.steps.length - 1;
  const extra = s.kind === 'year' ? `<p class="q-yeardiff">${t('Your guess')}: <b>${guess}</b>. ${t('Built')}: <b>${s.year}</b>. ${Math.abs(guess - s.year) === 0 ? t('Exactly right.') : `${Math.abs(guess - s.year)} ${t(Math.abs(guess - s.year) === 1 ? 'year off' : 'years off')}.`}</p>` : '';
  return `<div class="q-found">
    <div class="q-stamp" aria-hidden="true">${crosses(got)}</div>
    ${extra}
    <p>${esc(L10(s.reveal))}${s.sources?.length ? ' ' + s.sources.map((u, i) => link(u, s.sources.length > 1 ? `${t('Source')} ${i + 1}` : t('Source'))).join(', ') : ''}</p>
    <p class="q-earned">${revealed ? t('Shown, not found: no crosses.') : got === 3 ? t('Full marks.') : ''}</p></div>
    <div class="q-actions">${last ? `<button class="primary q-finish">${t('See the result')}</button>`
      : `<button class="primary q-next">${t('Next')}</button>`}<button class="q-card">${t('Open its card')}</button></div>`;
}
function wireQuest(s) {
  questEl.querySelector('header').onclick = () => { folded = !folded; questEl.classList.toggle('folded', folded); };
  questEl.querySelector('.q-close').onclick = closeQuest;
  const foldOnPhone = () => { if (phone.matches) { folded = true; questEl.classList.add('folded'); } };
  questEl.querySelector('.q-hint')?.addEventListener('click', () => { hintsShown++; if (hintsShown === 1) { showRing(); foldOnPhone(); } renderQuest(); if (phone.matches && hintsShown === 1) { folded = true; questEl.classList.add('folded'); } });
  questEl.querySelector('.q-mode')?.addEventListener('click', () => { setModeNamed(s.mode); foldOnPhone(); });
  questEl.querySelector('.q-reveal')?.addEventListener('click', () => {
    const g = stepGids(s)[0]; if (g === undefined) return;
    revealed = true; const b = building(g);
    questFly(b.x, b.z, questDist(b, 420), () => solve(g));
  });
  const range = questEl.querySelector('.q-year input');
  if (range) range.oninput = () => { guess = +range.value; questEl.querySelector('.q-year output').textContent = guess; };
  questEl.querySelector('.q-guess')?.addEventListener('click', () => solve(stepGids(s)[0], yearPoints(Math.abs(guess - s.year))));
  questEl.querySelectorAll('.q-options button').forEach(b => b.onclick = () => {
    if (+b.dataset.i === 0) { b.classList.add('right'); solve(stepGids(s)[0]); return; }
    tries++; b.classList.add('wrong'); b.disabled = true;
    questEl.querySelector('.q-actions .q-worth').innerHTML = crosses(worth());
    const fb = questEl.querySelector('.q-feedback'); fb.textContent = t('Not that one.'); fb.classList.remove('miss'); void fb.offsetWidth; fb.classList.add('miss');
  });
  questEl.querySelector('.q-next')?.addEventListener('click', () => { step++; qSave(quest.id, { step, score, marks }); enterStep(false); });
  questEl.querySelector('.q-finish')?.addEventListener('click', finished);
  questEl.querySelector('.q-card')?.addEventListener('click', () => { const g = stepGids(s)[0]; const b = building(g); quizGid = -1; uniforms.uBlind.value = 0; flyTo(b.x, b.z, () => pinCard(g, innerWidth * 0.3, 120), 380); });
}
function solve(gid, points) {
  const s = qStep();
  solved = true; folded = false; ring.visible = false;
  const got = points ?? worth();
  marks[step] = got; score += got;
  uniforms.uBlind.value = 0;
  quizGid = -1;
  if (gid >= 0) { pinCard(-1); uniforms.uSelected.value = gid; }
  const st = qStore()[quest.id] || {};
  const patch = { step: step + 1, score, marks };
  if (step === quest.steps.length - 1) patch.best = Math.max(st.best || 0, score);
  qSave(quest.id, patch);
  renderQuest();
}
// The result, and a line to share: one group of crosses per step, a dot for each one lost.
function finished() {
  const n = quest.steps.length, line = marks.map(m => '×'.repeat(m) + '·'.repeat(3 - m)).join(' ');
  const text = `${config.name} · ${L10(quest.title)}\n${line}\n${score} / ${n * 3}\n${location.origin}${location.pathname}`;
  const verdict = score >= n * 3 - 1 ? 'A true Zagrepčanin.' : score >= n * 2 ? 'You know your way around.' : score >= n ? 'A good walk.' : 'Time for a walk through town.';
  questEl.className = 'quest done';
  questEl.innerHTML = `
    <button class="q-close" aria-label="${t('Close')}">×</button>
    <header><b>${esc(L10(quest.title))}</b></header>
    <div class="q-result"><p class="q-total"><b>${score}</b> / ${n * 3}</p><p class="q-verdict">${t(verdict)}</p>
      <p class="q-line" aria-label="${score} / ${n * 3}">${line}</p></div>
    <div class="q-actions"><button class="primary q-share">${t('Copy result')}</button><button class="q-list">${t('More quests')}</button></div>`;
  questEl.hidden = false;
  ring.visible = false; setQuiz(-1, false);
  questEl.querySelector('.q-close').onclick = closeQuest;
  questEl.querySelector('.q-list').onclick = () => { closeQuest(); openQuests(); };
  questEl.querySelector('.q-share').onclick = async e => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = t('Copied'); } catch { e.target.textContent = text.split('\n')[1]; }
  };
}
// Every click on the map while a find step is open.
function questClick(gid) {
  if (!quest || solved || gid < 0 || qStep().kind !== 'find') return;
  const s = qStep(), targets = stepGids(s);
  if (targets.includes(gid)) { solve(gid); return; }
  const fb = questEl.querySelector('.q-feedback');
  if (!fb) return;
  const b = building(gid);
  const d = Math.min(...targets.map(g => { const a = building(g); return Math.hypot(a.x - b.x, a.z - b.z); }));
  let msg = d < 40 ? t('Not this one, but right next to it.') : d < 200 ? t('Not this one. Very warm.')
    : d < 700 ? t('Not this one. A few streets away.') : t('Not this one. Far off.');
  if (lastDist !== null && d >= 40) msg += ' ' + t(d < lastDist - 20 ? 'Warmer than before.' : d > lastDist + 20 ? 'Colder than before.' : '');
  lastDist = d;
  fb.textContent = msg.trim();
  fb.className = `q-feedback ${d < 40 ? 'hot' : d < 200 ? 'warm' : 'cold'}`;
  void fb.offsetWidth; fb.classList.add('miss');
}
addEventListener('keydown', e => { if (e.key === 'Escape' && questsDlg.open) questsDlg.close(); });

// ---------- Walks ----------
// A walk through the buildings with a story (web/walk.js plans it): the blue plaques and the curated landmarks the
// build carries, for the interests, start and distance the walker picks. Behind features.walks and the Look panel's
// "Quests and walks" switch.
// The walker's location is asked for only on "Share my location", used once in this page to set the start and never
// stored or sent; the Google Maps link sends the stops' coordinates only when the walker opens it.
const STARTS = config.starts?.length ? config.starts : [{ en: 'Stortorget', sv: 'Stortorget', x: 0, z: 0 }];
const CITY_REACH_M = 25000;     // a shared location further than this from the origin (Trg bana Jelačića) is outside the city
const walkEl = document.getElementById('walk');
const walksDlg = document.getElementById('walks');
const walksOpen = document.querySelector('.walks-open');
walksOpen.hidden = !(FEATURES.walks && questsWalksOn);
// The Look panel's "Quests and walks" switch: off hides both buttons and ends a quest or walk under way (a quest's
// progress is kept, so Continue picks it up again).
function setQuestsWalks(on) {
  questsWalksOn = on;
  try { localStorage.setItem(QUESTS_KEY, on ? 'on' : 'off'); } catch {}
  document.querySelector('.quests-open').hidden = !(FEATURES.quests && on);
  walksOpen.hidden = !(FEATURES.walks && on);
  if (!on) { if (quest) closeQuest(); if (walkRoute) closeWalk(); }
  switcher.markLayers();
}
const walkGroup = new THREE.Group();
scene.add(walkGroup);
let walkPrefs = { kinds: [], start: 0, km: 3, loop: true, at: null, atLabel: '', stops: 0 }, walkRoute = null;
// On a phone the walk is a bar above the modes, folded to its summary so the route shows; its header opens the stops.
let walkFolded = false;
const foldWalk = on => { walkFolded = on; walkEl.classList.toggle('folded', on); };
let pickingStart = false, locating = false;
const walkStops = () => [
  ...plaqueList.filter(p => p.gid >= 0 && Number.isFinite(p.x)).map(p => ({ id: `p${p.id}`, gid: p.gid, x: p.x, z: p.z,
    kinds: ['plaques'], name: p.name || '', story: p.text, url: `https://stockholmskallan.stockholm.se/post/${+p.id}` })),
  ...(config.landmarks || []).filter(L => L.gid >= 0).map(L => ({ id: `l${L.gid}`, gid: L.gid, x: L.x, z: L.z,
    kinds: ['landmarks'], name: L.name, story: L.year ? T('walk.built', { year: L.year }) : '', score: 1.2 })),
];
const WALK_KINDS = [['landmarks', 'walk.kind.landmarks'], ['plaques', 'walk.kind.plaques']];
const startName = () => walkPrefs.at ? walkPrefs.atLabel : (STARTS[walkPrefs.start] || STARTS[0])[LANG] || STARTS[0].en;
const startPoint = () => walkPrefs.at || [(STARTS[walkPrefs.start] || STARTS[0]).x, (STARTS[walkPrefs.start] || STARTS[0]).z];
const latLonOf = p => localToLatLon(p.x, p.z, config.origin);

function renderWalkPlanner(msg = '') {
  const all = walkStops(), kinds = WALK_KINDS.filter(([k]) => all.some(p => p.kinds.includes(k)));
  const chip = (attr, on, label) => `<button class="w-chip" ${attr} aria-pressed="${on}">${esc(label)}</button>`;
  document.getElementById('walks-body').innerHTML = `
    <h2 id="walks-title">${esc(T('walk.plan'))}</h2>
    <p class="w-lede">${esc(T('walk.lede'))}</p>
    <h3>${esc(T('walk.where'))}</h3>
    <div class="w-chips"><button class="w-chip" data-geo aria-pressed="${walkPrefs.atLabel === T('walk.yours')}">${esc(T(locating ? 'walk.locating' : 'walk.locate'))}</button>
      ${STARTS.map((s, i) => chip(`data-start="${i}"`, !walkPrefs.at && walkPrefs.start === i, s[LANG] || s.en)).join('')}
      ${chip('data-pick', walkPrefs.atLabel === T('walk.point'), T('walk.pick'))}</div>
    <p class="w-note">${esc(T('walk.start', { name: startName() }))}</p>
    <h3>${esc(T('walk.interests'))}</h3>
    <div class="w-chips">${kinds.map(([k, id]) => chip(`data-k="${k}"`, walkPrefs.kinds.includes(k), T(id))).join('')}</div>
    ${walkPrefs.kinds.length ? '' : `<p class="w-note">${esc(T('walk.every'))}</p>`}
    <h3>${esc(T('walk.far'))}</h3>
    <div class="w-chips">${[1, 2, 3, 5, 8].map(k => chip(`data-km="${k}"`, walkPrefs.km === k, `${k} km`)).join('')}
      ${chip('data-loop="1"', walkPrefs.loop, T('walk.loop'))}${chip('data-loop="0"', !walkPrefs.loop, T('walk.oneway'))}</div>
    <h3>${esc(T('walk.stops'))}</h3>
    <div class="w-chips">${[0, 5, 10, 15, 20].map(n => chip(`data-stops="${n}"`, walkPrefs.stops === n, n ? String(n) : T('walk.fit'))).join('')}</div>
    ${msg ? `<p class="w-msg" role="status">${esc(msg)}</p>` : ''}
    <div class="w-go"><button class="primary w-make">${esc(T('walk.make'))}</button></div>`;
  const body = document.getElementById('walks-body'), on = (sel, fn) => body.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b.dataset));
  on('[data-k]', d => { const s = walkPrefs.kinds; walkPrefs.kinds = s.includes(d.k) ? s.filter(x => x !== d.k) : [...s, d.k]; renderWalkPlanner(); });
  on('[data-start]', d => { walkPrefs = { ...walkPrefs, start: +d.start, at: null, atLabel: '' }; renderWalkPlanner(); });
  on('[data-km]', d => { walkPrefs.km = +d.km; renderWalkPlanner(); });
  on('[data-stops]', d => { walkPrefs.stops = +d.stops; renderWalkPlanner(); });
  on('[data-loop]', d => { walkPrefs.loop = d.loop === '1'; renderWalkPlanner(); });
  on('[data-pick]', () => { pickingStart = true; walksDlg.close(); showWalkNote(T('walk.click')); });
  on('[data-geo]', locate);
  body.querySelector('.w-make').onclick = makeWalk;
}
// The walker's location, once, for the start: outside the city it falls back to the first start and says so.
function locate() {
  if (!navigator.geolocation) { renderWalkPlanner(T('walk.nogeo')); return; }
  locating = true; renderWalkPlanner();
  navigator.geolocation.getCurrentPosition(pos => {
    locating = false;
    const at = latLonToLocal(pos.coords.latitude, pos.coords.longitude, config.origin);
    if (Math.hypot(...at) > CITY_REACH_M) {
      walkPrefs = { ...walkPrefs, start: 0, at: null, atLabel: '' };
      renderWalkPlanner(T('walk.outside', { name: STARTS[0][LANG] || STARTS[0].en }));
      return;
    }
    walkPrefs = { ...walkPrefs, at, atLabel: T('walk.yours') };
    renderWalkPlanner();
  }, () => { locating = false; renderWalkPlanner(T('walk.nogeo')); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
}
function openWalks() { pickingStart = false; renderWalkPlanner(); walksDlg.showModal(); }
walksOpen.onclick = () => { if (walkRoute) closeWalk(); openWalks(); };
walksDlg.querySelector('.about-close').onclick = () => walksDlg.close();
walksDlg.addEventListener('click', e => { if (e.target === walksDlg) walksDlg.close(); });
// A click on the map while picking the start: the ground under the pointer (the y = 0 plane is close enough here).
const groundRay = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function walkStartClick(cx, cy) {
  const r = canvas.getBoundingClientRect(), hit = new THREE.Vector3();
  groundRay.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  if (!groundRay.ray.intersectPlane(groundPlane, hit)) return;
  pickingStart = false; walkEl.hidden = true;
  walkPrefs = { ...walkPrefs, at: [hit.x, hit.z], atLabel: T('walk.point') };
  openWalks();
}
function showWalkNote(text) {
  walkEl.innerHTML = `<button class="q-close" aria-label="${esc(T('ui.close'))}">×</button><p class="w-note">${esc(text)}</p>`;
  walkEl.hidden = false;
  walkEl.querySelector('.q-close').onclick = () => { pickingStart = false; walkEl.hidden = true; };
}
function makeWalk() {
  const w = planWalk(walkStops(), walkPrefs, startPoint());
  if (!w.stops.length) { renderWalkPlanner(T('walk.none')); return; }
  walksDlg.close();
  if (quest) closeQuest();
  walkRoute = w; walkFolded = phone.matches; drawWalk(w); renderWalk(w);
  const xs = [w.start, ...w.stops], mx = xs.reduce((a, p) => a + p.x, 0) / xs.length, mz = xs.reduce((a, p) => a + p.z, 0) / xs.length;
  const spread = Math.max(...xs.map(p => Math.hypot(p.x - mx, p.z - mz)));
  flyTo(mx, mz, null, Math.min(6000, Math.max(700, spread * 2.6)));
}
function closeWalk() {
  walkRoute = null; walkGroup.clear(); walkEl.hidden = true;
  walksOpen.setAttribute('aria-pressed', 'false'); document.body.classList.remove('walking');
}
function renderWalk(w) {
  walksOpen.setAttribute('aria-pressed', 'true'); document.body.classList.add('walking');
  const km = T.num(w.length / 1000, 1), min = walkMinutes(w);
  walkEl.innerHTML = `
    <button class="q-close" aria-label="${esc(T('ui.close'))}">×</button>
    <header><b>${esc(T('walk.yourWalk'))}</b><span>${esc(T('walk.summary', { km, min, n: w.stops.length }))}</span></header>
    ${w.stretched ? `<p class="w-note">${esc(T('walk.stretched'))}</p>` : ''}
    <ol class="w-list">${w.stops.map((p, i) => `<li><button data-i="${i}"><b>${i + 1}. ${esc(p.name || T('walk.stop'))}</b>
      ${p.story ? `<span${p.kinds.includes('plaques') ? ' lang="sv"' : ''}>${esc(p.story)}</span>` : ''}</button></li>`).join('')}</ol>
    <p class="w-note">${esc(T('walk.lines'))}</p>
    <div class="q-actions"><a class="primary w-google" href="${esc(walkMapsUrl(w, latLonOf))}" target="_blank" rel="noopener">${esc(T('walk.google'))}</a>
      <button class="w-again">${esc(T('walk.again'))}</button></div>`;
  walkEl.hidden = false;
  walkEl.classList.toggle('folded', walkFolded);
  walkEl.querySelector('header').onclick = () => foldWalk(!walkFolded);
  walkEl.querySelector('.q-close').onclick = closeWalk;
  walkEl.querySelector('.w-again').onclick = openWalks;
  walkEl.querySelectorAll('.w-list button').forEach(b => b.onclick = () => {
    const p = w.stops[+b.dataset.i];
    if (phone.matches) foldWalk(true);
    flyTo(p.x, p.z, () => pinCard(p.gid, innerWidth * 0.3, 120), 380);
  });
}
// On the map: a ribbon along the walk and a numbered disc over the start and every stop.
function discTexture(text, fill, ink) {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(48, 48, 40, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#ffffff'; g.stroke();
  g.fillStyle = ink; g.font = `800 44px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 48, 51);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function drawWalk(w) {
  walkGroup.clear();
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1f5f8b';
  const pos = [];
  for (let i = 1; i < w.route.length; i++) {
    const a = w.route[i - 1], b = w.route[i], len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len * 3.5, nz = (b.x - a.x) / len * 3.5;
    const ya = surfaceAt(a.x, a.z) + 1, yb = surfaceAt(b.x, b.z) + 1;
    pos.push(a.x + nx, ya, a.z + nz, a.x - nx, ya, a.z - nz, b.x + nx, yb, b.z + nz, a.x - nx, ya, a.z - nz, b.x - nx, yb, b.z - nz, b.x + nx, yb, b.z + nz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walkGroup.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85,
    side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
  const marker = (p, text, fill, ink) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTexture(text, fill, ink), depthTest: false, sizeAttenuation: false }));
    s.scale.set(0.034, 0.034, 1); s.position.set(p.x, surfaceAt(p.x, p.z) + 30, p.z); s.renderOrder = 20;
    walkGroup.add(s);
  };
  marker(w.start, '★', '#ffffff', accent);
  w.stops.forEach((p, i) => marker(p, String(i + 1), accent, '#ffffff'));
}

// ---------- Panel ----------
const panelEl = document.getElementById('panel');
const panel = document.getElementById('panel-body');
const sheetHandle = panelEl.querySelector('.sheet-handle');
const phone = matchMedia('(max-width: 720px)');
const wide = matchMedia('(min-width: 1200px)');
// The legend folds away on every screen. On a phone it is a sheet: folded to one line until opened, and folded
// again when the city is the point. On a desktop it folds to a small pill. Only a click on the handle is
// remembered (localStorage 'hfh-legend'), so the automatic folding on a phone never overrides the viewer's choice.
function setCollapsed(c, remember = false) {
  panelEl.classList.toggle('collapsed', c);
  sheetHandle.setAttribute('aria-expanded', String(!c));
  sheetHandle.textContent = T(c ? 'ui.legend.show' : 'ui.legend.hide');
  if (remember) { try { localStorage.setItem(LEGEND_KEY, c ? 'collapsed' : 'open'); } catch {} }
}
let sheetSwiped = false;
sheetHandle.onclick = () => {
  if (sheetSwiped) { sheetSwiped = false; return; }
  setCollapsed(!panelEl.classList.contains('collapsed'), true);
};
// On a phone the open sheet covers about half the city: a touch on the map, or a swipe down on its handle, folds
// it again (adapted from upstream 7afa3ff). Neither is remembered; the handle stays the keyboard's way to fold it.
let sheetDown = null;
sheetHandle.addEventListener('pointerdown', e => { sheetDown = e.clientY; });
sheetHandle.addEventListener('pointerup', e => {
  if (phone.matches && sheetDown !== null && e.clientY - sheetDown > 30) { setCollapsed(true); sheetSwiped = true; }
  sheetDown = null;
});
canvas.addEventListener('pointerdown', () => {
  if (phone.matches && !panelEl.classList.contains('collapsed')) setCollapsed(true);
});
// A walk on a phone folds at a touch on the map, like the legend; it closes only by its ×.
canvas.addEventListener('pointerdown', () => { if (phone.matches && walkRoute && !walkFolded) foldWalk(true); });
function collapsePanelOnPhone() { if (phone.matches) setCollapsed(true); }
let storedLegend = null;
try { storedLegend = localStorage.getItem(LEGEND_KEY); } catch {}
setCollapsed(initialCollapsed({ stored: storedLegend, phone: phone.matches, wide: wide.matches }));
// Each period's estimated share (histogramEst: area, estimate and period-only dates). While the switch hides the
// estimates the legend counts known years only.
const estTotals = periods.map(() => 0);
for (const v of Object.values(config.histogramEst || {})) v.forEach((n, i) => estTotals[i] += n);
const estTotal = estTotals.reduce((a, b) => a + b, 0);
// The legend's numbers follow the range, as the title and the count do (web/count.js periodCounts); at
// "Today" with the from-handle at rest they are the periods' totals.
// Until the attributes are in, the build's own totals: the same sum, where a legend of zeros stood.
const legendCounts = () => periodCounts(attrTally || config, uniforms.uYearFrom.value, uniforms.uYear.value, { est: estShown() });
function syncLegendCounts() {
  // The headed bound rows live in the same legend body as the period swatches.
  syncBoundCounts(panel);
  const n = legendCounts();
  panel.querySelectorAll('.swatch[data-i]').forEach(b => {
    const i = +b.dataset.i;
    b.querySelector('.n').textContent = fmt(n[i]);
    b.setAttribute('aria-label', swatchName(i, n[i]));
  });
}
// A legend button's name, "Funkis, 6 buildings": its two spans alone would read "Funkis6" (the audit's finding 8).
const swatchName = (i, n) => `${tr(periods[i], 'label')}, ${fmt(n)} ${T('ui.buildings')}`;
const fmt = n => n.toLocaleString(fmtLocale());
let activeLayer = null;
const SECTION_ORDER = ['Discover', 'Architecture', 'Trade and empire', 'Faith and community', 'Countries and communities',
  'The modern city', 'War and occupation'];
const groupOn = {};
let maskTarget = periods.map(() => 1);

const ICON = {
  'Discover': '<circle cx="8" cy="8" r="6.2"/><path d="M10.6 5.4 9 9 5.4 10.6 7 7z"/>',
  'Architecture': '<path d="M3 14.5V7l5-4.5L13 7v7.5z"/><path d="M6.5 14.5v-4h3v4"/>',
  'Trade and empire': '<path d="M2 11h12l-1.8 3H3.8z"/><path d="M8 2v9M8 3l4.5 6H8"/>',
  'Faith and community': '<path d="M8 1.5v4M6.2 3.3h3.6"/><path d="M4 14.5V8.5L8 5.5l4 3v6z"/><path d="M7 14.5v-3h2v3"/>',
  'The modern city': '<rect x="2.5" y="5" width="5" height="9.5"/><rect x="8.5" y="2" width="5" height="12.5"/><path d="M4.5 7.5h1M4.5 10h1M10.5 4.5h1M10.5 7h1M10.5 9.5h1"/>',
  'War and occupation': '<path d="M8 1.8 13 4v4c0 3.2-2.2 5.3-5 6.3-2.8-1-5-3.1-5-6.3V4z"/>',
};
const sectionIcon = sec => `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${ICON[sec] || ''}</svg>`;

function buildBoundLegend(cfg, from, to, on) {
  // Two separate headed counts, also present in the ordinary histogram at their bound.
  const counts = boundCounts(cfg, from, to, on);
  return Object.keys(counts).map(key => ({ key, count: counts[key], label: T(`ui.legend.bounds.${key}`),
    color: periods.find(p => (key === 'pre1968' ? 1968 : 2007) >= p.from && (key === 'pre1968' ? 1968 : 2007) <= p.to)?.color }));
}
function syncBoundCounts(panel) {
  const rows = buildBoundLegend(attrTally || config, uniforms.uYearFrom.value, uniforms.uYear.value,
    i => !!uniforms.uMask.value[i]);
  for (const row of rows) {
    const el = panel.querySelector(`[data-bound="${row.key}"] .bound-count`);
    if (el) el.textContent = T.num(row.count);
  }
}
function renderPanel() {
  const mode = uniforms.uMode.value;
  if (mode === MODE.period) {
    // The rebuild below drops the focus: a period chip picked from the keyboard gets it back (as switcher.js does).
    const focused = panel.contains(document.activeElement) ? document.activeElement.closest('.swatch[data-i]')?.dataset.i : undefined;
    const counts = legendCounts();
    const boundSection = Object.values(config.bounds || {}).some(n => n > 0)
      ? `<section class="bound-legend"><h3>${esc(T('ui.legend.bounds'))}</h3>${buildBoundLegend(attrTally || config,
        uniforms.uYearFrom.value, uniforms.uYear.value, i => !!maskTarget[i]).map(b =>
          `<div class="bound-row" data-bound="${b.key}"><span class="bound-swatch" style="--bound-color:${b.color}"></span><span>${esc(b.label)}</span><span class="bound-count">${fmt(b.count)}</span></div>`).join('')}</section>`
      : '';
    panel.innerHTML = `<h2>${esc(T('ui.builtin'))}</h2><div class="swatches">${periods.map((p, i) => `
      <button class="swatch" data-i="${i}" aria-pressed="${!!maskTarget[i]}" aria-label="${esc(swatchName(i, counts[i]))}">
        <i style="background:${p.color}"></i><span>${esc(tr(p, 'label'))}</span><span class="n">${fmt(counts[i])}</span>
      </button>`).join('')}
      ${config.unknown ? `<div class="swatch unknown"><i style="background:${unknownFill(THEME)}"></i><span id="unknown-label">${esc(T('ui.unknown'))}</span><span class="n">${fmt(config.unknown)}</span>
        <button class="switch" aria-describedby="unknown-label unknown-hint"><span class="toggle" aria-hidden="true"></span>${esc(T('ui.show'))}</button>
        <span class="unknown-hint" id="unknown-hint"></span></div>` : ''}</div>
      ${boundSection}
      ${estTotal ? `<div class="est-row"><button class="switch" id="hide-est" aria-pressed="${hideEst}"><span class="toggle" aria-hidden="true"></span>${
        esc(T('ui.hideEst', { n: fmt(estTotal) }))}</button></div>` : ''}
      <p class="note">${approx(T('ui.legend.note'))}</p>`;
    const sw = panel.querySelector('.swatch.unknown button.switch');
    if (sw) { sw.onclick = flipUnknown; syncUnknownSwitch(); }
    const estSw = panel.querySelector('#hide-est');
    if (estSw) estSw.onclick = () => setHideEst(!hideEst);
    panel.querySelectorAll('.swatch[data-i]').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, m = maskTarget;
      const solo = m.every((v, j) => (j === i) === !!v);
      maskTarget = periods.map((_, j) => (solo || j === i) ? 1 : 0);
      renderPanel(); drawHist();
    });
    if (focused !== undefined) panel.querySelector(`.swatch[data-i="${focused}"]`)?.focus();
  } else if (mode === MODE.floors) {
    // The look's own ramp (web/themes.js floors), and where the floors come from, in the page's language
    panel.innerHTML = `<h2>${esc(T('floors.title'))}</h2>
      <div class="ramp" style="background:${floorsGradient()}"></div>
      <div class="ramp-scale" style="position:relative;height:1.4em">${floorsScale()}</div>
      <p class="note">${approx(config.stats.floorsOsm
        ? T('floors.note.osm', { osm: fmt(config.stats.floorsOsm), height: fmt(config.stats.floorsHeight) })
        : T('floors.note.height'))}</p>`;
  } else if (activeLayer && activeLayer === residentsLayer) {
    const notes = Object.entries(residentsLayer?.notes || {});
    const people = notes.flatMap(([bag, n]) => n.people.map(p => ({ ...p, bag, at: n.at })))
      .sort((a, b) => b.links - a.links);
    panel.innerHTML = `<button class="back">${t('All context layers')}</button><h2 class="layer-title">${esc(tr(residentsLayer, 'title'))}</h2>
      <p class="layer-intro">${esc(tr(residentsLayer, 'text') || '')}</p>
      <input class="filter" type="search" placeholder="${t('Find a person')}" aria-label="${t('Find a person')}">
      <ul class="stories people">${people.map(p => `<li data-q="${esc((p.person + ' ' + (p.desc || '')).toLowerCase())}">
        <button class="story" data-bag="${p.bag}"><b>${esc(p.person)}</b>
        <span>${[p.born && p.died ? `${p.born}–${p.died}` : p.born, p.desc].filter(Boolean).map(esc).join(', ')}</span>
        <span class="addr">${esc(p.address)}</span></button></li>`).join('')}</ul>
      ${residentsLayer?.caveat ? `<p class="caveat">${esc(tr(residentsLayer, 'caveat'))}</p>` : ''}`;
    panel.querySelector('.back').onclick = () => setLayer(null);
    panel.querySelector('.filter').oninput = e => {
      const q = e.target.value.toLowerCase();
      panel.querySelectorAll('.people li').forEach(li => { li.hidden = q && !li.dataset.q.includes(q); });
    };
    panel.querySelectorAll('.story').forEach(b => b.onclick = () => {
      const n = residentsLayer.notes[b.dataset.bag];
      collapsePanelOnPhone();
      flyTo(n.at[0], n.at[1], () => { const gid = +b.dataset.bag; if (gid >= 0) pinCard(gid, innerWidth * 0.62, innerHeight * 0.18); }); // notes are keyed by gid
    });
  } else if (!activeLayer) {
    const sections = [...new Set(contextLayers.map(L => L.section))].sort((a, b) => SECTION_ORDER.indexOf(a) - SECTION_ORDER.indexOf(b));
    const secTitle = sec => tr(contextLayers.find(L => L.section === sec), 'section');
    panel.innerHTML = `<nav class="jump" aria-label="${t('Context layers')}">${sections.map(sec => `
      <button data-sec="${esc(sec)}" title="${esc(secTitle(sec))}" aria-label="${esc(secTitle(sec))}">${sectionIcon(sec)}</button>`).join('')}</nav>` +
      sections.map(sec => `<h2 class="section" id="sec-${sec.replace(/\W+/g, '-')}">${sectionIcon(sec)}${esc(secTitle(sec))}</h2><div class="layers">${contextLayers.filter(L => L.section === sec).map(L => `
      <button class="layer" data-id="${L.id}">
        <b>${esc(tr(L, 'title'))}</b><span class="n">${fmt(L.count)}</span><span class="era">${esc(tr(L, 'era'))}</span>
      </button>`).join('')}</div>`).join('');
    panel.querySelectorAll('.jump button').forEach(b => b.onclick = () =>
      panel.querySelector(`#sec-${b.dataset.sec.replace(/\W+/g, '-')}`).scrollIntoView({ behavior: 'smooth', block: 'start' }));
    panel.querySelectorAll('.layer').forEach(b => b.onclick = () => setLayer(contextLayers.find(l => l.id === b.dataset.id)));
  } else {
    panel.innerHTML = `<button class="back">${t('All context layers')}</button>
      <h2 class="layer-title">${sectionIcon(activeLayer.section)}${esc(tr(activeLayer, 'title'))}</h2><p class="layer-era">${esc(tr(activeLayer, 'era'))}</p>${layerDetail(activeLayer)}`;
    panel.querySelector('.back').onclick = () => setLayer(null);
    panel.querySelectorAll('.story').forEach(b => b.onclick = () => {
      const n = activeLayer.notes[b.dataset.bag];
      collapsePanelOnPhone();
      flyTo(n.at[0], n.at[1], () => {
        const gid = +b.dataset.bag; // notes are keyed by gid
        if (gid >= 0) pinCard(gid, innerWidth * 0.62, innerHeight * 0.18);
      });
    });
    panel.querySelectorAll('.swatch').forEach(b => b.onclick = () => {
      groupOn[b.dataset.bit] = groupOn[b.dataset.bit] === false;
      setLayer(activeLayer);
    });
  }
}

// The legend's ramp: the shader's stops at 1, about 3.4 and about 11 floors and at 40 (t = 0, 0.33, 0.66, 1 of a log
// scale). Its labels 1, 3, 8, 20, 40+ stand where the same scale puts them (3 at 30%, 8 at 56%, 20 at 81%), each
// shifted left by its own share so the end ones stay inside the bar.
const floorsGradient = () => `linear-gradient(90deg,${THEME.floors[0]} 0%,${THEME.floors[1]} 33%,${THEME.floors[2]} 66%,${THEME.floors[3]} 100%)`;
const floorsScale = () => [1, 3, 8, 20, 40].map(n => {
  const at = (Math.log(n) / Math.log(40) * 100).toFixed(1);
  return `<span style="position:absolute;left:${at}%;transform:translateX(-${at}%)">${n === 40 ? '40+' : n}</span>`;
}).join('');

function layerDetail(L) {
  const groups = L.groups.length > 1 ? `<div class="swatches">${L.groups.map((g, i) => `
    <button class="swatch" data-bit="${g.bit}" aria-pressed="${groupOn[g.bit] !== false}">
      <i style="background:${GROUP_COLORS[i]}"></i><span>${esc(tr(g, 'label'))}</span><span class="n">${fmt(g.count)}</span>
    </button>`).join('')}</div>` : '';
  // One line per story: a building made of several BAG parts carries the same note on each.
  const seenName = new Set();
  const named = Object.entries(L.notes || {}).filter(([, n]) => n.name && n.at && !seenName.has(n.name) && seenName.add(n.name));
  const stories = named.length ? `<h2 class="section">${t('Buildings and their stories')}</h2><ul class="stories">${named.map(([bag, n]) => `
    <li><button class="story" data-bag="${bag}"><b>${esc(tr(n, 'name'))}</b><span>${esc(tr(n, 'story'))}</span></button></li>`).join('')}</ul>` : '';
  return `<div class="layer-detail"><p>${esc(tr(L, 'text'))}</p>${groups}${stories}
    ${L.caveat ? `<p class="caveat">${esc(tr(L, 'caveat'))}</p>` : ''}
    <a href="${L.source.url}" target="_blank" rel="noopener">${esc(tr(L.source, 'label'))}</a></div>`;
}

// The hide-estimates switch: the shader, the count, the legend's totals and the histogram follow, and the
// choice is remembered. Like the unknown-year switch it changes in place, not by rebuilding the legend, so it keeps the keyboard
// focus. It stays live with a period shown alone: that period's estimates leave too.
function setHideEst(v) {
  invalidate();
  hideEst = !!v;
  uniforms.uHideEst.value = hideEst ? 1 : 0;
  try { localStorage.setItem(EST_KEY, hideEst ? 'hidden' : 'shown'); } catch {}
  panel.querySelector('#hide-est')?.setAttribute('aria-pressed', String(hideEst));
  drawHist();   // the legend's numbers follow (syncLegendCounts)
}
// The photo switch: the list loads once, then each tile's flags are written once (addTile marks later tiles); the
// switch itself is one uniform. The choice goes into the URL.
async function setPhotoOnly(v) {
  invalidate();
  photoOnly = !!v;
  switcher.markLayers();
  history.replaceState(history.state, '', photoOnlyHref(location.href, photoOnly));
  if (photoOnly && !photoGids) {
    try {
      photoGids = new Set(await (await fetch(DATA + 'photo-gids.json')).json());
    } catch (e) {
      console.warn('photo-gids.json did not load; the photo switch is off', e);
      photoOnly = false;
      switcher.markLayers();
      history.replaceState(history.state, '', photoOnlyHref(location.href, false));
      return;
    }
    for (const mesh of meshes) {
      const tex = mesh.material.uniforms.uAttr.value;
      markPhotos(tex.image.data, mesh.userData.nB, photoGids, ATTR_FLOATS);
      tex.needsUpdate = true;
    }
  }
  uniforms.uPhotoOnly.value = photoOnly ? 1 : 0;
}
// The Tunnelbanan switch: the lines and stations, remembered and kept in the URL (web/metro.js).
function setMetro(v) {
  metroOn = !!v && !!metroLayer;
  if (metroLayer) metroLayer.group.visible = metroShown();
  if (!metroOn && pinnedStation) pinCard(-1);
  switcher.markLayers();
  try { localStorage.setItem(METRO_KEY, metroOn ? 'on' : 'off'); } catch {}
  history.replaceState(history.state, '', metroHref(location.href, metroOn));
  updateMetro(camera.position.distanceTo(controls.target));
}
// The Boats switch: on by default, remembered per device (web/ferries.js); the loop shows them at Today.
function setBoats(v) {
  boatsOn = !!v;
  switcher.markLayers();
  try { localStorage.setItem(BOATS_KEY, boatsOn ? 'on' : 'off'); } catch {}
}
// The plaques switch: the markers and the pinned card's plaque section, remembered and kept in the URL (web/panel.js).
function setPlaques(v) {
  plaquesOn = !!v && !!plaqueList.length;
  plaqueGroup.visible = plaquesOn;
  switcher.markLayers();
  try { localStorage.setItem(PLAQUE_KEY, plaquesOn ? 'on' : 'off'); } catch {}
  history.replaceState(history.state, '', plaquesHref(location.href, plaquesOn));
  refreshCard();
}
// Estimates are hidden only while the city is coloured by period (the switch lives in that legend).
const estShown = () => !(hideEst && uniforms.uMode.value === MODE.period);

function setLayer(L) {
  invalidate(1600);   // an opening layer's buildings rise and overshoot for about a second (#23)
  if (L) uniforms.uLayerAt.value = performance.now() / 1000;
  activeLayer = L;
  const bits = Array(MAX_GROUPS).fill(-1);
  if (L) L.groups.forEach((g, i) => { if (i < MAX_GROUPS && groupOn[g.bit] !== false) bits[i] = g.bit; });
  uniforms.uGroupBit.value = bits;
  renderPanel(); drawHist();
}

document.querySelector('.modes [data-real]').onclick = () => { if (playing) stopPlay(); setReal(true); };
document.querySelector('.grow-open').onclick = () => openFilm();
document.querySelectorAll('.modes button[data-mode]').forEach(b => b.onclick = () => {
  if (realOn()) setReal(false);
  uniforms.uMode.value = +b.dataset.mode;
  // Only the period legend can show a period alone: any other mode lets go of it, so the map (uMask also applies in
  // Floors), the legend and the count agree.
  if (uniforms.uMode.value !== MODE.period) maskTarget = periods.map(() => 1);
  document.querySelectorAll('.modes button[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const bits = Array(MAX_GROUPS).fill(-1);
  if (activeLayer) activeLayer.groups.forEach((g, i) => { if (groupOn[g.bit] !== false) bits[i] = g.bit; });
  uniforms.uGroupBit.value = bits;
  if (uniforms.uMode.value === MODE.layers && activeLayer) uniforms.uLayerAt.value = performance.now() / 1000;
  // On a phone the sheet opens only when there is a choice to make: a layer to pick. On a desktop a legend the
  // viewer has folded stays folded: only a click on the handle opens it again.
  if (phone.matches && uniforms.uMode.value === MODE.layers && !activeLayer) setCollapsed(false);
  renderPanel(); drawHist();
});

// ---------- Timeline ----------
const hist = document.getElementById('hist');
const hctx = hist.getContext('2d');
const T0 = Math.floor(config.yearMin / 50) * 50, T1 = config.yearMax + 1;
// The from-handle rests just before the oldest building (uniforms.uYearFrom at load): nothing fades, no line.
const FROM_REST = config.yearMin - 1;
// Known years stack by period; area, estimate and period-only dates (histogramEst) stack above them in the estimate
// tone (estColors), and leave while the legend's switch hides them.
const years = Object.entries(config.histogram).map(([y, v]) => [+y, v]);
const yearsEst = Object.entries(config.histogramEst || {}).map(([y, v]) => [+y, v]);
const yearTotal = {};
for (const [y, v] of [...years, ...yearsEst]) yearTotal[y] = (yearTotal[y] || 0) + v.reduce((a, b) => a + b, 0);
const yMax = Math.max(1, ...Object.values(yearTotal));
const xOf = y => (y - T0) / (T1 - T0) * hist.clientWidth;
const yearOf = x => Math.round(T0 + x / hist.clientWidth * (T1 - T0));

function layerGroupsShown() {
  if (uniforms.uMode.value !== MODE.layers || !activeLayer) return [];
  return activeLayer.groups.map((g, i) => ({ ...g, color: GROUP_COLORS[i] })).filter(g => groupOn[g.bit] !== false);
}

// The count follows the range: what the map draws in colour between the two handles (web/count.js).
function visibleCount() {
  const Y = uniforms.uYear.value, Yf = uniforms.uYearFrom.value;
  const shown = layerGroupsShown();
  if (shown.length) return layerCount(shown, Yf, Y);
  // The count's seed paints the total, then every redraw rewrites the span from visibleCount(). While the
  // attributes are still on the wire any count we'd compute reads 0 — an empty city, for minutes on a slow
  // machine. The config can answer for the whole city, with the undated buildings or without them (a choice kept
  // from an earlier visit), so hold that until real counting can start; year and period filters are untouched.
  if (!attrTally) return (config.stats?.buildings ?? 0) - (unknownPref === 'hide' ? config.unknown ?? 0 : 0);
  return cityCount(attrTally, Yf, Y, i => uniforms.uMode.value !== MODE.period || maskTarget[i], unknownPref,
    { est: estShown() });
}

function drawHist() {
  const w = hist.clientWidth, h = hist.clientHeight, dpr = devicePixelRatio;
  hist.width = w * dpr; hist.height = h * dpr;
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  hctx.clearRect(0, 0, w, h);
  const plotH = h - 20, bw = Math.max(1, w / (T1 - T0));
  const Y = uniforms.uYear.value, Yf = uniforms.uYearFrom.value;
  const shown = layerGroupsShown();
  const bar = (y, bh, top, color, on) => {
    hctx.fillStyle = color;
    hctx.globalAlpha = on ? (y <= Yf ? 0.3 : 1) : 0.18;
    hctx.fillRect(xOf(y), top - bh, bw, bh);
  };
  if (shown.length) {
    // Layer mode: the city behind in the look's "Year unknown" colour, the layer's own buildings in its colours.
    for (const [y, v] of years) {
      const bh = Math.sqrt(v.reduce((a, b) => a + b, 0) / yMax) * (plotH - 6);
      bar(y, bh, plotH, THEME.unknown, false);
    }
    // Stack the groups per year; the stack's total height follows sqrt(total), split in proportion.
    const total = {};
    for (const g of shown) for (const [y, c] of Object.entries(g.years)) total[y] = (total[y] || 0) + c;
    const lMax = Math.max(1, ...Object.values(total));
    const stack = {};
    for (const g of shown) for (const [ys, c] of Object.entries(g.years)) {
      const y = +ys, full = Math.sqrt(total[ys] / lMax) * (plotH - 6) * 0.9, bh = full * c / total[ys];
      bar(y, bh, plotH - (stack[y] || 0), g.color, y <= Y);
      stack[y] = (stack[y] || 0) + bh;
    }
  } else {
    // One bar per year, sqrt-scaled by its total, split in proportion: known dates below, estimates above.
    for (const [y, total] of Object.entries(yearTotal)) {
      const full = Math.sqrt(total / yMax) * (plotH - 6);
      let top = plotH;
      for (const [h, est] of [[config.histogram, false], [config.histogramEst || {}, true]]) {
        if (est && !estShown()) continue; // hidden by the legend's switch; the bars keep their scale
        (h[y] || []).forEach((c, i) => {
          if (!c) return;
          const bh = full * c / total;
          const masked = uniforms.uMode.value === MODE.period && !maskTarget[i];
          bar(+y, bh, top, est ? estColors[i] : periods[i].color, !masked && +y <= Y);
          top -= bh;
        });
      }
    }
  }
  const histUi = chromeTokens(THEME_NAME);
  hctx.fillStyle = histUi['--muted'];
  const histFont = chromeKind(THEME_NAME) === 'lab'
    ? getComputedStyle(document.documentElement).getPropertyValue('--mono').trim() || '"JetBrains Mono", ui-monospace, monospace'
    : `${FONT}, sans-serif`;
  hctx.font = `400 11px ${histFont}`;
  const step = w < 500 ? 200 : 100;
  for (let y = Math.ceil(T0 / step) * step; y <= T1; y += step) hctx.fillText(y, Math.min(w - 28, Math.max(0, xOf(y) - 13)), h - 4);
  const ui = chromeTokens(THEME_NAME);
  hctx.fillStyle = chromeKind(THEME_NAME) === 'lab' ? ui['--ui-gold'] : ui['--ink'];
  hctx.fillRect(xOf(Y) - 1, 0, 2, plotH);
  if (Yf > FROM_REST) { hctx.fillStyle = ui['--muted']; hctx.fillRect(xOf(Yf) - 0.5, 0, 1, plotH); }
  if (chromeKind(THEME_NAME) === 'lab') {
    const label = String(Math.floor(Y)), cx = xOf(Y), badgeW = hctx.measureText(label).width + 12;
    const badgeX = Math.max(0, Math.min(w - badgeW, cx - badgeW / 2));
    hctx.fillStyle = ui['--ui-surface'];
    hctx.fillRect(badgeX, plotH - 18, badgeW, 16);
    hctx.strokeStyle = ui['--ui-gold']; hctx.lineWidth = 1;
    hctx.strokeRect(badgeX + 0.5, plotH - 17.5, badgeW - 1, 15);
    hctx.fillStyle = ui['--ui-gold'];
    hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
    hctx.fillText(label, badgeX + badgeW / 2, plotH - 10);
    hctx.textAlign = 'start'; hctx.textBaseline = 'alphabetic';
  }
  drawLandmarks(w);
  placeGrips();
  if (uniforms.uMode.value === MODE.period) syncLegendCounts();
  // The title says what the map shows (web/count.js tallyTitle): "Today" at the end of the timeline rather than a
  // year that reads like a date, a year, a range once the from-handle moves, or the period shown alone.
  const solo = uniforms.uMode.value === MODE.period && maskTarget.filter(Boolean).length === 1 ? periods[maskTarget.indexOf(1)] : null;
  const tally = tallyTitle({ from: Yf, to: Y, start: config.yearMin, end: config.yearMax,
    period: solo && { name: tr(solo, 'label'), from: solo.from, to: solo.to } }, t);
  const yearEl = document.getElementById('year');
  yearEl.textContent = playing || !Number.isInteger(Y) ? String(Math.floor(Y)) : tally.title;
  yearEl.classList.toggle('named', !playing && tally.kind === 'period');
  // A natural finish keeps the dated tally under its arrival note until the next timeline interaction.
  const filmTally = playing || !filmNote.hidden;
  document.getElementById('count').textContent = filmTally
    ? T('ui.film.known', { n: fmt(datedFilmCount()) })
    : fmt(visibleCount());
  if (playing) {
    filmNote.hidden = false;
    filmNote.textContent = T('ui.film.unknown', { n: fmt(unknownFilmCount()) });
  }
  document.getElementById('tally-note').textContent = tally.note && ` · ${tally.note}`;
}

// Landmark labels: the curated buildings with an exact, article-checked year (stockholm.json
// `landmarks`, s03_tiles), the ones that fit drawn at their years in the strip above the bars (web/timeline.js); a click
// on one flies to the building and opens its card. Swedish names in both languages.
let placedLabels = [];
const LABEL_FONT = () => `600 10px ${FONT}, sans-serif`;
function drawLandmarks(w) {
  hctx.font = LABEL_FONT();
  placedLabels = placeLabels(config.landmarks || [], { xOf, width: w, measure: s => hctx.measureText(s).width });
  hctx.textBaseline = 'top';
  for (const L of placedLabels) {
    const on = L.year <= uniforms.uYear.value;
    hctx.globalAlpha = on ? 1 : 0.45;
    hctx.lineWidth = 3;
    hctx.strokeStyle = THEME.ui['--bg'];
    hctx.strokeText(L.name, L.x0, 1);
    hctx.fillStyle = THEME.ui['--ink'];
    hctx.fillText(L.name, L.x0, 1);
    hctx.fillRect(Math.round(xOf(L.year)), 13, 1, 5);
  }
  hctx.globalAlpha = 1;
  hctx.textBaseline = 'alphabetic';
}
function flyToLandmark(L) {
  stopPlay();
  flyTo(L.x, L.z, () => pinCard(L.gid, innerWidth * 0.62, innerHeight * 0.18));
}

// The handles: the pointer drags the nearer one on the canvas; each is also a slider for the keyboard (the grips,
// web/timeline.js stepYear: arrows a year, Shift or Page Up/Down ten, Home/End the ends), with its year, "Today" or
// "No start year" read out.
const grips = { uYearFrom: document.querySelector('.grip-from'), uYear: document.querySelector('.grip-to') };
let handle = null, labelDown = null;
// A press within GRAB_PX of a handle grabs it, even where a landmark's label sits: a handle's knob is the obvious thing
// to take hold of, and a landmark's year is where a handle often stops. Elsewhere a label is a link.
const GRAB_PX = 10;
const labelUnder = (x, y) => {
  const near = Math.min(Math.abs(x - xOf(uniforms.uYearFrom.value)), Math.abs(x - xOf(uniforms.uYear.value)));
  return near > GRAB_PX ? labelAt(placedLabels, x, y) : null;
};
hist.addEventListener('pointerdown', e => {
  // the main button only: a right-press opens the context menu, which can swallow the release and leave a handle
  // following a mouse with no button down
  if (e.button !== 0) return;
  const x = e.offsetX;
  hist.setPointerCapture(e.pointerId);   // a label's release too, wherever it lands
  const label = labelUnder(x, e.offsetY);
  labelDown = label && { L: label, x };
  if (labelDown) return;
  handle = Math.abs(x - xOf(uniforms.uYearFrom.value)) < Math.abs(x - xOf(uniforms.uYear.value)) ? 'uYearFrom' : 'uYear';
  stopPlay(); // first: it rounds the film's year, so a handle set against it is a whole year too
  moveHandle(x);
});
hist.addEventListener('pointermove', e => {
  if (handle && e.pointerType === 'mouse' && !e.buttons) handle = null;   // a release that never arrived
  if (handle) { moveHandle(e.offsetX); return; }
  // over a label the pointer says it is a link (styles.css's ew-resize elsewhere)
  if (!labelDown) hist.style.cursor = e.pointerType === 'mouse' && labelUnder(e.offsetX, e.offsetY) ? 'pointer' : '';
});
hist.addEventListener('pointerup', e => {
  // released on the label it was pressed on, and close to the press: dragged away, it is no click
  if (labelDown && Math.abs(e.offsetX - labelDown.x) < 5 && labelUnder(e.offsetX, e.offsetY) === labelDown.L) {
    flyToLandmark(labelDown.L);
  }
  handle = null; labelDown = null;
});
hist.addEventListener('pointercancel', () => { handle = null; labelDown = null; });
// Dragged back to the timeline's left end, or anywhere before the oldest building, the from-handle rests again.
function setHandle(which, y) {
  invalidate(140);   // a scrub extends the draw window; the buildings change at once (#23)
  y = Math.max(T0, Math.min(config.yearMax, y));
  if (which === 'uYear') uniforms.uYear.value = Math.max(y, uniforms.uYearFrom.value + 1);
  else uniforms.uYearFrom.value = y <= Math.max(T0, FROM_REST) ? FROM_REST : Math.min(y, uniforms.uYear.value - 1);
  drawHist();
}
function moveHandle(x) { setHandle(handle, yearOf(x)); }
function placeGrips() {
  const set = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
  const from = Math.round(uniforms.uYearFrom.value), to = Math.floor(uniforms.uYear.value);
  // every position read before any is written: a write between two reads of the canvas's width forces a layout each
  // frame of Play
  const at = { uYearFrom: xOf(from), uYear: xOf(to) };
  for (const [which, el] of Object.entries(grips)) {
    const v = which === 'uYear' ? to : from, rest = which === 'uYearFrom' && v <= FROM_REST;
    el.style.left = `${rest ? 0 : at[which]}px`;
    el.classList.toggle('rest', rest);
    set(el, 'aria-label', T(which === 'uYear' ? 'timeline.to' : 'timeline.from'));
    // each handle's bounds are the keys' (below): a year apart from the other handle, as in WAI-ARIA's two-thumb slider
    set(el, 'aria-valuemin', String(which === 'uYear' ? from + 1 : FROM_REST));
    set(el, 'aria-valuemax', String(which === 'uYear' ? config.yearMax : to - 1));
    set(el, 'aria-valuenow', String(rest ? FROM_REST : v));
    // a year a landmark on the timeline was finished in says so: "1754, Stockholms slott" (the labels are drawn on
    // the canvas, so the keyboard and a screen reader meet them here)
    const named = (config.landmarks || []).filter(L => L.year === v).map(L => L.name).join(', ');
    set(el, 'aria-valuetext', rest ? T('timeline.none') : v >= config.yearMax ? T('timeline.today')
      : named ? `${v}, ${named}` : String(v));
  }
}
// While a handle has the keyboard its own value is read out on every key; the title and count above say the same, so
// their live region waits until the handle lets go.
const tallyEl = document.querySelector('.tally');
for (const el of Object.values(grips)) {
  el.addEventListener('focus', () => tallyEl.setAttribute('aria-live', 'off'));
  el.addEventListener('blur', () => tallyEl.setAttribute('aria-live', 'polite'));
}
for (const [which, el] of Object.entries(grips)) {
  el.addEventListener('keydown', e => {
    const value = Math.round(uniforms[which].value);
    const to = which === 'uYear';
    const next = stepYear(e.key, { value: !to && value <= FROM_REST ? Math.max(T0, FROM_REST) : value, shift: e.shiftKey,
      min: to ? Math.round(uniforms.uYearFrom.value) + 1 : FROM_REST, max: to ? config.yearMax : Math.round(uniforms.uYear.value) - 1 });
    if (next === null) return;
    e.preventDefault();
    stopPlay();
    setHandle(which, next);
  });
}

// Play: the whole story from 1200 to today. Shift-click or a long press keeps the handle-based start.
let playing = false, playT0 = 0, playStart = 0, pausedFilm = null, filmOrbitFrame = null;
const playBtn = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
const FILM_ASKED = +new URLSearchParams(location.search).get('film') || 0;      // ?film=6 for a short film, seconds
const DURATION = (FILM_ASKED || 30) * 1000;
const filmNote = document.createElement('small');
filmNote.id = 'film-unknown-note';
filmNote.hidden = true;
filmNote.style.fontSize = '12px';
filmNote.setAttribute('aria-live', 'off');
document.getElementById('count').after(filmNote);
let longPressTimer = null, longPressArmed = false, arrivalTimer = null;
playBtn.title = T('ui.film.playHint');
// The colour look's clock follows the bars of its timeline; the film in the real look has one of its own (web/reel.js).
const playYear = t => filmYear(t, config.histogram, T0, config.yearMax);
const playTime = y => filmTimeAtYear(y, config.histogram, T0, config.yearMax);
const unknownFilmCount = () => config.unknown ?? config.stats?.unknown ?? 0;
function datedFilmCount() {
  return countDatedAt(uniforms.uYear.value, config.histogram, config.histogramEst);
}
function showFilmArrival() {
  // the undated buildings fall in one wave from the middle of the view; who asks for less motion has them at once (#25)
  if (!calm.matches) uniforms.uLast.value.set(controls.target.x, controls.target.z, 1);
  invalidate(calm.matches ? 300 : WAVE_S * 1000 + 300);
  clearTimeout(arrivalTimer);
  filmNote.hidden = false;
  filmNote.textContent = T('ui.film.arrival');
  arrivalTimer = setTimeout(() => { filmNote.hidden = true; }, WAVE_S * 1000 + 600);
}
function startPlay(fromHandles = false) {
  const paused = !fromHandles && pausedFilm !== null &&
    (uniforms.uYear.value === pausedFilm.year || uniforms.uYear.value === Math.floor(pausedFilm.year)) ? pausedFilm : null;
  if (paused) uniforms.uYear.value = paused.year;
  else if (!fromHandles) {
    setHandle('uYearFrom', FROM_REST);
    uniforms.uYear.value = T0;
  } else if (uniforms.uYear.value >= config.yearMax) {
    // Preserve the old power-user behaviour: below Today, start at the current handle; from Today,
    // start again just after the from-handle.
    uniforms.uYear.value = Math.max(T0, uniforms.uYearFrom.value + 1);
  }
  pausedFilm = null;
  uniforms.uLast.value.z = 0;
  playing = true;
  // An idle frame sets frameDue to Infinity. Wake the scheduler, or Play stays at its first year forever.
  frameDue = -1;
  playT0 = playTime(uniforms.uYear.value);
  const resumedOrbit = paused ? filmOrbitFrame : null;
  const dx = camera.position.x - controls.target.x, dz = camera.position.z - controls.target.z;
  filmOrbitFrame = {
    azimuth: resumedOrbit?.azimuth ?? controls.getAzimuthalAngle() - filmOrbit(playT0, calm.matches),
    horizontal: Math.hypot(dx, dz),
    orbitT0: paused?.orbitT ?? playT0,
    orbitT: paused?.orbitT ?? playT0,
  };
  playIcon.setAttribute('d', 'M4 2.5h3v11H4zM9 2.5h3v11H9z');
  uniforms.uPlaying.value = 1;
  playBtn.setAttribute('aria-label', T('ui.pause'));
  playBtn.title = T('ui.film.playHint');
  drawHist();
  // Never charge synchronous inversion or initialization to resumed film time.
  playStart = performance.now();
}
function stopPlay(exactYear = false) {
  if (reel) { if (reel.runs) reel.toggle(); return; }
  pausedFilm = exactYear && playing && uniforms.uYear.value < config.yearMax
    ? { year: uniforms.uYear.value, orbitT: filmOrbitFrame?.orbitT ?? playT0 } : null;
  playing = false;
  // A manual pause keeps the exact orbit state for resume; every other stop resets the next film's camera arc.
  if (!exactYear) filmOrbitFrame = null;
  uniforms.uPlaying.value = 0;
  uniforms.uRise.value = 0.01;
  // Only the Play button's pause action needs exact resume and monotonic samples. Handle movements and
  // other cancellations retain the old rounding behavior before they choose a whole year.
  if (!exactYear) uniforms.uYear.value = Math.round(uniforms.uYear.value);
  clearTimeout(arrivalTimer);
  filmNote.hidden = true;
  drawHist();
  playIcon.setAttribute('d', 'M4 2.5v11l9-5.5z');
  playBtn.setAttribute('aria-label', T('ui.play'));
  playBtn.title = T('ui.film.playHint');
  const paused = pausedFilm;
  if (paused) queueMicrotask(() => {
    if (playing || pausedFilm !== paused) return;
    // The snapshot, not this display-only floor, owns resume time and orbit. Deferring the uniform change also lets
    // the pause click finish at its sampled year; wake one idle frame to render the settled display.
    uniforms.uYear.value = Math.floor(paused.year);
    frameDue = -1;
    drawHist();
  });
}
playBtn.onclick = event => {
  if (longPressArmed) { event.preventDefault(); longPressArmed = false; return; }
  if (playing) stopPlay(true);
  else startPlay(event.shiftKey);
};
playBtn.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.shiftKey) return;
  longPressArmed = false;
  longPressTimer = setTimeout(() => { longPressArmed = true; startPlay(true); }, 650);
});
playBtn.addEventListener('pointerup', () => clearTimeout(longPressTimer));
for (const name of ['pointercancel', 'pointerleave']) playBtn.addEventListener(name, () => {
  clearTimeout(longPressTimer);
  longPressArmed = false;
});

// ---------- The film in the real look ----------
// "Watch the city grow": the city as it is, from today back to the two hills and then year by year (web/film.js), on a
// clock (web/reel.js), with a camera, a light and controls of its own. Every house has its moment in it (web/growth.js).
let film = null, reel = null, filmPath = null, filmDust = null, growth = null, growthAsked = null, beforeFilm = null;
const onScreen = new THREE.Vector3();
const askGrowth = () => (growthAsked ??= (async () => {
  if (!STREETS) throw new Error('no streets');
  const [bin, , land] = await Promise.all([fetchGz(`${STREETS}growth.bin.gz`), askAttrs(),
    steady(`${STREETS}fields.avif`).then(r => (r.ok ? r.blob() : Promise.reject(new Error(`fields.avif: ${r.status}`))))]);
  const { n, houses, land: town } = parseGrowth(new Uint8Array(bin)), all = comes(houses, g => readAttrs(attrs, g, config.attrStride).year);
  const texture = (data, w, h, format, type, filter) => {
    const t = new THREE.DataTexture(data, w, h, format, type, THREE.UVMapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, filter, filter);
    t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  const fields = await landTexture(THREE, land, { small: phone.matches, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  renderer.initTexture(fields);
  uniforms.uFields.value = fields;
  uniforms.uComes.value = texture(all, COMES_W, all.length / COMES_W, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter);
  uniforms.uTownMap.value = texture(town, LAND.side, LAND.side, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
  growth = { all, stands: standsBy(all, n), known: standsBy(all.subarray(0, n).filter(v => v < GROWS)) };
})().catch(optional('The land before the town')));
for (const e of ['pointerenter', 'focus']) document.querySelector('.grow-open').addEventListener(e, askGrowth, { once: true });
function openFilm() {
  film ??= makeFilm({ T, lang: () => LANG, building, from: T0, to: config.yearMax, number: fmt,
    era: y => { const p = periods.find(p => y >= p.from && y <= p.to) ?? periods.at(-1); const name = tr(p, 'label').replace(/^\d+\.?\s*[–-]\s*[^\s:]+:?\s*/, ''); return { name: name.charAt(0).toUpperCase() + name.slice(1), color: p.color }; },
    events: () => facts?.list ?? [],
    whenLine: b => b.yearFrom && b.yearTo && b.yearTo > b.yearFrom && b.yflag !== YFLAG.EXACT ? `${b.yearFrom}–${b.yearTo}` : yearLine(b, '', T),
    lands: (gid, b) => (growth ? comesAt(growth.all[gid]) : paceTime(b.year)),
    at(gid, b) {
      onScreen.set(b.x, surfaceAt(b.x, b.z) + b.height, b.z).project(camera);
      return onScreen.z < 1 ? [(onScreen.x + 1) / 2 * innerWidth, (1 - onScreen.y) / 2 * innerHeight] : null;
    },
    toggle() { const over = reel.mode === 'end'; reel.toggle(); if (over) filmPath = {}; frameDue = -1; },
    seek(year) { reel.seek(year); if (filmPath) filmPath = {}; frameDue = -1; },
    close: closeFilm });
  if (ride) endRide();
  stopPlay();
  pinCard(-1); flight = null;
  setReal(true);
  // The film is an afternoon with a clear sky; the light and the weather it found come back with the map.
  beforeFilm = { sun: sunMode, weather: weather.kind, target: controls.target.clone(), eye: camera.position.clone() };
  applySunMode('golden'); weather.set('none');
  setHandle('uYearFrom', FROM_REST); setHandle('uYear', config.yearMax);
  film.show(true);
  reel = makeReel({ seconds: FILM_ASKED || LENGTH_S, calm: calm.matches, end: config.yearMax });
  filmPath = {};
  uniforms.uLast.value.z = 0;
  askGrowth().then(() => { reel?.begin(); frameDue = -1; });
  playing = true; frameDue = -1;
}
function closeFilm() {
  if (!film?.open) return;
  const { sun, weather: kind, target, eye } = beforeFilm, led = !!filmPath;
  reel = null; playing = false; filmPath = null;
  film.show(false);
  filmDust?.dispose(); filmDust = null;
  uniforms.uPlaying.value = 0; uniforms.uRise.value = 0.01;
  uniforms.uFilm.value.x = 0; uniforms.uTown.value.x = 0;
  setHandle('uYearFrom', FROM_REST); setHandle('uYear', config.yearMax);
  applySunMode(sun); weather.set(kind);
  // Nobody took the camera: it goes back to where the film found it.
  if (led && !calm.matches) flight = { t0: performance.now(), dur: 1400, fromT: controls.target.clone(), toT: target, fromP: camera.position.clone(), toP: eye };
  else if (led) { controls.target.copy(target); camera.position.copy(eye); controls.update(); }
  invalidate(1600);
  document.querySelector('.grow-open').focus({ preventScroll: true });
}
// The camera eases from where it is onto the film's path; a hand on the map takes it back for good.
function stepFilmPath(t, now) {
  if (!filmPath) return;
  if (!filmPath.from) {
    const off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off);
    filmPath.from = { x: controls.target.x, z: controls.target.z, dist: s.radius, az: THREE.MathUtils.radToDeg(s.theta), el: 90 - THREE.MathUtils.radToDeg(s.phi) };
    filmPath.at = now;
  }
  const p = pathAt(calm.matches ? stillAt(t) : t, innerWidth / innerHeight), k = calm.matches ? 1 : Math.min(1, (now - filmPath.at) / 3200), e = k * k * (3 - 2 * k), f = filmPath.from;
  p.az += 360 * Math.round((f.az - p.az) / 360);
  for (const q of ['x', 'z', 'az', 'el']) p[q] = f[q] + (p[q] - f[q]) * e;
  p.dist = Math.exp(Math.log(f.dist) + (Math.log(p.dist) - Math.log(f.dist)) * e);
  const az = THREE.MathUtils.degToRad(p.az), up = THREE.MathUtils.degToRad(p.el);
  // Over hill and valley the camera glides: the ground under its target is felt through half a second or so.
  const land = surfaceAt(p.x, p.z);
  filmPath.y = calm.matches ? land : filmPath.y === undefined ? controls.target.y : filmPath.y + (land - filmPath.y) * (1 - Math.exp(-Math.max(0, now - filmPath.was) / 700));
  filmPath.was = now;
  controls.target.set(p.x, filmPath.y, p.z);
  camera.position.set(p.x + p.dist * Math.cos(up) * Math.sin(az), controls.target.y + p.dist * Math.sin(up), p.z + p.dist * Math.cos(up) * Math.cos(az));
  controls.update();
}
canvas.addEventListener('pointerdown', () => { filmPath = null; });
canvas.addEventListener('wheel', () => { filmPath = null; }, { passive: true });
// ---------- The digital tour ----------
// The city's best-known places one after another in the real look (web/guide.js, web/data/guide.json), from the button on
// the map or by ?tour=<id>. It has the camera while it runs; a hand on the map takes it, and Play gives it back.
let guide = null, guideAsked = null, beforeGuide = null;
const askGuide = () => (guideAsked ??= getJson('data/guide.json').then(stops => {
  guide = makeGuide({ T, lang: () => LANG, esc, stops, calm: () => calm.matches,
    view() {
      const off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off);
      return { x: controls.target.x, z: controls.target.z, up: controls.target.y - surfaceAt(controls.target.x, controls.target.z), dist: s.radius, az: THREE.MathUtils.radToDeg(s.theta), el: 90 - THREE.MathUtils.radToDeg(s.phi) };
    },
    // Over hill and valley it glides: the ground under it is felt through half a second or so.
    put(v, room) {
      const land = surfaceAt(v.x, v.z), now = performance.now(), jump = !(now - beforeGuide.was < 400);
      beforeGuide.land = jump ? land : beforeGuide.land + (land - beforeGuide.land) * (1 - Math.exp(-(now - beforeGuide.was) / 600));
      beforeGuide.was = now;
      const [at, eye] = stand(v, beforeGuide.land, { aspect: innerWidth / innerHeight, fov: camera.fov, ...room });
      controls.target.fromArray(at); camera.position.fromArray(eye);
    },
    light(mode) { applySunMode(mode); invalidate(900); },
    act(name) { if (name === 'tram') boarding.open(); else loadLifts().then(() => rideLift(name)).catch(optional('The cable car and the funicular')); },
    closed() {
      applySunMode(beforeGuide.sun); weather.set(beforeGuide.weather);
      invalidate(1200);
      document.querySelector('.guide-open').focus({ preventScroll: true });
    } });
}).catch(e => { guideAsked = null; throw e; }));
async function openGuide(id = '') {
  await askGuide();
  if (guide.open) return;
  if (ride) endRide();
  closeFilm(); stopPlay(); opening.stop();
  pinCard(-1); flight = null;
  setReal(true);
  beforeGuide = { sun: sunMode, weather: weather.kind, was: 0, land: 0 };
  applySunMode('golden'); weather.set('none');
  setHandle('uYearFrom', FROM_REST); setHandle('uYear', config.yearMax);
  guide.show(id);
  loadLifts().catch(() => {});           // the funicular and the cable car are two of its sights
  frameDue = -1;
}
{
  const b = document.querySelector('.guide-open'), ask = () => askGuide().catch(() => {});
  for (const e of ['pointerenter', 'focus']) b.addEventListener(e, ask, { once: true });
  b.onclick = () => openGuide().catch(optional('The digital tour'));
}
canvas.addEventListener('pointerdown', () => guide?.hold());
canvas.addEventListener('wheel', () => guide?.hold(), { passive: true });
// Half the width and half the depth of every building of the tiles that are in, by its id.
function footprints() {
  const out = new Map();
  for (const m of tileMsgs) {
    const { box } = m;
    if (!box) continue;
    for (let i = 0; i < m.nB; i++) out.set(m.attr[ATTR_FLOATS * i + 3], [-(box[4 * i] + box[4 * i + 2]) / 20, -(box[4 * i + 1] + box[4 * i + 3]) / 20]);
  }
  return out;
}
// Where dust can rise: every building that falls.
function raiseDust() {
  if (filmDust || !attrs) return;
  film.know();
  if (!growth || calm.matches) return;
  const rows = [], sides = footprints();
  for (let g = 0; g < config.stats.buildings; g++) {
    if (growth.all[g] >= GROWS) continue;
    const b = readAttrs(attrs, g, config.attrStride);
    if (Math.hypot(b.x, b.z) <= FILM_REACH) rows.push([b.x, surfaceAt(b.x, b.z), b.z, growth.all[g], g, ...(sides.get(g) ?? [6, 6])]);
  }
  filmDust = makeDust({ THREE, uniforms, rows });
  scene.add(filmDust.mesh);
}
// Once a frame while the film is open: its clock, what the shaders and the camera take from it, and its screen.
function stepReel(now, dt) {
  const u = uniforms, over = reel.step(Math.min(dt, 0.25)), { t, fall, falls, mode } = reel;
  playing = reel.runs;
  u.uPlaying.value = +playing;
  u.uYear.value = reel.year;
  // Without its data the film is the plain one: the dated houses alone, by their years, and the others in one wave at the end.
  u.uRise.value = calm.matches ? 0.01 : Math.max(2, paceYear(t + 1 / falls, config.yearMax) - paceYear(t, config.yearMax));
  const on = growth && mode !== 'end' ? 1 : 0;
  if (mode !== 'wait' || !on) stepFilmPath(mode === 'back' || mode === 'wait' ? 0 : t, now);
  u.uFilm.value.set(on, fall, falls, THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) / 2600, 0.4, 1.8));
  // The town's clock is its map's; over the last share of the film today's own land comes back.
  u.uTown.value.set(on, t * CLOCK, reel.year, THREE.MathUtils.smoothstep(t, 0.86, 0.985));
  raiseDust();
  filmDust?.step(u.uReal.value > 0.5 && !!on);
  film.step({ now, t, y: reel.year, mode, known: growth ? growth.known(t) : datedFilmCount(), stands: growth?.stands(t) });
  if (!over) return;
  drawHist();
  if (!growth) showFilmArrival();
}

// ---------- Buildings without a year ----------
// Left alone they stand at "Today" and leave whenever the map shows the past: during Play, with the timeline dragged
// back, or with the from-handle moved (web/unknown.js unknownShown). The legend's "Year unknown" row has a switch,
// "Show", that always reads what the map does now: on while they stand, off while they are gone. Flipped, it turns
// off what is on and on what is off, and that choice ('show' or 'hide') then holds at every year and is remembered
// on the device. With a period shown alone they are hidden like every other period, and the switch
// reads off and is disabled. stepUnknown eases uShowUnknown towards what unknownShown says every frame, and the
// vertex shader sinks them into the ground and raises them again like a context layer: out in half a second, so the
// film starts on an empty city, back in the layer's own 0.88 s. A period picked alone takes them away and brings them
// back at once, as it does the other periods; so does a viewer who asks for less motion. The count takes them in
// where they are drawn, and only at "Today" (web/count.js), so a flip redraws it.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// The first look's glide (web/opening.js). A language or a debugging flag in the address asks for no other place.
const opening = makeOpening({ asked: !location.search.replace(/^\?(lang=\w+)?$/, '') && !location.hash && !calm.matches });
for (const e of ['pointerdown', 'wheel', 'keydown']) addEventListener(e, () => opening.stop(), { capture: true, passive: true });
const store = () => localStorage;
let unknownPref = readPref(store);
function unknownNow() {
  const solo = !maskTarget.every(Boolean);
  return { solo, shown: unknownShown({ from: uniforms.uYearFrom.value, to: uniforms.uYear.value, start: config.yearMin,
    end: config.yearMax, playing, pref: unknownPref, solo }) };
}
uniforms.uShowUnknown.value = unknownNow().shown ? 1 : 0; // a visitor who chose "hide" never sees them sink at load
let unknownSolo = false, unknownWas = null;
function stepUnknown(dt) {
  const { shown, solo } = unknownNow();
  const u = uniforms.uShowUnknown;
  // A target switch can be the only change on an idle map. Wake it and render the whole eased transition;
  // solo and reduced-motion switches snap, so they need just this frame.
  if (unknownWas !== null && (shown !== unknownWas || solo !== unknownSolo)) {
    invalidate(calm.matches || solo !== unknownSolo ? 0 : 1000);
    frameDue = -1;
  }
  if (uniforms.uFilm.value.x > 0.5) u.value = 1;      // every house has its moment in the film: none sinks before it, none rises after
  else if (solo !== unknownSolo || calm.matches) u.value = shown ? 1 : 0;
  else u.value = easeShown(u.value, shown, uniforms.uLast.value.z > 0.5 ? dt * UNKNOWN_IN_S / WAVE_S : dt);
  if (u.value >= 1 || !shown) uniforms.uLast.value.z = 0;
  if (shown !== unknownWas || solo !== unknownSolo) syncUnknownSwitch();
  unknownSolo = solo; unknownWas = shown;
}
// The switch changes in place, not by rebuilding the legend, so it keeps the keyboard focus.
function syncUnknownSwitch() {
  const sw = panel.querySelector('.swatch.unknown button.switch');
  if (!sw) return;
  const { shown, solo } = unknownNow();
  sw.setAttribute('aria-pressed', String(shown));
  if (solo) sw.setAttribute('aria-disabled', 'true');
  else sw.removeAttribute('aria-disabled');
  const hint = panel.querySelector('.unknown-hint');
  if (hint) hint.textContent = t(unknownHint(unknownPref, solo));
}
function flipUnknown() {
  const now = unknownNow();
  if (now.solo) return; // disabled: a period is shown alone
  unknownPref = prefAfterClick({ ...now, pref: unknownPref });
  writePref(store, unknownPref);
  syncUnknownSwitch();
  drawHist(); // the count follows the map
}

// ---------- Facing north ----------
// The compass next to Look and About (index.html .north-open, web/north.js). A press, or the N key, faces the map north
// on that frame, wherever it was: only the azimuth changes, the camera moves round the place at its own height and
// distance, so the place, the zoom and the tilt stay. It also ends a flight and a ride, which both hold the camera.
// The controls' inertia (damping) is stopped at the press, so a fling just before cannot carry on past north. The
// needle follows the azimuth on every frame it changes (stepNeedle); the hero view and flights move the camera as
// before, and the needle simply follows.
const northBtn = () => document.querySelector('.north-open');
// The compass is one module (web/north.js): bind once, snap on the press, needle follows the real bearing. Rebuilt
// so it works on the first click and the fiftieth — the earlier lives were a turn-state machine that could stick
// and a handler bound to a button the header redraw ate; both are gone, and the boot smoke clicks the button 3x
// with real input on every push so the behaviour is contracted, not hoped for.
const north = makeNorth({
  camera, controls,
  endHolds: () => { if (ride) endRide(); flight = null; },   // the ride/flight owns the camera; a press asks for it
  typingIn: t => typingIn(t),
});
const faceNorth = north.snap;
// + and - zoom (= and _ too, the same keys unshifted), as the arrows pan and Shift + arrows turn (the audit's finding 9).
function zoomBy(k) {
  if (ride) return;   // the ride keeps its own distance behind the tram
  flight = null;
  hand.zoomTo(k);
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
  if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(0.8); }
  else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1.25); }
});
// The map takes the keyboard too (the audit's finding 1): Tab reaches it, a cross marks the middle of the screen while
// it has the keyboard, and Enter pins the building there, as a click would.
canvas.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.repeat || postcard.on) return;
  e.preventDefault();                      // or the Enter would also press the card's close button, focused by now
  const x = innerWidth / 2, y = innerHeight / 2, gid = pick(x, y);
  if (gid >= 0) pinCard(gid, x, y);
});

// ---------- Postcard ----------
// The camera button next to north, or P (web/postcard.js): the page steps aside, the map can still be moved to frame
// the shot, and Save makes a picture with a filter and the stamp (the site, and the data's credit line in the page's
// language: the CC BY sources ask for it). drawShot draws the frame without what only belongs to this visit's use of
// the map: the hover tint, the pinned building's tint and outline, a search pick drawn whatever the map's settings say
// (uForce: without its tint, outline and note, a 1970s block would stand unexplained in the city of 1850), a
// walk's route and discs and a quest's circle. The street names, and the plaques and the metro when they are switched
// on, stay: they are the map. Only the drawing leaves them out, so closing the postcard has nothing to put back; the
// loop draws with it while the postcard is open, so the screen shows what the picture will. For the Poster
// (web/poster.js) the frame goes through the poster pass, which prints it in the look's inks: those of the mode on
// screen, with the sky as the weather has it.
const postcardBtn = document.querySelector('.postcard-open');
const posterPass = makePosterPass(THREE, renderer);
const posterMode = () => (uniforms.uMode.value === MODE.floors ? 'floors' : uniforms.uMode.value === MODE.layers ? 'layers' : 'period');
function drawShot(kind = postcard.filter) {
  const hover = uniforms.uHover.value, selected = uniforms.uSelected.value, forced = uniforms.uForce.value;
  const outlined = highlight.mesh.visible, walk = walkGroup.visible, circle = ring.visible;
  uniforms.uHover.value = -1; uniforms.uSelected.value = -1; uniforms.uForce.value = -1;
  highlight.mesh.visible = false; walkGroup.visible = false; ring.visible = false;
  castShadows();                                        // of what the shot shows: a building left out leaves no shadow behind
  if (kind === 'poster') {
    uniforms.uSnowEven.value = 1;
    posterPass.render(() => renderer.render(scene, camera), posterInks({ theme: THEME, sky: skyNow(), mode: posterMode(),
      groups: GROUP_COLORS, snow: uniforms.uSnow.value > 0 ? snowInk(THEME) : null }));
    uniforms.uSnowEven.value = 0;
  } else renderer.render(scene, camera);
  uniforms.uHover.value = hover; uniforms.uSelected.value = selected; uniforms.uForce.value = forced;
  highlight.mesh.visible = outlined; walkGroup.visible = walk; ring.visible = circle;
}
// The poster's band names the stadsdel under the middle of the view: that of the building nearest the point the camera
// looks at (the middle of the screen), within 1.5 km, so open water further out gives the year alone. The buildings'
// places come from attrs.bin, read once; the districts are fetched with the first poster as with the first card, and
// the answer is kept until the point moves by 5 m (the preview asks every frame).
let posterXZ = null, posterAt = null, posterPlace = '';
function placeNow() {
  if (!config.districts) return '';
  districtOf(0);
  if (!districtBytes) return '';
  const t = controls.target;
  if (posterAt && Math.hypot(t.x - posterAt[0], t.z - posterAt[1]) < 5) return posterPlace;
  if (!posterXZ) {
    if (!attrs) return posterPlace;   // the attributes come after the map; the place follows them
    const n = Math.floor(attrs.byteLength / config.attrStride);
    posterXZ = new Float32Array(2 * n);
    for (let g = 0; g < n; g++) {
      posterXZ[2 * g] = attrs.getFloat32(g * config.attrStride + 12, true);
      posterXZ[2 * g + 1] = attrs.getFloat32(g * config.attrStride + 16, true);
    }
  }
  const g = nearestIndex(posterXZ, t.x, t.z, i => districtBytes[i] > 0, 1500);
  posterAt = [t.x, t.z];
  posterPlace = g >= 0 ? config.districts[districtBytes[g] - 1] : '';
  return posterPlace;
}
const postcard = mountPostcard({ button: postcardBtn, bar: document.querySelector('.postcard-bar'), renderer, draw: drawShot,
  T: () => T, credit: () => cornerParts(config.attribution, LANG).map(p => p.text), typingIn,
  look: () => ({ font: THEME.font, ink: THEME.ui['--ink'], panel: THEME.ui['--panel'] }),
  poster: () => ({ place: placeNow(), year: posterYear(uniforms.uYear.value, config.yearMax),
    colours: posterColours(THEME, skyNow()) }),
  // not over a history scene, which has the screen (and its own Escape)
  canOpen: () => !document.body.classList.contains('scene-on'),
  // The growth film stops at the year on screen: its pause button is out of sight in the postcard, and the visitor
  // frames the city of that year (a history scene's year.set stops it the same way).
  onOpen: () => { if (playing) stopPlay(); } });

// ---------- Boat tooltips ----------
// A boat says which line it is, where the line goes and which way it is heading (web/ferries.js boatInfo, in the
// page's language), in its tooltip (web/boat-tip.js, mounted with the card): with a mouse while it is under the pointer
// (the loop: it wins over the building behind it, whose hover tint and card stay away; the cursor stays as it is, as a
// click on a boat opens nothing), on a touch screen when it is tapped (boatTap). Only while the boats show, and never
// in a quest, while a walk's start is being picked or with a postcard framed, where a click on the map means something
// else. The pick pass cannot see the boats, so web/ferries-layer.js hitAt finds them on the screen.
const boatsTakePointer = () => !!ferries?.visible && !quest && !pickingStart && !postcard.on;
const boatUnderPointer = (x, y) => (boatsTakePointer() ? ferries.hitAt(x, y, canvas.clientWidth, canvas.clientHeight) : null);
// The metro station whose ring a click at (x, y) opens, or null (the click handler's, and the loop's: no boat's
// tooltip where a click would open a station).
const stationUnder = (x, y) => (metroOn && !quest && !cardsLocked()
  ? metroLayer.stationAt(x, y, canvas.clientWidth, canvas.clientHeight) : null);
// Whether the building under (x, y) stands in front of the thing drawn at camera depth `depth` there. hitAt finds the
// thing by its outline on the screen, whatever stands before it, while the hull or the tram is drawn depth-tested, so
// a building in front hides it: the pick pass is asked again with the camera's far plane drawn in to that depth on
// that pixel, and finds the building only when its wall is nearer. Exact where the buildings are drawn (relief,
// cuts), at the cost of a second 1x1 pick while a boat or a tram and a building share the pointer.
function buildingInFront(depth, x, y) {
  const far = camera.far;
  if (!(depth > camera.near)) return false;   // its near side at the camera: nothing stands before it
  camera.far = Math.min(far, depth);          // pick's view offset updates the projection with it
  const gid = pick(x, y);
  camera.far = far;
  camera.updateProjectionMatrix();
  return gid >= 0;
}
// The boat the pointer is on at (x, y), where the pick pass found building gid (-1 for none): the boat under it, unless
// that building stands in front of it; else null.
function boatOver(x, y, gid) {
  const boat = boatUnderPointer(x, y);
  return boat && (gid < 0 || !buildingInFront(ferries.depthAt(boat.k, x, y, canvas.clientWidth, canvas.clientHeight), x, y))
    ? boat : null;
}
// Trams take the pointer as the boats do, and only while they show, never in a quest, while a walk's start is being
// picked or with a postcard framed, where a click on the map means something else. Unlike a boat, a tram's own place
// is a point on the street, so hitAt raycasts the instanced meshes: the tram under the pointer, unless a building in
// front of it hides it.
const tramsTakePointer = () => !!trams?.group.visible && !quest && !pickingStart && !postcard.on;
// A tram is 2.3 m wide, a few pixels at a street's distance: the pointer a pixel or two off one misses, and the ray
// goes on through the city with only a tram's body to stop it. So the search tries the pointer first, then a ring at
// 3 px and one at 5 px, and takes the nearest tram the occluder test lets through: 17 rays, and only when the ray at
// the pointer found nothing. The test is a 1x1 render of the city, so a tram found twice is tested once and a pile of
// hidden trams over one building edge ends the search after three: no tooltip is the safe way to be wrong.
const TRAM_RING = [[0, 0]];
for (const r of [3, 5]) for (let i = 0; i < 8; i++) {
  const a = i * Math.PI / 4;
  TRAM_RING.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]);
}
function tramOver(x, y, gid) {
  if (!tramsTakePointer()) return null;
  const w = canvas.clientWidth, h = canvas.clientHeight, tested = new Set();
  let picks = 0;
  for (const [dx, dy] of TRAM_RING) {
    const tram = trams.hitAt(x + dx, y + dy, w, h);
    if (!tram || tested.has(tram.k)) continue;
    tested.add(tram.k);
    // hitAt raycasts the tram meshes through buildings, so most hits are trams a building hides: the occluder test
    // below is what keeps the tooltip honest, and it also means the tooltip only appears on a tram you can see
    // (13 of 13 sampled hit points were hidden trams, 2026-11-03).
    if (gid < 0 || !buildingInFront(tram.depth, x + dx, y + dy)) return tram;
    if (++picks >= 3) return null;
  }
  return null;
}
// A tap: on a phone the tooltip is a sheet where the building card's would be, so a pinned card closes first.
function boatTap(boat, x, y) {
  if (phone.matches) pinCard(-1);
  boatTip.tap(boat, x, y);
}
// The same for a tram.
function tramTap(tram, x, y) {
  if (phone.matches) pinCard(-1);
  tramTip.tap(tram, x, y);
}
// Every few frames: a tapped boat's tooltip follows it (its direction turns at a pier) and goes when the boat sails off
// the screen or out of sight, or the boats hide; a hovered one goes with the boats. A tram's never follows: it is a
// point on the street, and it goes when the trams do.
function stepTramTip() {
  if (tramTip.shown && !tramsTakePointer()) tramTip.hide();
}
// ---------- Riding a tram ----------
// Nobody drives: the visitor gets into a tram that is out there now, where ZET's live feed has it (or the timetable,
// and the page says which), and sees the city from its seats (web/passenger.js), hung from the very frame the car is
// drawn with. The way in is the button on the map (web/boarding.js) or a tram's own sheet; the way out is Izađi or
// Escape, and the map's camera is put back exactly where it was. A drag turns the head; V or the seat button changes
// places; a click on a building opens its card, for the ride is also the map: which house that is, and how old.
const RIDE_GONE_MS = 12000;   // a tram the layer stops drawing (a trip that ended) ends its ride after this long
const RIDE_FOG = 900;         // metres the fog is measured from while riding: 15 m would grey out the street ahead
const RIDE_IN_MS = 1700, RIDE_DARK_MS = 320;   // the way down to the tram, and the blink as its doors shut
const rideExit = document.getElementById('ride-exit');
const rideSound = makeRideSound();
const radio = makeRadio({ changed: s => { hud.radio(s); invalidate(); } });
// ZET's file has white for most lines: the badge then wears the trams' own blue.
const lineInk = c => (c && !/^#?f{3,6}$/i.test(c) ? c : '#1450b4');
const RIDE_WEATHER = { none: 'rain', rain: 'snow', snow: 'none' };
const hud = makeRideHud({ T, stations: STATIONS, on: {
  seat: () => sitNext(),
  pace: () => hud.pace(ride?.lift?.faster?.()),
  sound: () => { rideSound.set(!rideSound.on); hud.sound(rideSound.on); },
  weather: () => { looks.atmospheres.set(RIDE_WEATHER[weather.kind] ?? 'none'); hud.weather(weather.kind); },
  station: id => radio.play(id),
} });
document.body.append(hud.el);
hud.hide();
const rideFrame = document.createElement('div');   // the lens: its corners fall off a little, and it blinks at the door
rideFrame.className = 'ride-frame';
rideFrame.hidden = true;
document.body.append(rideFrame);
const rideLook = makeLook(canvas, { moved: () => invalidate() });
let ride = null;
// A place in what one rides, by its name: the tram's own (web/passenger.js) or a lift's (web/lifts.js).
const placeIn = name => (ride?.lift ? ride.lift.place(name) : PLACES[name]);
function sitNext() { const order = ride?.lift?.order ?? ORDER; sitAt(order[(order.indexOf(ride?.place) + 1) % order.length]); }
// The four ways uphill and down again, as the sheet offers them.
const LIFTS = {
  sljeme: () => ropeway && cabinLift(ropeway, ropewayData, { T }), 'sljeme-down': () => ropeway && cabinLift(ropeway, ropewayData, { top: true, T }),
  funicular: () => funicular && carLift(funicular, { T }), 'funicular-down': () => funicular && carLift(funicular, { top: true, T }),
};
// Where one stands on getting out: at the top looking over the town, at the bottom looking up; [from, at], metres over the ground.
const OUT = { sljeme: [[-2085, 70, -9330], [-2235, 14, -9560]], 'sljeme-down': [[560, 60, -5190], [440, 14, -5330]], funicular: [[-255, 34, -100], [-318, 6, -165]], 'funicular-down': [[-270, 26, -20], [-318, 6, -100]] };
function rideLift(id) {
  if (ride) return;
  stepLifts();                         // where they are at this moment, though the map may have rested
  const lift = LIFTS[id]?.();
  if (!lift) return;
  lift.step(0);
  startRide({ lift, id });
}
function startRide(tram) {
  const lift = tram?.lift ?? null;
  if (ride || (!lift && (tram?.trip === undefined || !trams?.on))) return;
  flight = null;                       // a flight owns the camera until it lands; the ride takes it now
  if (playing) stopPlay();
  pinCard(-1);
  const from = { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, real: realOn() };
  ride = {
    lift, id: tram.id,                 // the cable car or the funicular, and then no trip
    trip: tram.trip,                   // what the layer's list is looked up by: the feed may move it between frames
    from,                              // where the ride gives the camera back, and the look the map had
    at: performance.now(), inside: calm.matches,
    place: null, free: [], head: makeHead(), course: null,
    gone: 0, seen: { gid: -1, at: 0 }, told: '',
  };
  controls.enabled = false;
  controls._sphericalDelta.set(0, 0, 0);   // a drag's glide must not start the ride off course
  controls._panOffset.set(0, 0, 0);
  document.body.classList.add('riding');
  rideExit.hidden = false;
  hud.show(); hud.sound(rideSound.on); hud.weather(weather.kind); hud.radio(radio);
  rideFrame.hidden = false;
  tramTip.hide();   // the sheet's own click hides it too; this covers a ride started any other way
  uniforms.uHover.value = -1; card.hidden = true;
  if (!from.real) setReal(true);
  if (!lift) trams.ride(ride.trip)?.catch(() => {});
  hud.pace(lift?.kind === 'cabin' ? 1 : 0);
  sitAt((lift?.order ?? ORDER)[0]);
  rideSound.start();
  hud.tip(T(lift?.kind === 'cabin' ? 'ui.lift.tip' : phone.matches || coarse.matches ? 'ui.ride.tip.touch' : 'ui.ride.tip'), 9000);
}
// Take another place: a seat by a window, behind the driver, the aisle, or a look at the tram from outside.
function sitAt(place) {
  const p = ride && placeIn(place);
  if (!p) return;
  ride.place = place;
  ride.free = ride.lift ? [] : freeFor(place);
  if (!ride.lift) trams?.eyeIn(p.s, p.x);
  rideLook.start(p.yaw, p.pitch);
  if (ride.inside && !calm.matches) blink();
  hud.seat(place);
  invalidate();
}
function blink() { rideFrame.classList.remove('blink'); void rideFrame.offsetWidth; rideFrame.classList.add('blink'); }
// A lift is at the other end: out, and there one stands.
function landRide() {
  const [from, at] = OUT[ride.id].map(([x, up, z]) => new THREE.Vector3(x, surfaceAt(x, z) + up, z));
  ride.from.pos.copy(from); ride.from.target.copy(at);
  endRide();
}
function endRide(gone = false) {
  if (!ride) return;
  const { pos, target, fov, real } = ride.from;
  ride = null;
  rideLook.stop();
  rideSound.stop();
  radio.off();
  trams?.ride(null);
  weather.cabin(null);
  if (eye.reset()) syncDaylight();
  rideExit.hidden = true;
  hud.hide();
  rideFrame.hidden = true;
  rideFrame.classList.remove('blink');
  document.body.classList.remove('riding');
  pinCard(-1);
  if (!real) setReal(false);
  camera.fov = fov;
  camera.up.set(0, 1, 0);
  camera.position.copy(pos);
  controls.target.copy(target);
  camera.updateProjectionMatrix();
  controls._sphericalDelta.set(0, 0, 0);
  controls._panOffset.set(0, 0, 0);
  controls.enabled = true;
  controls.update();
  if (gone === true) boarding?.open();   // the last stop: everyone out, and here are the trams that go on
}
const rideEye = new THREE.Vector3(), rideDir = new THREE.Vector3(), rideUp = new THREE.Vector3(), rideMid = new THREE.Vector3();
// The view from outside: a turn about the tram's middle, its course eased so a bend swings the street and not the eye;
// a house in the way brings it closer.
function besideTram(pose, dt) {
  const f = pose.sections[2] ?? pose.sections[0], course = Math.atan2(f.fz, f.fx);
  ride.course = ride.course === null || calm.matches ? course : ride.course + Math.atan2(Math.sin(course - ride.course), Math.cos(course - ride.course)) * (1 - Math.exp(-dt / 0.6));
  const yaw = ride.course - rideLook.at.yaw, pitch = Math.min(0.5, rideLook.at.pitch), back = 23 * rideLook.at.zoom;
  rideDir.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
  rideMid.set(f.x, f.y + 2.0, f.z);
  let far = back;
  for (let d = 5; d <= back; d += 1.5) {
    const x = rideMid.x - rideDir.x * d, z = rideMid.z - rideDir.z * d, y = rideMid.y - rideDir.y * d;
    if (life?.solid && y < surfaceAt(x, z) + life.solid.over(x, z)) { far = d - 1.5; break; }
  }
  ride.far = ride.far === undefined ? far : ride.far + (far - ride.far) * (1 - Math.exp(-dt / 0.25));
  rideEye.copy(rideMid).addScaledVector(rideDir, -ride.far);
  rideEye.y = Math.max(rideEye.y, surfaceAt(rideEye.x, rideEye.z) + 0.9);
  rideUp.set(0, 1, 0);
}
function stepRide(dt, now = performance.now()) {
  const lift = ride.lift;
  if (!lift && !trams?.on) { endRide(); return; }        // the trams left the map (a year in the past): so does the ride
  if (lift?.arrived()) { landRide(); return; }
  const o = lift ? lift.step(dt) : trams.list.find(t => t.trip === ride.trip);
  if (!o?.pose) {
    // A trip that ended, or one the feed dropped: hold the last view, then give the camera back.
    if (!ride.gone) { ride.gone = now; hud.tip(T('ui.ride.last'), RIDE_GONE_MS); }
    if (now - ride.gone > RIDE_GONE_MS) endRide(true);
    return;
  }
  ride.gone = 0;
  rideLook.step(dt);
  const place = placeIn(ride.place), f0 = o.pose.sections[place.s], v = o.speed || 0;
  const head = ride.head.step({ dt, now, speed: lift ? Math.min(v, 1.5) : v, forward: [f0.fx, f0.fy, f0.fz], along: lift ? 0 : o.d, still: calm.matches });
  if (place.out || !ride.inside) besideTram(o.pose, dt);
  else {
    const e = eyeOf(o.pose, lift ? place : ride.place, rideLook.at, head);
    rideEye.fromArray(e.eye); rideDir.fromArray(e.dir); rideUp.fromArray(e.up);
  }
  let fov = fovFor(place.fov * (place.out ? 1 : rideLook.at.zoom), camera.aspect);
  if (!ride.inside) {
    // Down from the map to the tram's side, a blink, and in.
    const t = (now - ride.at) / RIDE_IN_MS, k = Math.min(1, t), s = k * k * k * (k * (6 * k - 15) + 10);
    rideEye.lerpVectors(ride.from.pos, rideEye, s);
    rideDir.copy(rideMid).lerp(ride.from.target, Math.max(0, 1 - 1.6 * s)).sub(rideEye).normalize();
    rideUp.set(0, 1, 0);
    fov = ride.from.fov + (46 - ride.from.fov) * s;
    if (t > 1 - RIDE_DARK_MS / RIDE_IN_MS && !ride.dark) { ride.dark = true; blink(); }
    if (t >= 1) { ride.inside = true; rideLook.start(place.yaw, place.pitch); }
  }
  camera.position.copy(rideEye);
  camera.up.copy(rideUp);
  controls.target.copy(rideEye).addScaledVector(rideDir, 60);
  camera.lookAt(controls.target);
  camera.up.set(0, 1, 0);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  weather.cabin(lift ? null : o.pose.sections);
  stepEye(dt, now);
  if (lift) {
    hud.update({ line: lift.badge, colour: lift.colour, headsign: lift.goal, live: false, ...lift.panel() });
    rideSound.glide({ v, wet: weather.kind === 'rain' ? 1 : 0, outside: !!place.out, low: radio.state === 'playing', ...lift.sound() });
    lookOut(now);
    return;
  }

  // The HUD: line, sign, the next stop and when, the speed, and whether the tram's place is live.
  const s = trams.statusOf(o), line = trams.net.lineOf(ride.trip);
  hud.update({
    line: line?.short || line?.id || String(ride.trip), colour: lineInk(line?.colour), headsign: trams.net.headsignOf(ride.trip) || '',
    next: s?.stop ? { name: s.stop, sec: s.standing ? s.leaves : s.arrives } : null, standing: !!s?.standing,
    speedKmh: v * 3.6, live: !!o.live, staleSec: trams.liveAt ? (Date.now() / 1000 - trams.liveAt) : null, fetchedAt: trams.liveAt || null,
  });
  const [first, second] = o.pose.sections;      // how sharply the car bends where its first joint is: their headings, 7 m apart
  rideSound.step({ v, along: o.d, notch: o.notch || 0, wet: weather.kind === 'rain' ? 1 : 0, outside: !!place.out, leaves: s?.standing ? s.leaves : null,
    arrives: s && !s.standing ? s.arrives : null, door: o.door || 0, bend: Math.atan2(first.fx * second.fz - first.fz * second.fx, first.fx * second.fx + first.fz * second.fz) / 7,
    stop: s?.stop ? { id: `${s.stop}${Math.round(s.at)}`, words: s.standing ? null : T('ui.ride.say', { stop: s.stop }) } : null, low: radio.state === 'playing' });
  lookOut(now);
}
// The building in the middle of the view, a little above it: its name or address, and its year where a source has one.
const RIDE_LOOK_MS = 900;
function lookOut(now) {
  const seen = ride.seen;
  if (!ride.inside || pickBusy || now - seen.at < RIDE_LOOK_MS) return;
  seen.at = now;
  pickBusy = true;
  pickAsync(canvas.clientWidth / 2, canvas.clientHeight * 0.42).then(gid => {
    if (!ride) return;
    if (gid < 0 || !attrs) { hud.building(null); return; }
    const b = building(gid), more = cardOf(gid), p = periods[b.period] || periods[0];
    const name = more.name || placeLine(more, T);
    // a house nobody has dated says so rather than nothing: that is most of them
    hud.building({ year: yearLine(b, tr(p, 'label') || `${p.from}–${p.to}`, T), name: name || '' });
  }).catch(() => {}).finally(() => { pickBusy = false; });
}
rideExit.addEventListener('click', () => endRide());
addEventListener('keydown', e => {
  if (!ride || (e.target instanceof Element && e.target.closest('dialog, input'))) return;
  if (e.key === 'Escape') { if (pinnedGid >= 0) pinCard(-1); else endRide(); }
  if (e.key === 'v' || e.key === 'V') sitNext();
});
// The way in (web/boarding.js): the button over the timeline, there once the trams are.
const boarding = makeBoarding({ T, esc, rows: () => (trams?.on ? trams.boarding().map(r => ({ ...r, colour: lineInk(r.colour) })) : []), board: trip => startRide({ trip }),
  lift: rideLift, lifts: () => (ropeway && uniforms.uYear.value >= ropewayData.since ? [
    { id: 'sljeme', up: true, badge: 'Ž', colour: '#d9480f', to: 'Sljeme', name: T('ui.lift.cable'), from: 'Gračansko Dolje', long: '16 min' },
    { id: 'sljeme-down', badge: 'Ž', colour: '#d9480f', to: 'Gračansko Dolje', name: T('ui.lift.cable'), from: 'Sljeme', long: '16 min' },
    { id: 'funicular', up: true, badge: 'U', colour: '#0b4ea2', to: T('ui.lift.stross'), name: T('ui.lift.funicular'), from: T('ui.lift.tomiceva'), long: '1 min' },
    { id: 'funicular-down', badge: 'U', colour: '#0b4ea2', to: T('ui.lift.tomiceva'), name: T('ui.lift.funicular'), from: T('ui.lift.stross'), long: '1 min' }] : []),
  at: () => (camera.position.distanceTo(controls.target) < 2500 ? controls.target : { x: 0, z: 0 }),
  source: () => ({ live: !!trams?.live, time: trams?.liveAt ? new Date(trams.liveAt * 1000).toLocaleTimeString(LANG === 'hr' ? 'hr-HR' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zagreb' }) : '' }),
  loading: () => !trams && !tramsFailed, wakes: () => trams?.wakes() ?? null, home: document.querySelector('.home-acts') });
function stepBoatTip() {
  const t = boatTip.shown;
  if (!t) return;
  if (!boatsTakePointer()) { boatTip.hide(); return; }
  if (t.mode !== 'tap') return;
  const w = canvas.clientWidth, h = canvas.clientHeight, hull = ferries.hullOnScreen(t.k, w, h);
  if (!hull || hull.c[0] < 0 || hull.c[0] > w || hull.c[1] < 0 || hull.c[1] > h) { boatTip.hide(); return; }
  boatTip.follow(ferries.boatOf(t.k), hull.c);
}

// ---------- Loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  drawHist();
  if (pinnedGid >= 0 && !card.hidden) placeCard(...lastPin);    // the docked card's room follows the window
  placeSearch();
}
addEventListener('resize', resize);
function applyStaticText() {
  document.documentElement.lang = LANG;
  document.querySelector('.dek').textContent = T('ui.dek');
  const labSummary = document.getElementById('lab-spec-summary');
  if (labSummary) labSummary.textContent = labSpecification(config, T);
  document.querySelector('meta[name="description"]')?.setAttribute('content', T('ui.description'));
  // Every static text and label by its id (data-i18n, data-i18n-aria in index.html)
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', T(el.dataset.i18nAria)));
  const nb = northBtn();
  if (nb) {
    nb.setAttribute('aria-label', T('ui.north'));
    nb.title = T('ui.north');
  }
  postcardBtn.title = `${T('postcard.open')} (P)`;
  renderAbout();
  document.getElementById('credit').innerHTML = cornerHtml(config.attribution, T);   // the corner credit
  document.querySelector('.quests-open span').textContent = t('Quests');
  document.getElementById('count-word').textContent = T('ui.buildings');
  document.querySelector('.howto').textContent = t(howto(navigator));
  const ld = document.getElementById('loading');
  if (failedId) ld.textContent = T(failedId);   // a failed start keeps its message, in the new language
  else if (ld.firstChild) ld.firstChild.textContent = T('ui.loading') + ' ';
  const ready = document.getElementById('ready');
  if (ready.textContent) ready.textContent = T('ui.ready');
  playBtn.setAttribute('aria-label', T(playing ? 'ui.pause' : 'ui.play'));
  document.querySelectorAll('.lang [data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG));
  sheetHandle.textContent = T(panelEl.classList.contains('collapsed') ? 'ui.legend.show' : 'ui.legend.hide');
  card.setAttribute('aria-label', T('card.label'));
  switcher.render();
  boarding.text();
  hud.text();
  searchBox?.applyText();
  document.getElementById('search-list').setAttribute('aria-label', T('search.list'));
  placeSearch();
}
// About (web/about.js): written from stockholm.json in the page's language, with the sources (each licence
// linked: CC BY attribution needs both, stockholm.json attribution). #about or #about/<section> opens it there, so the card's
// "Why?" links and the corner credit can point into it; its own section links scroll without changing the address.
const about = document.getElementById('about');
const aboutBody = document.getElementById('about-body');
// Two tabs (web/news.js): About, the page above, and What's new, the timeline from web/news.json. #about/news opens
// the second; every other #about link the first. The tab survives a language switch, not a close.
let aboutTab = 'about';
// An entry's action shows only where this build has what it opens.
const newsCan = a => a === '?metro=1' ? !!metroData : a === '?plaques=1' ? !!plaqueList.length
  : a === 'stories' ? !!FEATURES.scenes : a === 'quests' ? !!FEATURES.quests : a === 'walk' ? !!FEATURES.walks : true;
// About's line on the boats follows the boats the map has (their routes loaded, loadFerries), not the build's flag: a
// missing, bad or empty ferries.json leaves no boats, so About says nothing about them.
function renderAbout() {
  const shown = { ...config, features: { ...config.features, ferries: ferryRoutes.length > 0 } };
  aboutBody.innerHTML = tabsHtml({ about: aboutHtml(shown, T, t(howto(navigator))), news: newsHtml(NEWS, T, newsCan), T,
    tab: aboutTab });
  aboutBody.lang = LANG;
  markNews();
}
// The About button's dot: an entry newer than the newest this device has seen (localStorage NEWS_KEY). A first visit
// remembers the newest at once and shows none; the What's new tab clears it.
const newsDot = document.querySelector('.news-dot');
const newsSeen = () => { try { return localStorage.getItem(NEWS_KEY); } catch { return null; } };
const seeNews = () => { try { localStorage.setItem(NEWS_KEY, newestDate(NEWS)); } catch {} };
if (NEWS.length && !newsSeen()) seeNews();
function markNews() {
  const on = showDot(NEWS, newsSeen());
  newsDot.hidden = !on;
  newsDot.innerHTML = on ? `<span class="visually-hidden"> ${esc(T('news.dot'))}</span>` : '';
}
function selectTab(tab, focus = false) {
  aboutTab = tab;
  aboutBody.querySelectorAll('[role="tab"]').forEach(b => {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  aboutBody.querySelectorAll('[role="tabpanel"]').forEach(p => { p.hidden = p.id !== `about-panel-${tab}`; });
  about.scrollTop = 0;
  if (tab === 'news') { seeNews(); markNews(); }
}
function openAbout(section = '') {
  if (!about.open) about.showModal();
  selectTab(section === 'news' ? 'news' : 'about', section === 'news');
  const el = section && section !== 'news' && document.getElementById(`about-${section}`);
  if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); }
}
// A What's new action: a section of About, the metro or plaques switch, or the Stories, Quests or Walk button.
function newsAction(a) {
  if (a.startsWith('#about/')) { openAbout(a.slice(7)); return; }
  about.close();
  if (a === '?metro=1') setMetro(true);
  else if (a === '?plaques=1') setPlaques(true);
  else document.querySelector({ stories: '.stories-open', quests: '.quests-open', walk: '.walks-open' }[a])?.click();
}
function aboutFromHash() { const s = aboutTarget(location.hash); if (s !== null) openAbout(s); }
addEventListener('hashchange', aboutFromHash);
aboutBody.addEventListener('keydown', e => {
  const tab = e.target.closest?.('[role="tab"]'), to = tab && nextTab(e.key, tab.dataset.tab);
  if (to) { e.preventDefault(); selectTab(to, true); }
});
aboutBody.addEventListener('click', e => {
  const tab = e.target.closest('[role="tab"]');
  if (tab) { selectTab(tab.dataset.tab); return; }
  const act = e.target.closest('.news-action');
  if (act) { e.preventDefault(); newsAction(act.dataset.open || act.getAttribute('href')); return; }
  const a = e.target.closest('a[data-section]');
  if (a) { e.preventDefault(); openAbout(a.dataset.section); }
  if (e.target.closest('.report-open')) openReport(null);   // About's "Suggest something"

});
document.querySelector('.about-open').onclick = () => openAbout();
about.querySelector('.about-close').onclick = () => about.close();
about.addEventListener('click', e => { if (e.target === about) about.close(); });
// Closing it lets go of an #about link, so the back button and a reload show the map.
about.addEventListener('close', () => {
  if (aboutTarget(location.hash) !== null) history.replaceState(null, '', location.pathname + location.search);
});

function setLang(l) {
  LANG = l;
  T = makeT(I18N, LANG);
  try { localStorage.setItem('hfh-lang', l); } catch {}
  // The switch never writes ?lang= (a shared link opens in each reader's own language); a ?lang= that came with
  // the link goes, so a reload keeps the visitor's choice.
  const u = new URL(location.href);
  if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u); }
  applyStaticText(); renderPanel(); drawHist();
  playBtn.title = T('ui.film.playHint');
  if (sunButton) sunButton.title = sunLabel(sunMode);   // the sun's button follows the language too
  if (tourButton && tour) tourButton.textContent = T('ui.tour.open');
  if (tourOpen) renderTour();
  refreshCard();
  roofYears?.relang();
  if (quest && !questEl.hidden && !questEl.classList.contains('done')) renderQuest();
  if (questsDlg.open) renderQuestList();
}
document.querySelectorAll('.lang [data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));

// ---------- Looks ----------
// Gives the look to everything drawn in its colours:
// the page, sky and fog, land and water, the buildings' palette, the street names (redrawn in the look's font), the
// legend, the timeline and an open card. Called at startup and by setReal; nothing reloads.
function applyLook(name) {
  invalidate(400);   // everything drawn in the look's colours re-inks; the new sky eases for a breath (#23)
  applyPageLook(name);
  if (name === 'foto') afterReveal.add('foto', loadPhotoColours);
  if (name === 'foto') afterReveal.add('ortho', loadClipmap);   // issue #36: the real tiles follow the Foto look
  uniforms.uFoto.value = name === 'foto' && uniforms.uRoof.value ? 1 : 0;
  uniforms.uFotoGround.value = uniforms.uFoto.value && fotoGroundOn() ? 1 : 0;
  periods.forEach((p, i) => {
    p.color = THEME.periods[i] || config.periods[i].color;
    estColors[i] = estimateTone(p.color, THEME.estimateTo);
  });
  weather.retheme(THEME);
  applySky();
  paintFlat();
  uniforms.uLand.value.set(THEME.land);
  uniforms.uWater.value.set(THEME.water);
  uniforms.uQuay.value.set(THEME.quay);
  uniforms.uShade.value = THEME.reliefShade;
  uniforms.uPalette.value.forEach((c, i) => c.set(periods[i].color));
  uniforms.uMaquette.value.set(THEME.maquette);
  uniforms.uUnknown.value.set(THEME.unknown);
  uniforms.uHatch.value = THEME.unknownHatch ? 1 : 0;
  uniforms.uHatchInk.value.set(THEME.unknownHatch || THEME.unknown);
  uniforms.uFloors.value.forEach((c, i) => c.set(THEME.floors[i]));
  uniforms.uEstimateTo.value.set(THEME.estimateTo);
  uniforms.uHoverTo.value.set(THEME.hoverTo);
  uniforms.uFaintColor.value.set(THEME.ui['--ink']);
  redrawLabels();
  veg?.retheme(name);
  metroLayer?.retheme();
  ferries?.retheme();
  recolourLegend(); drawHist(); refreshCard();
}
// The period legend and the Floors ramp take the new colours in place: rebuilt, the legend would lose its scroll and
// focus. The context layers' panel draws nothing in the look's colours.
function recolourLegend() {
  panel.querySelectorAll('.swatch[data-i] > i').forEach(el => { el.style.background = periods[el.parentNode.dataset.i].color; });
  const ramp = panel.querySelector('.ramp');
  if (ramp) ramp.style.background = floorsGradient();
  const unknown = panel.querySelector('.swatch.unknown > i');
  if (unknown) unknown.style.background = unknownFill(THEME);
}
// The sky has one source: the look's, as the weather has it now (web/weather.js; the look's own when Clear). The clear
// colour, the fog and the edge fade take it here, at a look switch and while the weather eases (the loop), and the pick
// pass puts it back after each hover.
const skyNow = () => weather.sky(THEME.sky);
function applySky() {
  const sky = skyNow();
  document.documentElement.style.setProperty('--sky', sky);
  renderer.setClearColor(sky);
  uniforms.uFogColor.value.set(sky);
  syncDisplaySky(THREE, uniforms);
}
// Night: the sky's light gone, the fog with it, and the page's own ground (the canvas is transparent, the sky behind it
// is --bg). Kept out of skyNow and applySky, which web/test/weather.test.mjs holds to their exact shape.
// Night sky darkening happens in the colour space the visitors see: with colour management on, a linear multiply of
// 0.14 would come back brighter than the sky it replaces, so dim the hex digits as they are authored.
const dimSrgb = (hex, k) => '#' + hex.replace(/^#/, '').replace(/../g,
  h => Math.round(parseInt(h, 16) * k).toString(16).padStart(2, '0'));
function applyNightSky(night) {
  if (night) {
    const dark = dimSrgb(THEME.sky, 0.14);
    renderer.setClearColor(dark, 1);
    uniforms.uFogColor.value.set(dark);
    syncDisplaySky(THREE, uniforms);
    document.documentElement.style.setProperty('--bg', dark);
  } else {
    // Leaving Night restores the selected UI chrome, not the separate map look's paper ground.
    document.documentElement.style.setProperty('--bg', chromeTokens(THEME_NAME)['--bg']);
  }
}
// The sky dome (#33, web/air.js): the background is a gradient with the sun's halo in it, its horizon the very
// colour the fog uses, so the city still joins the sky without a seam. The material shares uniforms, so the weather,
// the look switch and the Night reach it with no wiring of their own; the frame loop keeps it on the camera.
const sky = makeSkyDome(THREE, { uniforms });
scene.add(sky.mesh);

// ---------- The real look (web/real.js) ----------
// Plaster, stone and glass under the light over Zagreb now, or the colours of the periods: uReal dissolves between the
// two. The facades' atlas (200 KB) is fetched the first time it is asked for.
let realWant = 0, facadesAsked = false, marko = null, dolac = null, cafes = null, trg = null, parks = null, fountains = null, statues = null, statuesAsked = false, landmarks = null, banBox = -1, cathedral = null, column = null, churchBox = -1;
const realOn = () => realWant === 1;
// Ban Jelačić Square's own models (web/trg.js) in place of the city model's box and the small figures. Only the piece of
// ground with the spring in it gets the shader that opens: a discard would cost the rest its early depth test.
async function loadTrg() {
  trg = await makeTrg({ THREE, uniforms, surfaceAt });
  trg.group.children[0].layers.enable(SOLID_LAYER);        // nobody walks through the ban
  await compiled(trg.group, 'both');
  scene.add(trg.group);
  monuments?.cede(trg.stands);
  paveSquare();
  openGround();
  arrive(300);
}
const paveSquare = () => { if (trg) veg?.pave((x, z) => onSquare(x, z, 12), { x: 10, z: 0, r: 100 }); };
function openGround() {
  const piece = trg && chunkMeshes.find(m => { const { centre: c, radius: r } = m.userData, h = r / Math.SQRT2; return Math.abs(WELL.x - c.x) <= h && Math.abs(WELL.z - c.z) <= h; });
  if (!piece) return;
  const open_ = terrainMaterial(GROUND_VERT, 'uLand', 0, false, THREE.FrontSide, { PIT: 1 });
  compiled(stageOf([open_])).then(() => { piece.material = piece.userData.draw = open_; arrive(300); });
}
// The cathedral (web/cathedral.js), in place of the city model's blank block, whose number and year the attributes tell.
async function loadCathedral() {
  cathedral = await makeCathedral({ THREE, uniforms, year: () => building(churchBox).year, invalidate: () => arrive(300) });
  cathedral.group.children[0].layers.enable(SOLID_LAYER);
  await compiled(cathedral.group, 'both');
  scene.add(cathedral.group);
  arrive(300);
}
// St Mark's (web/marko.js), whose number the monuments and the film already go by.
async function loadMarko() {
  marko = await makeMarko({ THREE, uniforms, year: () => building(MARKO.gid).year, invalidate: () => arrive(300), anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  marko.group.children[0].layers.enable(SOLID_LAYER);
  await compiled(marko.group, 'both');
  scene.add(marko.group);
  arrive(300);
}
// The Virgin Mary's column before its door (web/maria.js), in place of the small figure.
async function loadColumn() {
  column = await makeColumn({ THREE, uniforms, surfaceAt, invalidate: () => arrive(300) });
  column.group.children[0].layers.enable(SOLID_LAYER);
  await compiled(column.group, 'both');
  scene.add(column.group);
  monuments?.cede([COLUMN.id], COLUMN.tall);
  arrive(300);
}
function boxOfChurch() {
  if (churchBox < 0 && known) {
    let best = 12;
    for (let g = 0; g < config.stats.buildings; g++) {
      const o = g * config.attrStride, d = Math.hypot(known.getFloat32(o + 12, true) - CATHEDRAL.centre[0], known.getFloat32(o + 16, true) - CATHEDRAL.centre[1]);
      if (d < best && known.getUint16(o, true) > CATHEDRAL.tall * 10) { best = d; churchBox = g; }
    }
  }
  return churchBox;
}
// The time on its clocks: Zagreb's, or the one the address sets the sun by.
let clockAt = -1e9, clockHours = 12;
function clockTime() {
  if (performance.now() - clockAt > 5000) {
    clockAt = performance.now();
    const { hour: h, minute: m } = sunFor({ clock: QUERY.get('sun') }).when;
    clockHours = h + m / 60;
  }
  return clockHours;
}
// King Tomislav, the music pavilion and the bronze model of the city (web/parks.js), in place of the city model's boxes.
async function loadParks() {
  parks = await makeParks({ THREE, uniforms, surfaceAt, yearMax: config.yearMax, invalidate: () => arrive(300),
    small: STREETS ? () => fetchGz(`${STREETS}model.bin.gz`) : null });
  parks.group.traverse(m => m.layers.enable(SOLID_LAYER));
  await compiled(parks.group, 'both');
  scene.add(parks.group);
  monuments?.cede(parks.stands);
  arrive(300);
}
// The other fountains of the City's list (web/fountains.js): their stone and water are the parks', and so is their shader.
function loadFountains() {
  fountains = makeFountains({ THREE, uniforms, surfaceAt, ready: mesh => mesh.layers.enable(SOLID_LAYER) });
  scene.add(fountains.group);
}
// The main station and the Hotel Esplanade (web/landmarks.js).
function loadLandmarks() {
  landmarks = makeLandmarks({ THREE, uniforms, surfaceAt, invalidate: () => arrive(300),
    ready: async g => { g.traverse(m => m.layers.enable(SOLID_LAYER)); await compiled(g, 'both'); } });
  scene.add(landmarks.group);
  alsoFirst.push(landmarks.load().catch(optional('The station and the hotel')));
}
// The stadium Maksimir (web/stadium.js) and every pitch, court and track of the city (web/sport.js).
let stadium = null, stadiumBoxes = null, sport = null, venues = null, around = null, graves = null, country = null;
function loadStadium() {
  stadium = makeStadium({ THREE, uniforms, surfaceAt, invalidate: () => arrive(300),
    ready: async g => { g.traverse(m => m.layers.enable(SOLID_LAYER)); await compiled(g, 'both'); } });
  scene.add(stadium.group);
  // And the great buildings the city's model leaves out (web/venues.js).
  venues = makeVenues({ THREE, uniforms, surfaceAt, invalidate: () => arrive(300),
    ready: async g => { g.traverse(m => m.layers.enable(SOLID_LAYER)); await compiled(g, 'both'); } });
  scene.add(venues.group);
}
// Where no tree stands, whatever the picture's green says.
const bareOf = () => (x, z) => sport?.on(x, z) || underRope(x, z) || isWet(x, z) || inside(BOWL, x, z) || inside(AIRFIELD, x, z) || Math.hypot(x - RING.x, z - RING.z) < RING.out + 2;
async function loadSport() {
  sport = await makeSport({ THREE, uniforms, surfaceAt });
  await compiled(sport.group, 'both');
  scene.add(sport.group);
  veg?.bare(bareOf());
  arrive(300);
}
// The houses past the border (web/around.js).
async function loadAround() {
  const a = await makeAround({ THREE, uniforms, surfaceAt });
  a.mesh.layers.enable(SOLID_LAYER);
  await compiled(a.mesh, 'both');
  around = a;
  scene.add(a.mesh);
  arrive(300);
}
// The cemeteries, each fetched when somebody comes near it (web/graves.js).
async function loadGraves() {
  const g = makeGraves({ THREE, uniforms, surfaceAt, small: phone.matches, invalidate: () => arrive(300) });
  await compiled(g.mesh, 'both');
  graves = g;
  scene.add(g.mesh);
  arrive(300);
}
// What lies past the border, out to the haze (web/country.js). It comes last: the city stands without it.
async function loadCountry() {
  country = await makeCountry({ THREE, uniforms, small: phone.matches, anisotropy: phone.matches ? 2 : 4, compiled });
  scene.add(country.mesh);
  arrive(2000);
}
let landmarkBoxes = null;
const boxesOfLandmarks = () => (landmarkBoxes ??= known ? boxesFor(known, config.stats.buildings, config.attrStride) : null);
let parkBoxes = null;
const boxesOfParks = () => (parkBoxes ??= known ? boxesUnder(known, config.stats.buildings, config.attrStride) : null) ?? [];
// The city model's box under the ban: the low building that stands where he does, once the attributes tell.
function boxOfBan() {
  if (banBox < 0 && known) {
    for (let g = 0; g < config.stats.buildings && banBox < 0; g++) {
      const o = g * config.attrStride;
      if (Math.hypot(known.getFloat32(o + 12, true) - BAN.x, known.getFloat32(o + 16, true) - BAN.z) < 2 && known.getUint16(o, true) < 80) banBox = g;
    }
    if (banBox < 0) banBox = 1e9;
  }
  return banBox;
}
function setReal(on, { now = false } = {}) {
  realWant = on ? 1 : 0;
  if (on && !facadesAsked) {
    facadesAsked = true;
    // at the start the plain city comes first, its facades with the rest that can wait
    afterReveal.add('looksOfReal', () => Promise.all([loadFacades(THREE, 'models/', uniforms, { size: phone.matches ? 256 : 512, anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) })
      .then(() => arrive(300)).catch(optional('The facades')),
    loadStreet(THREE, 'models/', uniforms, { size: phone.matches ? 256 : 512, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }).then(() => arrive(300)).catch(optional('The street')),
    loadShops(THREE, 'models/', uniforms, { size: phone.matches ? 256 : 512, anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) }).then(() => arrive(300)).catch(optional('The shops')),
    getJson('models/wall-kinds.json').then(k => {
      seenLooks = readLooks(k);
      dressTiles();
      dolac = makeDolac({ THREE, uniforms }); compiled(dolac.mesh, 'both').then(() => { scene.add(dolac.mesh); arrive(300); });
      if (STREETS) { cafes = makeCafes({ THREE, uniforms, surfaceAt, tables: cafeTables }); compiled(cafes.mesh, 'both').then(() => { scene.add(cafes.mesh); arrive(300); }); }
    }).catch(optional('The looks')),
    loadTrg().catch(optional('The square')), loadCathedral().catch(optional('The cathedral')), loadMarko().catch(optional('St Mark’s')), loadColumn().catch(optional('The column')), loadParks().catch(optional('The parks')), loadFountains(), loadLandmarks(), loadStadium(), loadSport().catch(optional('The pitches'))]));
  }
  wantStatues();
  // Foto and the real city are one thing, and so are Classic and the coloured one. On the way out there is no easing: the
  // photograph is off at once, and half a real city without it is neither.
  if (looks.set(on ? DEFAULT_LOOK : YEARS_LOOK)) { applyLook(looks.current); applyNightSky(uniforms.uNight.value > 0.5); }
  if (now || !on || calm.matches) uniforms.uReal.value = realWant;
  document.body.classList.toggle('real', realOn());
  document.querySelector('.modes [data-real]').setAttribute('aria-pressed', String(realOn()));
  document.querySelectorAll('.modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(!realOn() && +b.dataset.mode === uniforms.uMode.value)));
  syncDaylight();
  invalidate(900);
}
// The eye opens in a shaded street and closes in the sun (web/eye.js): a passenger's at the seat, the map's where it looks,
// the more the nearer it is. From the air the whole city is lit as it is.
const eye = makeEye(), eyeAt = new THREE.Vector3();
let eyeProbe = null;
function stepEye(dt, now, dist = 0) {
  const kind = weather?.kind, part = ride ? +ride.inside : THREE.MathUtils.clamp((520 - dist) / 400, 0, 1);
  if (part > 0) eyeProbe ??= makeProbe({ THREE, renderer, uniforms });
  if (ride) eyeAt.copy(camera.position); else { eyeAt.copy(controls.target); eyeAt.y = surfaceAt(eyeAt.x, eyeAt.z) + 1.5; }
  if (eye.step(dt, now, { on: realOn() && !playing, dark: uniforms.uNight.value > 0.5, soft: kind === 'rain' || kind === 'snow', probe: eyeProbe, p: eyeAt, wide: ride ? 3 : Math.max(3, dist * 0.3), part })) { syncDaylight(); if (!ride) arrive(120); }
}
// The light follows the sun's mode and the weather; both looks share uSun, only this one has colours by the hour.
// The land and the water before the terrain is in: the drawing's paper by year, the city's own ground in the real look.
function paintFlat() {
  const real = document.body.classList.contains('real'), night = uniforms.uNight.value > 0.5;
  land.material.color.set(real ? (night ? 0x15171d : 0x9b9c93) : THEME.land);
  water.material.color.set(real ? (night ? 0x0d1420 : 0x5f7480) : THEME.water);
}
function syncDaylight() {
  paintFlat();
  const kind = weather?.kind;
  setDaylight(uniforms, daylight({ elevation: Math.max(-2, sunState?.elevation ?? 38), night: uniforms.uNight.value > 0.5,
    overcast: kind === 'rain' ? 0.92 : kind === 'snow' ? 0.85 : 0 }), eye.gain);
  uniforms.uOver.value = kind === 'rain' || kind === 'snow' ? 1 : 0;
}
function stepReal(dt) {
  const u = uniforms.uReal;
  if (u.value === realWant) return;
  u.value = realWant > u.value ? Math.min(1, u.value + dt / 0.6) : Math.max(0, u.value - dt / 0.6);
  invalidate();
}
// The shadows (web/real.js makeSunShadows): the standing city's map follows the point the visitor looks at, as wide as
// the view is, and is drawn again only when that point, the sun or the city itself has moved on.
const SHADOWS = QUERY.get('shadows') !== '0';
function tilesAsDepth() { for (const m of meshes) { m.material = m.userData.depth; if (m.userData.flat) m.userData.flat.material = m.userData.depth; } }
function tilesAsDrawn() { for (const m of meshes) { m.material = m.userData.draw; if (m.userData.flat) m.userData.flat.material = m.userData.draw; } }
const sunShadows = makeSunShadows({ THREE, renderer, scene, uniforms, size: () => (quality.lite ? 1024 : phone.matches ? 1536 : 3072),
  before: tilesAsDepth, after: tilesAsDrawn });
// What the sky over the streets is measured from: the houses and the ground, in the pick pass's empty material.
let groundDrawn = [];
const skyMap = makeSkyMap({ THREE, renderer, scene, uniforms, size: () => (quality.lite ? 256 : phone.matches ? 512 : 1024),
  before() { tilesAsDepth(); groundDrawn = terrainMeshes.map(m => m.material); for (const m of terrainMeshes) m.material = m.userData.pick ?? m.material; },
  after() { tilesAsDrawn(); terrainMeshes.forEach((m, i) => { m.material = groundDrawn[i]; }); } });
const shadowAt = new THREE.Vector3();
let mapsTick = 0, housesMoved = 0;
// Only the houses the maps can show count: a square that arrives at the city's edge changes no shadow in the centre.
function houseMoved({ x, z }) {
  const reach = 700 + 1.7 * (ride ? 260 : THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.95, 260, 4200)), side = config.tileSize;
  if (Math.hypot(Math.max(x - shadowAt.x, shadowAt.x - x - side, 0), Math.max(z - shadowAt.z, shadowAt.z - z - side, 0)) < reach) housesMoved++;
}
let carpet = null, squaresAsked = false;
function layCarpet() {
  const dist = ride ? 0 : camera.position.distanceTo(controls.target);
  if (uniforms.uReal.value < 1 || dist > 1300 || !roads?.ways) { carpet?.off(); return; }
  carpet ??= makeCarpet({ THREE, renderer, uniforms, ways: roads.ways, pts: roads.points, size: phone.matches ? 1024 : 2048 });
  if (STREETS && !squaresAsked) {
    squaresAsked = true;
    const sands = fetchGz('data/sands.bin.gz').then(parseSquares).catch(e => (optional('The beaches')(e), []));
    alsoFirst.push(fetchGz(`${STREETS}squares.bin.gz`).then(async b => { carpet.pave([...parseSquares(b), ...await sands, ...PLOTS]); arrive(300); }).catch(optional('The squares')));
  }
  const at = ride ? camera.position : controls.target;
  carpet.update(at.x, at.z, ride ? 130 : THREE.MathUtils.clamp(dist * 1.15, 130, 1400));
}
// The life in the streets (web/street.js): 1.3 MB of people and cars, fetched when the real look first comes down to
// where they can be seen. ?life=0 leaves the streets empty.
let life = null, lifeAsked = false;
const lifeWanted = () => QUERY.get('life') !== '0' && uniforms.uReal.value === 1 && tramsShown() && !!roads?.ways && !roads.rest && !!trams
  && (!!ride || camera.position.distanceTo(controls.target) < 620);
function stepLife(now) {
  const want = lifeWanted();
  if (want && !lifeAsked) {
    lifeAsked = true;
    // Who may drive where (pipeline/s23_traffic_rules.py). Without it the cars take every street both ways.
    const rules = STREETS ? fetchGz(`${STREETS}rules.bin.gz`).then(b => new Uint8Array(b)).catch(e => (optional('The traffic rules')(e), null)) : null;
    Promise.resolve(rules).then(rules => makeStreet({ THREE, renderer, scene, uniforms, surfaceAt, ways: roads.ways, pts: roads.points, rules, trams: () => trams,
      before() { tilesAsDepth(); uniforms.uRoofless.value = 1; }, after() { tilesAsDrawn(); uniforms.uRoofless.value = 0; }, how: cityNow, small: phone.matches, raised: (x, z) => furniture?.raised(x, z) ?? 0, things: () => standing(monuments?.list), guests: waiting(),
      hour: () => shownHour(sunMode, sunMode === 'live' ? sunState.when : new Date()) }))
      .then(async l => { await compiled(l.group); life = l; arrive(300); }).catch(optional('The life in the streets'));
  }
  life?.step(now, camera, ride ? camera.position : controls.target, { shown: want, riding: ride ? { trip: ride.trip, free: ride.free } : null });
}
// What stands in them (web/furniture.js): stops, benches, hedges and the rest, fetched when the real look first comes
// near enough to the ground to see a bench.
// The lamps, masts and flags (web/posts.js) stand with them, and the shops' names hang on the walls (web/signs.js).
let furniture = null, furnitureAsked = false, posts = null, postsKnow = 0, shopSigns = null;
async function loadPosts() {
  const p = makePosts({ THREE, uniforms, surfaceAt, small: phone.matches, known: roads.lampsKnown, lamps: () => roads.everyLamp(5), street: roads.nextStreet,
    taken: (x, z) => (life?.solid.over(x, z) ?? 0) > 0.6 || !!roads.nextStreet(x, z)?.on, raised: (x, z) => furniture?.raised(x, z) ?? 0,
    hour: () => shownHour(sunMode, sunMode === 'live' ? sunState.when : new Date()), wind: () => (QUERY.get('wind') === '0' || calm.matches ? 0 : 0.6) });
  await compiled(p.group, 'both');
  scene.add(p.group); posts = p; arrive(300);
}
function stepFurniture() {
  if (!STREETS || uniforms.uReal.value < 1 || terrainState === 'loading') return;
  if (!furnitureAsked && (ride || camera.position.distanceTo(controls.target) < 620)) {
    furnitureAsked = true;
    const parks = fetchGz('data/parks.bin.gz').then(parseFurniture).catch(e => (optional('The City’s parks')(e), null));
    fetchGz(`${STREETS}furniture.bin.gz`).then(async b => {
      const data = benchesRight(withParks(parseFurniture(b), await parks));
      const f = makeFurniture({ THREE, uniforms, data, surfaceAt, waterAt: (x, z) => waterAt(x, z) * uniforms.uRelief.value, small: phone.matches });
      await Promise.all([compiled(f.group, 'both'), compiled(stageOf(f.alone), 'both')]);
      scene.add(f.group); furniture = f; arrive(300);
      await loadPosts();
    }).catch(optional('What stands in the streets')).then(() => fetchGz(`${STREETS}signs.json.gz`)).then(async b => {
      const s = makeSigns({ THREE, uniforms, surfaceAt, small: phone.matches, doc: JSON.parse(new TextDecoder().decode(b)) });
      await compiled(s.group);
      scene.add(s.group); shopSigns = s; arrive(300);
    }).catch(optional('The names over the shops'));
  }
  if (furniture?.step(camera)) arrive(200);
  if (posts && !roads.everyLamp(5)) arrive(200);
  if (posts && life && life.pictures !== postsKnow) { postsKnow = life.pictures; posts.again(); }
  posts?.step(camera);
  shopSigns?.step(camera);
}
function castShadows() {
  const dist = ride ? 0 : camera.position.distanceTo(controls.target);
  // The shadows come with the first picture anyone sees.
  if (!SHADOWS || dist > (reel ? 16000 : 9000) || !meshes.length || !mapRevealed) { sunShadows.off(); skyMap.off(); return; }
  if (ride) shadowAt.copy(camera.position); else shadowAt.copy(controls.target);
  // While the film plays or tiles drop in, the city changes with every frame: once in a while is enough.
  // Buildings that fall bring their shadows along where the machine can afford it (the sky's map follows more slowly).
  const falls = playing || uniforms.uLast.value.z > 0.5, quick = falls && uniforms.uReal.value > 0.5 && frameRate(frameMs) > 40;
  // While the city loads, once in a while is by the machine's own clock: where a frame takes a second, two in a second
  // would be every one.
  // A map that is only moved keeps its shadows: they are drawn again where the view leaves them (web/real.js).
  const at = performance.now(), loads = !settled || loaded < config.tiles.length;
  if (falls || loads || at < arrivedUntil) { if (at - mapsTick >= Math.max(falls ? 700 : 500, loads ? 6 * drawnMs : 0)) mapsTick = at; } else mapsTick = 0;
  const settle = mapsTick;
  const key = `${housesMoved},${uniforms.uYear.value | 0},${uniforms.uForce.value},${uniforms.uGone.value.toArray()},${uniforms.uGoneToo.value.toArray()},${uniforms.uGoneMore.value.map(v => v.toArray())},${uniforms.uBuilt.value?.version},${uniforms.uMode.value},${uRelief.value},${uniforms.uMask.value.join('')},${veg ? 1 : 0},${settle && !ride ? settle : 's'}`;
  const lit = roads?.lampsAt(uniforms.uReal.value > 0.5, dist);
  if (uniforms.uReal.value > 0) skyMap.draw({ centre: shadowAt, radius: ride ? 240 : THREE.MathUtils.clamp(dist * 0.9, 240, 3600),
    lamps: uniforms.uNight.value > 0.5 ? lit ?? [] : null, key: `${key},${terrainMeshes.length},${uniforms.uNight.value},${roads ? 1 : 0}` });
  if (uniforms.uNight.value > 0.5) { sunShadows.off(); return; }
  sunShadows.still({ centre: shadowAt, radius: ride ? 260 : THREE.MathUtils.clamp(dist * 0.95, 260, 4200), sun: uniforms.uSun.value, key: quick ? `${key}|${Math.floor(performance.now() / 60)}` : key });
  // The trams' own shadows run with them, so theirs is a small map drawn with every frame that shows any.
  if (uniforms.uReal.value > 0 && dist < 900 && !quality.lite && (life?.busy || (trams?.on && trams.inView(camera)))) sunShadows.movers({ centre: shadowAt, radius: ride ? 90 : Math.max(110, dist * 0.8), sun: uniforms.uSun.value });
  else sunShadows.stopMovers();
}
// What an atmosphere's start(ctx) gets to work with (web/look.js).
looks.atmospheres.context = { scene, uniforms, camera, renderer, get theme() { return THEME; } };
// ---------- Weather ----------
// Clear, Snow, Rain or Fog (web/weather.js), the Look panel's Weather row: the atmospheres after look.js's own Clear
// ('none'), each switching the one weather (a switch stops the old kind, which clears, and starts the new one). The
// flakes are fewer on a phone (a narrow screen or a coarse pointer) and halve if the frame rate stays under 30. The
// first weather is the link's ?weather=, else the remembered one, else Clear, there at once; a switch is remembered
// (hfh-weather) and written into the address, which Clear leaves without the parameter. <html data-weather> says which
// weather it is, for the masthead's veil (styles.css): a weather's sky is darker than the look's, and the veil must be
// solid behind the subtitle and the count for their muted ink to keep 4.5:1.
const coarse = matchMedia('(pointer: coarse)');
const weather = makeWeather(THREE, { uniforms, camera, renderer, reduced: () => calm.matches,
  small: () => phone.matches || coarse.matches,
  fps: () => frameRate(frameMs) });
scene.add(weather.group);
for (const [id, name] of Object.entries(WEATHER_NAMES)) {
  // A switch eases over about a second, then the kind holds its 30 fps tier while it stays on (#23).
  looks.atmospheres.add({ id, name, start: () => { weather.set(id); invalidate(1200); }, stop: () => { weather.set('none'); invalidate(1200); } });
}
{
  const first = initialWeather(location.search, (() => { try { return localStorage.getItem(WEATHER_KEY); } catch { return null; } })());
  weather.set(first, true);
  looks.atmospheres.set(first);
  document.documentElement.dataset.weather = first;
}
looks.atmospheres.subscribe(kind => {
  document.documentElement.dataset.weather = kind;
  syncDaylight();
  try { localStorage.setItem(WEATHER_KEY, kind); } catch {}
  history.replaceState(null, '', weatherHref(location.href, kind));
});

applyStaticText();
renderPanel();
if (photoOnly) setPhotoOnly(true);
scheduleDeferredLayers();
applyLook(looks.current);
// Vegetation (web/veg.js): the real OSM trees and green areas of Zagreb. Loaded after the map stands, so the first
// view is never delayed by it; a missing file leaves the map exactly as it was. ?veg=0 turns it off.
// ?vegdebug=1: a small badge saying whether the vegetation loaded and how many trees and green triangles it drew.
// It exists because a phone or a GPU can drop the layer silently; this makes the browser say so out loud.
const vegDebug = new URLSearchParams(location.search).get('vegdebug') === '1'
  ? Object.assign(document.createElement('div'),
    { style: 'position:fixed;left:8px;bottom:8px;z-index:99;background:rgba(0,0,0,.78);color:#fff;'
      + 'font:12px/1.4 monospace;padding:5px 7px;border-radius:4px;pointer-events:none', textContent: 'veg: loading…' })
  : null;
if (vegDebug) document.body.appendChild(vegDebug);
performance.mark('veg-start');
async function loadTrees() {
  try {
    const v = await makeVeg({ THREE, renderer, compiled, base: DATA, scene, uniforms, config, surfaceAt, small: phone.matches, moved: (await streetsIn)?.trees,
      crowns: STREETS ? fetchGz(`${STREETS}trees.bin.gz`).then(b => new Uint8Array(b)).catch(e => (optional('The trees’ sizes')(e), null)) : null,
      city: fetchGz('data/city_trees.bin.gz').then(parseCityTrees).catch(e => (optional('The City’s trees')(e), null)),
      single: fetchGz('data/canopy.bin.gz').catch(e => (optional('The crowns of the picture')(e), null)),
      clear: fetchGz('data/clearings.bin.gz').catch(e => (optional('The clearings')(e), null)),
      on: new URLSearchParams(location.search).get('veg') !== '0' });
    performance.measure('veg', 'veg-start');
    veg = v; paveSquare(); veg.bare(bareOf());
    growWood();
    v.retheme(looks.current);
    // #33: the trees are in leaf, as in the City's photograph that the ground is laid with, unless ?month= says otherwise
    // (a winter's bare crowns over a summer's picture made a grey town of a green one), and the wind stills itself
    // under reduced motion or ?wind=0 (a map that never draws must never move).
    v.setSeason(Number(QUERY.get('month')) || PHOTO_MONTH);
    v.setWind(QUERY.get('wind') === '0' || calm.matches ? 0 : undefined);
    syncVegNight();
    plantGardens();
    arrive(600);
    if (vegDebug) vegDebug.textContent = `veg: ${v.trees.toLocaleString()} trees, ${v.triangles.toLocaleString()} green tris, ${v.on ? 'ON' : 'OFF'}`;
  } catch (error) {
    if (vegDebug) vegDebug.textContent = `veg: FAILED ${error && error.message ? error.message : error}`;
  }
}
// The City's trees past the opening view, once the map stands open.
async function restOfTrees() {
  if (!veg) return;
  veg.more(await fetchGz('data/city_trees_far.bin.gz').then(parseCityTrees));
  arrive(300);
}
// Trams (web/trams.js, web/trams-layer.js): ZET's real network, its timetable and its live vehicles. Loaded after the
// map stands, like the vegetation, so the first view is never delayed by it; a missing file leaves the map as it was.
// ?tram=0 turns it off. They show by the boats' rule (boatsShown): at Today only, never while the years play or in a
// story. No tram ran in 1850.
const tramsOn = new URLSearchParams(location.search).get('tram') !== '0';
const tramsTime = () => boatsShown({ on: tramsOn, year: uniforms.uYear.value, yearMax: config.yearMax, playing,
  story: document.body.classList.contains('scene-on') });
const tramsShown = () => !!trams && tramsTime();
let tramsFailed = false;
// The button is there from the start, so nothing moves under a finger when the trams come in; its sheet says so.
const offerRide = () => boarding.show(!ride && (trams ? tramsShown() : !tramsFailed && tramsTime()));
offerRide();
async function loadTrams() {
  try {
    trams = await makeTrams({ THREE, renderer, base: TRAMS_DATA, scene, camera, surfaceAt, uniforms, on: tramsOn, small: coarse.matches, compiled });
    window.__trams = () => trams;      // a dev hook: what the layer drew and what is under a point, for probes
    trams.setNight(!!uniforms.uNight.value);   // unlit materials glow in the Night mode without this
    trams.step(tramsShown());
    arrive(300);
  } catch (error) {
    tramsFailed = true;
    console.warn('The trams did not load.', error);
  }
  offerRide();
}
// The streets (pipeline/s17_zagreb_roads.py): 95,754 ways and 5,821 lamps, laid under the buildings, and lit in the
// Night mode. Their mesher is web/roads-worker.js (#27): it needs the terrain's (t, cut) texture to pin every
// vertex's ground, so they start where the terrain lands (startRoads below), not at boot.
// The queued street loader receives a real grid after terrain succeeds, or the flat fallback after it fails.
let roadsStarted = false;
async function startRoads(baseGrid) {
  if (roadsStarted) return;
  roadsStarted = true;
  try {
    const doc = await streetsIn;
    roads = await makeRoads({ THREE, compiled, gl: renderer.getContext(), base: doc ? STREETS : DATA, baseGrid, scene, surfaceAt, uniforms, config: doc ? { ...config, roads2: doc.roads2 } : config });
    if (!roads.rest) Object.assign(roads, withRails(roads, trams?.newRails ?? []));
    window.__roads = () => roads;
    roads.setNight(!!uniforms.uNight.value);
    console.log('streets', roads.drawn);
    plantGardens();
    arrive(300);
  } catch (error) {
    console.warn('The streets did not load.', error);
  }
}
// The streets beyond the opening view, once the map stands open. What reads the ways by their number waits for them.
async function restOfStreets() {
  if (!roads?.rest) return;
  await roads.rest();
  Object.assign(roads, withRails(roads, trams?.newRails ?? []));
  carpet?.know(roads.ways, roads.points);
  plantGardens();
  arrive(300);
}
const FLAT_GRID = { tex: new Float32Array(2), x0: 0, z0: 0, cell: 1, nx: 1, nz: 1 };
function scheduleDeferredLayers() {
  // The periphery's packs, once the eye has the centre: the two lanes would otherwise race the reveal for the line.
  afterReveal.add('restPacks', () => loadRoofColours().catch(optional('The colours of the roofs')).then(fetchRestPacks));
  afterReveal.add('restStreets', () => restOfStreets().catch(optional('The streets farther off')));
  const terrainIn = afterReveal.add('terrain', async () => {
    const base = loadBase();
    base.catch(optional('The water (or the flat land)'));
    loadLabels().catch(optional('The street names'));
    if (FEATURES.ferries) loadFerries().catch(optional('The boats'));
    terrainRoadGrid = FLAT_GRID;
    if (!TERRAIN) return;
    try { await loadTerrain(base); }
    catch (e) {
      terrainState = 'failed';
      console.warn('The terrain did not load; the map stays flat.', e);
      showFlat().catch(optional('The land'));
      switcher.markRelief();
    }
  });
  // Attributes follow terrain; they must not wait for the visual layers below.
  if (config.opening) afterReveal.add('openingFacts', () => loadOpeningFacts().catch(optional('The houses’ facts')));
  afterReveal.add(config.opening ? 'restFacts' : 'attributes', () => askAttrs().catch(optional('The attributes')));
  afterReveal.add('roads', () => terrainIn.catch(() => {}).then(() => startRoads(terrainRoadGrid)));
  // The woods take their colour from the photograph, and without it they are a bright green nobody should see for a second.
  const photoIn = looks.current === 'foto' ? afterReveal.add('foto', loadPhotoColours) : null;
  afterReveal.add('trees', () => Promise.resolve(photoIn).catch(() => {}).then(loadTrees));
  if (looks.current === 'foto') afterReveal.add('ortho', loadClipmap);
  afterReveal.add('restTrees', () => restOfTrees().catch(optional('The trees farther off')));
  afterReveal.add('monuments', () => loadMonuments().catch(optional('The monuments')));
  afterReveal.add('facts', () => loadFacts().catch(optional('The history facts')));
  afterReveal.add('lifts', () => loadLifts().catch(optional('The cable car and the funicular')));
  afterReveal.add('tour', () => loadTour().catch(optional('The sightseeing walk')));
  afterReveal.add('trams', loadTrams);
  if (opensReal()) afterReveal.add('around', () => loadAround().catch(optional('The houses past the border')));
  if (opensReal()) afterReveal.add('graves', () => loadGraves().catch(optional('The cemeteries')));
  if (opensReal()) afterReveal.add('country', () => loadCountry().catch(optional('The country round the city')));
}
// ?at=x,z (engine local metres, +x east, -z north) and &dist=meters: open the map over a chosen place, e.g. a park.
{
  const q = new URLSearchParams(location.search);
  const at = (q.get('at') || '').split(',').map(Number);
  if (at.length === 2 && at.every(Number.isFinite)) {
    const d = Number(q.get('dist')) || 800;
    flyTo(at[0], at[1], null, d);
  }
}
{
  const back = cameBackTo();
  if (back) {
    opening.stop();
    curtain.plain();
    controls.target.fromArray(back.to);
    camera.position.fromArray(back.at);
    controls.update();
  }
}
resize();
document.fonts?.ready.then(() => { drawHist(); placeSearch(); });
aboutFromHash();
// The corner credit: always shown on a desktop; on a phone it folds into its (i) button 5 s after the city
// is on screen (counted from the loading line's end, so a slow load does not fold it unseen), and the button opens it
// again for good. Its links into About work through the hash (#about/sources). On a phone it sits under the corner,
// however tall a wrapped period name or a larger text makes it; a phone turned wide shows it whole, as a desktop does.
const credits = document.querySelector('.credits'), creditOpen = document.querySelector('.credit-open');
const corner = document.querySelector('.corner');
function foldCredit(folded) {
  credits.classList.toggle('folded', folded);
  creditOpen.hidden = !folded;
  creditOpen.setAttribute('aria-expanded', String(!folded));
}
// It also folds at the first touch on the map (the licences' attribution may collapse once the map is in use), unless
// the visitor opened it with (i): then it stays.
let creditKept = false;
function foldCreditSoon() { setTimeout(() => { if (phone.matches && !creditKept) foldCredit(true); }, 5000); }
canvas.addEventListener('pointerdown', () => { if (phone.matches && !creditKept) foldCredit(true); });
function placeCredit() { credits.style.top = phone.matches ? `${corner.getBoundingClientRect().bottom + 8}px` : ''; }
new ResizeObserver(() => { placeCredit(); placeSearch(); }).observe(corner);
addEventListener('resize', placeCredit);   // the corner can move (the safe area) without changing size
phone.addEventListener('change', () => {
  placeCredit();
  if (phone.matches) return;
  const focused = document.activeElement === creditOpen;
  foldCredit(false);
  if (focused) credits.querySelector('#credit a')?.focus();
});
placeCredit();
creditOpen.onclick = () => {
  creditKept = true;
  foldCredit(false);
  credits.querySelector('#credit a')?.focus();   // the button goes; focus stays in the credit, not on the page
};
// ?layer=<id>: open the Context layers mode on that layer; an unknown id leaves the map as it is.
const askedLayer = findLayer(contextLayers, new URLSearchParams(location.search).get('layer'));
if (askedLayer) { setModeNamed('layers'); setLayer(askedLayer); }
// ?q=: search once on load and pick the top row (picking never writes ?q= back).
const askedQ = new URLSearchParams(location.search).get('q');
if (searchBox && askedQ) searchBox.runQuery(askedQ).catch(() => {});
// ?tour or ?tour=<id>: the digital tour, from the start or at that place (the link its Share button gives).
if (QUERY.has('tour')) openGuide(QUERY.get('tour')).catch(optional('The digital tour'));
// ?at=<x>,<z>,<zoom> (a shared card that ?q= cannot find back): fly there and pin the building at the point. The
// point is the shared building's centre, so the building whose centre is nearest is the one (a pick at the middle of
// the screen would find the roof in front of it).
const askedAt = !askedQ && parseAt(new URLSearchParams(location.search).get('at'));
if (askedAt) {
  let best = -1, bestD = Infinity;
  for (let g = 0; g < config.stats.buildings; g++) {
    const b = building(g), d = (b.x - askedAt.x) ** 2 + (b.z - askedAt.z) ** 2;
    if (d < bestD) { best = g; bestD = d; }
  }
  flyTo(askedAt.x, askedAt.z, () => {
    if (best >= 0 && pinnedGid < 0) pinCard(best, innerWidth, document.querySelector('.corner').getBoundingClientRect().bottom - 8);
  }, askedAt.zoom);
}

// ---------- Debug ----------
// ?debug=1 shows renderer statistics; scripts/measure.mjs reads the same numbers from __dbg.stats().
const frameMs = [];
let lastFrameAt = 0;
function stats() {
  const r = renderer.info.render, m = renderer.info.memory;
  const fps = frameMs.length ? 1000 * frameMs.length / frameMs.reduce((a, b) => a + b, 0) : 0;
  return {
    version, theme: THEME_NAME, tileSize: config.tileSize, calls: r.calls, triangles: r.triangles, geometries: m.geometries,
    textures: m.textures, fps: Math.round(fps * 10) / 10, tiles: loaded, tilesTotal: config.tiles.length,
    assets: Math.max(0, config.tiles.length - loaded),   // #24: remaining tile work, never an undefined sentinel
    labels: labelsShown, roofYears: roofYears?.shown, distance: Math.round(camera.position.distanceTo(controls.target)), decoder: decoder(),
    pixelRatio: renderer.getPixelRatio(), viewport: [innerWidth, innerHeight],
    terrain: terrainState, relief: Math.round(uRelief.value * 100) / 100, terrainChunks: chunkMeshes.length,
    terrainFar: chunkMeshes.filter(m => m.userData.lod === 1).length,
  };
}
if (new URLSearchParams(location.search).has('debug')) {
  const el = document.getElementById('debug');
  el.hidden = false;
  el.querySelector('[data-view="home"]').onclick = () => goHome();
  el.querySelector('[data-view="overview"]').onclick = () => viewAt(20000);
  setInterval(() => { el.querySelector('pre').textContent = JSON.stringify(stats(), null, 1).slice(2, -2); }, 500);
}

let frame = 0;
let weatherMoved = false, lastDueAt = 0, due = 0;   // #23 scheduling: timestamps belong to drawn frames; due counts them, for the steps only some need
// One drawn scene: the dome is the background at every distance, so it takes the camera's place before the draw.
// The loop and a capture both come through here; a direct renderer.render would draw the dome where the last frame
// left it, and a camera that moved since then (the home view's flight) would lose its sky.
// The crowns the picture shows past the ten kilometres round the square (pipeline/s38_green.py), once somebody goes there.
let crownsOut = null;
const farOut = p => Math.max(Math.abs(p.x), Math.abs(p.z)) > 4200;
function drawScene() {
  sky.step(camera, uniforms.uNight.value > 0.5, renderer.toneMappingExposure);
  layCarpet();
  castShadows();
  dolac?.step(camera); cafes?.step(camera); stepFurniture();
  trg?.step(camera, boxOfBan());
  parks?.step(camera, boxesOfParks());
  statues?.step(camera, monumentsOn);
  fountains?.step(camera);
  if (plainKerbs.parks) plainKerbs.parks.visible = !(parks?.on && uniforms.uYear.value >= FOUNTAINS[0].from);
  if (plainKerbs.fountains) plainKerbs.fountains.visible = !fountains?.on;
  landmarks?.step(camera, boxesOfLandmarks());
  stadium?.step(camera, stadiumBoxes ??= known ? boxesOfStadium(known, config.stats.buildings, config.attrStride) : null, !quality.lite);
  sport?.step(camera);
  venues?.step(camera);
  around?.step(camera);
  graves?.step(camera);
  cathedral?.step(camera, boxOfChurch(), clockTime(), !quality.lite);
  marko?.step(camera, known ? MARKO.gid : -1, clockTime(), !quality.lite);
  column?.step(camera, renderer.domElement.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))), !quality.lite);
  // From a seat the city wears no pins: the marks, names and years of the map step aside for the draw alone.
  // The film in the real look keeps the names of its own, and the statues wait for its end.
  const marks = ride || film?.open || guide?.open ? [labelGroup, plaqueGroup, facts?.group, metroLayer?.group, roofYears?.group, reel && reel.mode !== 'end' && monuments?.group].filter(g => g?.visible) : [];
  for (const g of marks) g.visible = false;
  renderer.render(scene, camera);
  for (const g of marks) g.visible = true;
}
renderer.setAnimationLoop(now => {
  frame++;
  const dt = lastFrameAt ? (now - lastFrameAt) / 1000 : 0;
  if (lastFrameAt) { frameMs.push(now - lastFrameAt); if (frameMs.length > 60) frameMs.shift(); }
  quality.beat(now - lastFrameAt, drew);
  if (drew) {   // what a drawn frame costs this device
    drawnMs += (now - lastFrameAt - drawnMs) * 0.5; drew = false;
  }
  const took = stopwatch.back(now);
  if (took !== null) {
    if (took > drawnMs && took > 140) drawnMs = took;     // the next frame's start says little where the GPU is a frame behind
    // While the city still arrives a good machine stumbles too, over every shader it meets for the first time: then only a
    // long run of frames of half a second each counts, or a short one of two seconds each.
    const calmNow = settled && loaded === config.tiles.length;
    crawled = took > 440 ? crawled + (took > 2000 ? 4 : 1) : 0;
    if (mapRevealed && (calmNow || crawled > 8) && took < 12000 && document.visibilityState === 'visible') quality.cost(took, now);
  }
  lastFrameAt = now;

  // The cheap steps: they move the camera or the compass only, and cost a handful of microseconds.
  stepFlight(now);
  stepOpening(now);
  if (guide?.step(curtain.up ? 0 : dt)) invalidate(200);   // its clock waits for the city
  stepRelief(now);
  uniforms.uNow.value = now / 1000;
  uniforms.uMask.value = maskTarget;
  stepUnknown(dt);
  if (ride || flight || playing || guide?.leads) hand.stop();
  if (!ride) { hand.step(dt * 1000); controls.update(); }   // a ride (stepRide) sets the camera itself; the controls would pull it back
  north.draw(controls.getAzimuthalAngle());
  const dist = camera.position.distanceTo(controls.target);
  followGround(dist, dt);
  stepReal(dt);
  uniforms.uSkyT.value = uniforms.uSkyT2.value = calm.matches ? 0 : now / 1000;
  if (ride) { trams?.step(tramsShown()); stepLifts(); stepRide(dt, now); }   // the tram first: the seat hangs from where it is this very frame
  const [fogNear, fogFar] = weather.fog();
  // A ride's target is only its line of sight, so its fog is measured from a street's length.
  uniforms.uFog.value.set((ride ? RIDE_FOG : dist) * fogNear, (ride ? RIDE_FOG : dist) * fogFar);
  highlight.step(now, THEME.ui['--accent'], meshes);

  // The hover pick: a 1x1 render with all twelve decorative groups turned off costs a frame each, so it asks only
  // when the pointer has rested 60 ms after the last drawn change, caches on (x, y, tiles in), and reads through
  // pickAsync's fence — the CPU never parks on the GPU for a tooltip (#23). A controls change clears the cache
  // (the listener up in Scene), so a dragged map re-asks without the pointer moving.
  if (pointer && !dragging && !ride && !postcard.on && !pickBusy) {
    const [x, y] = pointer;
    const key = `${x},${y},${meshes.length}`;
    if (key !== pickKey && now - pickRestAt >= 60 && now >= dirtyUntil) {
      pickKey = key;
      pickBusy = true;
      const rq = ++pickReq;
      pickAsync(x, y).then(g => {
        pickBusy = false;
        if (rq !== pickReq) return;   // a controls change or a re-ask made this one stale on the way
        pickGid = g;
        applyHover(pointer[0], pointer[1], g);
      });
    }
  }

  if (holdsPicture({ opened: mapRevealed ? frame - openedAt : -1, houses: meshes.length, ready: housesReady, cost: drawnMs, covered: curtain.up && peeking <= 0 })) return;

  // The rate decision (#23): how often what is drawn actually changes.
  const moving = cameraMoves(now) || playing || !!ride;
  const fast = moving || now < dirtyUntil || (typeof flight !== 'undefined' && !!flight) ||
    (typeof reliefTween !== 'undefined' && !!reliefTween) || !!ride || postcard.on || uniforms.uReal.value !== realWant;
  const loading = !settled || loaded < config.tiles.length;
  const steady = cityFirst(drawnMs, mapRevealed && !curtain.up);
  if (!loading && pace) frameDue = -1;   // the last of it is in: what waited for its turn is drawn now
  pace = loading ? steady : 0;
  // Snow falls, rain runs, the water shimmers, people walk past: 30 fps; a tram in the picture keeps 20.
  const tier = restOf({ fast, loading, arriving: now < arrivedUntil, open: mapRevealed, cost: drawnMs, steady, weather: weatherMoved, people: life?.busy && !calm.matches,
    trams: () => trams && tramsShown() && trams.inView(camera) });
  if (now < frameDue - 4) {   // a rest (a beat of the screen comes a millisecond early or late): nothing drawn changes until the next due frame, unless a tram has come into the view
    stepHoverTips();
    if (frameDue === Infinity && frame % 60 === 0 && trams && tramsShown()) { trams.step(true); if (trams.inView(camera)) frameDue = -1; }
    return;
  }
  frameDue = now + tier;
  drew = true;
  drewAt = now;
  due++;
  if (peeking > 0) peeking--;
  const last = tier === Infinity;   // the map comes to rest with this frame: what is stepped only now and then is stepped now
  quality.frame(now, { moving, free: moving && tier === 0 && !loading });
  const dueDt = lastDueAt ? (now - lastDueAt) / 1000 : dt;   // the dt a due-frame step actually spans
  lastDueAt = now;

  updateLods();
  stepClipmap();   // the tiles follow the camera: this frame draws them and uploads any canvas that changed
  monuments?.thin();
  if (weather.step(dt, ride ? 26 : dist, ride ? camera.position : controls.target)) applySky();   // the sky moves only while the weather eases
  weatherMoved = weather.kind !== 'none';
  // A name is sized and placed from that same distance, so a ride (stepRide) borrows the app's closest zoom, which is
  // the street view the ride is.
  if (last || due % 6 === 0) { updateLabels(ride ? controls.minDistance : dist); updatePlaqueMarkers(); updateMetro(dist); stepPick(); }
  if (last || due % 6 === 3) { roofYears?.update(); facts?.step(); }
  if (monuments && (last || due % 20 === 9)) { monuments.place(); monuments.group.visible = monumentsOn && !faintOn && !document.body.classList.contains('scene-on'); }
  roofYears?.step(dueDt);
  ferries?.step(now / 1000, dist, boatsNow());
  veg?.near(ride ? camera.position : controls.target, camera, ride ? 0 : dist);
  if (veg && !crownsOut && farOut(ride ? camera.position : controls.target)) crownsOut = fetchGz('data/outskirts.bin.gz').then(b => { veg.beyond(b); invalidate(400); }).catch(optional('The crowns of the outskirts'));
  veg?.step(dueDt);
  wood?.step(camera, dueDt, uniforms.uReal.value >= 0.5 && veg.on);
  if (country?.step(camera, dueDt, uniforms.uReal.value >= 0.5)) arrive(300);
  if (!ride) stepLifts();
  if (!ride) trams?.step(tramsShown());   // the trams: the timetable now, or ZET's live position where the feed has one
  if (last || due % 30 === 0) offerRide();
  if (!ride) stepEye(dueDt, now, dist);
  stepLife(now);               // people and cars, on the pavements and streets round the eye
  facts?.setYear(uniforms.uYear.value);   // an event appears once the timeline reaches its year
  if (reel) stepReel(now, dueDt);
  else if (playing) {
    // A click can land inside a frame whose rAF timestamp predates playStart. Never let that frame rewind the film.
    const t = Math.min(1, Math.max(playT0, playT0 + (now - playStart) / DURATION));
    uniforms.uYear.value = playYear(t);
    // A fall lasts as long on screen whatever the film's pace: as many years as the film covers in that time.
    uniforms.uRise.value = calm.matches ? 0.01 : Math.max(2, playYear(Math.min(1, t + FALL_S * 1000 / DURATION)) - playYear(t));
    if (!calm.matches) {
      filmOrbitFrame.orbitT = filmOrbitProgress(t, playT0, filmOrbitFrame.orbitT0);
      const azimuth = filmOrbitFrame.azimuth + filmOrbit(filmOrbitFrame.orbitT, false);
      camera.position.x = controls.target.x + filmOrbitFrame.horizontal * Math.sin(azimuth);
      camera.position.z = controls.target.z + filmOrbitFrame.horizontal * Math.cos(azimuth);
      controls.update();
    }
    if (t >= 1) {
      stopPlay();
      showFilmArrival();
    }
    drawHist();
  }
  if (postcard.on) { sky.step(camera, uniforms.uNight.value > 0.5, renderer.toneMappingExposure); layCarpet(); drawShot(); } else drawScene();
  stopwatch.sent(now);
  // The poster's copy of the frame is as large as the screen's buffer: let go once the Poster is not on screen.
  if (!postcard.on || postcard.filter !== 'poster') posterPass.release();
  // Deferred loading is scheduled once, behind the reveal, by scheduleDeferredLayers.
});

// The tooltip steps that run frame-cheap even when the city idles.
function stepHoverTips() { if (frame % 3 === 0) { stepBoatTip(); stepTramTip(); } }

// What the hovered pick's pixel answers with (#23): the tram's or boat's tooltip first, else the building's card.
function applyHover(x, y, gid) {
  const takes = pointerType === 'mouse';
  const tram = takes ? tramOver(x, y, gid) : null;
  const boat = !tram && takes ? boatOver(x, y, gid) : null;
  if (tram) {
    uniforms.uHover.value = -1;
    showCard(-1, x, y);
    boatTip.hide('hover');
    tramTip.hover(tram, x, y);
  } else if (boat) {
    uniforms.uHover.value = -1;
    showCard(-1, x, y);
    tramTip.hide('hover');
    boatTip.hover(boat, x, y);
  } else {
    tramTip.hide('hover');
    boatTip.hide('hover');
    uniforms.uHover.value = gid;
    showCard(gid, x, y);
  }
  invalidate();   // one frame: the hover tint lands on the building (or off the last one)
}

// History scenes (web/scene-player.js): the Stories button and ?scene=<id>, both only with FEATURES.scenes. The year goes through the timeline's own
// setHandle, the from-handle first to rest so the to-handle can reach the scene's year.
setReal(opensReal(), { now: true });
pickLook = id => { if (playing) stopPlay(); setReal(id === DEFAULT_LOOK); };
let storyReal = false;                 // the look a story gives back: it is told in the colours of the years
const scenePlayer = mountScenePlayer({ THREE, scene: storyGroup, faint: setFaint, camera, controls, origin: config.origin, surfaceAt, calm,
  lang: () => LANG, setLang: FEATURES.lang ? setLang : null, stopFlight: () => { flight = null; }, opening,
  layers: list => { storyLayers = new Set(list); if (metroLayer) metroLayer.group.visible = metroShown();
    updateMetro(camera.position.distanceTo(controls.target)); },
  button: document.querySelector('.stories-open'), enabled: !!FEATURES.scenes,
  year: { save: () => { storyReal = realOn(); if (storyReal) setReal(false); return [uniforms.uYearFrom.value, uniforms.uYear.value]; },
    set: y => { stopPlay(); setHandle('uYearFrom', FROM_REST); setHandle('uYear', y); },
    restore: ([from, to]) => { stopPlay(); uniforms.uYearFrom.value = from; uniforms.uYear.value = to; drawHist(); if (storyReal) setReal(true); } } });

window.__dbg = { get settled() { return settled; }, valuesOf, updateLods,
  filmAt(year) { if (reel) reel.seek(year); else { playT0 = playTime(year); playStart = performance.now(); } frameDue = -1; }, get reel() { return reel; }, askGrowth, get veg() { return veg; }, get facts() { return facts; }, pinFact, setFacts, setSun,
  get sun() { return sunState; }, applySunMode, get sunMode() { return sunMode; },
  get monuments() { return monuments; }, pinMonument, setMonuments, scenePlayer, renderer, setReal, sunShadows, skyMap, get life() { return life; }, stepLife, get furniture() { return furniture; }, get posts() { return posts; }, get shopSigns() { return shopSigns; }, stepFurniture, stats, goHome, viewAt, pick, uniforms, camera, controls, setLayer, layers, pinCard, showCard, building, get attrTally() { return attrTally; }, setHideEst, setPhotoOnly, setPlaques, get plaquesOn() { return plaquesOn; }, setMetro, get metroOn() { return metroOn; }, get storyLayers() { return [...storyLayers]; }, metroLayer,
  get ferries() { return ferries; }, setBoats, get boatTip() { return boatTip.shown; }, get boatsOn() { return boatsOn; }, pinStation, plaqueGroup, get photoGids() { return photoGids; }, meshes, labelGroup, get labels() { return labels; }, flyTo, faceNorth, startPlay, questClick, startQuest, get quests() { return quests; },
  get trams() { return trams; }, get roads() { return roads; }, get tramTip() { return tramTip.shown; }, tramOver,
  get riding() { return ride ? ride.trip : null; }, get guide() { return guide; }, openGuide, rideLift, get wood() { return wood; }, get lifts() { return { ropeway, funicular }; }, startRide, endRide, sitAt, get ride() { return ride; }, rideLook, stepRide, stepEye, boarding, radio,
  surfaceAt, setRelief, chooseRelief, get relief() { return relief; }, terrain: () => ({ state: terrainState, source: TERRAIN?.source, relief: uRelief.value, cutK: uCutK.value, chunks: chunkMeshes.length }),
  get timelineLabels() { return placedLabels; }, get pinned() { return pinnedGid; }, districtOf,
  get forced() { return forcedGid; }, force, scene, highlight: () => highlight.state(),
  get weather() { return weather.state(); }, pauseEffects: on => weather.pause(on), skyNow, postcard,
  quality: () => ({ step: quality.step, steps: quality.steps, lite: quality.lite, pixelRatio: renderer.getPixelRatio(), pinned: QUALITY_PIN }),
  posterPass: () => posterPass.state(), placeNow, roofYears, setRoofYears,
  invalidate,   // #23: scripts (perf, shots, the sleeper) draw a frame or more on drawless idle
  drawScene,    // the loop's own draw, for a capture: the sky dome step and the render cannot be split
  wake: () => { frameDue = -1; },   // the same, for a scheduler already asleep (frameDue = Infinity): a probe measuring frames needs it
  // issue #36: the orthophoto clipmap as scripts/ortho_probe.mjs reads it (null when the deploy has no tile base)
  get clipmap() { return clipmap; },
  set clipmap(v) { clipmap = v; },   // a probe's A/B: dropping the clipmap turns uClipOn to 0, exactly as a deploy without tiles
  clipStats: () => (clipmap ? { ...clipmap.stats, on: uniforms.uClipOn.value, busy: clipmap.busy,
    levels: clipmap.levels.map(l => ({ res: l.res, span: l.span, on: l.on, held: l.slots.filter(Boolean).length })) } : null),
  stepClipmap,
  clipTilesOn: () => clipWanted(),
  rate: () => (performance.now() < Math.max(dirtyUntil, arrivedUntil) || playing || (typeof flight !== 'undefined' && !!flight) ||
    (typeof reliefTween !== 'undefined' && !!reliefTween) || !!ride || postcard.on) ? 60
    : weatherMoved ? 30 : (trams && tramsShown() && trams.inView(camera)) ? 20 : 0,
  get animDone() { return !flight; },   // the picture gate waits for a flight to land (scripts/shots.mjs)
  rendered: () => renderer.info.render.frame,
  northAzimuth: () => controls.getAzimuthalAngle(),
  treeCount: () => veg?.trees,   // the veg build's own count, not a scene walk
  playState: () => ({ playing, year: !playing && pausedFilm ? pausedFilm.year : uniforms.uYear.value, playT0, playStart, now: performance.now() }) };
