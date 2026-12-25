import { expect, test } from '@playwright/test';

test('Whereabouts takes a pin from a tap and the arrow keys, then shows how far off it was', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Whereabouts\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Whereabouts' }).click();
  const map = page.getByRole('application', { name: /^Map of the world/ });
  await expect(page.locator('.wha-world canvas').last()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tap the map' })).toBeDisabled();

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 800],
    [375, 667],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.wha-go')).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator('.wha-name')).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)).toBe(
      false,
    );
  }

  await map.click({ position: { x: 150, y: 150 } });
  const latitude = page.locator('.wha-cross span').first();
  const before = await latitude.textContent();
  await map.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
  await expect(latitude).not.toHaveText(before!);
  // A drag moves the map, not the pin.
  const at = await latitude.textContent();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 180, { steps: 4 });
  await page.mouse.up();
  await expect(latitude).toHaveText(at!);

  await page.getByRole('button', { name: 'Pin it here' }).click();
  await expect(page.locator('.wha-off')).toContainText(/[\d,]+ mi/);
  await expect(page.locator('.wha-place')).toBeInViewport();
  await page.getByRole('button', { name: 'Next place' }).click();
  await expect(page.getByText('2 of 7')).toBeVisible();
});
