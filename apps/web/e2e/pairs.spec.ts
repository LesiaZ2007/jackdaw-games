import { expect, test } from '@playwright/test';

test('Concentration: a turn against a bot, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Concentration\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Concentration', exact: true }).click();

  const grid = page.getByRole('group', { name: 'Bestiary cards' });
  await expect(grid.getByRole('button')).toHaveCount(20);
  await grid.getByRole('button').first().click();
  await expect(grid.locator('button[data-state="up"]')).toHaveCount(1);
  await grid.locator('button[data-state="down"]').first().click();
  await expect(grid.locator('button[data-state="up"]')).toHaveCount(2);

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(grid.getByRole('button').last()).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
