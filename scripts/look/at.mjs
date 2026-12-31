// Pictures of places in the page scripts/look/page.mjs keeps open.
//   node scripts/look/at.mjs OUTDIR [--reload] name:x,z,distance,polar,azimuth,up …
// x east and z south in the map's metres, the polar angle from straight down, the azimuth 0 from the south, 1.5 from the east,
// 3.14 from the north; up: metres over the ground to look at. A street house: 40, 1.42, …, 12; a tower: 300, 1.3. W: the wait in ms.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const need = base => createRequire(base)('playwright');
let chromium; try { ({ chromium } = need('/opt/')); } catch { ({ chromium } = need(import.meta.url)); }
const [out, ...rest] = process.argv.slice(2), reload = rest[0] === '--reload', views = reload ? rest.slice(1) : rest;
mkdirSync(out, { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333'), page = browser.contexts()[0].pages()[0];
if (reload) await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => window.__dbg?.settled && __dbg.terrain().state === 'ready' && __dbg.stats().tiles >= __dbg.stats().tilesTotal, null, { timeout: 150000 });
await page.addStyleTag({ content: '.masthead,.modes,.corner,.panel,.timeline,.howto,.credits,.veil-top,.veil-bottom,.ride-now,.film-now,#curtain,.dock,.start,.actions,.home-acts,#labels,.labels{visibility:hidden!important}' });
for (const view of views) {
  const [name, at] = view.split(':'), [x, z, d, polar = 0.9, azimuth = 0.3, up = 0] = at.split(',').map(Number);
  await page.evaluate(([x, z, d, polar, azimuth, up]) => { const y = up + __dbg.surfaceAt(x, z); __dbg.controls.target.set(x, y, z); __dbg.camera.position.set(x + d * Math.sin(polar) * Math.sin(azimuth), y + d * Math.cos(polar), z + d * Math.sin(polar) * Math.cos(azimuth)); __dbg.invalidate(3000); }, [x, z, d, polar, azimuth, up]);
  await page.waitForTimeout(Number(process.env.W ?? 5000)); await page.screenshot({ path: `${out}/${name}.png`, timeout: 60000 }); console.log(`${out}/${name}.png`);
}
process.exit(0);
