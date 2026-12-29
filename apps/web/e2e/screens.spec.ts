import { expect, openDemo, test } from './helpers';

const APP = ['home', 'tasks', 'inbox', 'chat', 'projects', 'projects/WEB/overview', 'projects/WEB/board', 'projects/WEB/list', 'projects/WEB/calendar', 'projects/PAY/timeline', 'projects/WEB/files', 'attendance', 'workload', 'reports', 'settings/profile', 'settings/workspace', 'settings/members', 'settings/roles', 'settings/notifications', 'settings/billing', 'settings/apps', 'settings/audit'];
const SITE = ['', 'login', 'signup', 'forgot-password', 'reset-password', 'privacy', 'terms'];

/** Every screen loads at this size without console messages and without scrolling sideways. */
test('every screen fits', async ({ page }) => {
  test.setTimeout(180_000);
  const fits = async (name: string) => { await page.waitForLoadState('networkidle').catch(() => {}); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name || 'website'} scrolls sideways`).toBeLessThanOrEqual(0); };
  for (const s of SITE) { await page.goto(`/${s}`); await fits(s); }
  await openDemo(page);
  for (const s of APP) { await page.goto(`/app/${s}`); await expect(page.locator('main.page')).toBeVisible(); await expect(page.locator('main .sk')).toHaveCount(0); await fits(s); }
});
