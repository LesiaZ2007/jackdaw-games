import { expect, test } from '@playwright/test';

test('Cornerstones: preview, rotate, flip, place, and screen sizes against a bot', async ({
  browser,
}) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Cornerstones\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Cornerstones', exact: true }).click();

  const board = page.getByRole('img', { name: /^The floor/ });
  await expect(board).toBeVisible({ timeout: 15_000 });

  // Pick a piece, rotate, flip, then place if it's legal.
  const firstPiece = page
    .getByRole('group', { name: /^Pieces of size / })
    .getByRole('button')
    .first();
  await firstPiece.click();

  const rotate = page.getByRole('button', { name: 'Rotate piece' });
  const flip = page.getByRole('button', { name: 'Flip piece' });
  await expect(rotate).toBeEnabled();
  await expect(flip).toBeEnabled();
  await rotate.click();
  await flip.click();

  // Switch tray pages with no scrollbars.
  await page.getByRole('tab', { name: /1 to 3/ }).click();
  const unitBtn = page.getByRole('button', { name: /^Unit \(1 square\)/ });
  await expect(unitBtn).toBeVisible();
  await unitBtn.click();
  const placeBtn = page.getByRole('button', { name: 'Place', exact: true });
  await expect(placeBtn).toBeEnabled({ timeout: 10_000 });
  await placeBtn.click();

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(board).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
