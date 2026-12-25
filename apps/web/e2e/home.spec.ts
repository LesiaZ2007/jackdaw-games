import { expect, test } from '@playwright/test';

test('the code chits on the home page take typing, and Join opens that lobby', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  // Click where the chits are drawn, as a person would (real hit-testing), then type.
  const box = (await page.locator('.cab-join .jd-chits').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.keyboard.type('abcd');
  await expect(page.getByLabel('Lobby code')).toHaveValue('ABCD');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.waitForURL(/\/r\/ABCD$/);
});

test('the token on the home page opens the token picker and remembers the choice', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Change your animal and color' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your token' });
  await sheet.getByRole('button', { name: 'Otter' }).click();
  await sheet.getByRole('button', { name: 'Ochre' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();
  const saved = await page.evaluate(() => localStorage.getItem('jackdaw:avatar'));
  expect(JSON.parse(saved!)).toEqual({ crest: 'otter', tint: 'ochre' });
  await page.reload();
  // A click before the page is ready does nothing, so try until the sheet is open.
  await expect(async () => {
    if (!(await sheet.isVisible()))
      await page.getByRole('button', { name: 'Change your animal and color' }).click();
    await expect(sheet).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(sheet.getByRole('button', { name: 'Otter' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('Browse the games scrolls down to the shelves, which turn, search and fit a group', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const games = page.getByRole('heading', { name: 'The games', level: 2 });
  await expect(games).not.toBeInViewport();
  await page.getByRole('button', { name: 'Browse the games' }).click();
  await expect(games).toBeInViewport();

  // The arrows turn a shelf to its last covers, then stop.
  const last = page.getByRole('region', { name: 'Card games' }).getByRole('link').last();
  await expect(last).not.toBeInViewport({ ratio: 0.9 });
  const more = page.getByRole('button', { name: 'More of Card games' });
  // It's off until the shelf has been measured.
  await expect(more).toBeEnabled();
  await expect(async () => {
    // One press a page, however many games there are.
    if (await more.isEnabled()) await more.click();
    await expect(more).toBeDisabled({ timeout: 1000 });
  }).toPass();
  // Pressing the arrow can stop the page partway down, with only the shelf's heading in view.
  await page.getByRole('region', { name: 'Card games' }).scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.9 });

  // A group size leaves out what won't fit.
  await page.getByLabel('Find games by group size').selectOption('12');
  // A game can stand on more than one shelf.
  const party = page.getByRole('region', { name: 'Party games' });
  await expect(party.getByRole('link', { name: /^Mafia/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Poker/ })).toHaveCount(0);
  await page.getByLabel('Find games by group size').selectOption('');

  // The index finds a game by name, however it's spelled.
  await page.getByRole('button', { name: 'Index' }).click();
  await page.getByLabel('Find a game by name').fill('rock-paper');
  const entry = page.getByRole('link', { name: /Rock Paper Scissors/ });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await page.waitForURL(/\/games\/rps$/);
});

test('Surprise me draws a game that fits the group', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Find games by group size').selectOption('15');
  await page.getByRole('button', { name: 'Surprise me' }).click();
  const sheet = page.getByRole('dialog', { name: 'How about this one?' });
  await expect(sheet.getByRole('button', { name: 'Draw again' })).toBeEnabled();
  await expect(sheet.getByText(/–15 players/)).toBeVisible();
  await sheet.getByRole('link', { name: 'See the game' }).click();
  await page.waitForURL(/\/games\/[a-z-]+$/);
});

test('a short link opens its lobby, and other short paths are not found', async ({ page }) => {
  await page.goto('/qgyr');
  await page.waitForURL(/\/r\/QGYR$/);
  const missing = await page.goto('/notacode');
  expect(missing?.status()).toBe(404);
});
