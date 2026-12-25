import { expect, test } from '@playwright/test';

test('Billiards against a bot on phone, laptop, and TV', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  const code = page.url().split('/').pop()!;
  await page
    .getByRole('button', { name: /^Billiards\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Billiards', exact: true }).click();

  const table = page.locator('.blr-table');
  const power = page.getByRole('slider', { name: 'Power' });
  await expect(table).toBeVisible();
  const tv = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await tv.goto('/tv/' + code, { waitUntil: 'domcontentloaded' });
  await expect(tv.locator('.blr-tv .blr-table')).toBeVisible();

  // Whoever breaks, it comes round to Wren, who may be given the cue ball anywhere.
  await expect(power).toHaveAttribute('aria-disabled', 'false', { timeout: 90_000 });
  await power.focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowUp');
  await expect(power).toHaveAttribute('aria-valuenow', /^(8|9|100)/);
  await page.keyboard.press('Space');
  await expect(power).toHaveAttribute('aria-disabled', 'true');
  await expect(power).toHaveAttribute('aria-valuenow', '0');

  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [844, 390],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(table).toBeInViewport({ ratio: 0.999 });
    await expect(power).toBeInViewport({ ratio: 0.999 });
  }
  for (const [width, height] of [
    [1440, 900],
    [960, 540],
  ] as const) {
    await tv.setViewportSize({ width, height });
    await expect(tv.locator('.blr-tv .blr-table')).toBeInViewport({ ratio: 0.999 });
  }
});
