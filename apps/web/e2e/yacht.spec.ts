import { expect, test } from '@playwright/test';

test('Yacht: roll, hold, write a box, and the bot answers', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Yacht\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Yacht', exact: true }).click();

  const dice = page.getByRole('group', { name: /^Dice/ });
  await page.getByRole('button', { name: /^Roll/ }).click();
  await expect(dice.getByRole('button', { name: /^[1-6]$/ })).toHaveCount(5);
  const first = dice.getByRole('button').first();
  const face = (await first.getAttribute('aria-label'))!;
  await first.click();
  await expect(first).toHaveAccessibleName(`${face}, held`);
  await page.getByRole('button', { name: /^Roll again/ }).click();
  await expect(page.getByLabel('1 rolls left')).toBeVisible();
  await expect(first).toHaveAccessibleName(`${face}, held`);

  const chance = page.getByRole('button', { name: /^Chance: worth/ });
  await chance.click();
  await page.getByRole('button', { name: /^Write \d+/ }).click();
  await expect(page.getByRole('status').filter({ hasText: /rolled|is up/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Roll/ })).toBeEnabled({ timeout: 30_000 });

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('button', { name: /^Roll/ })).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: /^Chance/ })).toBeInViewport({ ratio: 0.99 });
  }
});
