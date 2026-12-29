import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service.js';

@Injectable()
export class SlackService {
  constructor(private readonly db: PrismaService) {}

  /** Only Slack's own host is allowed, so the server cannot be pointed at internal addresses. */
  static isWebhook = (url: string) => /^https:\/\/hooks\.slack\.com\/(services|workflows|triggers)\/[\w/-]+$/.test(url);

  /** Posts to the workspace's Slack channel. Returns false when Slack is not connected. */
  async post(workspaceId: string, text: string): Promise<boolean> {
    const workspace = await this.db.workspace.findUnique({ where: { id: workspaceId }, select: { slackWebhookUrl: true } });
    if (!workspace?.slackWebhookUrl || !SlackService.isWebhook(workspace.slackWebhookUrl)) return false;
    const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const res = await fetch(workspace.slackWebhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: safe }), redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Slack answered ${res.status}`);
    return true;
  }
}
