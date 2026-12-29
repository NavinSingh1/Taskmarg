import { expect, test } from './helpers';

test('website: tabs, demo slider, pricing, questions, help and theme', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Keep every project moving.' })).toBeVisible();
  for (const view of ['List', 'Calendar', 'Timeline', 'Board']) { await page.getByRole('tab', { name: view }).click(); await expect(page.getByRole('tab', { name: view })).toHaveAttribute('aria-selected', 'true'); }
  await page.getByLabel('Day of the project').fill('36');
  await expect(page.getByText('Day 36: launched')).toBeVisible();
  await expect(page.locator('.tick strong').nth(1)).toHaveText('$8');
  await page.getByRole('button', { name: 'Yearly, save 20%' }).click();
  await expect(page.locator('.tick strong').nth(1)).toHaveText('$6.40');
  await page.getByText('Is team chat included?').click();
  await expect(page.getByText('Yes, on every plan.')).toBeVisible();
  await page.locator('.hbtn').click();
  await page.getByLabel('Ask a question').fill('How much does it cost?');
  await page.getByLabel('Ask a question').press('Enter');
  await expect(page.locator('.hmsgs')).toContainText('Pro is $8 per person');
  await page.getByRole('button', { name: 'Light or dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('website: the demo opens in the chosen role, and every footer link leads somewhere', async ({ page, request }) => {
  await page.goto('/');
  const links = await page.locator('footer a, header a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
  for (const href of new Set(links)) { if (href.startsWith('#')) await expect(page.locator(href)).toHaveCount(1); else expect((await request.get(href)).status(), href).toBe(200); }
  await page.getByRole('button', { name: 'Open as team lead' }).click();
  await expect(page.getByRole('heading', { name: /Ravi/ })).toBeVisible();
});

test('reduced motion: nothing moves and everything is visible', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Pause motion' })).toHaveCount(0);
  await expect(page.locator('.rv')).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await context.close();
});
