import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { can } from '@trestle/shared';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { findMentions } from '../common/mentions.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import type { Channel, Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from '../files/storage.service.js';
import { checkFiles, storeFiles } from '../files/uploads.js';
import type { UpdateGroupDto } from './chat.dto.js';

const PAGE = 50;
export const directKey = (a: string, b: string) => [a, b].sort().join('~');
type Viewer = Pick<Ctx, 'user' | 'workspaceId' | 'role'>;
interface NewMessage { body: string; replyToId?: string; threadId?: string }

const AUTHOR = { select: { id: true, name: true } } as const;
const MESSAGE_INCLUDE = {
  author: AUTHOR,
  files: { orderBy: { createdAt: 'asc' }, select: { id: true, fileName: true, mimeType: true, size: true } },
  replyTo: { select: { id: true, body: true, removedAt: true, author: AUTHOR, files: { select: { fileName: true }, take: 1 } } },
  reactions: { orderBy: { createdAt: 'asc' }, select: { emoji: true, userId: true } },
  _count: { select: { thread: { where: { removedAt: null } } } },
} satisfies Prisma.MessageInclude;

const messageView = (m: Prisma.MessageGetPayload<{ include: typeof MESSAGE_INCLUDE }>) => {
  const reactions = new Map<string, string[]>();
  for (const r of m.reactions) reactions.set(r.emoji, [...(reactions.get(r.emoji) ?? []), r.userId]);
  const q = m.replyTo;
  return {
    id: m.id, author: m.author, body: m.removedAt ? '' : m.body, removed: !!m.removedAt, files: m.removedAt ? [] : m.files, createdAt: m.createdAt,
    edited: !!m.editedAt && !m.removedAt, pinned: !!m.pinnedAt, taskId: m.removedAt ? null : m.taskId, threadId: m.threadId, replies: m._count.thread,
    replyTo: q && { id: q.id, author: q.author, text: q.removedAt ? 'Message removed' : q.body.slice(0, 200) || (q.files[0]?.fileName ?? '') },
    reactions: [...reactions].map(([emoji, userIds]) => ({ emoji, userIds })),
  };
};

