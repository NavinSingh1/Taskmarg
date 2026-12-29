import { type ExecutionContext, SetMetadata, createParamDecorator } from '@nestjs/common';
import type { Capability, Plan, Role } from '@trestle/shared';
import type { Request } from 'express';

/** The signed-in person. */
export interface Person { id: string; name: string; email: string }

/** Who is asking, in which workspace, with which role. Filled in by WorkspaceGuard. */
export interface Ctx {
  user: Person;
  workspaceId: string;
  workspaceName: string;
  role: Role;
  plan: Plan;
  isDemo: boolean;
  /** The person's own calendar day, "YYYY-MM-DD". */
  today: string;
}
export type AppRequest = Request & { person?: Person; ctx?: Ctx };

export const Me = createParamDecorator((_: unknown, c: ExecutionContext): Person => c.switchToHttp().getRequest<AppRequest>().person!);
export const Context = createParamDecorator((_: unknown, c: ExecutionContext): Ctx => c.switchToHttp().getRequest<AppRequest>().ctx!);

export const PUBLIC = 'public';
export const Public = () => SetMetadata(PUBLIC, true);
export const NEEDS = 'needs';
/** Refuses the request unless the role has this capability. */
export const Needs = (capability: Capability) => SetMetadata(NEEDS, capability);
