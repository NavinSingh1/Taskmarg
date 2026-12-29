import { REACTIONS } from '@trestle/shared';
import { IsISO8601, IsOptional } from 'class-validator';
import { Flag, Id, OneOf, People, Text, Uuid } from '../common/fields.js';

export class DirectDto { @Id() userId: string; }
export class GroupDto {
  @Text({ min: 1, max: 60 }) name: string;
  @People({ max: 100, about: 'User ids of the other people' }) userIds: string[];
}
export class UpdateGroupDto {
  @Text({ min: 1, max: 60, optional: true }) name?: string;
  @People({ max: 100, optional: true, about: 'User ids to add' }) add?: string[];
  @People({ max: 100, optional: true, about: 'User ids to take out (only by the person who runs the group)' }) remove?: string[];
}
class Place {
  @Uuid({ optional: true, about: 'Message this one answers, shown as a quote' }) replyToId?: string;
  @Uuid({ optional: true, about: 'Message whose thread this one belongs to' }) threadId?: string;
}
export class MessageDto extends Place { @Text({ min: 1, max: 4000 }) body: string; }
export class MessageFilesDto extends Place { @Text({ max: 4000, optional: true }) body?: string; }
export class EditMessageDto { @Text({ max: 4000 }) body: string; }
export class ReactionDto { @OneOf(REACTIONS) emoji: string; }
export class PinDto { @Flag() pinned: boolean; }
export class MuteDto { @Flag() muted: boolean; }
export class LinkTaskDto { @Uuid() taskId: string; }
export class SummaryDto { @IsOptional() @IsISO8601({ strict: true }) since?: string; }
export class MessagesQuery {
  @Uuid({ optional: true, about: 'Load messages older than this one' }) before?: string;
  @Uuid({ optional: true, about: 'Load the thread under this message instead' }) thread?: string;
}
