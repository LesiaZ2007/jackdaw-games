import { expect, test } from '@playwright/test';

test('Chinese Checkers: pick a stone, move it, and the bot answers', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Chinese Checkers\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Chinese Checkers', exact: true }).click();

  const main = page.getByRole('button', { name: /^(Pick a stone|Move it)$/ });
  await expect(main).toBeVisible();
  const reachable = page.getByRole('button', { name: /, reachable$/ });
  const mine = page.getByRole('button', { name: /^Hole / });
  await expect(mine.first()).toBeVisible({ timeout: 20_000 });
  const stones = await mine.count();
  for (let i = 0; i < stones && !(await reachable.count()); i++) await mine.nth(i).click();
  await reachable.first().click();
  await expect(main).toHaveText('Move it');
  await main.click();
  await expect(main).toHaveText('Pick a stone');
  await expect(page.getByText(/^Your turn/)).toBeVisible({ timeout: 20_000 });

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
