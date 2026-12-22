import { expect, test } from '@playwright/test';

test('Trap the Cat: staging and placing a stone on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Trap the Cat\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Trap the Cat', exact: true }).click();

  const board = page.getByRole('group', { name: 'Garden courtyard grid' });
  const confirm = page.getByRole('button', { name: 'Place it' });
  await expect(board).toBeVisible();
  await expect(confirm).toBeDisabled();

  const openHex = board.locator('button[data-legal="true"]').first();
  await openHex.click();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(confirm).toBeDisabled();

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(confirm).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
