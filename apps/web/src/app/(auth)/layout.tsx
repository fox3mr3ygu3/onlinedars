import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { BrandLogo } from '@/components/layout/brand-logo';
import { ClientIntlProvider } from '@/i18n/client-intl-provider';

export const metadata: Metadata = { robots: { index: false, follow: true } };

/** Centered card layout for /login and /forgot-password (/register redirects to /login). */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('publicLayout');
  return (
    <main
      id="main"
      className="bg-tint relative flex min-h-dvh flex-col items-center justify-center gap-8 overflow-hidden px-4 py-10"
    >
      <div
        aria-hidden
        className="bg-primary/15 pointer-events-none absolute -left-32 -top-32 size-[460px] rounded-full blur-3xl"
      />
      <div
        aria-hidden
        className="bg-brand-sky/15 pointer-events-none absolute -bottom-40 -right-32 size-[420px] rounded-full blur-3xl"
      />
      <LanguageSwitcher className="bg-background/70 absolute right-4 top-4" />
      <Link
        href="/"
        className="relative flex items-center gap-2.5 whitespace-nowrap text-2xl font-extrabold tracking-tight"
      >
        <BrandLogo size={40} />
        {t('brand')}
      </Link>
      <ClientIntlProvider panel="auth">
        <div className="relative w-full max-w-md">{children}</div>
      </ClientIntlProvider>
    </main>
  );
}
