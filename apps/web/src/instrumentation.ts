import type { Instrumentation } from 'next';

// Server-side error reporting (Sentry and/or log files); see src/lib/server/monitoring.ts.
// Next also compiles this file for the Edge runtime (middleware), which has no file system. The
// imports must sit *inside* `if (process.env.NEXT_RUNTIME === 'nodejs')` so the bundler drops
// them from the Edge build (an early `return` is not enough).

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initServerMonitoring } = await import('./lib/server/monitoring');
    initServerMonitoring();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { reportRequestError } = await import('./lib/server/monitoring');
    await reportRequestError(error, request, context);
  }
};
