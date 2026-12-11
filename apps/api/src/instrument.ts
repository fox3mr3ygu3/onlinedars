// Must be imported before anything else (Sentry instruments modules on load).
import * as Sentry from '@sentry/nestjs';
import { loadDotEnv } from './config/env';

loadDotEnv();

/** `worker` for dist/worker.js, `api` otherwise; a Sentry tag so both can share one project. */
const service = /worker\.[jt]s$/.test(process.argv[1] ?? '') ? 'worker' : 'api';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    // NODE_ENV is "production" on staging too, so SENTRY_ENVIRONMENT tells them apart.
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    initialScope: { tags: { service } },
    release: process.env.APP_VERSION,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  });
}
