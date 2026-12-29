import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';
import { AccessService } from '../access/access.service.js';

/** What changed. The app reloads the matching data, so no private content travels to the wrong person. */
export type LiveEvent =
  | { type: 'project'; projectId: string }
  | { type: 'workspace' }
  | { type: 'notification' }
  | { type: 'message'; channelId: string }
  | { type: 'read'; channelId: string }
  | { type: 'channels' }
  | { type: 'attendance' }
  | { type: 'removed' };

@Injectable()
export class RealtimeService {
  server: Server | null = null;
  constructor(private readonly access: AccessService) {}

  static room = (workspaceId: string, userId?: string) => (userId ? `w:${workspaceId}:u:${userId}` : `w:${workspaceId}`);

  toUsers(workspaceId: string, userIds: Iterable<string>, event: LiveEvent) {
    const rooms = [...new Set(userIds)].map((id) => RealtimeService.room(workspaceId, id));
    if (rooms.length) this.server?.to(rooms).emit('live', event);
  }
  toWorkspace(workspaceId: string, event: LiveEvent) {
    this.server?.to(RealtimeService.room(workspaceId)).emit('live', event);
  }
  async projectChanged(workspaceId: string, projectId: string, alsoTell: string[] = []) {
    this.toUsers(workspaceId, [...(await this.access.audience(projectId)), ...alsoTell], { type: 'project', projectId });
  }
  /** Ends the live connection of someone who lost access. */
  async disconnect(workspaceId: string, userId: string) {
    this.toUsers(workspaceId, [userId], { type: 'removed' });
    this.server?.in(RealtimeService.room(workspaceId, userId)).disconnectSockets(true);
  }
}
