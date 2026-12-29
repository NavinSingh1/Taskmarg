import { ROLES, type Role } from '@trestle/shared';
import { Email, OneOf, Text } from '../common/fields.js';

export class InviteDto {
  @Email() email: string;
  @Text({ max: 80, optional: true }) name?: string;
  @OneOf(ROLES) role: Role;
  @Text({ max: 80, optional: true }) jobTitle?: string;
}
export class UpdateMemberDto {
  @OneOf(ROLES, { optional: true }) role?: Role;
  @Text({ max: 80, optional: true }) jobTitle?: string;
}
