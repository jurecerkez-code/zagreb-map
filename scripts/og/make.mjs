// Build web/og.jpg, the picture a shared link shows, from the actual app: the real look with the City's photograph on
// the ground and roofs, low sun, the title in the page's own letters.
//   python3 scripts/serve.py 8646
//   [CHROME=path] node scripts/og/make.mjs [http://127.0.0.1:8646/] [--out web/og.jpg] [--view azimuth,elevation,span,x,z]
// The photograph's tiles have to be in web/data/ortho (scripts/fetch_ortho.py --local).
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2), flag = name => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; };
const out = flag('--out') ?? fileURLToPath(new URL('../../web/og.jpg', import.meta.url));
const [azimuth, elevation, span, x, z] = (flag('--view') ?? '208,16,450,245,-130').split(',').map(Number);
const query = flag('--query') ?? 'sun=17:40&date=2026-05-20&month=5';
const LIMIT = 300 * 1024;             // what a messenger will still fetch for a preview

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, locale: 'hr-HR' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${args[0] ?? 'http://127.0.0.1:8646/'}?lang=hr&weather=none&quality=0&sunmode=live&ortho=/data/ortho/&${query}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.getElementById('loading')?.hidden && window.__dbg?.uniforms.uFotoGround.value === 1 && __dbg.terrain().state === 'ready', null, { timeout: 180000 });
  await page.evaluate(view => __dbg.goHome(view), { azimuth, elevation, span, x, z });
  await page.waitForFunction(() => __dbg.clipmap && !__dbg.clipmap.busy && __dbg.clipmap.stats.loaded > 0, null, { timeout: 180000, polling: 500 });
  await page.waitForTimeout(12000);   // the houses' models, the trams and the light settle
  await page.evaluate(() => {
    for (const el of document.body.children) el.style.visibility = 'hidden';
    __dbg.renderer.domElement.style.visibility = 'visible';
    for (const name of ['roof-years', 'monuments', 'facts']) { const g = __dbg.scene.getObjectByName(name); if (g) Object.defineProperty(g, 'visible', { get: () => false, set() {} }); }
    __dbg.invalidate();     // a map at rest draws nothing
    const card = document.createElement('div');
    card.style.cssText = 'position:fixed;inset:0;z-index:999;color:#fff;font-family:Inter,sans-serif;background:linear-gradient(90deg,rgba(14,14,34,.78) 0,rgba(14,14,34,.5) 34%,rgba(14,14,34,0) 62%),linear-gradient(0deg,rgba(14,14,34,.5) 0,rgba(14,14,34,0) 30%)';
    card.innerHTML = `<div style="position:absolute;left:56px;bottom:104px;width:560px">
        <div style="font-size:104px;font-weight:700;letter-spacing:-.045em;line-height:.95">Zagreb</div>
        <div style="margin-top:20px;font-size:31px;font-weight:500;line-height:1.28;letter-spacing:-.012em">Digitalni blizanac grada.<br>Sjedni u tramvaj i gledaj kroz prozor.</div>
      </div>
      <div style="position:absolute;left:56px;right:56px;bottom:40px;display:flex;justify-content:space-between;font-size:17px;opacity:.86"><span>jurecerkez-code.github.io/zagreb-map</span><span>© Grad Zagreb · © OpenStreetMap contributors</span></div>`;
    document.body.append(card);
    return document.fonts.ready;
  });
  await page.waitForTimeout(8000);
  let shot;
  for (const quality of [88, 82, 76, 70, 62]) {
    shot = await page.screenshot({ type: 'jpeg', quality, timeout: 90000 });
    if (shot.length <= LIMIT) break;
  }
  if (errors.length) throw new Error(errors.join(' | '));
  if (shot.length > LIMIT) throw new Error(`the picture is ${shot.length} bytes, more than ${LIMIT}`);
  writeFileSync(out, shot);
  console.log(`${out}: ${shot.length} bytes`);
} finally {
  await browser.close();
}
