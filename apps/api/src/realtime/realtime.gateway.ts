import { Inject, Logger } from '@nestjs/common';
import { type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { fromNodeHeaders } from 'better-auth/node';
import type { Server, Socket } from 'socket.io';
import type { Role } from '@trestle/shared';
import { AUTH } from '../auth/auth.module.js';
import type { Auth } from '../auth/auth.js';
import { ChatService } from '../chat/chat.service.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { RealtimeService } from './realtime.service.js';

interface Client { user: { id: string; name: string; email: string }; workspaceId: string; role: Role }

/** Live connection. People join only their own room in one workspace, after the same login check as the API. */
@WebSocketGateway({ cors: { origin: env.webUrl, credentials: true }, allowRequest: (req: { headers: { origin?: string } }, done: (e: null, ok: boolean) => void) => done(null, !req.headers.origin || req.headers.origin === env.webUrl) })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly log = new Logger('Live');
  constructor(@Inject(AUTH) private readonly auth: Auth, private readonly db: PrismaService, private readonly live: RealtimeService, private readonly chat: ChatService) {}

  afterInit(server: Server) {
    this.live.server = server;
  }

  async handleConnection(socket: Socket) {
    try {
      const session = await this.auth.api.getSession({ headers: fromNodeHeaders(socket.handshake.headers) });
      const workspaceId = String(socket.handshake.auth.workspaceId ?? '');
      const membership = session && /^[0-9a-f-]{36}$/i.test(workspaceId) ? await this.db.membership.findUnique({ where: { workspaceId_userId: { workspaceId, userId: session.user.id } } }) : null;
      if (!session || !membership) return void socket.disconnect(true);
      socket.data = { user: { id: session.user.id, name: session.user.name, email: session.user.email }, workspaceId, role: membership.role } satisfies Client;
      await socket.join([RealtimeService.room(workspaceId), RealtimeService.room(workspaceId, session.user.id)]);
      await this.presence(workspaceId);
    } catch (e) {
      this.log.warn(`Connection refused: ${(e as Error).message}`);
      socket.disconnect(true);
    }
  }

  async handleDisconnect(socket: Socket) {
    const { workspaceId } = socket.data as Partial<Client>;
    if (workspaceId) await this.presence(workspaceId);
  }

  @SubscribeMessage('typing')
  async typing(socket: Socket, channelId: unknown) {
    const client = socket.data as Partial<Client>;
    if (!client.user || !client.workspaceId || !client.role || typeof channelId !== 'string') return;
    const channel = await this.chat.open(client as Client, channelId).catch(() => null);
    if (!channel) return;
    const rooms = (await this.chat.audience(channel)).filter((id) => id !== client.user!.id).map((id) => RealtimeService.room(client.workspaceId!, id));
    if (rooms.length) this.live.server?.to(rooms).emit('typing', { channelId, name: client.user.name });
  }

  private async presence(workspaceId: string) {
    const room = RealtimeService.room(workspaceId);
    const sockets = (await this.live.server?.in(room).fetchSockets().catch(() => [])) ?? [];
    this.live.server?.to(room).emit('presence', [...new Set(sockets.map((s) => (s.data as Client).user?.id).filter(Boolean))]);
  }
}
