import { expect, newCompany, openDemo, second, test, toast } from './helpers';

const card = (code: string) => `[data-task="${code}"]`;

test('create, edit, tick, comment on, attach to, delete and restore a task', async ({ page }) => {
  await newCompany(page);
  await page.getByRole('button', { name: 'New task' }).first().click();
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Give the task a title.')).toBeVisible();
  await page.getByLabel('Title').fill('Book the venue');
  await page.getByRole('dialog').getByLabel('Priority', { exact: true }).selectOption('3');
  await page.getByRole('button', { name: 'Create task' }).click();
  await toast(page, 'SPR-6 created');
  await page.locator(card('SPR-6')).click();
  const panel = page.locator('#drawer');
  await expect(page).toHaveURL(/task=/);
  await panel.getByLabel('Task title').fill('Book the big venue');
  await panel.getByLabel('Task title').press('Enter');
  await expect(page.locator(card('SPR-6'))).toContainText('Book the big venue');
  await panel.getByLabel('Status').selectOption('IN_PROGRESS');
  await panel.getByLabel('Description').fill('For 80 people');
  await panel.getByLabel('Due').fill('2027-03-31');
  await panel.getByLabel('Add a step').fill('Ask for prices');
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await panel.getByRole('checkbox', { name: 'Ask for prices' }).click();
  await expect(panel.getByText('1 of 1')).toBeVisible();
  await panel.getByLabel('Write a comment').fill('Two options <b>so far</b>');
  await panel.getByRole('button', { name: 'Post comment' }).click();
  await expect(panel.getByText('Two options <b>so far</b>')).toBeVisible();
  await panel.locator('input[type=file]').first().setInputFiles({ name: 'prices.txt', mimeType: 'text/plain', buffer: Buffer.from('hall 1: 200') });
  await expect(panel.getByRole('link', { name: 'prices.txt' })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('link', { name: 'prices.txt' }).click()]);
  expect(download.suggestedFilename()).toBe('prices.txt');

  await page.reload(); // everything came back from the database, and the address reopened the panel
  await expect(panel.getByLabel('Description')).toHaveValue('For 80 people');
  await expect(panel.getByLabel('Due')).toHaveValue('2027-03-31');
  await expect(panel.getByLabel('Status')).toHaveValue('IN_PROGRESS');
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Files' }).click();
  await expect(page.getByRole('link', { name: 'prices.txt' })).toBeVisible();
  await page.getByRole('link', { name: 'Board' }).click();
  await page.locator(card('SPR-6')).click();
  await panel.getByRole('button', { name: 'Delete task' }).click();
  await expect(page.locator(card('SPR-6'))).toHaveCount(0);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator(card('SPR-6'))).toBeVisible();
});

