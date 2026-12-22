import { expect, test } from '@playwright/test';

test('Snakes and Ladders: roll, the bot rolls, and it comes back round', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Snakes and Ladders\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Snakes and Ladders', exact: true }).click();

  const main = page.getByRole('button', { name: /^Roll/ });
  await expect(main).toBeEnabled({ timeout: 15_000 });
  // A six rolls again, so keep going until the turn passes to the bot and comes back.
  await expect(async () => {
    if (await main.isVisible()) await main.click();
    await expect(page.getByText(/^Bot .* rolled/)).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });
  await expect(main).toBeEnabled({ timeout: 20_000 });

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(main).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
