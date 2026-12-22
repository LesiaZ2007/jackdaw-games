import { expect, test } from '@playwright/test';

test('Sudoku: a digit, a note, a clash and a hint', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Sudoku\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Sudoku', exact: true }).click();
  const grid = page.getByRole('group', { name: 'Grid' });
  const pad = page.getByRole('group', { name: 'Digits' });
  await expect(grid.getByRole('button')).toHaveCount(81);

  // A digit already printed in the same row always clashes.
  const labels = await grid
    .getByRole('button')
    .evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!));
  const at = labels.findIndex(
    (l, i) =>
      l.endsWith('empty') &&
      labels.some((o, j) => (j / 9) >> 0 === (i / 9) >> 0 && o.endsWith('printed')),
  );
  const row = Math.floor(at / 9);
  const digit = labels
    .slice(row * 9, row * 9 + 9)
    .find((l) => l.endsWith('printed'))!
    .match(/, (\d), printed/)![1]!;
  const square = grid.getByRole('button').nth(at);
  await square.click();
  await page.getByRole('button', { name: 'Notes' }).click();
  await pad.getByRole('button', { name: new RegExp(`^Note ${digit},`) }).click();
  await expect(square).toHaveAccessibleName(new RegExp(`notes ${digit}`));
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await pad.getByRole('button', { name: new RegExp(`^Place ${digit},`) }).click();
  await expect(square).toHaveAccessibleName(new RegExp(`${digit}, clashes`));
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(square).not.toHaveAccessibleName(/clashes|empty/);

  for (const [width, height] of [
    [320, 600],
    [375, 667],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(grid).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: 'Hint' })).toBeInViewport({ ratio: 0.99 });
  }
});
