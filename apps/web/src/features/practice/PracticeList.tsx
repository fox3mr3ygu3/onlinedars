'use client';

import { CheckCircle2, Circle, CircleDot, Play, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { PracticeSummary } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { Pill, ProgressBar } from '../cabinet/ui';

/** The practices of a test (after a lesson or at the end of a module) with their progress. */
export function PracticeList({
  practices,
  progress,
  hrefOf,
}: {
  practices: PracticeSummary[];
  progress: { requiredPractices: number; passedRequiredPractices: number };
  hrefOf: (practiceId: string) => string;
}) {
  const t = useTranslations('lesson');
  const sorted = [...practices].sort((a, b) => a.position - b.position);
  const percent = progress.requiredPractices
    ? (progress.passedRequiredPractices / progress.requiredPractices) * 100
    : 0;
  return (
    <section aria-labelledby="practices-title" className="space-y-4">
      <div className="bg-card shadow-soft space-y-3 rounded-2xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="practices-title" className="text-lg font-bold">
            {t('practices')}
          </h2>
          <span className="text-muted-foreground text-sm font-medium">
            {t('progress', {
              passed: progress.passedRequiredPractices,
              total: progress.requiredPractices,
            })}
          </span>
        </div>
        <ProgressBar value={percent} label={t('practices')} />
      </div>
      <ol className="grid gap-4 sm:grid-cols-2">
        {sorted.map((p, i) => (
          <PracticeCard key={p.id} index={i + 1} href={hrefOf(p.id)} practice={p} />
        ))}
      </ol>
    </section>
  );
}

function PracticeCard({
  index,
  href,
  practice: p,
}: {
  index: number;
  href: string;
  practice: PracticeSummary;
}) {
  const t = useTranslations('lesson');
  const tTree = useTranslations('cabinet.tree');
  const started = p.attempts > 0;
  return (
    <li
      className={cn(
        'bg-card shadow-soft card-link group relative flex flex-col gap-3 rounded-2xl border p-4 sm:p-5',
        p.passed && 'border-emerald-500/40',
      )}
      data-testid={`practice-${p.id}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold',
            p.passed
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200'
              : 'bg-primary/10 text-primary',
          )}
        >
          {p.passed ? <CheckCircle2 className="size-5" /> : index}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold leading-snug">
            <Link
              href={href}
              className="group-hover:text-primary transition-colors after:absolute after:inset-0 focus-visible:outline-none"
            >
              {p.title}
            </Link>
          </h3>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {t('practiceCount', { count: p.questionCount })}
            {p.passScore > 0 ? ` · ${t('passScore', { score: p.passScore })}` : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {p.passed ? (
          <Pill tone="success" icon={CheckCircle2}>
            {t('practicePassed')}
          </Pill>
        ) : started ? (
          <Pill tone="warning" icon={CircleDot}>
            {tTree('inProgress')}
          </Pill>
        ) : (
          <Pill icon={Circle}>{t('practiceNotStarted')}</Pill>
        )}
        {p.isRequired ? <Pill tone="primary">{t('practiceRequired')}</Pill> : null}
      </div>
      {p.bestPercent !== null ? (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">
            {t('practiceBest', { percent: Math.round(p.bestPercent) })}
          </p>
          <ProgressBar
            value={p.bestPercent}
            label={t('practiceBest', { percent: Math.round(p.bestPercent) })}
          />
        </div>
      ) : null}
      <Button
        asChild
        size="sm"
        variant={started ? 'outline' : 'default'}
        className="relative z-10 mt-auto self-start"
      >
        <Link href={href}>
          {started ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}
          {started ? t('practiceRetry') : t('practiceStart')}
        </Link>
      </Button>
    </li>
  );
}
