import type { Instrumentation } from 'next';

// Server-side error reporting (Sentry and/or log files); see src/lib/server/monitoring.ts.
// The Edge runtime (middleware) has no file system, so only the Node runtime reports.

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { initServerMonitoring } = await import('./lib/server/monitoring');
  initServerMonitoring();
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { reportRequestError } = await import('./lib/server/monitoring');
  await reportRequestError(error, request, context);
};
