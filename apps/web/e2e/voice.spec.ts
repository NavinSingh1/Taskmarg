import { expect, openDemo, test } from './helpers';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM;
/** Chromium plays a beep into a pretend microphone, so nothing real is recorded. */
test.use({ permissions: ['microphone'], launchOptions: { ...(executablePath ? { executablePath } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test('records, sends and plays a voice message', async ({ page }) => {
  await openDemo(page);
  await page.goto('/app/chat');
  await page.getByRole('navigation', { name: 'Conversations' }).getByText('General', { exact: true }).click();
  await page.waitForURL(/\/app\/chat\/./);
  await page.getByRole('button', { name: 'Record a voice message' }).click();
  await expect(page.getByText('0:02')).toBeVisible();
  await page.getByRole('button', { name: 'Send voice message' }).click();
  await page.getByRole('button', { name: /^Play Voice message/ }).last().click();
  await expect.poll(() => page.locator('audio.sound').last().evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0);
});
