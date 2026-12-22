'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDot,
  GraduationCap,
  Languages,
  ListChecks,
  ListOrdered,
  Lock,
  type LucideIcon,
  Play,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useCourseLanguageName } from '@/features/catalog/course-language';
import { learningApi } from '@/lib/api/learning';
import type {
  LessonNode,
  ModuleNode,
  ModuleTestNode,
  StudentCourseTree,
} from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { cabinetRoutes, nextStepHref, qk } from '../cabinet/routes';
import { BackLink, IconTile, Pill, ProgressBar, QueryBoundary } from '../cabinet/ui';

export function CourseTreeScreen({ courseId }: { courseId: string }) {
  const t = useTranslations('cabinet.tree');
  const query = useQuery({
    queryKey: qk.course(courseId),
    queryFn: () => learningApi.course(courseId),
  });
  return (
    <div className="mx-auto max-w-4xl">
      <BackLink href={cabinetRoutes.courses}>{t('backToCourses')}</BackLink>
      <QueryBoundary query={query}>{(tree) => <CourseTree tree={tree} />}</QueryBoundary>
    </div>
  );
}

/** Course → modules → lessons with lock icons and progress (lock state comes from the server). */
export function CourseTree({ tree }: { tree: StudentCourseTree }) {
  const t = useTranslations('cabinet.tree');
  const { progress } = tree;
  const next = nextStepHref(tree.id, tree);
  const languageName = useCourseLanguageName();

  return (
    <div className="space-y-6">
      <header className="bg-card shadow-soft relative overflow-hidden rounded-3xl border p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="bg-primary/10 pointer-events-none absolute -right-20 -top-24 size-72 rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="bg-brand-sky/15 pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <IconTile icon={BookOpen} size="lg" className="hidden sm:flex" />
          <div className="min-w-0 flex-1 space-y-3">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{tree.title}</h1>
            <div className="flex flex-wrap gap-2">
              <Pill tone="primary" icon={CheckCircle2}>
                {t('lessonsDone', {
                  done: progress.completedLessons,
                  total: progress.totalLessons,
                })}
              </Pill>
              {tree.language ? <Pill icon={Languages}>{languageName(tree.language)}</Pill> : null}
              {tree.sequentialUnlock ? <Pill icon={ListOrdered}>{t('sequential')}</Pill> : null}
            </div>
          </div>
        </div>
        <div className="bg-tint relative mt-5 space-y-2 rounded-2xl p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{t('progress')}</span>
            <span className="text-primary text-lg font-extrabold tabular-nums">
              {Math.round(progress.percent)}%
            </span>
          </div>
          <ProgressBar value={progress.percent} label={t('progress')} className="h-2.5" />
        </div>
        {next ? (
          <Button asChild size="lg" className="relative mt-5 w-full sm:w-auto">
            <Link href={next}>
              <Play aria-hidden="true" />
              {t('continue')}
            </Link>
          </Button>
        ) : null}
      </header>

      <ol className="space-y-4">
        {tree.modules.map((m) => (
          <ModuleItem key={m.id} courseId={tree.id} module={m} />
        ))}
      </ol>

      <ExamCard tree={tree} />
    </div>
  );
}

function ModuleItem({ courseId, module: m }: { courseId: string; module: ModuleNode }) {
  const t = useTranslations('cabinet.tree');
  const done =
    m.totalLessons > 0 && m.completedLessons === m.totalLessons && (m.test?.isCompleted ?? true);
  return (
    <li
      className={cn(
        'bg-card shadow-soft overflow-hidden rounded-2xl border',
        m.isLocked && 'opacity-80',
      )}
      data-testid={`module-${m.id}`}
      data-locked={m.isLocked}
    >
      <div className="flex items-start gap-3 border-b p-4 sm:p-5">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold',
            done
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200'
              : m.isLocked
                ? 'bg-muted text-muted-foreground'
                : 'bg-primary/10 text-primary',
          )}
        >
          {m.position}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            {t('module', { position: m.position })}
          </p>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            {m.isLocked ? <Lock className="size-4 shrink-0" aria-label={t('locked')} /> : null}
            {m.title}
          </h2>
          {m.description ? (
            <p className="text-muted-foreground mt-1 text-sm">{m.description}</p>
          ) : null}
          <div className="mt-3 flex items-center gap-3">
            <ProgressBar
              value={m.totalLessons ? (m.completedLessons / m.totalLessons) * 100 : 0}
              label={m.title}
              className="h-1.5 flex-1"
            />
            <span className="text-muted-foreground shrink-0 text-xs font-semibold tabular-nums">
              {t('moduleLessons', { done: m.completedLessons, total: m.totalLessons })}
            </span>
          </div>
        </div>
      </div>
      <ol className="divide-y">
        {m.lessons.map((l) => (
          <LessonRow key={l.id} courseId={courseId} lesson={l} moduleLocked={m.isLocked} />
        ))}
        {m.test ? <ModuleTestRow courseId={courseId} moduleId={m.id} test={m.test} /> : null}
      </ol>
    </li>
  );
}

