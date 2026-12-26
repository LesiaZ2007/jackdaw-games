import { expect, test } from '@playwright/test';
export function boardGame(id: string, name: string, points: string[]) {
  test(name + ' against a bot on phone and TV', async ({ browser }) => {
    const page = await (
      await browser.newContext({ viewport: { width: 375, height: 667 } })
    ).newPage();
    await page.goto('/');
    await page.getByLabel('Your name').fill('Wren');
    await page.getByRole('button', { name: 'Create a lobby' }).click();
    await page.waitForURL(/\/r\/[A-Z]{4}$/);
    const code = page.url().split('/').pop()!;
    await page
      .getByRole('button', { name: new RegExp('^' + name + '\\b') })
      .first()
      .click();
    await page.getByRole('button', { name: 'Add a computer player' }).first().click();
    if (id === 'go') {
      await page.getByRole('radio', { name: '19', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Start ' + name, exact: true }).click();
    const board = page.getByRole('group', { name: 'Board', exact: true });
    await expect(board).toBeVisible();
    await expect(page.locator('.jdduel-note')).toContainText('Your move');
    const cell = (point: string) => board.locator('[aria-label^="' + point + ' "]');
    if (id === 'chess') await cell('e2').dragTo(cell('e4'));
    else if (id === 'go') {
      await cell(points[0]!).click();
      await expect(page.locator('.jdduel-lens')).toBeVisible();
      await page.getByRole('button', { name: /Place E5/i }).click();
    } else for (const point of points) await cell(point).click();
    await expect(page.locator('.jdduel-cell[data-trace=to]')).toHaveCount(1);
    // Flat and back, where this game has a 3D board and this browser can draw it.
    const flat = page.getByRole('button', { name: 'Show the board flat' });
    if (await flat.isVisible()) {
      await flat.click();
      await expect(page.locator('.jdduel-cell .jdduel-piece > *').first()).toBeVisible();
      await page.getByRole('button', { name: 'Show the board in 3D' }).click();
      await expect(
        page.locator('.rookery-stage[data-ready=true], .solid-stage[data-ready=true]'),
      ).toBeVisible();
    }
    for (const [width, height] of [
      [320, 600],
      [375, 667],
      [390, 844],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(
        page.locator('.jdduel-tools').getByRole('button', { name: 'Options', exact: true }),
      ).toBeInViewport({ ratio: 0.999 });
      await expect(board).toBeInViewport({ ratio: 0.999 });
      if (width === 390) await page.emulateMedia({ colorScheme: 'dark' });
      if (width === 1440) await page.emulateMedia({ colorScheme: 'light' });
      if (process.env.E2E_SHOTS)
        await page.screenshot({ path: process.env.E2E_SHOTS + '/' + id + '-' + width + '.png' });
    }
    const tv = await (
      await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    ).newPage();
    await tv.goto('/tv/' + code, { waitUntil: 'domcontentloaded' });
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [960, 540],
    ] as const) {
      await tv.setViewportSize({ width, height });
      await expect(tv.locator('.jdduel-tv :is(.jdduel-grid, .solid-stage)')).toBeInViewport();
      if (process.env.E2E_SHOTS)
        await tv.screenshot({ path: process.env.E2E_SHOTS + '/' + id + '-tv-' + width + '.png' });
    }
  });
}
