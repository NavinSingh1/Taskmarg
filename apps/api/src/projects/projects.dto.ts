import { PROJECT_COLORS, TEMPLATES, type TemplateKey } from '@trestle/shared';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Day, Email, Flag, Id, Ids, OneOf, Text } from '../common/fields.js';

export class CreateProjectDto {
  @Text({ min: 1, max: 80 }) name: string;
  @Text({ max: 600, optional: true }) about?: string;
  @Flag({ optional: true }) isPrivate?: boolean;
  @OneOf(PROJECT_COLORS.map((c) => c.color), { optional: true }) color?: string;
  @OneOf(Object.keys(TEMPLATES), { optional: true, about: 'Adds starter tasks' }) template?: TemplateKey;
}
class ProjectFields {
  @Text({ min: 1, max: 80 }) name: string;
  @Text({ max: 600 }) about: string;
  @Flag() isPrivate: boolean;
  @OneOf(PROJECT_COLORS.map((c) => c.color)) color: string;
  @Id({ about: 'Must be a team lead, manager or admin' }) leadId: string;
}
export class UpdateProjectDto extends PartialType(ProjectFields) {}
export class AddMemberDto {
  @Id() userId: string;
}
export class MemberProjectsDto {
  @Ids({ max: 200, about: 'Projects to add the person to' }) add: string[];
  @Ids({ max: 200, about: 'Projects to remove the person from' }) remove: string[];
}
export class ImportRowDto {
  @Text({ min: 1, max: 200 }) title: string;
  @Text({ max: 5000, optional: true }) description?: string;
  @Text({ max: 20, optional: true, about: 'To do, In progress, In review or Done' }) status?: string;
  @Text({ max: 20, optional: true, about: 'None, Low, Medium or High' }) priority?: string;
  @Text({ max: 40, optional: true }) label?: string;
  @Email({ optional: true, about: 'Email of someone in the workspace' }) assignee?: string;
  @Day({ optional: true }) start?: string;
  @Day({ optional: true }) due?: string;
}
export class ImportDto {
  @ApiProperty({ type: [ImportRowDto] }) @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => ImportRowDto) rows: ImportRowDto[];
}
