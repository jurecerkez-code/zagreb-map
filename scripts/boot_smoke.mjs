// The boot smoke: the page must actually open. The unit tests never load app.js end to end, so a crash inside it –
// a const read before its declaration, a data file that answers 404 and gets parsed as JSON – shipped to the live
// site once already. Three assertions, all cheap:
//
//   1. no pageerror fires while the page boots (a crashed module boot is page error number one),
//   2. no data asset the page asks for comes back 404 (the gitignored-data class of bug),
//   3. the header count names real buildings, not the hardcoded 0 from index.html.
//
// Run by .github/workflows/ci.yml against web/ served statically. Locally: serve web/ on 8643 first.
import { chromium } from '@playwright/test';

const BASE = process.env.BOOT_BASE || 'http://127.0.0.1:8643/';

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 960, height: 600 } })).newPage();

const pageErrors = [];
const bad = [];
page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));
page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });

await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
// A fixed wait reads as flaky on a busy CI runner or a slow laptop: grab the actual readiness signal. The module's
// evaluation ends with window.__dbg, so it exists exactly when every seed and fallback has a chance to have run.
await page.waitForFunction(() => !!window.__dbg, null, { timeout: 150000 }).catch(() => {});
await page.waitForTimeout(3000);

const countText = await page.evaluate(() => document.getElementById('count')?.textContent ?? '?');
const count = parseInt(countText.replace(/\D/g, ''), 10);

let failed = 0;
const report = (ok, what, detail) => { console.log(`${ok ? 'ok' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`); if (!ok) failed = 1; };

