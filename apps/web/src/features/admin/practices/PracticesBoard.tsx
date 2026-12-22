'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { AdminPractice, Completeness } from '@/lib/api/admin/types';
import { DeleteIconButton } from '../common/controls';
import { Badge, EmptyState, Section } from '../common/ui';

/** The question sets of a test, as many as the admin wants. */
export function PracticesBoard({
  practices,
  completeness,
  onAdd,
  onDelete,
}: {
  practices: AdminPractice[];
  completeness: Completeness | undefined;
  onAdd: () => void;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const t = useTranslations('admin');

  return (
    <Section
      title={t('practices.title')}
      actions={
        <Button type="button" size="sm" onClick={onAdd}>
          <Plus aria-hidden />
          {t('practices.add')}
        </Button>
      }
    >
      <p className="text-muted-foreground mb-3 text-xs">{t('practices.hint')}</p>
      {practices.length === 0 ? (
        <EmptyState>{t('practices.empty')}</EmptyState>
      ) : (
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {practices.map((p, i) => {
            const row = completeness?.questionsPerPractice.find((q) => q.practiceId === p.id);
            const own = row?.questions ?? 0;
            // Lesson-test questions put in by "auto-create test" (module tests only).
            const linked = row?.linkedQuestions ?? 0;
            const count = own + linked;
            return (
              <li
                key={p.id}
                data-testid="practice-card"
                className="bg-card shadow-soft card-link group relative flex flex-col gap-3 rounded-2xl border p-4"
              >
                <div className="flex items-start gap-3">
                  <span
                    className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl font-extrabold tabular-nums"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <p className="min-w-0 flex-1 pt-2 font-semibold leading-snug">
                    <span className="sr-only">{i + 1}. </span>
                    <Link
                      href={`/admin/practices/${p.id}`}
                      className="group-hover:text-primary transition-colors after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {p.title}
                    </Link>
                  </p>
                  <span className="relative z-10">
                    <DeleteIconButton label={t('common.delete')} onConfirm={() => onDelete(p.id)} />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge
                    data-testid={`questions-counter-${p.id}`}
                    tone={count > 0 ? 'success' : 'warning'}
                    className="text-sm"
                  >
                    {t('practices.questionCount', { count: own })}
                  </Badge>
                  {linked > 0 && (
                    <Badge
                      data-testid={`linked-counter-${p.id}`}
                      tone="success"
                      className="text-sm"
                    >
                      {t('practices.linkedCount', { count: linked })}
                    </Badge>
                  )}
                  <Button asChild size="sm" variant="outline" className="relative z-10">
                    <Link href={`/admin/practices/${p.id}`}>{t('practices.openQuestions')}</Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
