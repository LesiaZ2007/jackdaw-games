import { expect, test } from '@playwright/test';

test('Go Fish: ask a bot for a rank and fit every viewport', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Go Fish\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Go Fish', exact: true }).click();

  const hand = page.getByRole('group', { name: 'Your cards' });
  await expect(hand.getByRole('button').first()).toBeVisible({ timeout: 15_000 });
  // The last card is never tucked under another of its rank, whatever the deal.
  await hand.getByRole('button').last().click();

  const askBtn = page.getByRole('button', { name: /^(Ask .+ for |Pick |Waiting for )/ });
  await expect(askBtn).toBeEnabled();
  await askBtn.click();

  await expect(page.getByRole('list', { name: 'Fish printed so far' })).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText(/You|asked|took|fished|printed/);

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(askBtn).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
