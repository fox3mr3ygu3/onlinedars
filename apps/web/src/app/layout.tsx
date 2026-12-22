import type { Metadata, Viewport } from 'next';
import { PLATFORM_NAME } from '@onlinedars/shared';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { ClientIntlProvider } from '@/i18n/client-intl-provider';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-jakarta',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('title'), template: `%s — ${PLATFORM_NAME}` },
    description: t('description'),
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f4c9e',
  // Android: the on-screen keyboard shrinks the page instead of covering dialogs and their buttons.
  interactiveWidget: 'resizes-content',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  // Read at request time, so one image serves staging and production (lib/monitoring/client.ts).
  // A Sentry DSN is meant to be public: it only lets the browser send error reports.
  const sentryDsn = process.env.SENTRY_DSN;
  return (
    <html lang={locale} className={jakarta.variable}>
      {sentryDsn ? (
        <head>
          <meta name="sentry-dsn" content={sentryDsn} />
          <meta
            name="sentry-environment"
            content={process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV}
          />
        </head>
      ) : null}
      <body className="min-h-dvh">
        <ClientIntlProvider panel="root">
          <Providers>{children}</Providers>
        </ClientIntlProvider>
      </body>
    </html>
  );
}
