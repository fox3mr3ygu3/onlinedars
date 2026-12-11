'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cabinetRoutes } from '@/features/cabinet/routes';
import { ProgressBar } from '@/features/cabinet/ui';
import { useEnrolledCourse } from './use-enrolled-course';

/** Enrolled student only: overall progress and a "continue" button in the course header. */
export function CourseHeroProgress({ courseId }: { courseId: string }) {
  const t = useTranslations('course');
  const tree = useEnrolledCourse(courseId);
  if (!tree) return null;
  const { progress, nextLessonId } = tree;
  const started = progress.completedLessons > 0;
  const href = nextLessonId
    ? cabinetRoutes.lesson(courseId, nextLessonId)
    : cabinetRoutes.course(courseId);

  return (
    <div
      className="bg-card shadow-soft mt-7 flex max-w-2xl flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5"
      data-testid="course-hero-progress"
    >
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <span className="font-semibold">{t('yourProgress')}</span>
          <span className="text-primary text-lg font-extrabold tabular-nums">
            {Math.round(progress.percent)}%
          </span>
        </div>
        <ProgressBar value={progress.percent} label={t('yourProgress')} className="h-2.5" />
        <p className="text-muted-foreground mt-2 text-sm">
          {t('progressLessons', {
            done: progress.completedLessons,
            total: progress.totalLessons,
          })}
        </p>
      </div>
      <Button asChild size="lg" className="shrink-0">
        <Link href={href}>
          {started ? t('continueLearning') : t('startLearning')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Button>
    </div>
  );
}
