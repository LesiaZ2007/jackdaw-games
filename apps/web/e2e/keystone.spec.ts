import { expect, test } from '@playwright/test';

test('Keystone fits, spells by tap and by key, and says no to nonsense', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Keystone\b/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Keystone' }).click();
  const stones = page.locator('.kst-stone');
  await expect(stones).toHaveCount(7);
  const enter = page.getByRole('button', { name: 'Enter', exact: true });

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 800],
    [375, 667],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const at of [0, 3, 6]) await expect(stones.nth(at)).toBeInViewport({ ratio: 0.99 });
    await expect(enter).toBeInViewport({ ratio: 0.99 });
  }

  const key = (await stones.nth(3).textContent())!.trim();
  const other = (await stones.nth(0).textContent())!.trim();
  const said = page.locator('.kst-said');

  // Too short, then without the keystone, then not a word.
  await stones.nth(3).click();
  await stones.nth(0).click();
  await expect(page.locator('.kst-word')).toHaveText(key + other);
  await enter.click();
  await expect(said).toHaveText('4 letters or more');
  await page.keyboard.type(other.toLowerCase().repeat(4));
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(`It needs the ${key}`);
  await page.keyboard.type(key.toLowerCase().repeat(5));
  await page.keyboard.press('Enter');
  await expect(said).toContainText('in our list');

  // Shuffling moves the others and leaves the keystone at the top.
  const before = (await stones.allTextContents()).sort();
  await page.getByRole('button', { name: 'Shuffle' }).click();
  await expect(stones.nth(3)).toHaveText(key);
  expect((await stones.allTextContents()).sort()).toEqual(before);
});
