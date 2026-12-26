import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

// Slapstick: the lobby is the book's title page, a line goes up from the writing sign, a tap on a
// sign casts (and moves) the vote, and the writers stay secret until the fall.

interface View {
  phase: 'write' | 'vote' | 'reveal' | 'scores';
  step: number;
  tasks: { id: string; line: string | null }[];
  votesDue: number;
  myVotes: string[];
  stage: { entries: { id: string; text: string }[] } | null;
}
interface Snapshot {
  session: { id: string } | null;
  view?: View;
}

async function open(browser: Browser, width: number, height: number) {
  const context = await browser.newContext({ viewport: { width, height } });
  return context.newPage();
}

async function hostSlapstick(page: Page): Promise<string> {
  await page.goto('/');
  const inLobby = /\/r\/[A-Z]{4}$/;
  await expect(async () => {
    if (!inLobby.test(page.url())) {
      await page.getByLabel('Your name').fill('Wren');
      await page.getByRole('button', { name: 'Create a lobby' }).click();
    }
    await expect(page).toHaveURL(inLobby, { timeout: 10_000 });
  }).toPass({ timeout: 90_000 });
  await page
    .getByRole('button', { name: /Slapstick/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Start the show' })).toBeVisible();
  return page.url().split('/').pop()!;
}

async function read(req: APIRequestContext, code: string, token: string): Promise<Snapshot> {
  const res = await req.get(`/api/lobby/${code}`, { headers: { 'x-player-token': token } });
  return res.json();
}

async function post(req: APIRequestContext, code: string, token: string, data: unknown) {
  const res = await req.post(`/api/lobby/${code}`, { headers: { 'x-player-token': token }, data });
  expect(res.ok(), await res.text()).toBe(true);
}

async function act(req: APIRequestContext, code: string, token: string, action: unknown) {
  const s = await read(req, code, token);
  await post(req, code, token, { type: 'action', sessionId: s.session!.id, seq: 0, action });
}

test('write two lines, vote by tapping a sign, and see one fall', async ({ browser }) => {
  test.setTimeout(150_000);
  const host = await open(browser, 390, 844);
  const code = await hostSlapstick(host);
  const me = await host.evaluate(() => localStorage.getItem('jackdaw:token')!);
  await host.evaluate(() =>
    localStorage.setItem(
      'jackdaw:helper',
      JSON.stringify({ slapstick: { on: false, toured: true } }),
    ),
  );
  await host.reload();
  const req = host.request;
  const birds = ['Rook', 'Magpie', 'Robin', 'Finch'].map((name, i) => ({
    name,
    token: `e2e-slp-${code}-${i}-0123456789`,
  }));
  for (const b of birds) await post(req, code, b.token, { type: 'join', name: b.name });
  await expect(host.getByRole('button', { name: /^Finch/ })).toBeVisible();
  await host.getByRole('radio', { name: 'Off' }).click();
  await expect(host.getByRole('radio', { name: 'Off' })).toHaveAttribute('aria-checked', 'true');
  await host.getByRole('button', { name: 'Start the show' }).click();

  // Two signs to fill in, one after the other.
  for (const [i, line] of ['A very small horse', 'Mostly soup'].entries()) {
    await expect(host.getByText(`Sign ${i + 1} of 2`)).toBeVisible();
    await host.getByLabel('Your line').fill(line);
    await host.getByRole('button', { name: 'Put it up' }).click();
  }
  await expect(host.getByRole('heading', { name: 'Your lines are up' })).toBeVisible();
  for (const b of birds)
    for (const [i, t] of (await read(req, code, b.token)).view!.tasks.entries())
      await act(req, code, b.token, { type: 'write', id: t.id, text: `${b.name} line ${i + 1}` });

  // On to a matchup the host votes in; it's on stage for the two others.
  await expect
    .poll(
      async () => {
        const v = (await read(req, code, me)).view!;
        if (v.phase === 'reveal') await act(req, code, me, { type: 'next', after: v.step });
        else if (v.phase === 'vote' && v.votesDue === 0)
          for (const b of birds) {
            const w = (await read(req, code, b.token)).view!;
            if (w.phase === 'vote' && w.votesDue > 0 && w.myVotes.length === 0)
              await act(req, code, b.token, { type: 'vote', ids: [w.stage!.entries[0]!.id] });
          }
        return v.phase === 'vote' && v.votesDue > 0;
      },
      { timeout: 40_000 },
    )
    .toBe(true);

  await expect(host.getByText('Tap the funnier one')).toBeVisible();
  // No names on the signs until the votes are in.
  await expect(host.locator('.slp-credit')).toHaveCount(0);
  const signs = host.locator('button.slp-sign');
  await expect(signs).toHaveCount(2);
  // Pressed while it's still springing up, so it moves out from under the finger.
  await signs.nth(0).click({ delay: 700 });
  await expect(signs.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await signs.nth(1).click();
  await expect(signs.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(signs.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await read(req, code, me)).view!.myVotes.length).toBe(1);
  const voted = (await read(req, code, me)).view!.myVotes;
  for (const b of birds) {
    const v = (await read(req, code, b.token)).view!;
    if (v.phase === 'vote' && v.votesDue > 0)
      await act(req, code, b.token, { type: 'vote', ids: voted });
  }
  await expect(host.locator('.slp-credit')).toHaveCount(2);
  await expect(host.locator('.slp-side.is-lost')).toHaveCount(1);
});
