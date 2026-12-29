import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { createAuth } from './auth.js';

export const AUTH = Symbol('AUTH');

@Global()
@Module({
  providers: [{ provide: AUTH, inject: [PrismaService, MailService], useFactory: (prisma: PrismaService, mail: MailService) => createAuth(prisma, mail) }],
  exports: [AUTH],
})
export class AuthModule {}
