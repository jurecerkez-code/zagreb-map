import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { NETWORK_4MBIT, loadProbeFailures } from './load-gates.mjs';

const base = process.env.PROBE_BASE || 'http://127.0.0.1:8684/';
// A gate that hangs is worse than a gate that fails: it costs CI its whole job timeout and reports nothing. Each phase
// below already has its own ceiling (180s reveal, 240s full, 180s cached reveal; the 4 Mbit/s run takes about 70s on a
// runner), so this is one ceiling over all of them, and it fails loudly at the phase it was stuck in.
const DEADLINE_MS = Number(process.env.PROBE_DEADLINE_MS) || 600_000;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [], missing = [], rejected = [], optional404 = [];
// Optional by design on a plain file server, as in scripts/perf.mjs: without the live proxy the trams follow the
// timetable, without the build stamp the card is not drawn. Every other 404 still fails the probe.
const optional = url => !!url && ['rt', 'build.json'].includes(new URL(url, base).pathname.split('/').pop());
const started = Date.now();
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', NETWORK_4MBIT);
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if ((m.type() === 'error' && !optional(m.location().url)) || m.text().startsWith('THREE.')) errors.push(m.text()); });
page.on('response', r => { if (r.status() >= 400) (r.status() === 404 && optional(r.url()) ? optional404 : missing).push({ status: r.status(), url: r.url() }); });
page.on('requestfailed', r => rejected.push({ url: r.url(), reason: r.failure()?.errorText }));
page.on('requestfinished', async r => {
  try { r.__response = await r.response(); } catch { /* already closed */ }
});
const result = { base, network: '4 Mbit/s CDP', phases: {}, errors, missing, rejected, optional404 };
let phase = 'launch';
// What held the first load up the longest, [ms since it began, for how long]: a slow run says where it stood still.
const held = () => page.evaluate(() => window.__loadAudit.held.sort((a, b) => b[1] - a[1]).slice(0, 12).sort((a, b) => a[0] - b[0]));
const deadline = setTimeout(() => {
  result.fatal = `probe did not finish within ${DEADLINE_MS} ms (stuck in "${phase}")`;
  console.error(`LOAD BUDGET: probe failed: ${result.fatal}`);
  try {
    fs.mkdirSync('shots', { recursive: true });
    fs.writeFileSync(`shots/load-${new URL(base).port}.json`,
      JSON.stringify({ ...result, failures: loadProbeFailures(result) }, null, 2));
  } catch { /* the exit code is the gate */ }
  process.exit(1);
}, DEADLINE_MS);
await context.addInitScript(() => {
  window.__loadAudit = { revealedAt: null, requests: [], held: [] };
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__loadAudit.held.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  const sample = () => {
    const loader = document.getElementById('loading');
    if (!loader?.hidden || window.__loadAudit.revealedAt !== null) return;
    window.__loadAudit.revealedAt = performance.now();
    window.__loadAudit.requests = performance.getEntriesByType('resource').filter(entry => entry.startTime <= window.__loadAudit.revealedAt)
      .map(entry => ({ name: entry.name, bytes: entry.transferSize }));
  };
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(sample).observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
    sample();
  }, { once: true });
});
try {
  phase = 'first navigation';
  await page.goto(`${base}?weather=none`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('loading')?.hidden, null, { timeout: 180_000 });
  result.phases.revealMs = Date.now() - started;
  result.phases.criticalRequests = await page.evaluate(() => window.__loadAudit.requests);
  result.phases.criticalBytes = result.phases.criticalRequests.reduce((n, row) => n + row.bytes, 0);
  phase = 'full city (first load)';
  await page.waitForFunction(() => {
    const s = window.__dbg?.stats();
    return s && s.tiles >= s.tilesTotal && s.terrain === 'ready';
  }, null, { timeout: 240_000 });
  result.phases.fullMs = Date.now() - started;
  result.stats = await page.evaluate(() => window.__dbg.stats());
  result.longTasks = await held();
  await page.waitForTimeout(3000);
  // The second visit starts on an empty tab. A reload waits for the old page to finish the picture it is on, which in
  // software GL is seconds, and counts them as the new page's.
  phase = 'leaving';
  await page.goto('about:blank');
  const reloadAt = Date.now();
  phase = 'second navigation';
  await page.goto(`${base}?weather=none`, { waitUntil: 'domcontentloaded' });
  phase = 'second reveal';
  await page.waitForFunction(() => document.getElementById('loading')?.hidden, null, { timeout: 180_000 });
  result.phases.cachedRevealMs = Date.now() - reloadAt;
  result.phases.cachedCityMs = await page.evaluate(() => Math.round(performance.getEntriesByName('city-in')[0]?.startTime ?? NaN));
  result.phases.cachedRequests = await page.evaluate(() => window.__loadAudit.requests);
  result.phases.cachedCriticalBytes = result.phases.cachedRequests.reduce((n, row) => n + row.bytes, 0);
  phase = 'service worker';
  result.worker = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { supported: false };
    const reg = await navigator.serviceWorker.getRegistration();
    return { supported: true, active: !!reg?.active, scope: reg?.scope };
  });
} catch (error) {
  result.fatal = error.stack || String(error);
  result.longTasks ??= await held().catch(() => null);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  const failures = loadProbeFailures(result);
  if (failures.length) {
    result.failures = failures;
    for (const failure of failures) console.error(`LOAD BUDGET: ${failure}`);
    process.exitCode = 1;
  }
  fs.mkdirSync('shots', { recursive: true });
  fs.writeFileSync(`shots/load-${new URL(base).port}.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ...result, phases: { ...result.phases, criticalRequests: result.phases.criticalRequests?.length } }, null, 2));
  await browser.close();
}
