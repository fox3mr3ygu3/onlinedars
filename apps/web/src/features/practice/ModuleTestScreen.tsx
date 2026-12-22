'use client';

import { MAX_TEST_TRIES } from '@onlinedars/shared';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Info,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { learningApi } from '@/lib/api/learning';
import type { StudentModuleTestView } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { cabinetRoutes, qk } from '../cabinet/routes';
import { BackLink, IconTile, Pill, QueryBoundary } from '../cabinet/ui';
import { PracticeList } from './PracticeList';

export function ModuleTestScreen({ courseId, moduleId }: { courseId: string; moduleId: string }) {
  const t = useTranslations('lesson');
  const query = useQuery({
    queryKey: qk.moduleTest(moduleId),
    queryFn: () => learningApi.moduleTest(moduleId),
  });
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={cabinetRoutes.course(courseId)}>{t('back')}</BackLink>
      <QueryBoundary query={query}>{(test) => <ModuleTestView test={test} />}</QueryBoundary>
    </div>
  );
}

/** The test at the end of a module: its practices and, once they are done, the way forward. */
export function ModuleTestView({ test }: { test: StudentModuleTestView }) {
  const t = useTranslations('lesson');
  const tTree = useTranslations('cabinet.tree');
  const { courseId, progress } = test;
  const done = progress.isCompleted;
  return (
    <article className="space-y-8">
      <header className="bg-card shadow-soft space-y-3 rounded-3xl border p-5 sm:p-7">
        {done ? (
          <Pill tone="success" icon={CheckCircle2}>
            {tTree('completed')}
          </Pill>
        ) : progress.passedRequiredPractices > 0 ? (
          <Pill tone="primary" icon={CircleDot}>
            {tTree('inProgress')}
          </Pill>
        ) : (
          <Pill icon={Circle}>{tTree('notStarted')}</Pill>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          {tTree('moduleTest')}
        </h1>
        <p className="text-muted-foreground">{test.title}</p>
      </header>

      {test.rewatchLessons.length > 0 ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-amber-500/40 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <p className="font-medium">{t('rewatchLessons', { tries: MAX_TEST_TRIES })}</p>
          <ul className="flex flex-wrap gap-2">
            {test.rewatchLessons.map((l) => (
              <li key={l.id}>
                <Button asChild variant="outline" className="h-auto min-h-10 whitespace-normal">
                  <Link href={cabinetRoutes.lesson(courseId, l.id)}>
                    <RotateCcw aria-hidden="true" />
                    {l.title}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PracticeList
        practices={test.practices}
        progress={progress}
        lockedHint={progress.mustRewatch ? t('practicesLocked') : undefined}
        hrefOf={(id) => cabinetRoutes.moduleTestPractice(courseId, test.moduleId, id)}
      />

      <div
        role="status"
        className={cn(
          'flex items-center gap-3 rounded-2xl border p-4',
          done
            ? 'border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
            : 'bg-tint',
        )}
      >
        <IconTile icon={done ? Trophy : Info} tone={done ? 'success' : 'primary'} size="sm" />
        <p className={cn(done && 'font-semibold')}>
          {done ? t('moduleTestCompleted') : t('moduleTestHint')}
        </p>
      </div>

      <nav className="flex justify-between gap-3">
        {test.prevLessonId ? (
          <Button asChild variant="outline">
            <Link href={cabinetRoutes.lesson(courseId, test.prevLessonId)}>
              <ChevronLeft aria-hidden="true" />
              {t('prev')}
            </Link>
          </Button>
        ) : (
          <span />
        )}
        {test.nextLessonId ? (
          <Button asChild variant={done ? 'default' : 'outline'}>
            <Link href={cabinetRoutes.lesson(courseId, test.nextLessonId)}>
              {t('next')}
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </nav>
    </article>
  );
}
