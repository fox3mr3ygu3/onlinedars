'use client';

import { useEffect, useState } from 'react';
import { ErrorScreen, type ErrorScreenLabels } from '@/features/error/error-screen';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from '@/i18n/config';
import { reportClientError } from '@/lib/monitoring/client';
import './globals.css';

type ErrorPageMessages = Omit<ErrorScreenLabels, 'code'> & { code: string };

/** Same order as the server: the language cookie, then the browser language, then Uzbek. */
function browserLocale(): Locale {
  const cookie = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${LOCALE_COOKIE}=`))
    ?.slice(LOCALE_COOKIE.length + 1);
  if (isLocale(cookie)) return cookie;
  const lang = navigator.language?.toLowerCase().split('-')[0];
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

/**
 * Last-resort page, used only when the root layout itself crashes. It replaces the layout, so
 * there is no intl provider here: the strings are fetched as a separate chunk only when this page
 * actually renders, so they cost nothing on normal pages.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [messages, setMessages] = useState<ErrorPageMessages | null>(null);

  useEffect(() => {
    reportClientError(error);
  }, [error]);

  useEffect(() => {
    const current = browserLocale();
    setLocale(current);
    void import(`../../messages/${current}.json`).then(
      (mod: { default: { errorPage: ErrorPageMessages } }) => setMessages(mod.default.errorPage),
    );
  }, []);

  return (
    <html lang={locale}>
      <body className="min-h-dvh">
        {messages ? (
          <ErrorScreen
            onRetry={reset}
            labels={{
              ...messages,
              code: error.digest ? messages.code.replace('{code}', error.digest) : undefined,
            }}
          />
        ) : null}
      </body>
    </html>
  );
}
