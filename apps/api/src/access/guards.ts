import { type CanActivate, type ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Capability, can } from '@trestle/shared';
import { fromNodeHeaders } from 'better-auth/node';
import { AUTH } from '../auth/auth.module.js';
import type { Auth } from '../auth/auth.js';
import { clientToday } from '../common/dates.js';
import { forbidden, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { type AppRequest, NEEDS, PUBLIC } from './context.js';

/** Everything needs a login unless marked @Public(). */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, @Inject(AUTH) private readonly auth: Auth) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [context.getHandler(), context.getClass()])) return true;
    const req = context.switchToHttp().getRequest<AppRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) throw new UnauthorizedException('Log in to continue.');
    req.person = { id: session.user.id, name: session.user.name, email: session.user.email };
    return true;
  }
}

/** For routes under /workspaces/:ws. A workspace the person does not belong to looks like it does not exist. */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AppRequest>();
    const workspaceId = String(req.params.ws ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw notFound('Workspace');
    const membership = await this.db.membership.findUnique({ where: { workspaceId_userId: { workspaceId, userId: req.person!.id } }, include: { workspace: true } });
    if (!membership) throw notFound('Workspace');
    const { workspace } = membership;
    req.ctx = { user: req.person!, workspaceId, workspaceName: workspace.name, role: membership.role, plan: workspace.plan, isDemo: workspace.isDemo, today: clientToday(req.headers['x-today']) };
    const needed = this.reflector.getAllAndOverride<Capability | undefined>(NEEDS, [context.getHandler(), context.getClass()]);
    if (needed && !can(membership.role, needed)) throw forbidden();
    return true;
  }
}
