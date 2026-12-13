import { PLATFORM_NAME } from '@onlinedars/shared';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PublicFooter } from '@/components/layout/public-footer';
import { PublicHeader } from '@/components/layout/public-header';
import { siteUrl } from '@/features/catalog/seo';
import { ClientIntlProvider } from '@/i18n/client-intl-provider';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  openGraph: { siteName: PLATFORM_NAME, locale: 'uz_UZ', type: 'website' },
};

/** Public site shell: sticky header, content, footer. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <ClientIntlProvider panel="public">
      <div className="flex min-h-dvh flex-col">
        <PublicHeader />
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <PublicFooter />
      </div>
    </ClientIntlProvider>
  );
}
