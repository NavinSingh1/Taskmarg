/** Tests use their own database and never touch the one you work with. */
export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://trestle:trestle@localhost:5432/trestle_test';

Object.assign(process.env, {
  DATABASE_URL: TEST_DB, AUTH_SECRET: 'test-secret-that-is-long-enough-0123456789', WEB_URL: 'http://localhost:3999', DEMO_MODE: 'true', LOG_LEVEL: 'silent', REDIS_URL: '', SMTP_URL: '', S3_BUCKET: '',
  BILLING_PROVIDER: process.env.BILLING_PROVIDER_TEST ?? 'mock', MAX_UPLOAD_MB: '1', RATE_LIMIT: '100000', RAZORPAY_WEBHOOK_SECRET: 'rzp-secret', STRIPE_WEBHOOK_SECRET: 'whsec-test',
});
