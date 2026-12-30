// The growth film in the real look (web/film.js): from today back to the two hills, then the city falls into place year by
// year, on its own screen.
import { test, expect } from '@playwright/test';

const open = async page => {
  await page.addInitScript(() => localStorage.setItem('zagreb-real', '1'));
  await page.goto('/?film=60&weather=none&tram=0&lang=en');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 180_000 });
  await page.locator('.grow-open').click();
};
const state = page => page.evaluate(() => ({ ...window.__dbg.playState(), now: window.__dbg.uniforms.uYear.value, real: document.body.classList.contains('real'), town: window.__dbg.uniforms.uTown.value.x }));

test('the film plays in the real look, takes the keyboard, and gives everything back', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page);
  const film = page.locator('.film'), play = page.locator('.film-play'), at = page.locator('.film-at');
  await expect(film).toBeVisible();
  await expect(play).toBeFocused();
  await expect(page.locator('.modes')).toBeHidden();
  let s = await state(page);
  expect(s).toMatchObject({ playing: true, real: true });
  await expect.poll(() => state(page).then(s => s.town), { timeout: 30_000 }).toBe(1);   // the meadows are in
  await expect.poll(() => state(page).then(s => s.now), { timeout: 60_000, intervals: [50] }).toBeLessThan(1400);   // and it has run back
  // the space bar pauses; the slider then moves the year from the keyboard
  await page.keyboard.press('Space');
  await expect.poll(() => state(page).then(s => s.playing)).toBe(false);
  await expect(play).toHaveAttribute('aria-label', "Play the city's growth");
  // The line is the film's own time, a thousandth a step.
  await page.evaluate(async () => {
    const { paceTime } = await import('/fall.js'), e = document.querySelector('.film-at');
    e.value = String(Math.ceil(1000 * paceTime(1895)));
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.film-year')).toHaveText('1895', { timeout: 20_000 });
  await at.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.film-year')).toHaveText('1896', { timeout: 20_000 });
  await expect(at).toHaveAttribute('aria-valuetext', '1896');
  // Escape closes it: today's city, the button that opened it has the keyboard again
  await page.keyboard.press('Escape');
  await expect(film).toBeHidden();
  await expect(page.locator('.grow-open')).toBeFocused();
  s = await state(page);
  expect(s).toMatchObject({ playing: false, now: 2026, town: 0 });
  expect(errors).toEqual([]);
});

test('who asks for less motion sees the years in still pictures, without the falling and the flying', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('.film')).toBeVisible();
  const eye = () => page.evaluate(() => window.__dbg.camera.position.toArray().map(Math.round).join());
  await expect.poll(() => state(page).then(s => s.town), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => state(page).then(s => s.now), { timeout: 60_000 }).toBeGreaterThan(1201);
  const from = await eye();
  await expect.poll(() => state(page).then(s => s.now), { timeout: 60_000 }).toBeGreaterThan(1210);
  expect(await eye()).toBe(from);
  expect(await page.evaluate(() => window.__dbg.uniforms.uRise.value)).toBeLessThan(0.1);   // nothing hangs in the air
});
