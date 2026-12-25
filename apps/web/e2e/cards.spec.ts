import { test, expect } from '@playwright/test';
const shots = process.env.E2E_SHOTS;
for (const game of ['Hearts', 'Bridge', 'Durak', 'Crazy Eights']) {
  test(game + ' plays with bots on phone and TV', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
    const page = await context.newPage();
    await page.goto('/');
    await page.getByLabel('Your name').fill('Wren');
    await page.getByRole('button', { name: 'Create a lobby' }).click();
    await page.waitForURL(/\/r\/[A-Z]{4}$/);
    const code = page.url().split('/').pop();
    await page
      .getByRole('button', { name: new RegExp(game) })
      .first()
      .click();
    for (let i = 0; i < (game === 'Hearts' || game === 'Bridge' ? 3 : 1); i++)
      await page.getByRole('button', { name: 'Add a computer player' }).first().click();
    await page.getByRole('button', { name: 'Start ' + game }).click();
    const hand = page.locator('.jdck-hand');
    await expect(hand).toBeVisible();
    const check = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      const rect = await hand.boundingBox();
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(height + 1);
      expect(
        await page.locator('.jdck-choice').evaluateAll((nodes) =>
          nodes.every((el) => {
            const box = el.getBoundingClientRect();
            return box.left >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
          }),
        ),
      ).toBe(true);
      if (shots) await page.screenshot({ path: `${shots}/${game}-${width}.png` });
    };
    await check(375, 667);
    await check(320, 568);
    await check(390, 844);
    await check(768, 1024);
    await check(1280, 800);
    await page.emulateMedia({ colorScheme: 'dark' });
    await check(1440, 900);
    await page.setViewportSize({ width: 375, height: 667 });
    const choices = page.locator('.jdck-choice:enabled');
    if (game === 'Hearts') {
      await choices.first().dragTo(page.locator('.jdck-field'));
      await expect(page.locator('.jdck-choice[aria-pressed=true]')).toHaveCount(1);
      for (let i = 1; i < 3; i++) await choices.nth(i).click();
      await page.getByRole('button', { name: /Pass them/ }).click();
      await expect(page.locator('.jdck-event')).not.toHaveText(/Pass three/);
    } else if (game === 'Bridge') {
      const pass = page.getByRole('button', { name: 'Pass', exact: true });
      await expect(pass).toBeEnabled({ timeout: 30000 });
      await pass.click();
      await expect(page.locator('.brg-auction')).toContainText('Pass');
    } else {
      const action = page.locator('.jdck-actions button:enabled');
      await expect(choices.or(action).first()).toBeVisible({ timeout: 30000 });
      const before = await page.locator('.jdck-event').innerText();
      if (await choices.count()) {
        await choices.first().click();
        await page.locator('.jdck-choice[aria-pressed=true]').click();
        const suit = page.getByRole('button', { name: 'Call hearts' });
        if (await suit.count()) await suit.click();
      } else await action.first().click();
      await expect(page.locator('.jdck-event')).not.toHaveText(before);
    }
    const tv = await context.newPage();
    await tv.goto('/tv/' + code, { waitUntil: 'domcontentloaded' });
    await expect(tv.locator('.jdck-tv')).toBeVisible();
    await expect(tv.locator('.jdck-choice')).toHaveCount(0);
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [960, 540],
    ] as const) {
      await tv.setViewportSize({ width, height });
      await tv.waitForTimeout(320);
      const event = await tv.locator('.jdck-event').boundingBox();
      expect(event!.y + event!.height).toBeLessThanOrEqual(height + 1);
      if (shots) await tv.screenshot({ path: `${shots}/${game}-tv-${width}.png` });
    }
    await context.close();
  });
}
