// The page as a new visitor meets it: the city as it is, two things to do, and the ride one press away. Every other spec
// opens "By year" (playwright.config.mjs storageState); this one starts with nothing remembered.
import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const watchErrors = page => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  return errors;
};
// A weekday morning, so that the timetable has trams on every line whatever the clock says.
const open = async (page, query = '') => {
  await page.goto(`/?lang=en&weather=none&date=2026-11-05&sun=08:00${query}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loading')).toBeHidden({ timeout: 90_000 });
};
const real = page => page.locator('.modes [data-real="1"]'), byYear = page => page.locator('.modes [data-mode="0"]');

test('a new visitor sees the city as it is; "By year" brings the legend and the timeline, and is remembered', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await open(page);
  await expect(real(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timeline')).toBeHidden();
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('.home-acts')).toBeVisible();
  await byYear(page).click();
  await expect(byYear(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timeline')).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(byYear(page)).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('the button gets on a tram: the sheet of trams, the seat, the radio\'s list, and out again', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await open(page);
  const cta = page.locator('.board-open');
  await expect(cta).toBeVisible({ timeout: 120_000 });
  await cta.click();
  const sheet = page.locator('dialog.board');
  await expect(sheet).toBeVisible();
  const trams = sheet.locator('[data-trip]');
  await expect(trams.first()).toBeVisible({ timeout: 60_000 });
  // The list is drawn anew every second, so the press goes to whichever tram is first at that moment.
  await sheet.evaluate(d => d.querySelector('[data-trip]').click());
  await expect(sheet).toBeHidden();
  const hud = page.locator('.ride-hud');
  await expect(hud).toBeVisible({ timeout: 60_000 });
  await expect(hud.locator('.ride-line')).not.toBeEmpty();
  await expect(cta).toBeHidden();
  // The radio is off until asked for, and asking only opens the list: no station is called before one is chosen.
  await expect(hud.locator('.ride-radio')).toBeHidden();
  await hud.locator('[data-do="radio"]').click();
  await expect(hud.locator('.ride-radio')).toBeVisible();
  for (const name of ['HRT', 'Otvoreni', 'Antena', 'Extra', 'Yammat']) await expect(hud.locator('.radio-list')).toContainText(name);
  await page.keyboard.press('Escape');
  await expect(hud).toBeHidden({ timeout: 60_000 });
  await expect(cta).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('the switch and both buttons fit side by side, whole and big enough for a thumb', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page);
    await expect(page.locator('.board-open')).toBeVisible({ timeout: 120_000 });
    const boxes = await page.locator('.home-acts > button:visible, .modes > button:visible').evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    expect(boxes.length).toBeGreaterThanOrEqual(4);
    for (const [l, t, r, b] of boxes) {
      expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(390);
      expect(t).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(844);
      expect(Math.min(r - l, b - t)).toBeGreaterThanOrEqual(32);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
