/** Reads and checks environment variables once, at start-up. */
const read = (name: string, fallback?: string): string => {
  const value = process.env[name]?.trim() || fallback;
  if (value === undefined) throw new Error(`Environment variable ${name} is missing. See .env.example.`);
  return value;
};
const optional = (name: string): string | undefined => process.env[name]?.trim() || undefined;

const isProduction = process.env.NODE_ENV === 'production';
const billingProvider = read('BILLING_PROVIDER', 'mock');
if (!['mock', 'razorpay', 'stripe'].includes(billingProvider)) throw new Error('BILLING_PROVIDER must be mock, razorpay or stripe.');

export const env = {
  isProduction,
  databaseUrl: read('DATABASE_URL'),
  authSecret: read('AUTH_SECRET'),
  webUrl: read('WEB_URL', 'http://localhost:3000').replace(/\/$/, ''),
  port: Number(read('API_PORT', '4000')),
  redisUrl: optional('REDIS_URL'),
  demoMode: read('DEMO_MODE', 'false') === 'true',
  jobTimezone: read('JOB_TIMEZONE', 'UTC'),
  logLevel: read('LOG_LEVEL', 'info'),
  mail: { smtpUrl: optional('SMTP_URL'), from: read('MAIL_FROM', 'Taskmarg <no-reply@example.com>') },
  google: { clientId: optional('GOOGLE_CLIENT_ID'), clientSecret: optional('GOOGLE_CLIENT_SECRET') },
  files: {
    bucket: optional('S3_BUCKET'),
    region: read('S3_REGION', 'auto'),
    endpoint: optional('S3_ENDPOINT'),
    accessKeyId: optional('S3_ACCESS_KEY_ID'),
    secretAccessKey: optional('S3_SECRET_ACCESS_KEY'),
    maxBytes: Number(read('MAX_UPLOAD_MB', '25')) * 1024 * 1024,
  },
  /** Summaries of missed chat messages. Off without a key. */
  anthropicKey: optional('ANTHROPIC_API_KEY'),
  /** Video call links are this address followed by a random room name. */
  meetingUrl: read('MEETING_URL', 'https://meet.jit.si').replace(/\/$/, ''),
  billingProvider: billingProvider as 'mock' | 'razorpay' | 'stripe',
} as const;

if (env.authSecret.length < 32) throw new Error('AUTH_SECRET must be at least 32 characters.');
if (isProduction && env.authSecret.startsWith('change-me')) throw new Error('Set your own AUTH_SECRET before running in production.');
if (isProduction && env.billingProvider === 'mock') console.warn('BILLING_PROVIDER is "mock": no real payments will be taken.');
