import { expect, test } from '@playwright/test';

// It opens squares blind, so now and then it hits three mines and the game ends: deal again.
test.describe.configure({ retries: 2 });

test('Minesweeper: the board keeps its place once the hint has gone', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Minesweeper\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Minesweeper', exact: true }).click();

  const hint = page.getByText('A number says how many mines touch that square.');
  await expect(hint).toBeVisible();
  const board = page.locator('.snd-sheet');
  const before = (await board.boundingBox())!.height;
  const covered = page.locator('[data-cell][aria-label$=": covered"]');
  for (let i = 0; i < 6 && (await hint.isVisible()); i++) {
    const left = await covered.count();
    await covered.nth(Math.floor(left / 2)).click();
    await expect.poll(() => covered.count()).toBeLessThan(left);
  }
  await expect(hint).toBeHidden();

  for (const [width, height] of [
    [375, 667],
    [320, 600],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const open = page.getByRole('button', { name: 'Open', exact: true });
    await expect.poll(async () => (await open.boundingBox())!.height).toBeLessThan(80);
    await expect.poll(async () => (await board.boundingBox())!.height).toBeGreaterThan(280);
  }
  await page.setViewportSize({ width: 375, height: 667 });
  await expect
    .poll(async () => (await board.boundingBox())!.height)
    .toBeGreaterThanOrEqual(before - 1);
});
