import { expect, test } from '@playwright/test';

test('Pyramid: solo deal, hint, stock draw, undo, and responsive fit', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Pyramid\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Pyramid', exact: true }).click();

  const field = page.getByRole('group', { name: 'The pyramid' });
  await expect(field.locator('button:enabled').first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/^Hint:/);

  const stock = page.getByRole('button', { name: /^Draw from stock/ });
  await stock.click();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(stock).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
