'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { ErrorScreen } from '@/features/error/error-screen';
import { reportClientError } from '@/lib/monitoring/client';

/** Shown when a page crashes (server or browser). The server side is logged by instrumentation.ts. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errorPage');

  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <ErrorScreen
      onRetry={reset}
      labels={{
        title: t('title'),
        description: t('description'),
        retry: t('retry'),
        home: t('home'),
        code: error.digest ? t('code', { code: error.digest }) : undefined,
      }}
    />
  );
}
