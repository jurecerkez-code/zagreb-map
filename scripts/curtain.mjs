// The picture in front of the opening map (web/curtain/upright.webp, wide.webp): the map's own first view, without a word on
// it. Run after anything that changes how the city looks from the air:
//   node scripts/curtain.mjs http://127.0.0.1:8643/
import { chromium } from 'playwright';
import sharp from 'sharp';

// The camera steps back as the screen gets taller (app.js goHome), so a width of street is as wide on every upright screen,
// and a height as high on every wide one: a tall picture and a wide one, cropped by CSS, lie exactly on the map.
const base = process.argv[2] ?? 'http://127.0.0.1:8643/';
const browser = await chromium.launch({ headless: true });
await Promise.all([['upright', 430, 860, 720], ['wide', 1680, 800, 1500]].map(async ([name, width, height, px]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: name === 'wide' ? 1 : 2, hasTouch: name === 'upright', isMobile: name === 'upright' });
  await page.goto(`${base}?lang=hr&quality=0&weather=none&opening=0&tram=0`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__dbg?.settled && __dbg.uniforms.uFotoGround.value === 1 && __dbg.terrain().state === 'ready', null, { timeout: 170000 });
  await page.evaluate(() => { __dbg.goHome(); for (const el of document.body.children) if (el.tagName !== 'MAIN') el.style.display = 'none'; __dbg.setFacts?.(false); });
  await page.waitForTimeout(8000);
  const shot = await page.screenshot({ type: 'png', timeout: 90000 });
  await sharp(shot).resize({ width: px }).webp({ quality: 46, effort: 6 }).toFile(new URL(`../web/curtain/${name}.webp`, import.meta.url).pathname);
}));
await browser.close();
