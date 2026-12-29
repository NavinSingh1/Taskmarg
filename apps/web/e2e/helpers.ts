import { type Browser, type Page, test as base, expect } from '@playwright/test';
import type { Role } from '@trestle/shared';

/** Every test fails if the page logs an error, a warning or an uncaught exception that the test did not announce. */
export const test = base.extend<{ allowed: RegExp[] }>({
  allowed: [[], { option: true }],
  page: async ({ page, allowed }, use) => {
    const problems = watch(page);
    await use(page);
    expect(problems.filter((p) => !allowed.some((a) => a.test(p))), 'messages in the browser console').toEqual([]);
  },
});
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`exception: ${e.message}`));
  return problems;
}
export { expect };

export const unique = () => Math.random().toString(36).slice(2, 9);
export const PASSWORD = 'a-good-password-1';
export async function openDemo(page: Page, role: Role = 'ADMIN') {
  const res = await page.request.post('/api/v1/demo/login', { data: { role }, headers: { origin: new URL(page.url() === 'about:blank' ? (process.env.WEB_URL ?? 'http://localhost:3000') : page.url()).origin } });
  expect(res.ok()).toBe(true);
  await page.goto('/app/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}
/** Signs up through the form and finishes the three steps. */
export async function newCompany(page: Page, name = 'Ola Owner', company = 'Orbit Works') {
  const email = `${unique()}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Organization name').fill(company);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Project name').fill('Spring launch');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add your team' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'Spring launch' })).toBeVisible();
  return { email };
}
export async function second(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  return { page, problems: watch(page), close: () => context.close() };
}
export const toast = (page: Page, text: string | RegExp) => expect(page.locator('#toast')).toContainText(text);
