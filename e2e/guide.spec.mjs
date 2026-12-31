// The digital tour (web/guide.js): from its button and from its link, on by itself, held by a hand, and into the funicular.
import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });
const stepped = (page, seconds) => page.evaluate(s => { for (let i = 0; i < s * 20; i++) window.__dbg.guide.step(0.05); return window.__dbg.guide.at; }, seconds);

test('the tour opens from the map, goes from place to place, lets a hand take the camera, and gives the map back', async ({ page }) => {
  await page.goto('/?lang=en&weather=none&tram=0', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loading')).toBeHidden({ timeout: 120_000 });
  await page.locator('.guide-open').click();
  const card = page.locator('.guide-card');
  await expect(card.locator('h2')).toHaveText('Ban Jelačić Square', { timeout: 60_000 });
  await expect(page.locator('.home-acts')).toBeHidden();
  // It goes on by itself, and the card with it.
  expect(await stepped(page, 22)).toBe('dolac');
  await expect(card.locator('h2')).toHaveText('Dolac');
  await expect(card.locator('.guide-foot a').first()).toHaveAttribute('href', /^https:/);
  // A hand on the map holds it; the arrow goes on to the next place.
  const canvas = await page.locator('canvas#c, #map canvas, canvas').first().boundingBox();
  await page.mouse.move(canvas.x + canvas.width * 0.7, canvas.y + canvas.height * 0.3);
  await page.mouse.down(); await page.mouse.move(canvas.x + canvas.width * 0.7 + 30, canvas.y + canvas.height * 0.3 + 10, { steps: 3 }); await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__dbg.guide.runs)).toBe(false);
  await page.keyboard.press('ArrowRight');
  await expect(card.locator('h2')).toHaveText('The cathedral');
  await page.keyboard.press('Escape');
  await expect(page.locator('.guide')).toBeHidden();
  await expect(page.locator('.home-acts')).toBeVisible();
  await expect(page.locator('.guide-open')).toBeFocused();
});

test('a link opens it at its place, and from there one gets on the funicular', async ({ page }) => {
  await page.goto('/?lang=hr&weather=none&tram=0&tour=lotrscak', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.guide-card h2')).toHaveText('Lotrščak i uspinjača', { timeout: 120_000 });
  await expect(page.locator('#loading')).toBeHidden({ timeout: 120_000 });
  await page.locator('.guide-act').click();
  await expect(page.locator('body')).toHaveClass(/riding/, { timeout: 120_000 });
  await expect(page.locator('.guide')).toBeHidden();
});
