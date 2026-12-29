import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './create-app.js';
import { env } from './config/env.js';

const { app } = await createApp();
await app.listen(env.port);
new Logger('API').log(`Listening on http://localhost:${env.port} (API reference: /api/docs)`);
