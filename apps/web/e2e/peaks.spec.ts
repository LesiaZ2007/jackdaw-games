import { expect, test } from '@playwright/test';

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

test('TriPeaks takes cards next in rank, turns the hours, and keeps its place', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^TriPeaks\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start TriPeaks' }).click();
  const slabs = page.locator('.tpk-slab');
  await expect(slabs).toHaveCount(28);

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 800],
    [375, 667],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const at of [0, 18, 27]) await expect(slabs.nth(at)).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: /^Next hour/ })).toBeInViewport({ ratio: 0.99 });
  }

  // Takes whatever fits, a few at a time, until at least one card is gone and two hours are too.
  const gone = page.locator('.tpk-slab.is-gone');
  const pack = page.locator('.tpk-turn');
  const hour = async () => Number(await pack.getAttribute('data-hour'));
  const up = page.locator('.tpk-sun b');
  for (let i = 0; i < 12 && ((await gone.count()) < 1 || (await hour()) < 2); i++) {
    const sun = RANKS.indexOf((await up.textContent())!);
    const free = page.locator('.tpk-slab.is-free');
    const cards = await free.allTextContents();
    const fit = cards.findIndex((c) => [1, 12].includes(Math.abs(RANKS.indexOf(c) - sun)));
    if (fit >= 0) {
      const before = await gone.count();
      await free.nth(fit).click();
      await expect(gone).toHaveCount(before + 1);
      await expect(up).toHaveText(cards[fit]!);
    } else {
      const before = await hour();
      await page.getByRole('button', { name: /^Next hour/ }).click();
      await expect(pack).toHaveAttribute('data-hour', String(before + 1));
    }
  }
  expect(await gone.count()).toBeGreaterThan(0);

  // Turning an hour sends everything, so a refresh lands in the same place.
  const hours = await hour();
  await page.getByRole('button', { name: /^Next hour/ }).click();
  await expect(pack).toHaveAttribute('data-hour', String(hours + 1));
  const left = await gone.count();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(gone).toHaveCount(left);
  await expect(pack).toHaveAttribute('data-hour', String(hours + 1));
});
