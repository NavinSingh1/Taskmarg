import { expect, openDemo, test } from './helpers';

test('phone: menu, bottom bar, task panel and chat', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.getByRole('button', { name: 'Close menu' }).tap();
  await expect(page.locator('#drawer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.touchscreen.tap(page.viewportSize()!.width - 10, 300); // the strip of page beside the menu
  await expect(page.locator('#drawer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.locator('#drawer').getByRole('link', { name: 'Website relaunch' }).tap();
  await expect(page.getByRole('heading', { name: 'Website relaunch' })).toBeVisible();
  await expect(page.locator('#drawer')).toHaveCount(0);
  await page.locator('[data-task="WEB-9"]').tap();
  await expect(page.locator('#drawer')).toContainText('WEB-9');
  await page.goBack();
  await expect(page.locator('#drawer')).toHaveCount(0);
  await page.getByRole('link', { name: /^Chat/ }).tap();
  await page.getByRole('navigation', { name: 'Conversations' }).getByText('General').tap();
  await page.getByLabel('Message General').fill('Hello from my phone');
  await page.getByRole('button', { name: 'Send' }).tap();
  await expect(page.locator('.msgs')).toContainText('Hello from my phone');
  await page.getByRole('link', { name: 'Back to conversations' }).tap();
  await expect(page.getByRole('heading', { name: 'Chat' })).toBeVisible();
  await page.getByRole('button', { name: 'New task' }).tap();
  await expect(page.getByLabel('Title')).toBeVisible();
});

test('phone: the pictures on the website slide to what does not fit', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.win .bottom').first()).toBeHidden(); // the app's own menu stays out of the website
  const inside = (outer: string, inner: string) => expect.poll(() => page.evaluate(([o, i]) => {
    const [a, b] = [document.querySelector(o!)!.getBoundingClientRect(), document.querySelector(i!)?.getBoundingClientRect()];
    return !!b && b.left >= a.left - 1 && b.right <= a.right + 1 && b.top >= a.top - 1 && b.top < a.bottom - 60;
  }, [outer, inner]), { timeout: 15_000 }).toBe(true);
  await page.locator('#views').scrollIntoViewIfNeeded();
  await page.locator('#stage').scrollIntoViewIfNeeded();
  await inside('#stage .stage', '#stage .col[data-col="3"]');
  await page.getByRole('tab', { name: 'List' }).click();
  await inside('#stage .stage', '#stage tbody tr:last-child .name');
  await page.locator('.tour').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /See how it is going/ }).click();
  await inside('.tourwin', '.tourpaces .mp:last-child');
});
