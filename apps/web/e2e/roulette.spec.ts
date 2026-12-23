import { expect, test } from '@playwright/test';

test('Roulette: place bets and spin with a bot, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Roulette\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Roulette', exact: true }).click();

  await expect(page.getByRole('img', { name: /Wheel of Fortune/ })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: /^Red\b/ }).click();
  await page.getByRole('button', { name: /^Place bets/ }).click();
  await expect(page.getByRole('button', { name: 'Next spin', exact: true })).toBeVisible({
    timeout: 15_000,
  });

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('img', { name: /Wheel of Fortune/ })).toBeInViewport({
      ratio: 0.9,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