@Injectable()
export class ChatService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly notifications: NotificationsService, private readonly live: RealtimeService, private readonly storage: StorageService) {}

  /** Finds a channel only if this person may read it. Admins cannot read other people's direct messages or groups. */
  async open(ctx: Viewer, id: string) {
    const channel = await this.db.channel.findFirst({ where: { AND: [{ id }, this.access.visibleChannels(ctx)] }, include: { project: { select: { name: true } } } });
    if (!channel) throw notFound('Conversation');
    return channel;
  }

  /** User ids that receive a channel's messages. */
  async audience(channel: Pick<Channel, 'id' | 'type' | 'projectId' | 'directKey' | 'workspaceId'>): Promise<string[]> {
    if (channel.type === 'DIRECT') return channel.directKey!.split('~');
    if (channel.type === 'PROJECT') return this.access.audience(channel.projectId!);
    if (channel.type === 'GROUP') return (await this.db.channelMember.findMany({ where: { channelId: channel.id }, select: { userId: true } })).map((m) => m.userId);
    return (await this.db.membership.findMany({ where: { workspaceId: channel.workspaceId }, select: { userId: true } })).map((m) => m.userId);
  }

  async list(ctx: Ctx) {
    const me = ctx.user.id;
    const [channels, people] = await Promise.all([
      this.db.channel.findMany({
        where: this.access.visibleChannels(ctx), orderBy: { createdAt: 'asc' },
        include: { project: { select: { name: true } }, members: { orderBy: { createdAt: 'asc' }, select: { userId: true } }, reads: { where: { userId: me }, select: { readAt: true, muted: true } } },
      }),
      this.db.membership.findMany({ where: { workspaceId: ctx.workspaceId }, select: { userId: true, user: { select: { name: true } } } }),
    ]);
    const stats = channels.length ? await this.db.$queryRaw<{ id: string; unread: bigint; last: Date | null }[]>`
      SELECT c."id", max(m."createdAt") AS "last",
             count(m."id") FILTER (WHERE m."authorId" <> ${me} AND m."removedAt" IS NULL AND m."createdAt" > coalesce(r."readAt", '-infinity')) AS "unread"
      FROM "channel" c LEFT JOIN "message" m ON m."channelId" = c."id" LEFT JOIN "channel_read" r ON r."channelId" = c."id" AND r."userId" = ${me}
      WHERE c."id" = ANY(${channels.map((c) => c.id)}) GROUP BY c."id"` : [];
    const byId = new Map(stats.map((s) => [s.id, s]));
    const names = new Map(people.map((p) => [p.userId, p.user.name]));
    return channels.map((c) => {
      const other = c.type === 'DIRECT' ? c.directKey!.split('~').find((id) => id !== me) ?? me : null;
      return {
        id: c.id, type: c.type, projectId: c.projectId, userId: other, name: c.type === 'GROUP' ? c.name : c.type === 'DIRECT' ? (names.get(other!) ?? '') : this.nameOf(c),
        unread: Number(byId.get(c.id)?.unread ?? 0), lastAt: byId.get(c.id)?.last ?? null, canPost: this.mayPost(ctx, c),
        muted: c.reads[0]?.muted ?? false, readAt: c.reads[0]?.readAt ?? null, ownerId: c.ownerId, memberIds: c.members.map((m) => m.userId),
      };
    }).filter((c) => c.type !== 'DIRECT' || names.has(c.userId!));
  }

  async direct(ctx: Ctx, userId: string) {
    if (userId === ctx.user.id) throw invalid('Choose someone else to message.', 'userId');
    await this.access.requireMember(ctx.workspaceId, userId);
    const key = directKey(ctx.user.id, userId);
    const channel = await this.db.channel.upsert({ where: { workspaceId_directKey: { workspaceId: ctx.workspaceId, directKey: key } }, create: { workspaceId: ctx.workspaceId, type: 'DIRECT', directKey: key }, update: {} });
    return { id: channel.id };
  }

  // ---------- Groups ----------

  async createGroup(ctx: Ctx, name: string, userIds: string[]) {
    const others = [...new Set(userIds)].filter((id) => id !== ctx.user.id);
    if (!others.length) throw invalid('Choose at least one other person.', 'userIds');
    await this.requireMembers(ctx, others);
    const ids = [ctx.user.id, ...others];
    const channel = await this.db.channel.create({ data: { workspaceId: ctx.workspaceId, type: 'GROUP', name, ownerId: ctx.user.id, members: { create: ids.map((userId) => ({ userId })) } } });
    this.listChanged(ctx, ids);
    return { id: channel.id };
  }

  /** Everyone in a group may rename it and add people. Only the person who looks after it may take others out. */
  async updateGroup(ctx: Ctx, id: string, { name, add = [], remove = [] }: UpdateGroupDto) {
    const group = await this.group(ctx, id);
    const others = remove.filter((u) => u !== ctx.user.id);
    if (others.length && group.ownerId !== ctx.user.id) throw forbidden('Only the person who runs this group can take people out.');
    await this.requireMembers(ctx, add);
    const before = await this.audience(group);
    await this.db.$transaction([
      ...(name ? [this.db.channel.update({ where: { id }, data: { name } })] : []),
      this.db.channelMember.createMany({ data: add.map((userId) => ({ channelId: id, userId })), skipDuplicates: true }),
      this.db.channelMember.deleteMany({ where: { channelId: id, userId: { in: others } } }),
    ]);
    this.listChanged(ctx, [...before, ...add]);
  }

  /** Leaves a group. The next person looks after it, and when the last one leaves it is deleted with its files. */
  async leaveGroup(ctx: Ctx, id: string) {
    const group = await this.group(ctx, id);
    const before = await this.audience(group);
    await this.db.channelMember.deleteMany({ where: { channelId: id, userId: ctx.user.id } });
    const next = await this.db.channelMember.findFirst({ where: { channelId: id }, orderBy: { createdAt: 'asc' } });
    if (!next) {
      const files = await this.db.messageFile.findMany({ where: { message: { channelId: id } }, select: { storageKey: true } });
      await this.db.channel.delete({ where: { id } });
      await Promise.all(files.map((f) => this.storage.remove(f.storageKey).catch(() => {})));
    } else if (group.ownerId === ctx.user.id) await this.db.channel.update({ where: { id }, data: { ownerId: next.userId } });
    this.listChanged(ctx, before);
  }

  // ---------- Messages ----------

  /** The main conversation, or one thread when `threadId` is given. */
  async messages(ctx: Ctx, channelId: string, before?: string, threadId?: string) {
    await this.open(ctx, channelId);
    const from = before ? await this.db.message.findFirst({ where: { id: before, channelId }, select: { createdAt: true, id: true } }) : null;
    const rows = await this.db.message.findMany({
      where: { channelId, threadId: threadId ?? null, ...(from ? { OR: [{ createdAt: { lt: from.createdAt } }, { createdAt: from.createdAt, id: { lt: from.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: PAGE + 1, include: MESSAGE_INCLUDE,
    });
    return { items: rows.slice(0, PAGE).reverse().map(messageView), more: rows.length > PAGE };
  }

  async message(ctx: Ctx, channelId: string, id: string) {
    await this.open(ctx, channelId);
    const row = await this.db.message.findFirst({ where: { id, channelId }, include: MESSAGE_INCLUDE });
    if (!row) throw notFound('Message');
    return messageView(row);
  }

  async pins(ctx: Ctx, channelId: string) {
    await this.open(ctx, channelId);
    return (await this.db.message.findMany({ where: { channelId, pinnedAt: { not: null }, removedAt: null }, orderBy: { pinnedAt: 'desc' }, take: 100, include: MESSAGE_INCLUDE })).map(messageView);
  }

  async post(ctx: Ctx, channelId: string, { body, replyToId, threadId }: NewMessage, uploads: Express.Multer.File[] = []) {
    const channel = await this.open(ctx, channelId);
    if (!this.mayPost(ctx, channel)) throw forbidden('Only managers, admins and founders can post announcements.');
    if (!body && !uploads.length) throw invalid('Write a message or attach a file.', 'body');
    const [quoted, root] = await Promise.all([
      replyToId ? this.db.message.findFirst({ where: { id: replyToId, channelId, removedAt: null }, select: { authorId: true } }) : null,
      threadId ? this.db.message.findFirst({ where: { id: threadId, channelId, threadId: null }, select: { authorId: true } }) : null,
    ]);
    if ((replyToId && !quoted) || (threadId && !root)) throw notFound('Message');
    const files = await checkFiles(this.db, ctx, uploads);
    const audience = await this.audience(channel);
    const keys = await storeFiles(this.storage, `${ctx.workspaceId}/chat/${channelId}`, files);
    const message = await this.db.message.create({ data: { channelId, authorId: ctx.user.id, body, replyToId, threadId, files: { create: files.map((f, i) => ({ workspaceId: ctx.workspaceId, fileName: f.fileName, mimeType: f.mimeType, size: f.size, storageKey: keys[i]! })) } } });
    await this.markRead(ctx, channelId, message.createdAt);
    this.changed(ctx, channelId, audience);
    if (channel.type !== 'DIRECT') {
      const mentioned = await this.notifyMentions(ctx, channel, audience, body);
      const answered = [quoted?.authorId, root?.authorId].filter((id): id is string => !!id && audience.includes(id) && !mentioned.includes(id));
      await this.notifications.send({ workspaceId: ctx.workspaceId, to: answered, type: 'MENTION', actor: ctx.user, channelId, text: `replied to you in ${this.nameOf(channel)} chat` });
    }
    return { id: message.id, createdAt: message.createdAt };
  }

  /** Posts a link to a fresh video room. The random name is what keeps strangers out. */
  meeting(ctx: Ctx, channelId: string) {
    return this.post(ctx, channelId, { body: `Join my video call: ${env.meetingUrl}/Taskmarg-${randomUUID()}` });
  }

  async edit(ctx: Ctx, channelId: string, messageId: string, body: string) {
    const channel = await this.open(ctx, channelId);
    const message = await this.existing(channelId, messageId);
    if (message.authorId !== ctx.user.id) throw forbidden('You can only edit your own messages.');
    if (!this.mayPost(ctx, channel)) throw forbidden('Only managers, admins and founders can post announcements.');
    if (body === message.body) return;
    if (!body && !(await this.db.messageFile.count({ where: { messageId } }))) throw invalid('Write a message, or remove it instead.', 'body');
    await this.db.message.update({ where: { id: messageId }, data: { body, editedAt: new Date() } });
    const audience = await this.audience(channel);
    this.changed(ctx, channelId, audience);
    if (channel.type !== 'DIRECT') await this.notifyMentions(ctx, channel, audience, body, message.body);
  }

  async removeMessage(ctx: Ctx, channelId: string, messageId: string) {
    const channel = await this.open(ctx, channelId);
    const message = await this.existing(channelId, messageId);
    const moderates = channel.type !== 'DIRECT' && can(ctx.role, 'messages.moderate');
    if (message.authorId !== ctx.user.id && !moderates) throw forbidden('You can only remove your own messages.');
    const files = await this.db.messageFile.findMany({ where: { messageId }, select: { storageKey: true } });
    await this.db.$transaction([
      this.db.messageFile.deleteMany({ where: { messageId } }),
      this.db.messageReaction.deleteMany({ where: { messageId } }),
      this.db.message.update({ where: { id: messageId }, data: { removedAt: new Date(), body: '', pinnedAt: null } }),
    ]);
    await Promise.all(files.map((f) => this.storage.remove(f.storageKey).catch(() => {})));
    this.changed(ctx, channelId, await this.audience(channel));
  }

  /** Adds my reaction, or takes it back when it is already there. */
  async react(ctx: Ctx, channelId: string, messageId: string, emoji: string) {
    const channel = await this.open(ctx, channelId);
    await this.existing(channelId, messageId);
    const key = { messageId, userId: ctx.user.id, emoji };
    const { count } = await this.db.messageReaction.deleteMany({ where: key });
    if (!count) await this.db.messageReaction.createMany({ data: [key], skipDuplicates: true });
    this.changed(ctx, channelId, await this.audience(channel));
  }

  async pin(ctx: Ctx, channelId: string, messageId: string, on: boolean) {
    const channel = await this.open(ctx, channelId);
    if (!this.mayPost(ctx, channel)) throw forbidden('Only managers, admins and founders can pin announcements.');
    await this.existing(channelId, messageId);
    await this.db.message.update({ where: { id: messageId }, data: { pinnedAt: on ? new Date() : null } });
    this.changed(ctx, channelId, await this.audience(channel));
  }

  /** Remembers which task was made from a message, so the conversation shows a link to it. */
  async linkTask(ctx: Ctx, channelId: string, messageId: string, taskId: string) {
    const channel = await this.open(ctx, channelId);
    await this.existing(channelId, messageId);
    if (!(await this.access.task(ctx, taskId)).manages) throw forbidden();
    await this.db.message.update({ where: { id: messageId }, data: { taskId } });
    this.changed(ctx, channelId, await this.audience(channel));
  }

  /** Finds words in the conversations this person can read. */
  async search(ctx: Ctx, q: string) {
    const rows = await this.db.message.findMany({
      where: { removedAt: null, body: { contains: q, mode: 'insensitive' }, channel: this.access.visibleChannels(ctx) }, orderBy: { createdAt: 'desc' }, take: 8,
      select: { id: true, body: true, threadId: true, channelId: true, createdAt: true, author: AUTHOR },
    });
    return rows.map(({ body, ...m }) => { const at = Math.max(0, body.toLowerCase().indexOf(q.toLowerCase()) - 30); return { ...m, text: `${at ? '…' : ''}${body.slice(at, at + 120)}` }; });
  }

  /** A file sent in a conversation, for people who can read that conversation. */
  async file(ctx: Ctx, channelId: string, fileId: string) {
    await this.open(ctx, channelId);
    const file = await this.db.messageFile.findFirst({ where: { id: fileId, workspaceId: ctx.workspaceId, message: { channelId, removedAt: null } } });
    if (!file) throw notFound('File');
    return { file, stream: await this.storage.open(file.storageKey) };
  }

  // ---------- Reading ----------

  async read(ctx: Ctx, channelId: string) {
    const channel = await this.open(ctx, channelId);
    const me = ctx.user.id;
    const before = await this.db.channelRead.findUnique({ where: { channelId_userId: { channelId, userId: me } } });
    const news = await this.db.message.findFirst({ where: { channelId, authorId: { not: me }, createdAt: { gt: before?.readAt ?? new Date(0) } }, select: { id: true } });
    await this.markRead(ctx, channelId, new Date());
    // The others see "Seen" change, but only when there was something new to see.
    if (news) this.live.toUsers(ctx.workspaceId, (await this.audience(channel)).filter((id) => id !== me), { type: 'read', channelId });
  }

  /** When everyone else last read this conversation. */
  async reads(ctx: Ctx, channelId: string) {
    const channel = await this.open(ctx, channelId);
    const others = (await this.audience(channel)).filter((id) => id !== ctx.user.id);
    return this.db.channelRead.findMany({ where: { channelId, userId: { in: others }, readAt: { gt: new Date(0) } }, select: { userId: true, readAt: true } });
  }

  async mute(ctx: Ctx, channelId: string, muted: boolean) {
    await this.open(ctx, channelId);
    const userId = ctx.user.id;
    await this.db.channelRead.upsert({ where: { channelId_userId: { channelId, userId } }, create: { channelId, userId, readAt: new Date(0), muted }, update: { muted } });
  }

  /** What was said since `since`, oldest first. When nothing is new, the latest messages. */
  async recent(ctx: Ctx, channelId: string, since?: string) {
    const channel = await this.open(ctx, channelId);
    const find = (where: Prisma.MessageWhereInput, take: number) => this.db.message.findMany({ where: { channelId, removedAt: null, body: { not: '' }, ...where }, orderBy: { createdAt: 'desc' }, take, select: { body: true, createdAt: true, author: AUTHOR } });
    const missed = since ? await find({ createdAt: { gt: new Date(since) }, authorId: { not: ctx.user.id } }, 300) : [];
    const rows = missed.length ? missed : await find({}, 50);
    return { name: channel.type === 'DIRECT' ? 'a direct conversation' : this.nameOf(channel), missed: missed.length, messages: rows.reverse() };
  }

  // ---------- Helpers ----------

  private nameOf = (c: { type: Channel['type']; name: string; project: { name: string } | null }) => (c.type === 'PROJECT' ? c.project!.name : c.type === 'GROUP' ? c.name : c.type === 'GENERAL' ? 'General' : 'Announcements');
  private mayPost = (ctx: Viewer, c: Pick<Channel, 'type'>) => c.type !== 'ANNOUNCEMENTS' || can(ctx.role, 'announcements.post');
  private changed = (ctx: Ctx, channelId: string, userIds: string[]) => this.live.toUsers(ctx.workspaceId, userIds, { type: 'message', channelId });

  /** Someone's list of conversations is different. People who are no longer in a group must not ask for its messages again. */
  private listChanged = (ctx: Ctx, userIds: string[]) => this.live.toUsers(ctx.workspaceId, userIds, { type: 'channels' });

  /** A message that has not been removed. */
  private async existing(channelId: string, id: string) {
    const message = await this.db.message.findFirst({ where: { id, channelId, removedAt: null } });
    if (!message) throw notFound('Message');
    return message;
  }
  private async group(ctx: Ctx, id: string) {
    const channel = await this.open(ctx, id);
    if (channel.type !== 'GROUP') throw forbidden('Only group conversations can be changed.');
    return channel;
  }
  private async requireMembers(ctx: Ctx, userIds: string[]) {
    const ids = [...new Set(userIds)];
    if (ids.length && (await this.db.membership.count({ where: { workspaceId: ctx.workspaceId, userId: { in: ids } } })) !== ids.length) throw notFound('Person');
  }
  /** Tells people named with "@". After an edit, only those who were not named before. */
  private async notifyMentions(ctx: Ctx, channel: Parameters<typeof this.nameOf>[0] & { id: string }, audience: string[], body: string, before = '') {
    const people = body.includes('@') ? await this.db.user.findMany({ where: { id: { in: audience } }, select: { id: true, name: true } }) : [];
    const known = findMentions(before, people);
    const to = findMentions(body, people).filter((id) => !known.includes(id));
    await this.notifications.send({ workspaceId: ctx.workspaceId, to, type: 'MENTION', actor: ctx.user, channelId: channel.id, text: `mentioned you in ${this.nameOf(channel)} chat` });
    return to;
  }
  private markRead(ctx: Ctx, channelId: string, readAt: Date) {
    return this.db.channelRead.upsert({ where: { channelId_userId: { channelId, userId: ctx.user.id } }, create: { channelId, userId: ctx.user.id, readAt }, update: { readAt } });
  }
}
