import { ChevronDown } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Container, EmptyState, ErrorState, PageHeader } from '@/features/catalog/page-section';
import { getFaq, orNull } from '@/lib/api/public';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('faq');
  return {
    title: t('title'),
    description: t('metaDescription'),
    alternates: { canonical: '/faq' },
  };
}

export default async function FaqPage() {
  const t = await getTranslations('faq');
  const items = await orNull(getFaq());
  const jsonLd =
    items && items.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: items.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        }
      : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Container className="max-w-3xl py-10 sm:py-14">
        {!items ? (
          <ErrorState>{t('loadError')}</ErrorState>
        ) : items.length === 0 ? (
          <EmptyState>{t('empty')}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {items.map((f) => (
              <li key={f.id}>
                <details
                  className="bg-card shadow-soft hover:border-primary/30 group overflow-hidden rounded-2xl border transition-colors"
                  data-animate
                >
                  <summary className="hover:bg-tint flex cursor-pointer list-none items-center gap-3 px-5 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">{f.question}</span>
                    <ChevronDown
                      className="text-muted-foreground size-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <div>
                    <p className="text-muted-foreground whitespace-pre-line px-5 pb-5 leading-relaxed">
                      {f.answer}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Container>
    </>
  );
}
