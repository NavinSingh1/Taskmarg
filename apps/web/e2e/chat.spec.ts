import type { Browser, Page } from '@playwright/test';
import { expect, openDemo, test, unique, watch } from './helpers';

/** The demo is shared by all tests, so every message here carries its own word. */
const row = (page: Page, text: string) => page.locator('.room:not(.side) .msg', { hasText: text }).last();
const more = async (page: Page, text: string, item: string) => {
  await row(page, text).hover();
  await row(page, text).getByRole('button', { name: 'More for this message' }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
};
const general = async (page: Page) => { await page.goto('/app/chat'); await page.getByRole('navigation', { name: 'Conversations' }).getByText('General', { exact: true }).click(); await page.waitForURL(/\/app\/chat\/./); await expect(page.getByLabel('Message General')).toBeVisible(); };
const say = async (page: Page, text: string) => { await page.getByLabel('Message General').fill(text); await page.getByRole('button', { name: 'Send' }).click(); await expect(row(page, text).getByRole('button', { name: 'More for this message' })).toBeAttached(); };
const second = async (browser: Browser) => { const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await context.newPage(); return { page, problems: watch(page), close: () => context.close() }; };

test('mentions, several lines, replies, edits, reactions and pins', async ({ page }) => {
  const w = unique();
  await openDemo(page);
  await general(page);
  const box = page.getByLabel('Message General');
  await box.pressSequentially(`${w} hi @rav`);
  await expect(page.getByRole('option', { name: /Ravi Menon/ })).toBeVisible();
  await box.press('Enter');
  await expect(box).toHaveValue(`${w} hi @Ravi Menon `);
  await box.press('Shift+Enter');
  await box.pressSequentially('second line https://example.com/a.');
  await box.press('Enter');
  await expect(row(page, w).locator('.at')).toHaveText('@Ravi Menon');
  await expect(row(page, w).locator('.mlink')).toHaveAttribute('href', 'https://example.com/a');
  await expect(row(page, w).locator('.bubble')).toContainText('second line');

  await more(page, w, 'React with 🎉');
  await expect(row(page, w).getByRole('button', { name: '🎉 You' })).toHaveAttribute('aria-pressed', 'true');
  await more(page, w, 'Reply');
  await expect(box).toBeFocused();
  await box.fill(`answer-${w}`);
  await box.press('Enter');
  await expect(row(page, `answer-${w}`).locator('.quote')).toContainText('Asha Nair');

  await more(page, `answer-${w}`, 'Edit');
  await page.getByLabel('Edit message').fill(`changed-${w}`);
  await page.getByLabel('Edit message').press('Enter');
  await expect(row(page, `changed-${w}`)).toContainText('Edited');

  await more(page, `changed-${w}`, 'Pin');
  await page.getByRole('button', { name: /pinned message/ }).click();
  await page.locator('.pins li', { hasText: `changed-${w}` }).getByRole('button', { name: 'Unpin' }).click();
  await expect(page.locator('.pins li', { hasText: `changed-${w}` })).toHaveCount(0);
});

test('threads, seen, video link and message search between two people', async ({ page, browser }) => {
  const w = unique();
  await openDemo(page, 'ADMIN');
  await general(page);
  await say(page, `topic ${w}`);
  const ravi = await second(browser);
  await openDemo(ravi.page, 'TEAM_LEAD');
  await general(ravi.page);
  await expect(row(page, w)).toContainText(/Seen by .*Ravi Menon/);

  await more(ravi.page, w, 'Reply in a thread');
  await ravi.page.getByLabel('Reply in this thread').fill(`inside ${w}`);
  await ravi.page.getByLabel('Reply in this thread').press('Enter');
  await expect(ravi.page.getByRole('region', { name: 'Thread' })).toContainText(`inside ${w}`);
  await row(page, `topic ${w}`).getByRole('button', { name: '1 reply' }).click();
  await expect(page.getByRole('region', { name: 'Thread' })).toContainText(`inside ${w}`);
  await page.getByRole('button', { name: 'Close thread' }).click();
  await expect(page.locator('.room:not(.side)')).not.toContainText(`inside ${w}`);

  await page.getByRole('button', { name: 'Start a video call' }).click();
  await expect(ravi.page.locator('.msg .tlink', { hasText: 'Join the call' }).last()).toHaveAttribute('href', /^https:\/\/.+\/Taskmarg-[0-9a-f-]{36}$/);

  await page.getByLabel('Search messages').fill(`inside ${w}`);
  await page.locator('.foundmsg').click();
  await expect(page.getByRole('region', { name: 'Thread' }).locator('.msg.found')).toContainText(`inside ${w}`);
  expect(ravi.problems).toEqual([]);
  await ravi.close();
});

test('a task from a message, a private group and muting', async ({ page, browser }) => {
  const w = unique();
  await openDemo(page);
  await general(page);
  await say(page, `Order badges ${w}`);
  await more(page, w, 'Make a task');
  await expect(page.getByLabel('Title')).toHaveValue(`Order badges ${w}`);
  await page.getByRole('button', { name: 'Create task' }).click();
  await row(page, w).locator('.mnote .tlink').click();
  await expect(page.locator('#drawer')).toContainText(`Order badges ${w}`);
  await page.locator('#drawer').getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'New group' }).click();
  await page.getByLabel('Group name').fill(`Crew ${w}`);
  await page.locator('#modal').getByRole('button', { name: 'Start group' }).click();
  await expect(page.locator('#modal')).toContainText('Choose at least one other person.');
  await page.getByRole('checkbox', { name: /Ravi Menon/ }).check();
  await page.locator('#modal').getByRole('button', { name: 'Start group' }).click();
  await expect(page.getByText('Private group, 2 people')).toBeVisible();
  const ravi = await second(browser);
  await openDemo(ravi.page, 'TEAM_LEAD');
  await ravi.page.goto('/app/chat');
  await expect(ravi.page.getByText(`Crew ${w}`)).toBeVisible();
  await ravi.close();
  const mia = await second(browser);
  await openDemo(mia.page, 'MANAGER');
  await mia.page.goto('/app/chat');
  await expect(mia.page.getByRole('navigation', { name: 'Conversations' }).getByText('General', { exact: true })).toBeVisible();
  await expect(mia.page.getByText(`Crew ${w}`)).toHaveCount(0);
  await mia.close();

  await page.getByRole('button', { name: 'Conversation options' }).click();
  await page.getByRole('menuitem', { name: 'Mute' }).click();
  await expect(page.getByRole('img', { name: 'Muted' })).toBeVisible();
  await page.getByRole('button', { name: 'Conversation options' }).click();
  await page.getByRole('menuitem', { name: 'Group settings' }).click();
  await page.getByRole('button', { name: 'Leave group' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Leave group' }).click();
  await expect(page.getByRole('navigation', { name: 'Conversations' }).getByText(`Crew ${w}`)).toHaveCount(0);
});
