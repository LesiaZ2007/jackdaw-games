import { expect, test, type Page } from '@playwright/test';

// Slots, Craps and Baccarat from a phone, alone at the table: a bet goes in and is settled.

async function sit(page: Page, gameId: string): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  const key = `e2e-${gameId}-${Date.now().toString(36)}-abcdefghijklmnop`;
  const headers = { 'x-player-token': key };
  const made = await page.request.post('/api/lobby', { headers, data: { name: 'Wren', gameId } });
  const { code } = await made.json();
  const started = await page.request.post(`/api/lobby/${code}`, {
    headers,
    data: { type: 'start' },
  });
  expect(started.ok()).toBe(true);
  await page.addInitScript(
    ([t, g]) => {
      localStorage.setItem('jackdaw:token', t!);
      localStorage.setItem('jackdaw:helper', JSON.stringify({ [g!]: { on: false, toured: true } }));
    },
    [key, gameId],
  );
  await page.goto(`/r/${code}`);
}

test('slots: a pull turns the reels and counts down', async ({ page }) => {
  await sit(page, 'slots');
  await expect(page.getByText('30 pulls left')).toBeVisible();
  await page.getByRole('button', { name: 'Pull for 5' }).click();
  await expect(page.getByText('29 pulls left')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Reels: \w+, \w+, \w+$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pull for/ })).toBeEnabled();
});

test('craps: the shooter bets on the field and throws', async ({ page }) => {
  await sit(page, 'craps');
  await page.getByRole('button', { name: /^Field, pays/ }).click();
  await expect(page.getByRole('button', { name: /^Field, .*5 chips on it/ })).toBeVisible();
  await page.getByRole('button', { name: 'Throw the dice' }).click();
  await expect(page.getByRole('img', { name: /^Dice: \d and \d$/ })).toBeVisible();
  // The field never stands still: up 5 or 10, or down 5.
  await expect(page.locator('.cps-purse')).toContainText(/205|210|195/);
});

test('baccarat: a hand is dealt and a side wins', async ({ page }) => {
  await sit(page, 'baccarat');
  await page.getByRole('button', { name: /^Banker, pays/ }).click();
  await page.getByRole('button', { name: 'Bet 5' }).click();
  await expect(page.locator('.cps-status')).toContainText(/wins, \d to \d|A tie/, {
    timeout: 15_000,
  });
  await expect(page.getByText('Hand 2 of 20')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Same again' })).toBeVisible();
});
