import { expect, test } from '@playwright/test';

test('The first-time helper: off by default, one tour, then a hint line', async ({ browser }) => {
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 667 } })
  ).newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Wren');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  await page
    .getByRole('button', { name: /^Hearts\b/ })
    .first()
    .click();
  for (const seats of [2, 3, 4]) {
    await page.getByRole('button', { name: 'Add a computer player' }).first().click();
    await expect(page.getByText(new RegExp(`^${seats} of \\d+ seats`))).toBeVisible();
  }
  const help = page.getByRole('switch', { name: /First time playing/ });
  await expect(help).not.toBeChecked();
  await page.getByText('First time playing?').click();
  await expect(help).toBeChecked();
  await page.getByRole('button', { name: 'Start Hearts', exact: true }).click();

  const tour = page.getByRole('dialog', { name: 'How to play Hearts' });
  await expect(tour).toBeVisible();
  while (await tour.getByRole('button', { name: 'Next' }).isVisible())
    await tour.getByRole('button', { name: 'Next' }).click();
  await tour.getByRole('button', { name: 'Play' }).click();
  await expect(tour).toBeHidden();
  await expect(page.getByText(/^Pick three cards to pass/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/^Pick three cards to pass/)).toBeVisible();
  await expect(tour).toBeHidden();

  await page.getByRole('button', { name: 'Tour', exact: true }).click();
  await expect(tour).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour).toBeHidden();
  await page.getByRole('button', { name: 'Turn the helper off' }).click();
  await expect(page.getByText(/^Pick three cards to pass/)).toBeHidden();
});
