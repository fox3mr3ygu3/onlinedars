import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { Brand } from '@/components/layout/brand';
import { ClientIntlProvider } from '@/i18n/client-intl-provider';

export const metadata: Metadata = { robots: { index: false, follow: true } };

/**
 * Centered card layout for /login and /password-help (/register redirects to /login,
 * /forgot-password to /password-help).
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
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
      <Link href="/" className="text-primary relative rounded-2xl">
        <Brand size="lg" stacked />
      </Link>
      <ClientIntlProvider panel="auth">
        <div className="relative w-full max-w-md">{children}</div>
      </ClientIntlProvider>
    </main>
  );
}
