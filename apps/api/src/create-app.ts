import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { AUTH } from './auth/auth.module.js';
import type { Auth } from './auth/auth.js';
import { originCheck, requestLog } from './common/security.js';
import { env } from './config/env.js';
import { RedisIoAdapter } from './realtime/redis.adapter.js';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, rawBody: true, logger: env.logLevel === 'silent' ? false : env.logLevel === 'debug' ? ['error', 'warn', 'log', 'debug'] : ['error', 'warn', 'log'] });
  app.setGlobalPrefix('api/v1');
  app.set('trust proxy', 1); // one proxy in front: the web server or a load balancer
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: env.isProduction ? undefined : false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(requestLog, originCheck);
  app.enableCors({ origin: env.webUrl, credentials: true });

  // Better Auth reads the request body itself, so it comes before the JSON parser.
  const auth = toNodeHandler(app.get<Auth>(AUTH));
  app.use((req: Parameters<typeof auth>[0] & { path: string }, res: Parameters<typeof auth>[1], next: () => void) => (req.path.startsWith('/api/auth/') ? void auth(req, res) : next()));
  app.useBodyParser('json', { limit: '2mb' });

  app.useWebSocketAdapter(env.redisUrl ? new RedisIoAdapter(app, env.redisUrl) : new IoAdapter(app));
  app.enableShutdownHooks();
  // The web server and load balancers reuse idle connections. If the API closed them first, a request sent at that moment would fail.
  const server = app.getHttpServer() as import('node:http').Server;
  server.keepAliveTimeout = 75_000;
  server.headersTimeout = 80_000;

  const docs = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Taskmarg API').setDescription('Log in with POST /api/auth/sign-in/email. The session travels in a cookie. Errors look like { error: { code, message, fields? } }.').setVersion('1.0').addCookieAuth('taskmarg.session_token').build());
  if (!env.isProduction) SwaggerModule.setup('api/docs', app, docs);
  return { app, docs };
}
