import 'reflect-metadata';
import { createAuth } from '../auth/auth.js';
import { PrismaService } from '../common/prisma.service.js';
import { DemoService } from '../demo/demo.service.js';

const db = new PrismaService();
try {
  await new DemoService(db, createAuth(db, { send: async () => {} })).reset();
} finally {
  await db.$disconnect();
}