test('a 20 MB file goes up and comes back unchanged, and a larger one is refused', async ({ page }) => {
  await newCompany(page);
  await page.locator(card('SPR-1')).click();
  const panel = page.locator('#drawer');
  const content = Buffer.alloc(20 * 1024 * 1024, 'trestle');
  await panel.locator('input[type=file]').first().setInputFiles({ name: 'film.bin', mimeType: 'application/octet-stream', buffer: content });
  const link = panel.getByRole('link', { name: 'film.bin' });
  await expect(link).toBeVisible();
  const back = await page.request.get((await link.getAttribute('href'))!);
  expect((await back.body()).equals(content)).toBe(true);
  await panel.locator('input[type=file]').first().setInputFiles({ name: 'long.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(26 * 1024 * 1024) });
  await toast(page, 'Files can be up to 25 MB each.');
});

test('drag a card to another column with the mouse, and with the keyboard', async ({ page }) => {
  await newCompany(page);
  const review = page.locator('.col[data-col="2"]');
  await page.locator(card('SPR-1')).hover();
  await page.mouse.down();
  const box = (await review.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 60, { steps: 12 });
  await expect(review).toHaveClass(/over/);
  await page.mouse.up();
  await expect(review.locator(card('SPR-1'))).toBeVisible();
  await page.reload();
  await expect(review.locator(card('SPR-1'))).toBeVisible();

  await page.locator(card('SPR-2')).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
  await expect(page.locator('.col[data-col="1"]').locator(card('SPR-2'))).toBeVisible();
});

test('drag a bar on the timeline, then undo', async ({ page }) => {
  await openDemo(page);
  await page.goto('/app/projects/PAY/timeline');
  const bar = page.locator('[data-bar="PAY-7"]');
  const before = await bar.getAttribute('aria-label');
  const b = (await bar.boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 30 + 48, b.y + 10, { steps: 6 });
  await page.mouse.up();
  await toast(page, /^Now /);
  await expect(bar).not.toHaveAttribute('aria-label', before!);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect(bar).toHaveAttribute('aria-label', before!);
});

test('filter, share the filter between views, save it, sort the list and move through the calendar', async ({ page }) => {
  await openDemo(page);
  await page.goto('/app/projects/WEB/board');
  await page.getByLabel('Label', { exact: true }).selectOption('Design');
  await expect(page.locator('.card')).toHaveCount(2);
  await page.getByRole('button', { name: 'Save filter' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Design work');
  await page.getByRole('dialog').getByRole('button', { name: 'Save filter' }).click();
  await page.getByRole('link', { name: 'List' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await page.getByRole('button', { name: 'Task', exact: true }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Agree goals and audience');
  await page.getByRole('button', { name: /^Task/ }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Write home page copy');
  await page.getByRole('button', { name: 'Design work', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByLabel('Filter tasks by name').fill('zzz');
  await expect(page.getByText('No tasks match')).toBeVisible();
  await page.getByRole('button', { name: 'Delete the filter Design work' }).click();
  await expect(page.locator('.chip')).toHaveCount(0);
  await page.goto('/app/projects/WEB/calendar');
  const month = page.locator('h2[aria-live]');
  const now = await month.textContent();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(month).not.toHaveText(now!);
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(month).toHaveText(now!);
});

test.describe('with a wrong row in the file', () => {
test.use({ allowed: [/status of 400/] });
test('new project, edit, import from CSV, export and delete', async ({ page }) => {
  await newCompany(page);
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Project name').fill('Office move');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(/projects\/OFF\/board/);
  await page.getByRole('link', { name: 'Overview' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('What is it for?').fill('Move to the new office.');
  await page.getByLabel('Colour 7').check({ force: true });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.page').getByText('Move to the new office.')).toBeVisible();

  const pick = (csv: string) => page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'tasks.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Import tasks' }).click();
  await pick('Task,Status,Due date\nPack boxes,To do,05/04/2027\nHire movers,Someday,\n');
  await page.getByRole('button', { name: 'Import 2 tasks' }).click();
  await expect(page.getByText(/Row 2: status "Someday" is not known.*Nothing was imported/)).toBeVisible();
  await pick('Task,Status,Due date\n"Pack boxes, all",In progress,05/04/2027\nHire movers,,\n');
  await page.getByRole('button', { name: 'Import 2 tasks' }).click();
  await toast(page, '2 tasks imported');
  await page.getByRole('link', { name: 'Board' }).click();
  await expect(page.locator('.col[data-col="1"]')).toContainText('Pack boxes, all');
  await page.getByRole('link', { name: 'Overview' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL(/\/app\/projects$/);
  await expect(page.locator('.page')).not.toContainText('Office move');
});
});

test('two people see each other’s changes and messages live', async ({ page, browser }) => {
  await openDemo(page, 'ADMIN');
  await page.goto('/app/projects/MOB/board');
  const ravi = await second(browser);
  await openDemo(ravi.page, 'TEAM_LEAD');
  await ravi.page.goto('/app/projects/MOB/board');
  await ravi.page.locator('[data-task="MOB-8"]').click();
  await ravi.page.locator('#drawer').getByLabel('Status').selectOption('IN_PROGRESS');
  await expect(page.locator('.col[data-col="1"] [data-task="MOB-8"]')).toBeVisible();

  await page.goto('/app/chat');
  const people = page.getByRole('navigation', { name: 'Conversations' });
  await people.getByText('Ravi Menon').click();
  await expect(page.getByText('Team lead, online now')).toBeVisible();
  await page.getByLabel('Message Ravi Menon').fill('Is MOB-4 ready? @Ravi Menon');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.msg.me .tlink')).toContainText('Sync changes after reconnecting');
  await ravi.page.goto('/app/chat');
  await ravi.page.getByRole('navigation', { name: 'Conversations' }).getByText('Asha Nair').click();
  await expect(ravi.page.locator('.msgs')).toContainText('Is ');
  await ravi.page.getByLabel('Message Asha Nair').pressSequentially('Almost');
  await expect(page.getByText('Ravi Menon is typing')).toBeVisible();
  await ravi.page.getByLabel('Message Asha Nair').press('Enter');
  await expect(page.locator('.msgs')).toContainText('Almost');
  await page.getByRole('button', { name: 'Remove message' }).first().click();
  await expect(ravi.page.getByText('Message removed')).toBeVisible();
  expect(ravi.problems).toEqual([]);
  await ravi.close();
});

test('inbox, notification settings and search', async ({ page }) => {
  await openDemo(page);
  await page.goto('/app/inbox');
  await page.getByRole('tab', { name: /^Unread/ }).click();
  const unread = await page.locator('.tag', { hasText: 'New' }).count();
  await page.getByText('commented on Write home page copy').first().click();
  await expect(page.locator('#drawer')).toContainText('WEB-6');
  await page.locator('#drawer').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('tab', { name: `Unread (${unread - 1})` })).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByText('Nothing unread')).toBeVisible();
  await page.goto('/app/settings/notifications');
  const toggle = page.getByRole('switch', { name: 'Daily summary at 9:00, email' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search' }).fill('PAY-3');
  await expect(page.getByRole('option', { name: /Connect the new checkout/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#drawer')).toContainText('Payments upgrade, PAY-3');
});
