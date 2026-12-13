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
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { learningApi } from '@/lib/api/learning';
import type { StudentLessonView } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { cabinetRoutes, nextStepHref, qk } from '../cabinet/routes';
import { BackLink, IconTile, Pill, QueryBoundary, useErrorMessage } from '../cabinet/ui';
import { PracticeList } from '../practice/PracticeList';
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
      // A lesson without a test is complete now, which can open the next step: load it again.
      if (res.lesson.isCompleted) {
        void queryClient.invalidateQueries({ queryKey: qk.lesson(lesson.id) });
      }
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
  const hasTest = lesson.practices.length > 0;
  const next = nextStepHref(courseId, lesson);
  // A lesson made from one file opens on it; with several, the student picks.
  const documents = lesson.materials.filter((m) => m.documentUrl).length;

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

      {hasTest ? (
        <PracticeList
          practices={lesson.practices}
          progress={progress}
          hrefOf={(id) => cabinetRoutes.practice(courseId, lesson.id, id)}
        />
      ) : null}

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
          {progress.isCompleted
            ? t('completed')
            : hasTest
              ? t('completeHint')
              : t('completeHintNoTest')}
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
        {next ? (
          <Button asChild variant={progress.isCompleted ? 'default' : 'outline'}>
            <Link href={next}>
              {lesson.nextTestModuleId ? t('nextTest') : t('next')}
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </nav>
    </article>
  );
}
