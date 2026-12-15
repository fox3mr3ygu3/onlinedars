import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { MySupportTicket } from '@/features/support/MySupportTickets';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('support.detail.details') };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-3xl">
      <MySupportTicket id={id} />
    </div>
  );
}
