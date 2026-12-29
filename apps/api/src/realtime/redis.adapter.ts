import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import type { ServerOptions } from 'socket.io';

/** Lets several API servers share live updates through Redis. */
export class RedisIoAdapter extends IoAdapter {
  private readonly pub: Redis;
  private readonly sub: Redis;
  constructor(app: INestApplication, url: string) {
    super(app);
    this.pub = new Redis(url);
    this.sub = this.pub.duplicate();
    for (const client of [this.pub, this.sub]) client.on('error', (e) => console.error(`Redis: ${e.message}`));
  }
  override createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, options);
    server.adapter(createAdapter(this.pub, this.sub));
    return server;
  }
  async quit() { await Promise.allSettled([this.pub.quit(), this.sub.quit()]); }
}
