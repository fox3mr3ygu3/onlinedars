/**
 * Browser-side error reporting to Sentry. The DSN is read at runtime from
 * `<meta name="sentry-dsn">` (rendered by the root layout from the server's SENTRY_DSN), so one
 * image serves staging and production. Without it nothing is loaded: the Sentry SDK is a separate
 * chunk fetched only when a DSN is present.
 */

type SentryModule = typeof import('@sentry/nextjs');

let loading: Promise<SentryModule | null> | undefined;

function meta(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') || undefined;
}

/** Starts Sentry once if the page carries a DSN. Resolves to the SDK, or null when off. */
export function initClientMonitoring(): Promise<SentryModule | null> {
  if (loading) return loading;
  const dsn = meta('sentry-dsn');
  if (!dsn) {
    loading = Promise.resolve(null);
    return loading;
  }
  loading = import('@sentry/nextjs')
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: meta('sentry-environment'),
        release: process.env.NEXT_PUBLIC_APP_VERSION,
        tracesSampleRate: 0,
        sendDefaultPii: false,
        initialScope: { tags: { service: 'web-browser' } },
      });
      return Sentry;
    })
    .catch(() => null);
  return loading;
}

/** Sends an error caught by an error page (error.tsx) to Sentry, if Sentry is on. */
export function reportClientError(error: unknown): void {
  void initClientMonitoring().then((Sentry) => Sentry?.captureException(error));
}
