import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Labels are passed in so this works both inside the intl provider and in global-error.tsx. */
export interface ErrorScreenLabels {
  title: string;
  description: string;
  retry: string;
  home: string;
  /** Already filled in, e.g. "Error code: 1234567". */
  code?: string;
}

/**
 * Full-page "something went wrong" view used by app/error.tsx and app/global-error.tsx.
 * The error code is Next's digest, which is also in the server log, so a support request can be
 * matched to the logged error.
 */
export function ErrorScreen({
  labels,
  onRetry,
}: {
  labels: ErrorScreenLabels;
  onRetry: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <div className="bg-destructive/10 text-destructive flex size-14 items-center justify-center rounded-full">
        <AlertTriangle className="size-7" aria-hidden />
      </div>
      <h1 className="text-2xl font-bold">{labels.title}</h1>
      <p className="text-muted-foreground">{labels.description}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={onRetry}>
          {labels.retry}
        </Button>
        {/* A full page load (not <Link>), in case the client router is what broke. */}
        <Button asChild variant="outline">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- see above */}
          <a href="/">{labels.home}</a>
        </Button>
      </div>
      {labels.code ? <p className="text-muted-foreground text-xs">{labels.code}</p> : null}
    </main>
  );
}