function LessonRow({
  courseId,
  lesson: l,
  moduleLocked,
}: {
  courseId: string;
  lesson: LessonNode;
  moduleLocked: boolean;
}) {
  const t = useTranslations('cabinet.tree');
  const locked = l.isLocked || moduleLocked;
  const status = locked
    ? 'locked'
    : l.mustRewatch
      ? 'rewatch'
      : l.isCompleted
        ? 'completed'
        : l.materialViewed || l.practicesPassed > 0
          ? 'inProgress'
          : 'notStarted';
  return (
    <ProgramRow
      testId={`lesson-${l.id}`}
      title={l.title}
      status={status}
      href={cabinetRoutes.lesson(courseId, l.id)}
      lockedHint={t('lockedHint')}
    >
      {l.practicesTotal > 0 ? (
        <span>{t('practices', { passed: l.practicesPassed, total: l.practicesTotal })}</span>
      ) : null}
      {l.durationMinutes ? <span>{t('duration', { minutes: l.durationMinutes })}</span> : null}
      {!l.isRequired ? <span>{t('optional')}</span> : null}
    </ProgramRow>
  );
}

/** The test at the end of a module, shown after its lessons. */
function ModuleTestRow({
  courseId,
  moduleId,
  test,
}: {
  courseId: string;
  moduleId: string;
  test: ModuleTestNode;
}) {
  const t = useTranslations('cabinet.tree');
  const status = test.isLocked
    ? 'locked'
    : test.isCompleted
      ? 'completed'
      : test.mustRewatch
        ? 'rewatch'
        : test.practicesPassed > 0
          ? 'inProgress'
          : 'notStarted';
  return (
    <ProgramRow
      testId={`module-test-${moduleId}`}
      title={t('moduleTest')}
      status={status}
      statusText={test.mustRewatch ? t('rewatchForTest') : undefined}
      notStartedIcon={ListChecks}
      href={cabinetRoutes.moduleTest(courseId, moduleId)}
      lockedHint={t('moduleTestLockedHint')}
    >
      <span>{t('practices', { passed: test.practicesPassed, total: test.practicesTotal })}</span>
    </ProgramRow>
  );
}

type RowStatus = 'locked' | 'rewatch' | 'completed' | 'inProgress' | 'notStarted';

/** One line of a module: a link while it is open, plain text with a hint while it is locked. */
function ProgramRow({
  testId,
  title,
  status,
  statusText,
  notStartedIcon = Circle,
  href,
  lockedHint,
  children,
}: {
  testId: string;
  title: string;
  status: RowStatus;
  /** Replaces the usual name of the status. */
  statusText?: string;
  notStartedIcon?: LucideIcon;
  href: string;
  lockedHint: string;
  children: ReactNode;
}) {
  const t = useTranslations('cabinet.tree');
  const locked = status === 'locked';
  const Icon = {
    locked: Lock,
    rewatch: RotateCcw,
    completed: CheckCircle2,
    inProgress: CircleDot,
    notStarted: notStartedIcon,
  }[status];

  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          status === 'completed' &&
            'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200',
          status === 'inProgress' && 'bg-primary/10 text-primary',
          status === 'notStarted' && 'bg-tint text-muted-foreground',
          status === 'rewatch' &&
            'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
          status === 'locked' && 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          <span
            className={cn(
              'font-semibold',
              status === 'completed' && 'text-emerald-700 dark:text-emerald-300',
              status === 'inProgress' && 'text-primary',
              status === 'rewatch' && 'text-amber-700 dark:text-amber-300',
            )}
          >
            {statusText ?? t(status)}
          </span>
          {children}
        </span>
      </span>
    </>
  );

  return (
    <li data-testid={testId} data-locked={locked} data-status={status}>
      {locked ? (
        <div
          className="text-muted-foreground flex cursor-not-allowed items-center gap-3 px-4 py-3.5 sm:px-5"
          aria-disabled="true"
          title={lockedHint}
        >
          {content}
          <span className="sr-only">{lockedHint}</span>
        </div>
      ) : (
        <Link
          href={href}
          className="hover:bg-tint group flex items-center gap-3 px-4 py-3.5 transition-colors sm:px-5"
        >
          {content}
          <ChevronRight
            className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0"
            aria-hidden="true"
          />
        </Link>
      )}
    </li>
  );
}

function ExamCard({ tree }: { tree: StudentCourseTree }) {
  const t = useTranslations('cabinet.tree');
  if (!tree.exam.exists) return null;
  const { exam } = tree;
  return (
    <section
      className={cn(
        'shadow-soft relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl border p-5 sm:p-6',
        exam.passed
          ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30'
          : exam.isLocked
            ? 'bg-card'
            : 'border-primary/30 bg-tint',
      )}
      data-testid="exam-card"
      data-locked={exam.isLocked}
    >
      <IconTile
        icon={exam.passed ? Award : exam.isLocked ? Lock : GraduationCap}
        tone={exam.passed ? 'success' : exam.isLocked ? 'muted' : 'primary'}
        size="lg"
      />
      <div className="min-w-0 flex-1 basis-40">
        <h2 className="text-lg font-bold">{t('exam')}</h2>
        <p className="text-muted-foreground text-sm">
          {exam.passed ? t('examPassed') : exam.isLocked ? t('examLocked') : t('examOpen')}
        </p>
      </div>
      {tree.certificate ? (
        <Button asChild variant="outline" className="max-sm:w-full">
          <Link href={cabinetRoutes.certificates}>
            <Award aria-hidden="true" />
            {t('certificate')}
          </Link>
        </Button>
      ) : null}
      {!exam.isLocked ? (
        <Button asChild className="max-sm:w-full">
          <Link href={cabinetRoutes.exam(tree.id)}>{t('goToExam')}</Link>
        </Button>
      ) : (
        <Button disabled aria-disabled="true" className="max-sm:w-full">
          <Lock aria-hidden="true" />
          {t('locked')}
        </Button>
      )}
    </section>
  );
}
