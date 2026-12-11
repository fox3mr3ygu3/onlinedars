import * as Sentry from '@sentry/nextjs';
import { pruneErrorLogs, type RequestErrorInfo, writeErrorLog } from './error-log';

/**
 * Server-side error reporting for the Next.js server (Node runtime only; loaded from
 * `src/instrumentation.ts`). Two independent outputs, each off when its variable is empty:
 * - SENTRY_DSN: errors go to Sentry, tagged `service: web`;
 * - LOG_DIR: errors are appended to daily `error.<date>.log` files (the Docker image sets it).
 */

export function initServerMonitoring(): void {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
      release: process.env.APP_VERSION,
      tracesSampleRate: 0,
      sendDefaultPii: false,
      initialScope: { tags: { service: 'web' } },
    });
  }
  if (process.env.LOG_DIR) void pruneErrorLogs(process.env.LOG_DIR);
}

export async function reportRequestError(
  error: unknown,
  request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
  context: { routerKind: string; routePath: string; routeType: string; renderSource?: string },
): Promise<void> {
  if (process.env.SENTRY_DSN) {
    Sentry.captureRequestError(
      error,
      request,
      context as Parameters<typeof Sentry.captureRequestError>[2],
    );
  }
  if (process.env.LOG_DIR) {
    const info: RequestErrorInfo = {
      path: request.path,
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
    };
    await writeErrorLog(process.env.LOG_DIR, error, info);
  }
}
