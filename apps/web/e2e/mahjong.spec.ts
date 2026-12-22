import { expect, test } from '@playwright/test';

test('Mahjong: a turn against three bots, across phone and desktop sizes', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Mahjong\b/ })
    .first()
    .click();

  // Fill remaining 3 seats with bots (4-player game)
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  }
  await page.getByRole('button', { name: 'Start Mahjong', exact: true }).click();

  const hand = page.getByRole('region', { name: 'Your tiles' });
  await expect(hand.getByRole('button').first()).toBeVisible({ timeout: 15_000 });
  const initialCount = await hand.getByRole('button').count();
  expect([13, 14]).toContain(initialCount);

  // Toggle Suggest mark on and off
  const suggest = page.getByRole('button', { name: /^Suggest/ });
  await suggest.click();
  await expect(suggest).toHaveAttribute('aria-pressed', 'true');

  // If East (14 tiles), tap a tile twice to discard cleanly
  if (initialCount === 14) {
    const firstTile = hand.getByRole('button').first();
    await firstTile.click();
    await page.getByRole('button', { name: /^Throw away / }).click();
    await expect(hand.getByRole('button')).toHaveCount(13);
  }

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(hand.getByRole('button').last()).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
