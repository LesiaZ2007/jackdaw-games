import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, game: string) {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: new RegExp('^' + game + '\\b') })
    .first()
    .click();
  await page.getByRole('listitem', { name: 'Seat 3, open' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Add a computer player' }).click();
  await page.getByRole('button', { name: 'Start ' + game }).click();
}

/** The board and every button are on the screen, and the page doesn't scroll. */
async function fits(page: Page) {
  const sizes: [number, number][] = [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 800],
    [375, 667],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.locator('.jdduel-cell, .jdduel-tools button').evaluateAll((nodes) => ({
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

const GAMES: [game: string, taps: string[], after: RegExp][] = [
  ['Chess', ['e2 White pawn', 'e4 empty'], /^e4 White pawn$/],
  ['Go', ['E5 empty', 'E5 empty'], /^E5 black$/],
  ['Reversi', ['d6 empty', 'd6 empty'], /^d6 (black|white)$/],
  ['Four in a Row', ['d1 empty', 'd1 empty'], /^d1 red$/],
];
for (const [game, taps, after] of GAMES)
  test(`${game} fits every screen and takes a move`, async ({ page }) => {
    await open(page, game);
    await expect(page.getByRole('group', { name: 'Board' })).toBeVisible();
    await fits(page);
    for (const label of taps) await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.getByRole('button', { name: after })).toBeVisible();
  });
