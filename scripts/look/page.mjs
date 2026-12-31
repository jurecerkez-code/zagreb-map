// A page of the map that stays open for scripts/look/at.mjs, so that a look at a place costs seconds and not a whole load.
//   python3 scripts/serve.py 8643 &
//   node scripts/look/page.mjs "http://127.0.0.1:8643/?lang=hr&weather=none&quality=2" &      (&sunmode=night for the night)
// It takes a minute and a half to load without a graphics card. Playwright from /opt or from node_modules.
import { createRequire } from 'node:module';
const need = base => createRequire(base)('playwright');
let chromium; try { ({ chromium } = need('/opt/')); } catch { ({ chromium } = need(import.meta.url)); }
const browser = await chromium.launch({ args: ['--remote-debugging-port=9333'] }), page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
page.on('pageerror', e => console.log('ERR', e.message.slice(0, 300)));
await page.goto(process.argv[2] ?? 'http://127.0.0.1:8643/?lang=hr&weather=none&quality=2', { waitUntil: 'commit' });
console.log('open'); setInterval(() => {}, 1e6);
