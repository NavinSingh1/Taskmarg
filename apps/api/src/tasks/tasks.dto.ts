import { OmitType, PartialType } from '@nestjs/swagger';
import { LABELS, STATUSES, type TaskStatus } from '@trestle/shared';
import { Day, Flag, Id, OneOf, Text, Uuid, Whole } from '../common/fields.js';

class TaskFields {
  @Text({ min: 1, max: 200 }) title: string;
  @Text({ max: 10_000 }) description: string;
  @OneOf(STATUSES) status: TaskStatus;
  @OneOf([0, 1, 2, 3], { about: '0 none, 1 low, 2 medium, 3 high' }) priority: number;
  @OneOf(LABELS) label: string;
  @Day() start: string;
  @Day() due: string;
  @Id({ nullable: true }) assigneeId: string | null;
  @Uuid({ nullable: true, about: 'Task in the same project that has to finish first' }) dependsOnId: string | null;
}
export class CreateTaskDto extends PartialType(OmitType(TaskFields, ['title'])) {
  @Uuid() projectId: string;
  @Text({ min: 1, max: 200 }) title: string;
}
export class UpdateTaskDto extends PartialType(TaskFields) {
  @Whole({ min: 1, max: 1e9, optional: true, about: 'Version you last saw. A newer version answers 409.' }) version?: number;
}
export class MoveTaskDto {
  @OneOf(STATUSES) status: TaskStatus;
  @Uuid({ optional: true, nullable: true, about: 'Place it before this task. Leave out for the end of the column.' }) beforeId?: string | null;
}
export const SORTS = ['number', 'title', 'status', 'assignee', 'priority', 'due'] as const;
export class ListTasksDto {
  @Uuid({ optional: true }) projectId?: string;
  @Id({ optional: true, about: 'User id, or "none-assigned"' }) assigneeId?: string;
  @OneOf(STATUSES, { optional: true }) status?: TaskStatus;
  @OneOf([0, 1, 2, 3], { optional: true }) priority?: number;
  @OneOf(LABELS, { optional: true }) label?: string;
  @Text({ max: 100, optional: true, about: 'Words in the title or a code such as WEB-6' }) q?: string;
  @OneOf(SORTS, { optional: true }) sort?: (typeof SORTS)[number];
  @OneOf(['asc', 'desc'], { optional: true }) dir?: 'asc' | 'desc';
  @Whole({ min: 1, max: 10_000, optional: true }) page?: number;
  @Whole({ min: 1, max: 500, optional: true }) pageSize?: number;
}
export class StepDto {
  @Text({ min: 1, max: 200 }) text: string;
}
export class UpdateStepDto {
  @Text({ min: 1, max: 200, optional: true }) text?: string;
  @Flag({ optional: true }) done?: boolean;
}
export class CommentDto {
  @Text({ min: 1, max: 5000 }) body: string;
}
/** A comment sent as a form with files. The text may be left out when there are files. */
export class CommentFilesDto {
  @Text({ max: 5000, optional: true }) body?: string;
}
