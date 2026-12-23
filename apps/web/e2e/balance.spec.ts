import { expect, test } from '@playwright/test';

test('On Balance: play a round with bots, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^On Balance\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start On Balance', exact: true }).click();

  await expect(page.getByRole('img', { name: /Balance scale/ })).toBeVisible({ timeout: 15_000 });
  // Wren starts as Judge in round 1; wait for bots to lay cards, then pick one.
  const cards = page.getByRole('group', { name: 'Played cards' }).getByRole('button');
  await expect(cards.first()).toBeVisible({ timeout: 15_000 });
  await cards.first().click();
  await page.getByRole('button', { name: 'Tip the scale', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Next round', exact: true })).toBeVisible();

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('img', { name: /Balance scale/ })).toBeInViewport({ ratio: 0.9 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
