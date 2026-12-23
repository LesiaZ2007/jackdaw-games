import { expect, test } from '@playwright/test';

// A casino night from the host's phone: open it, give everyone chips, play a table, and see the
// chips come back to the lobby's books.

test('casino: one pool of chips goes to a table and comes back', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const key = `e2e-casino-${Date.now().toString(36)}-abcdefghijklmnop`;
  const made = await request.post('/api/lobby', {
    headers: { 'x-player-token': key },
    data: { name: 'Wren' },
  });
  const { code } = await made.json();
  await page.addInitScript((t) => {
    localStorage.setItem('jackdaw:token', t);
    localStorage.setItem('jackdaw:helper', '{"roulette":{"on":false,"toured":true}}');
  }, key);
  await page.goto(`/r/${code}`);

  await page.getByRole('button', { name: 'Open the casino' }).click();
  const books = page.getByRole('list', { name: 'Everyone’s chips' });
  await expect(books).toContainText('1,000');
  // Only casino games are on the floor.
  await expect(page.getByRole('heading', { name: 'Pick a table' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Hearts/ })).toHaveCount(0);
  await page.getByRole('button', { name: '+500' }).click();
  await expect(books).toContainText('1,500');

  await page.getByRole('button', { name: /^Roulette/ }).click();
  await page.getByRole('button', { name: 'Start Roulette' }).click();
  await expect(page.getByText('1500 chips')).toBeVisible();
  await page.getByRole('button', { name: 'Red', exact: true }).click();
  await page.getByRole('button', { name: /^Place bets/ }).click();
  await expect(page.getByRole('button', { name: /Next spin|See the final/ })).toBeVisible({
    timeout: 20_000,
  });

  const stop = await request.post(`/api/lobby/${code}`, {
    headers: { 'x-player-token': key },
    data: { type: 'endGame', save: true },
  });
  expect(stop.ok()).toBe(true);
  // An even bet of 5 came back doubled, or didn't.
  await expect(books).toContainText(/1,505|1,495/);
  const run = await request.get(`/api/lobby/${code}`, { headers: { 'x-player-token': key } });
  const { casino } = await run.json();
  expect(Object.values(casino.given)).toEqual([1500]);
});
