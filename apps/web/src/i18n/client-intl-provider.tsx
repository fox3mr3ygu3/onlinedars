import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { CLIENT_NAMESPACES, type ClientPanel, pickNamespaces } from './client-namespaces';

/**
 * Server component: gives client components of one panel only the messages that panel uses.
 * Nested providers replace the outer one, so each list already includes the shared base.
 */
export async function ClientIntlProvider({
  panel,
  children,
}: {
  panel: ClientPanel;
  children: ReactNode;
}) {
  const messages = (await getMessages()) as Record<string, unknown>;
  return (
    <NextIntlClientProvider messages={pickNamespaces(messages, CLIENT_NAMESPACES[panel])}>
      {children}
    </NextIntlClientProvider>
  );
}
