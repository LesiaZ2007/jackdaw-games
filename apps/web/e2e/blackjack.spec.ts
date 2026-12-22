import { expect, test } from '@playwright/test';

test('Blackjack: bet, play a hand, and bet again', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Blackjack\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Blackjack', exact: true }).click();

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('button', { name: 'At least 5' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add 10' }).click();
  await page.getByRole('button', { name: 'Add 5', exact: true }).click();
  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('button', { name: 'Bet 15' })).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: 'Bet everything' })).toBeInViewport({
      ratio: 0.99,
    });
  }
  await page.getByRole('button', { name: 'Bet 15' }).click();

  // A blackjack ends the hand by itself, so standing is only sometimes needed.
  const stand = page.getByRole('button', { name: 'Stand' });
  const again = page.getByRole('button', { name: /^Bet \d+/ });
  await expect(async () => {
    if (await stand.isEnabled({ timeout: 200 }).catch(() => false)) await stand.click();
    await expect(again).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  await expect(page.getByText('Hand 2 of 10')).toBeVisible();
});
