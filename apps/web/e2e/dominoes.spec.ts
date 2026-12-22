import { expect, test } from '@playwright/test';

test('Dominoes: a turn against a bot, on every size of screen', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Dominoes\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Dominoes', exact: true }).click();

  const rack = page.getByRole('group', { name: 'Your tiles' });
  await expect(rack.getByRole('button')).toHaveCount(7);
  const draw = page.getByRole('button', { name: 'Draw until one fits' });
  const ready = rack.locator('button:enabled').first();
  await expect(draw.or(ready).first()).toBeVisible({ timeout: 15_000 });
  if (await draw.isVisible()) await draw.click();
  await expect(ready).toBeVisible();

  const held = await rack.getByRole('button').count();
  await ready.click();
  await page
    .getByRole('button', { name: /^(Play \d-\d|On the \d|Left end)$/ })
    .first()
    .click();
  await expect(rack.getByRole('button')).toHaveCount(held - 1);
  await expect(page.getByRole('group', { name: /^The line: / })).toBeVisible();

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(rack.getByRole('button').last()).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
