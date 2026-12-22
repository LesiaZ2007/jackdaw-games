import { expect, test } from '@playwright/test';

test('Landlord: bidding, guide sheet, and screen sizes against bots', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Landlord\b/ })
    .first()
    .click();

  const addBot = page.getByRole('button', { name: 'Add a computer player' }).first();
  await addBot.click();
  await addBot.click();
  await page.getByRole('button', { name: 'Start Landlord', exact: true }).click();

  const hand = page.getByRole('group', { name: 'Your cards' });
  await expect(hand.getByRole('button').first()).toBeVisible({ timeout: 15_000 });
  const count = await hand.getByRole('button').count();
  expect(count).toBeGreaterThanOrEqual(17);

  // Open and close the "What can I play?" guide sheet.
  await page.getByRole('button', { name: 'What can I play?' }).click();
  await expect(page.getByRole('dialog', { name: 'What can I play?' })).toBeVisible();
  await page.getByRole('button', { name: 'Close guide' }).click();

  // Wait for our bid turn if a bot bids first, then pass or bid.
  const passOrBid = page
    .getByRole('button', { name: /^(Pass|Bid 1|Bid 2|Bid 3)$/ })
    .and(page.locator(':enabled'))
    .first();
  await expect(passOrBid).toBeVisible({ timeout: 15_000 });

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
