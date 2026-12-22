import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, game: string) {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: new RegExp(game) })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start ' + game }).click();
}

/** Everything matched is inside the screen, and the page doesn't scroll. */
async function fits(page: Page, what: string, sizes: [number, number][]) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.locator(what).evaluateAll((nodes) => ({
          off: nodes.filter((el) => {
            const b = el.getBoundingClientRect();
            return b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1;
          }).length,
          scrolls: document.documentElement.scrollHeight > innerHeight + 1,
        })),
      )
      .toEqual({ off: 0, scrolls: false });
  }
}
const SIZES: [number, number][] = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [1280, 800],
  [375, 667],
];

test('Inkling prints a guess from the keys and the keyboard, and refuses a non-word', async ({
  page,
}) => {
  await open(page, 'Inkling');
  const sheet = page.locator('.ikl-proof');
  await expect(sheet).toHaveAccessibleName('No guesses yet');
  await fits(page, '.ikl-key, .ikl-slot', SIZES);
  for (const c of 'cran') await page.getByRole('button', { name: c, exact: true }).click();
  await page.keyboard.type('e');
  await page.getByRole('button', { name: 'Print' }).click();
  await expect(sheet).toHaveAccessibleName(/^C (right place|in the word|not in the word)/);
  await page.keyboard.type('zzzzz');
  await page.keyboard.press('Enter');
  await expect(page.locator('.is-set')).toHaveCount(5);
  await page.getByRole('button', { name: 'Take a letter back' }).click();
  await expect(page.locator('.is-set')).toHaveCount(4);
});

test('Scarecrow fills in letters and brings crows, from the keys and the keyboard', async ({
  page,
}) => {
  await open(page, 'Scarecrow');
  await expect(page.getByLabel('0 of 7 crows')).toBeVisible();
  await fits(page, '.scw-key, .scw-place', SIZES);
  await page.keyboard.type('e');
  await expect(page.getByRole('button', { name: /^e, (not )?in it$/ })).toBeDisabled();
  await page.getByRole('button', { name: 'q', exact: true }).click();
  // No more than one or two phrases have a Q, so a crow has all but surely landed.
  await expect(page.getByRole('button', { name: /^q, (not )?in it$/ })).toBeDisabled();
  await expect(page.locator('.scw-fence .scw-crow, .scw-letter').first()).toBeVisible();
});

test('Four of a Kind picks, shuffles and counts a wrong four', async ({ page }) => {
  await open(page, 'Four of a Kind');
  const blocks = page.locator('.fok-block');
  await expect(blocks).toHaveCount(16);
  await fits(page, '.fok-block, .fok-face > span, .fok-btn', SIZES);
  const match = page.getByRole('button', { name: 'Match' });
  await expect(match).toBeDisabled();
  for (const i of [0, 1, 2, 3]) await blocks.nth(i).click();
  await page.getByRole('button', { name: 'Shuffle' }).click();
  await expect(page.locator('.fok-block[aria-pressed=true]')).toHaveCount(4);
  await match.click();
  // Either a lucky four turns over, or a try is spent.
  await expect(
    page.locator('.fok-block.is-found').first().or(page.getByLabel('3 of 4 mistakes left')),
  ).toBeVisible();
});

test('Soundings opens water, marks a square and never opens a marked one', async ({ page }) => {
  await open(page, 'Soundings');
  const covered = page.getByRole('button', { name: /: covered$/ });
  await expect(covered.first()).toBeVisible();
  await fits(page, '.snd-cell, .snd-tools button', SIZES);
  const before = await covered.count();
  const square = page.locator('.snd-cell.is-land').first();
  const cell = page.locator(`[data-cell="${await square.getAttribute('data-cell')}"]`);
  await page.getByRole('button', { name: /^Mark/ }).click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/: marked$/);
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/: covered$/);
  await cell.click();
  // Water or a mine: either way it's no longer covered.
  await expect(cell).not.toHaveAccessibleName(/: (covered|marked)$/);
  expect(await covered.count()).toBeLessThan(before);
});
