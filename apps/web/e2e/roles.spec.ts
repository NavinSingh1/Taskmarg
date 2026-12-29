import { expect, openDemo, test, toast } from './helpers';

const nav = { FOUNDER: 8, HR: 6, ADMIN: 8, MANAGER: 8, TEAM_LEAD: 8, EMPLOYEE: 6 } as const;
const settings = { FOUNDER: 8, HR: 4, ADMIN: 8, MANAGER: 4, TEAM_LEAD: 4, EMPLOYEE: 4 } as const;

for (const role of ['FOUNDER', 'ADMIN', 'HR', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE'] as const) {
  const owner = role === 'FOUNDER' || role === 'ADMIN';
  const senior = owner || role === 'MANAGER';
  test(`${role} sees only what the role allows`, async ({ page }) => {
    await openDemo(page, role);
    await expect(page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link')).toHaveCount(nav[role]);
    await expect(page.getByRole('navigation', { name: 'Projects' }).getByRole('link')).toHaveCount(senior ? 5 : role === 'HR' ? 0 : 2);
    await expect(page.getByRole('button', { name: 'New project' })).toHaveCount(senior ? 1 : 0);
    await expect(page.locator('.bar').getByRole('button', { name: 'New task' })).toHaveCount(role === 'EMPLOYEE' || role === 'HR' ? 0 : 1);
    await page.goto('/app/settings/members');
    await expect(page.getByRole('navigation', { name: 'Settings' }).getByRole('link')).toHaveCount(settings[role]);
    await page.goto('/app/settings/billing');
    await (owner ? expect(page.getByRole('heading', { name: 'Business plan' })) : expect(page.getByText('You do not have access to this page'))).toBeVisible();
  });
}

test('an employee updates their own task and only reads others', async ({ page }) => {
  await openDemo(page, 'EMPLOYEE');
  await page.goto('/app/projects/WEB/board');
  await page.locator('[data-task="WEB-7"]').click();
  const panel = page.locator('#drawer');
  await expect(panel.getByText('You can update the status, steps, files and description.')).toBeVisible();
  await expect(panel.getByLabel('Due')).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Delete task' })).toHaveCount(0);
  await panel.getByLabel('Status').selectOption('IN_REVIEW');
  await expect(page.locator('.col[data-col="2"] [data-task="WEB-7"]')).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.locator('[data-task="WEB-6"]').click();
  await expect(panel.getByLabel('Status')).toBeDisabled();
  await expect(panel.getByLabel('Write a comment')).toBeEnabled();
  await page.goto('/app/reports');
  await expect(page.getByText('You do not have access to this page')).toBeVisible();
  await page.goto('/app/projects/PAY/board');
  await expect(page.getByText('This page is not available')).toBeVisible();
});

test('the demo switches between roles from the sidebar', async ({ page }) => {
  await openDemo(page);
  await page.locator('.rail').getByLabel('Try a role').selectOption('EMPLOYEE');
  await toast(page, 'Viewing the demo as employee');
  await expect(page.getByRole('heading', { name: /Daniel/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Projects' }).getByRole('link')).toHaveCount(2);
});

test('HR changes roles up to manager and corrects attendance', async ({ page }) => {
  await openDemo(page, 'HR');
  await page.goto('/app/settings/members');
  await expect(page.getByLabel('Role for Daniel Okafor').getByRole('option')).toHaveText(['Employee', 'Team lead', 'Manager']);
  for (const name of ['Nikhil Rao', 'Asha Nair', 'Grace Liu']) await expect(page.getByLabel(`Role for ${name}`)).toHaveCount(0);

  await page.locator('.bar').getByRole('button', { name: 'Clock in' }).click();
  await toast(page, 'Clocked in at');
  await page.goto('/app/attendance');
  await page.getByRole('button', { name: /^Edit times for Grace Liu/ }).click();
  // The time as the field wants it, in the time zone of the browser.
  const hoursAgo = (n: number) => page.evaluate((h) => { const d = new Date(Date.now() - h * 3_600_000); return `${d.toLocaleDateString('sv-SE')}T${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; }, n);
  await page.getByLabel('Clock in', { exact: true }).fill(await hoursAgo(1));
  await page.getByLabel('Clock out', { exact: true }).fill(await hoursAgo(3));
  await page.getByRole('button', { name: 'Save times' }).click();
  await expect(page.getByText('Clock-out must be after clock-in.')).toBeVisible();
  await page.getByLabel('Clock in', { exact: true }).fill(await hoursAgo(5));
  await page.getByRole('button', { name: 'Save times' }).click();
  await toast(page, 'Times for Grace Liu saved');
  await expect(page.getByRole('article', { name: /^Grace Liu/ })).toContainText('2h 00m');
});
