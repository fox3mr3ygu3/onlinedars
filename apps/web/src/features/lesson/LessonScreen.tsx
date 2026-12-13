'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Clock,
  Eye,
  Info,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { learningApi } from '@/lib/api/learning';
import type { PracticeSummary, StudentLessonView } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { cabinetRoutes, qk } from '../cabinet/routes';
import {
  BackLink,
  EmptyState,
  IconTile,
  Pill,
  ProgressBar,
  QueryBoundary,
  useErrorMessage,
} from '../cabinet/ui';
import { LessonMaterial } from './LessonMaterials';

/** Minimum time on the page before reaching the end of the material counts as "viewed". */
export const AUTO_VIEW_DWELL_MS = 5_000;

export function LessonScreen({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const t = useTranslations('lesson');
  const query = useQuery({
    queryKey: qk.lesson(lessonId),
    queryFn: () => learningApi.lesson(lessonId),
  });
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={cabinetRoutes.course(courseId)}>{t('back')}</BackLink>
      <QueryBoundary query={query}>{(lesson) => <LessonView lesson={lesson} />}</QueryBoundary>
    </div>
  );
}

export function LessonView({ lesson }: { lesson: StudentLessonView }) {
  const t = useTranslations('lesson');
  const tTree = useTranslations('cabinet.tree');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const courseId = lesson.courseId;
  const viewed = lesson.progress.materialViewed;
  const sentinel = useRef<HTMLDivElement>(null);
  const requested = useRef(false);

  const markViewed = useMutation({
    mutationFn: () => learningApi.markViewed(lesson.id),
    onSuccess: (res) => {
      queryClient.setQueryData<StudentLessonView>(qk.lesson(lesson.id), (prev) =>
        prev ? { ...prev, progress: res.lesson } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: qk.course(courseId) });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    },
    onError: (e) => {
      requested.current = false;
      toast.error(errorMessage(e));
    },
  });

  const mark = markViewed.mutate;
  // Auto-mark once the student reaches the end of the material after a short dwell time.
  useEffect(() => {
    if (viewed || typeof IntersectionObserver === 'undefined' || !sentinel.current) return;
    const openedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      if (requested.current) return;
      requested.current = true;
      mark();
    };
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      const wait = AUTO_VIEW_DWELL_MS - (Date.now() - openedAt);
      if (wait <= 0) fire();
      else timer = setTimeout(fire, wait);
    });
    io.observe(sentinel.current);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [viewed, mark]);

  const { progress } = lesson;
  const practices = [...lesson.practices].sort((a, b) => a.position - b.position);
  // A lesson made from one file opens on it; with several, the student picks.
  const documents = lesson.materials.filter((m) => m.documentUrl).length;
  const practicePercent = progress.requiredPractices
    ? (progress.passedRequiredPractices / progress.requiredPractices) * 100
    : 0;

  return (
    <article className="space-y-8">
      <header className="bg-card shadow-soft relative overflow-hidden rounded-3xl border p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="bg-primary/10 pointer-events-none absolute -right-20 -top-20 size-64 rounded-full blur-3xl"
        />
        <div className="relative space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {progress.isCompleted ? (
              <Pill tone="success" icon={CheckCircle2}>
                {tTree('completed')}
              </Pill>
            ) : viewed || progress.passedRequiredPractices > 0 ? (
              <Pill tone="primary" icon={CircleDot}>
                {tTree('inProgress')}
              </Pill>
            ) : (
              <Pill icon={Circle}>{tTree('notStarted')}</Pill>
            )}
            {lesson.durationMinutes ? (
              <Pill icon={Clock}>{tTree('duration', { minutes: lesson.durationMinutes })}</Pill>
            ) : null}
            {viewed ? (
              <Pill tone="success" icon={Eye}>
                {t('viewed')}
              </Pill>
            ) : null}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{lesson.title}</h1>
          {lesson.summary ? (
            <p className="text-muted-foreground max-w-2xl">{lesson.summary}</p>
          ) : null}
        </div>
      </header>

      <section
        aria-labelledby="materials-title"
        className="bg-card shadow-soft space-y-6 rounded-2xl border p-4 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <IconTile icon={BookOpen} size="sm" />
          <h2 id="materials-title" className="text-lg font-bold">
            {t('materials')}
          </h2>
        </div>
        {lesson.materials.length === 0 ? (
          <p className="text-muted-foreground">{t('noMaterials')}</p>
        ) : (
          [...lesson.materials]
            .sort((a, b) => a.position - b.position)
            .map((m) => <LessonMaterial key={m.id} material={m} openFile={documents === 1} />)
        )}
        <div ref={sentinel} aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          {viewed ? (
            <p
              className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300"
              data-testid="material-viewed"
            >
              <CheckCircle2 className="size-5" aria-hidden="true" />
              {t('viewed')}
            </p>
          ) : (
            <Button
              onClick={() => {
                requested.current = true;
                markViewed.mutate();
              }}
              disabled={markViewed.isPending}
            >
              <Eye aria-hidden="true" />
              {markViewed.isPending ? t('markingViewed') : t('markViewed')}
            </Button>
          )}
        </div>
      </section>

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
          <ProgressBar value={practicePercent} label={t('practices')} />
        </div>
        {practices.length === 0 ? (
          <EmptyState>{t('noPractices')}</EmptyState>
        ) : (
          <ol className="grid gap-4 sm:grid-cols-2">
            {practices.map((p, i) => (
              <PracticeCard
                key={p.id}
                index={i + 1}
                courseId={courseId}
                lessonId={lesson.id}
                practice={p}
              />
            ))}
          </ol>
        )}
      </section>

      <div
        role="status"
        className={cn(
          'flex items-center gap-3 rounded-2xl border p-4',
          progress.isCompleted
            ? 'border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
            : 'bg-tint',
        )}
      >
        <IconTile
          icon={progress.isCompleted ? Trophy : Info}
          tone={progress.isCompleted ? 'success' : 'primary'}
          size="sm"
        />
        <p className={cn(progress.isCompleted && 'font-semibold')}>
          {progress.isCompleted ? t('completed') : t('completeHint')}
        </p>
      </div>

      <nav className="flex justify-between gap-3">
        {lesson.prevLessonId ? (
          <Button asChild variant="outline">
            <Link href={cabinetRoutes.lesson(courseId, lesson.prevLessonId)}>
              <ChevronLeft aria-hidden="true" />
              {t('prev')}
            </Link>
          </Button>
        ) : (
          <span />
        )}
        {lesson.nextLessonId ? (
          <Button asChild variant={progress.isCompleted ? 'default' : 'outline'}>
            <Link href={cabinetRoutes.lesson(courseId, lesson.nextLessonId)}>
              {t('next')}
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </nav>
    </article>
  );
}

function PracticeCard({
  index,
  courseId,
  lessonId,
  practice: p,
}: {
  index: number;
  courseId: string;
  lessonId: string;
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
              href={cabinetRoutes.practice(courseId, lessonId, p.id)}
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
        <Link href={cabinetRoutes.practice(courseId, lessonId, p.id)}>
          {started ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}
          {started ? t('practiceRetry') : t('practiceStart')}
        </Link>
      </Button>
    </li>
  );
}
