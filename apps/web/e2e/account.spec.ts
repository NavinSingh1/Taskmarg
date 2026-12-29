import { readFile, readdir } from 'node:fs/promises';
import { PASSWORD, expect, newCompany, second, test, toast, unique } from './helpers';

test.use({ allowed: [/status of (400|401|403|404|409)/] }); // these tests make mistakes on purpose

test('sign up, set up a workspace, log out and log in', async ({ page }) => {
  const { email } = await newCompany(page);
  await expect(page.locator('.card')).toHaveCount(5);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Keep every project moving.' })).toBeVisible();
  await page.goto('/app/projects');
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fprojects/);
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('do not match an account')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/app\/projects$/);
});

test('forms explain what is missing', async ({ page }) => {
  await page.goto('/signup');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter your name.')).toBeVisible();
  await expect(page.getByText('Enter a complete email address.')).toBeVisible();
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();
});

test('a login never sends people to another website', async ({ page }) => {
  const { email } = await newCompany(page);
  await page.context().clearCookies();
  await page.goto('/login?next=//evil.example/app');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app\/home$/);
});

test('a forgotten password can be replaced with the emailed link', async ({ page }) => {
  const { email } = await newCompany(page);
  await page.context().clearCookies();
  await page.goto('/forgot-password');
  await page.getByLabel('Work email').fill(email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByText('is on its way')).toBeVisible();
  const box = '../api/.outbox';
  let link = '';
  await expect.poll(async () => { for (const f of await readdir(box)) { const t = await readFile(`${box}/${f}`, 'utf8'); if (t.includes(email) && t.includes('reset')) link = t.match(/https?:\/\/\S+reset-password\S+/)?.[0] ?? link; } return link; }).not.toBe('');
  await page.goto(link);
  await page.getByLabel('New password').fill('another-password-2');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Your password was changed')).toBeVisible();
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('another-password-2');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app\/home$/);
  await page.goto(link);
  await expect(page.getByText('expired or was already used')).toBeVisible();
});

test('invite a teammate, change their role and remove them, live on their screen', async ({ page, browser }) => {
  await newCompany(page);
  await page.goto('/app/settings/members');
  await page.getByRole('button', { name: 'Add person' }).click();
  const email = `${unique()}@example.com`;
  await page.getByLabel('Work email').fill(email);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await page.getByLabel('Invitation link').inputValue();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(email)).toBeVisible();

  const guest = await second(browser);
  await guest.page.goto(link);
  await expect(guest.page.getByRole('heading', { name: 'Join Orbit Works' })).toBeVisible();
  await guest.page.getByLabel('Full name').fill('Gina Guest');
  await guest.page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await guest.page.getByRole('button', { name: 'Create account and join' }).click();
  await expect(guest.page.getByRole('heading', { name: /Gina/ })).toBeVisible();
  await expect(guest.page.getByRole('navigation', { name: 'Main', exact: true }).getByText('Reports')).toHaveCount(0);

  await expect(page.getByLabel('Role for Gina Guest')).toBeVisible(); // arrived without a reload
  await page.getByLabel('Role for Gina Guest').selectOption('MANAGER');
  await toast(page, 'Gina Guest is now a manager');
  await expect(guest.page.getByRole('navigation', { name: 'Main', exact: true }).getByText('Reports')).toBeVisible();
  await page.getByRole('button', { name: 'Remove Gina Guest' }).click();
  await page.getByRole('button', { name: 'Remove person' }).click();
  await expect(guest.page).toHaveURL(/\/welcome/);
  await guest.close();
  const late = await second(browser);
  await late.page.goto(link);
  await expect(late.page.getByText('does not work any more')).toBeVisible();
  await late.close();
});

test('profile, password, workspace name, second workspace and deletion', async ({ page }) => {
  await newCompany(page);
  await page.goto('/app/settings/profile');
  await page.getByLabel('Full name').fill('Ola Renamed');
  await page.getByLabel('Job title').fill('Founder');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await toast(page, 'Changes saved');
  await expect(page.locator('.whoami')).toContainText('Ola Renamed');
  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password').fill('brand-new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('current password is not correct')).toBeVisible();
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await toast(page, 'Password changed');

  await page.goto('/app/settings/workspace');
  await page.getByLabel('Organization name').fill('Orbit Labs');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.rail .ws')).toContainText('Orbit Labs');
  await page.locator('.rail .ws').click();
  await page.getByRole('button', { name: 'New organization' }).click();
  await page.getByRole('dialog').getByLabel('Organization name').fill('Side project');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page.locator('.rail .ws')).toContainText('Side project');
  await expect(page.getByText('No projects yet')).toBeVisible();
  await page.goto('/app/settings/workspace');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Type Side project to confirm').fill('Side');
  await page.getByRole('button', { name: 'Delete this organization' }).click();
  await expect(page.getByText('The name does not match.')).toBeVisible();
  await page.getByLabel('Type Side project to confirm').fill('Side project');
  await page.getByRole('button', { name: 'Delete this organization' }).click();
  await expect(page.locator('.rail .ws')).toContainText('Orbit Labs');
});

test('free plan limits, test payment and cancelling', async ({ page }) => {
  await newCompany(page);
  await page.goto('/app/reports');
  await expect(page.getByText('Reports is part of the Pro plan')).toBeVisible();
  await page.goto('/app/projects/SPR/timeline');
  await expect(page.getByText('The timeline is part of the Pro plan')).toBeVisible();
  await page.getByRole('link', { name: 'See plans' }).click();
  await page.getByRole('button', { name: 'Yearly, save 20%' }).click();
  await page.getByRole('button', { name: 'Choose Pro' }).click();
  await expect(page.getByText('Test mode')).toBeVisible();
  await expect(page.getByText('$76.80')).toBeVisible();
  await page.getByRole('button', { name: 'Complete test payment' }).click();
  await expect(page.getByRole('heading', { name: 'Pro plan' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '$76.80' })).toBeVisible();
  await page.goto('/app/reports');
  await expect(page.getByRole('heading', { name: 'Finished work against plan' })).toBeVisible();
  await page.goto('/app/settings/billing');
  await page.getByRole('button', { name: 'Change to Free' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change to Free' }).click();
  await expect(page.getByRole('heading', { name: 'Free plan' })).toBeVisible();
});
