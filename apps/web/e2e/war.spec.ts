import { expect, test } from '@playwright/test';

test('War: march clashes against a bot, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^War\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start War', exact: true }).click();

  await expect(page.getByRole('img', { name: /Six-panel battle screen/ })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'March', exact: true }).click();
  await expect(page.getByText(/Clash 1 of/)).toBeVisible({ timeout: 15_000 });

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('img', { name: /Six-panel battle screen/ })).toBeInViewport({
      ratio: 0.9,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
