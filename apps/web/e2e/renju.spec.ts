import { expect, test } from '@playwright/test';

test('Renju against a bot on phone, laptop, and TV', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  const code = page.url().split('/').pop()!;
  await page
    .getByRole('button', { name: /^Renju\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Renju', exact: true }).click();

  const board = page.getByRole('group', { name: 'Board', exact: true });
  await expect(board).toBeVisible();
  await expect(page.locator('.jdduel-note')).toContainText('Your move');

  // Two-tap placement with magnifier preview.
  const h8 = board.locator('[aria-label^="H8 "]');
  await h8.click();
  await expect(page.locator('.jdduel-lens')).toBeVisible();
  await page.getByRole('button', { name: /Place H8/i }).click();
  await expect(page.locator('.jdduel-cell[data-trace=to]')).toHaveCount(1);

  for (const [width, height] of [
    [360, 640],
    [375, 667],
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(
      page.locator('.jdduel-tools').getByRole('button', { name: 'Options', exact: true }),
    ).toBeInViewport({ ratio: 0.999 });
    await expect(board).toBeInViewport({ ratio: 0.999 });
    if (width === 390) await page.emulateMedia({ colorScheme: 'dark' });
    if (width === 1440) await page.emulateMedia({ colorScheme: 'light' });
  }

  const tv = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await tv.goto('/tv/' + code, { waitUntil: 'domcontentloaded' });
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [960, 540],
  ] as const) {
    await tv.setViewportSize({ width, height });
    await expect(tv.locator('.jdduel-tv .jdduel-grid')).toBeInViewport();
  }
});
