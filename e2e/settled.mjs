// The map once it stands still: #loading gone, and, in a build with terrain, the terrain in and risen to the
// relief the page wants (web/app.js: the ground rises over about a second after it arrives, and the camera rides on
// it). With the GPU drawing (playwright.config.mjs, macOS) "loaded" comes seconds sooner than with SwiftShader, so a
// test that measures the camera or takes a "before" screenshot must wait for this, not only for #loading.
import { expect } from '@playwright/test';

// `terrain: false` for a spec that never measures the ground (the monument cards draw their own offscreen render):
// under software GL the heights can take minutes to arrive on a slow machine, and a card test would time out waiting
// for a rise it does not read. Everything else, including the settle that asks for frames, still happens.
export async function settled(page, { terrain = true } = {}) {
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60_000 });
  if (terrain) {
    await expect.poll(() => page.evaluate(() => {
      const t = window.__dbg.terrain();
      if (!t.source) return true;                                   // a build without terrain
      if (t.state === 'failed') return true;
      if (t.state === 'flat') return false;                         // still to start: the tiles come first
      return t.state === 'ready' && Math.abs(t.relief - window.__dbg.relief) < 1e-6;
    }), { timeout: 120_000 }).toBe(true);   // software GL + the tile stream can hold the relief up for a minute
  }
  // Everything the start leaves for later (the streets, the trees, the monuments, the trams) is in, or has failed: a
  // layer that arrives between two shots is a difference no test means to measure.
  await expect.poll(() => page.evaluate(() => window.__dbg.settled), { timeout: 120_000 }).toBe(true);
  // The photograph comes in tiles, as many at a time as the map wants for where it looks, and each is a change of the
  // picture too: the frames that ask for them and lay them down are drawn, and then none is on its way.
  await expect.poll(() => page.evaluate(() => { window.__dbg.invalidate(500); return window.__dbg.clipStats()?.busy ?? false; }), { timeout: 120_000 }).toBe(false);
  // #23: an idle map draws nothing until it is asked — the settle is the moment after the last change, so ask for
  // the frames any test's "before" count or screenshot waits on. Without this a measured idle page reads as 0 fps.
  await page.evaluate(() => window.__dbg.invalidate(2000));
}