report(pageErrors.length === 0, 'page boots without a pageerror', pageErrors.slice(0, 3).join(' | '));
const badData = bad.filter(u => /\/data\//.test(u));
report(badData.length === 0, 'every fetched data asset answers < 400', badData.slice(0, 5).join(' | '));
if (bad.length) console.log(`  (${bad.length} non-data or non-critical bad response(s): ${bad.slice(0, 6).join(' | ')})`);
report(Number.isFinite(count) && count > 100000, 'header counts the city', countText);
// The loading bar stands before the map until the whole first view is in, and then it must go: nothing under it can be
// pressed before that.
const opened = await page.waitForFunction(() => document.getElementById('loading')?.hidden, null, { timeout: 180000, polling: 200 }).then(() => true).catch(() => false);
report(opened, 'the loading bar goes and the map opens');
// The map opens with the whole city in it, and where the processor draws, its first pictures take many seconds each: the
// page's own code is 0.1 s of the 11 s after the opening, the rest is the software renderer (profiled 2026-12-31). The
// checks below press buttons, so they start when four pictures in a row come quickly, and a press may wait for one more.
page.setDefaultTimeout(120000);
const calm = await page.evaluate(() => new Promise(done => {
  const from = performance.now(); let last = from, short = 0;
  const on = now => { short = now - last < 700 ? short + 1 : 0; last = now; if (short >= 4 || now - from > 150000) done(Math.round(now - from)); else requestAnimationFrame(on); };
  requestAnimationFrame(on);
}));
console.log(`the first pictures took ${calm} ms`);

// The compass (issue #22, 2026-11-05): a click walks on to the next of the four sides, and a drag of the
// needle must be able to face anywhere. Both go through real pointer input; document-level capture lets the
// handlers outlive the header's redraws (the first era's bug), and the snap design has no turn state to stick (the
// second era's). A three-generation ghost ("works on the first press, never again") makes the press loop essential.
// Issue #34 moves the compass into the Lab "More" sheet: open that real dock first, then measure.
if (await page.locator('#lab-more-button').isVisible()) {
  await page.locator('#lab-more-button').click();
  await page.locator('#lab-more').waitFor({ state: 'visible', timeout: 60000 });
}
const bb = await (await page.$('.north-open'))?.boundingBox();
if (!bb) { report(false, 'compass button present'); await browser.close(); process.exit(1); }
const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
const az = () => page.evaluate(() => window.__dbg?.controls.getAzimuthalAngle());
if (!bb || !(await page.evaluate(() => !!window.__dbg))) {
  report(false, 'compass: page never reported ready (__dbg missing)');
  await browser.close();
  console.log('boot smoke FAILED (page half-booted)');
  process.exit(1);
}
// Distance of an azimuth to the nearest of the four cardinals (radians, wrapped).
const toCardinal = a => {
  const four = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const w = a => { const TAU = Math.PI * 2; let x = a % TAU; if (x > Math.PI) x -= TAU; if (x <= -Math.PI) x += TAU; return x; };
  return Math.min(...four.map(c => Math.abs(w(w(a) - c))));
};
// The click walks the four sides (issue #22): from the boot's north-up, four presses visit E, S, W, N.
const nAz = () => page.evaluate(() => window.__dbg.northAzimuth());
let ok = true;
for (const [i, want] of [[1, Math.PI / 2], [2, Math.PI], [3, -Math.PI / 2], [4, 0]]) {
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(600);
  const off = toCardinal((await nAz()) - want);
  if (off > 0.01) { ok = false; console.log(`  press ${i}: ${off.toFixed(4)} off the ${['', 'E', 'S', 'W', 'N'][i]} side`); }
}
report(ok, 'compass: four real clicks from north visit E, S, W, N');

// A drag of the needle must turn the map under the pointer: from the compass centre to 60 px east of it is the
// "east" heading (+π/2 azimuth). No movement-limit surprises: the press begins a drag past 5 px of travel.
await page.mouse.move(cx, cy);
await page.mouse.down();
await page.mouse.move(cx + 60, cy, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(600);
const offAfterDrag = toCardinal(((await az()) ?? 9) - Math.PI / 2);
report(Number.isFinite(offAfterDrag) && offAfterDrag < 0.15, 'compass: needle dragged east, the map faces east',
  `off by ${offAfterDrag.toFixed(3)}`);

// A ride gives the camera back where it found it (issue #22) as soon as the visitor leaves it: by Escape, by the ride's
// own button, or by the compass. A click on the map is none of these: aboard it asks which house that is. This check used
// to click the map and pass all the same, because a ride in a tram that is not there ends by itself after twelve seconds;
// on a runner that needs ten seconds for a frame it did not end in time.
// With no trams layer the ride is ended on the next frame (stepRide's `!trams?.on`), and the key would be given
// the credit for it: wait for the layer, so the ride really is standing when Escape is pressed.
const layer = await page.waitForFunction(() => !!window.__dbg?.trams, null, { timeout: 90000 })
  .then(() => true).catch(() => false);
if (!layer) report(false, 'the trams layer arrives after the reveal (a ride needs it)');
const azBeforeRide = await az();
await page.evaluate(() => window.__dbg.startRide({ trip: '__smoke__', heading: 0 }));
const riding = await page.evaluate(() => !!window.__dbg.riding);
await page.keyboard.press('Escape');
// Poll on a timer, not on animation frames: the press is handled between frames, and a runner that spends seconds
// in the first ride frame would otherwise report "not ended" for a ride that has already ended.
const rideEnded = await page.waitForFunction(() => !window.__dbg.riding, null,
  { timeout: 60000, polling: 100 }).then(() => true).catch(() => false);
const azBack = Math.abs(((await az()) - azBeforeRide + Math.PI) % (2 * Math.PI) - Math.PI) < 0.02;
report(riding && rideEnded && azBack,
  'compass: Escape ends a ride and gives the camera back',
  `riding started: ${riding}, ended: ${rideEnded}, camera back: ${azBack}`);

await browser.close();
console.log(failed ? `boot smoke FAILED (${bad.length} bad responses, ${pageErrors.length} page errors)` : 'boot smoke passed');
process.exit(failed);
