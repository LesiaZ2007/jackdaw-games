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

test('casino: separate tables, each with its own game', async ({ browser }) => {
  test.setTimeout(120_000);
  const phone = async (name: string, code?: string) => {
    const page = await (
      await browser.newContext({ viewport: { width: 390, height: 844 } })
    ).newPage();
    await page.addInitScript(() =>
      localStorage.setItem('jackdaw:helper', '{"slots":{"on":false,"toured":true}}'),
    );
    await page.goto(code ? `/r/${code}` : '/');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Your name').fill(name);
    await page.getByRole('button', { name: code ? 'Take a seat' : 'Create a lobby' }).click();
    await page.waitForURL(/\/r\/[A-Z]{4}$/);
    return page;
  };
  const wren = await phone('Wren');
  const code = wren.url().split('/').pop()!;
  const rook = await phone('Rook', code);

  await wren.getByRole('button', { name: 'Open the casino' }).click();
  await wren.getByRole('radio', { name: 'Their own tables' }).click();
  await expect(wren.getByRole('heading', { name: 'Open a table' })).toBeVisible();

  // Rook isn't the host, but can open a table and start its game.
  await rook.getByRole('button', { name: /^Slots/ }).click();
  await rook.getByRole('button', { name: 'Start Slots' }).click();
  await expect(rook.getByRole('button', { name: 'Start Slots' })).toHaveCount(0);

  // Wren sees it from the floor, sits down, watches, and gets up again.
  await expect(wren.getByText('Playing now, 1 of 10 seats')).toBeVisible();
  await wren.getByRole('button', { name: 'Sit down at Slots with Rook' }).click();
  await wren.getByRole('button', { name: 'Lobby menu' }).click();
  await wren.getByRole('button', { name: 'Leave the table' }).click();
  await wren.getByRole('button', { name: /^Roulette/ }).click();
  await expect(wren.getByRole('button', { name: 'Start Roulette' })).toBeVisible();
  await wren.getByRole('button', { name: 'Leave the table' }).click();

  // Alone, Rook can cash out mid-game, and the table closes.
  await rook.getByRole('button', { name: 'Lobby menu' }).click();
  await rook.getByRole('button', { name: 'Cash out and leave the table' }).click();
  await expect(rook.getByRole('heading', { name: 'Open a table' })).toBeVisible();
  await expect(wren.getByText('Playing now')).toHaveCount(0);
});
