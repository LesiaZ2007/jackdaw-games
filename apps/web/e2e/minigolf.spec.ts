import { expect, test } from '@playwright/test';

test('Mini Golf: putt against a bot, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Mini Golf\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Mini Golf', exact: true }).click();

  await expect(page.getByRole('img', { name: /, par \d$/ })).toBeVisible({ timeout: 15_000 });
  const putt = page.getByRole('button', { name: 'Putt', exact: true });
  await expect(putt).toBeEnabled();
  await putt.click();
  await expect(page.locator('.mgolf-count')).toHaveText(/(Strokes|Sunk)\s*1/, { timeout: 15_000 });

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('img', { name: /, par \d$/ })).toBeInViewport({ ratio: 0.9 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
