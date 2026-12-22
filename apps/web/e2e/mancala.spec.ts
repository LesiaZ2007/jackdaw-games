import { expect, test } from '@playwright/test';

test('Mancala: a sowing that goes again, on a phone and the TV', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  const code = page.url().split('/').pop()!;
  await page
    .getByRole('button', { name: /^Mancala\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add a computer player' }).first().click();
  await page.getByRole('button', { name: 'Start Mancala', exact: true }).click();
  const board = page.getByRole('group', { name: 'Board', exact: true });
  await board.getByRole('button', { name: 'Pit 3, South, 4 seeds' }).click();
  await expect(page.locator('.jdduel-latest')).toContainText('go again');
  await page.getByRole('button', { name: 'Sow 4' }).click();
  await expect(board.getByRole('button', { name: 'Store, South, 1 seed' })).toBeAttached();
  await expect(page.locator('.jdduel-note')).toContainText('Your move');
  for (const [width, height] of [
    [375, 667],
    [844, 390],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const over = await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.documentElement.scrollHeight - innerHeight,
    ]);
    expect(Math.max(...over)).toBeLessThanOrEqual(0);
    const pit = (await board.getByRole('button', { name: /^Pit 1, South/ }).boundingBox())!;
    expect(pit.x).toBeGreaterThanOrEqual(0);
    expect(pit.y + pit.height).toBeLessThanOrEqual(height);
  }
  const tv = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await tv.goto('/tv/' + code);
  await expect(tv.getByRole('group', { name: 'Board', exact: true })).toBeVisible();
});
