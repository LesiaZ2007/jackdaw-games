import { expect, test, type Page } from '@playwright/test';

// Buzzard: a drawer of eggs. The host picks one, everyone reads its clue, a second player buzzes
// and answers wrong, and the clue then comes back to the host. Run on a phone, in full view.

interface Snapshot {
  session: { id: string } | null;
  view: {
    phase: string;
    n: number;
    picker: string;
    me: string;
    values: number[];
    taken: Record<string, unknown>;
    cur: { openAt: number; answering: string | null; tries: { id: string }[] } | null;
  };
}

test('an egg is picked, read, buzzed and answered', async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page: Page = await context.newPage();
  await page.goto('/');
  const inLobby = /\/r\/[A-Z]{4}$/;
  await expect(async () => {
    if (!inLobby.test(page.url())) {
      await page.getByLabel('Your name').fill('Wren');
      await page.getByRole('button', { name: 'Create a lobby' }).click();
    }
    await expect(page).toHaveURL(inLobby, { timeout: 10_000 });
  }).toPass({ timeout: 90_000 });
  const code = page.url().split('/').pop()!;
  const host = await page.evaluate(() => localStorage.getItem('jackdaw:token')!);
  const rook = 'e2e-buzzard-rook-0123456789';
  const url = `/api/lobby/${code}`;
  const post = async (token: string, data: unknown) => {
    const res = await page.request.post(url, { headers: { 'x-player-token': token }, data });
    expect(res.ok(), await res.text()).toBe(true);
    return (await res.json()) as Snapshot;
  };
  const read = async (token: string) =>
    (await (
      await page.request.get(url, { headers: { 'x-player-token': token } })
    ).json()) as Snapshot;
  const act = async (token: string, action: unknown) =>
    post(token, {
      type: 'action',
      sessionId: (await read(token)).session!.id,
      seq: 0,
      action,
    });

  await post(rook, { type: 'join', name: 'Rook' });
  await post(host, { type: 'setGame', gameId: 'buzzard' });
  await post(host, {
    type: 'setOptions',
    options: { length: 'Quick', time: 'Relaxed', penalty: true },
  });
  await post(host, { type: 'start' });

  // Whoever starts takes one of the smallest eggs, which are never a cuckoo's.
  await expect(page.locator('.bzd')).toBeVisible({ timeout: 40_000 });
  const first = await read(host);
  const mine = first.view.picker === first.view.me;
  if (mine) {
    const egg = page.getByRole('button', { name: /for 100$/ }).first();
    await egg.click();
  } else await act(rook, { type: 'pick', c: 0, r: 0 });
  await expect.poll(async () => (await read(host)).view.phase).toBe('clue');
  const s = await read(host);

  // Nothing about the answer is on the phone before the reveal.
  expect(JSON.stringify(s)).not.toMatch(/"a":"/);
  const n = s.view.n;
  await expect(page.locator('.bzd-buzzer--open')).toBeEnabled({ timeout: 15_000 });
  await act(rook, { type: 'buzz', n, ms: 300 });
  await expect
    .poll(async () => (await read(rook)).view.cur?.answering, { timeout: 10_000 })
    .toBeTruthy();
  await act(rook, { type: 'answer', n, text: 'a lighthouse' });

  // The others get their go: the host buzzes with a thumb and types.
  await expect(page.locator('.bzd-buzzer--open')).toBeEnabled({ timeout: 15_000 });
  await page.locator('.bzd-buzzer--open').click();
  const box = page.getByLabel('Your answer');
  await expect(box).toBeVisible({ timeout: 10_000 });
  await box.fill('a teapot');
  await box.press('Enter');
  await expect(page.locator('.bzd-a')).toBeVisible({ timeout: 10_000 });

  // It all fits the phone without scrolling.
  const over = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(over).toBeLessThanOrEqual(1);
  await context.close();
});
