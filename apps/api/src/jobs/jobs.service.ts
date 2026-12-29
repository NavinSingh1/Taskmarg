import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { env } from '../config/env.js';

export interface JobData {
  mail: { to: string; subject: string; text: string };
  slack: { workspaceId: string; text: string };
  morning: Record<string, never>;
  purge: Record<string, never>;
}
type JobName = keyof JobData;
type Handler<N extends JobName> = (data: JobData[N]) => Promise<void>;

const QUEUE = 'trestle';
const connectionFor = (url: string) => {
  const u = new URL(url);
  return { host: u.hostname, port: Number(u.port || 6379), username: u.username || undefined, password: u.password ? decodeURIComponent(u.password) : undefined, db: Number(u.pathname.slice(1) || 0), ...(u.protocol === 'rediss:' ? { tls: {} } : {}), maxRetriesPerRequest: null };
};

/**
 * Work that should not hold up a request: email, Slack, reminders and clean-up.
 * With REDIS_URL it uses BullMQ, which retries and survives restarts. Without it, jobs run inside this process.
 */
@Injectable()
export class JobsService implements OnApplicationShutdown {
  private readonly log = new Logger('Jobs');
  private readonly handlers = new Map<JobName, Handler<never>>();
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private timer: NodeJS.Timeout | null = null;
  private lastMorning = '';

  handle<N extends JobName>(name: N, handler: Handler<N>) {
    this.handlers.set(name, handler as Handler<never>);
  }

  async start() {
    if (env.redisUrl) {
      const connection = connectionFor(env.redisUrl);
      this.queue = new Queue(QUEUE, { connection, defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: 500, removeOnFail: 1_000 } });
      this.queue.on('error', (e) => this.log.error(`Redis: ${e.message}`));
      this.worker = new Worker(QUEUE, (job) => this.run(job.name as JobName, job.data), { connection, concurrency: 5 });
      this.worker.on('failed', (job, e) => this.log.warn(`${job?.name} failed (try ${job?.attemptsMade}): ${e.message}`));
      this.worker.on('error', (e) => this.log.error(`Redis: ${e.message}`));
      await this.queue.upsertJobScheduler('morning', { pattern: '0 9 * * *', tz: env.jobTimezone }, { name: 'morning', data: {} });
      await this.queue.upsertJobScheduler('purge', { pattern: '30 3 * * *', tz: env.jobTimezone }, { name: 'purge', data: {} });
      this.log.log('Background jobs use Redis');
      return;
    }
    this.log.warn('REDIS_URL is not set: background jobs run inside the API process');
    this.timer = setInterval(() => {
      const [day, time] = new Date().toLocaleString('sv-SE', { timeZone: env.jobTimezone }).split(' ') as [string, string];
      if (time.startsWith('09:0') && this.lastMorning !== day) {
        this.lastMorning = day;
        void this.add('morning', {});
        void this.add('purge', {});
      }
    }, 60_000);
    this.timer.unref();
  }

  async add<N extends JobName>(name: N, data: JobData[N]) {
    if (this.queue) {
      await this.queue.add(name, data);
      return;
    }
    setImmediate(() => void this.run(name, data).catch((e: Error) => this.log.warn(`${name} failed: ${e.message}`)));
  }

  run<N extends JobName>(name: N, data: JobData[N]): Promise<void> {
    const handler = this.handlers.get(name) as Handler<N> | undefined;
    return handler ? handler(data) : Promise.resolve();
  }

  async onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    await this.worker?.close();
    await this.queue?.close();
  }
}
