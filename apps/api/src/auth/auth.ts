import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { env } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export interface AuthMail { send(message: { to: string; subject: string; text: string }): Promise<void> }

/** Email and password login, plus Google when its keys are set. Passwords are hashed by Better Auth (scrypt). */
export const createAuth = (prisma: PrismaClient, mail: AuthMail) =>
  betterAuth({
    appName: 'Taskmarg',
    baseURL: env.webUrl,
    basePath: '/api/auth',
    secret: env.authSecret,
    trustedOrigins: [env.webUrl],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await mail.send({ to: user.email, subject: 'Reset your Taskmarg password', text: `Hello ${user.name},\n\nChoose a new password here:\n${url}\n\nThe link works for one hour. If you did not ask for it, ignore this email.` });
      },
    },
    ...(env.google.clientId && env.google.clientSecret ? { socialProviders: { google: { clientId: env.google.clientId, clientSecret: env.google.clientSecret } } } : {}),
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    advanced: { useSecureCookies: env.webUrl.startsWith('https://'), cookiePrefix: 'taskmarg' },
    // Visitors share the demo logins, so nobody may change them.
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!['/change-password', '/change-email', '/update-user', '/delete-user', '/revoke-sessions', '/revoke-other-sessions'].includes(ctx.path)) return;
        const session = await getSessionFromCtx(ctx);
        if (session?.user.email.endsWith('@demo.taskmarg.example')) throw new APIError('FORBIDDEN', { message: 'The shared demo account cannot be changed.' });
      }),
    },
    rateLimit: { enabled: env.isProduction, window: 60, max: 60, customRules: { '/sign-in/email': { window: 60, max: 8 }, '/sign-up/email': { window: 60, max: 8 }, '/request-password-reset': { window: 300, max: 4 } } },
  });
export type Auth = ReturnType<typeof createAuth>;
