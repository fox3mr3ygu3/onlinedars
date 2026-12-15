import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { MySupportTickets } from '@/features/support/MySupportTickets';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('support.title') };
}

export default function Page() {
  return <MySupportTickets />;
}
