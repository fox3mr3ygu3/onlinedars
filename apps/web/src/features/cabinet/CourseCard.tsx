'use client';

import { Award, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { StudentCourseItem } from '@/lib/api/learning-types';
import { cabinetRoutes } from './routes';
import { formatDate, ProgressBar } from './ui';
import { CourseLanguageTag } from '@/features/catalog/course-language';
import { RemoteImage } from '@/components/ui/remote-image';

export function CourseCard({ course }: { course: StudentCourseItem }) {
  const t = useTranslations('cabinet.courses');
  const { progress } = course;
  const done = progress.percent >= 100;
  const continueHref = course.nextLessonId
    ? cabinetRoutes.lesson(course.id, course.nextLessonId)
    : cabinetRoutes.course(course.id);

  return (
    <article className="bg-card shadow-soft card-link group relative flex flex-col overflow-hidden rounded-2xl border">
      {course.coverImageUrl ? (
        <div className="relative m-2 mb-0 aspect-video overflow-hidden rounded-xl">
          <RemoteImage
            src={course.coverImageUrl}
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
          />
          <CourseLanguageTag language={course.language} className="absolute left-2 top-2" />
        </div>
      ) : (
        <div className="from-primary to-brand-sky relative m-2 mb-0 flex aspect-video items-center justify-center rounded-xl bg-gradient-to-br text-white">
          <BookOpen className="size-12 opacity-90" aria-hidden="true" />
          <CourseLanguageTag language={course.language} className="absolute left-2 top-2" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="text-lg font-bold leading-snug">
          <Link
            href={cabinetRoutes.course(course.id)}
            className="group-hover:text-primary transition-colors after:absolute after:inset-0 focus-visible:outline-none"
          >
            {course.title}
          </Link>
        </h3>
        <div className="space-y-1">
          <ProgressBar
            value={progress.percent}
            label={t('progress', { percent: progress.percent })}
          />
          <p className="text-muted-foreground flex justify-between text-xs">
            <span>{t('progress', { percent: Math.round(progress.percent) })}</span>
            <span>
              {t('lessons', { done: progress.completedLessons, total: progress.totalLessons })}
            </span>
          </p>
        </div>
        {course.lastActivityAt ? (
          <p className="text-muted-foreground text-xs">
            {t('lastActivity', { date: formatDate(course.lastActivityAt) })}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2 [&>a]:relative [&>a]:z-10 [&>button]:relative [&>button]:z-10">
          {done ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              {t('completed')}
            </span>
          ) : null}
          {course.certificateId ? (
            <Button asChild size="sm" variant="outline">
              <Link href={cabinetRoutes.certificates}>
                <Award aria-hidden="true" />
                {t('certificate')}
              </Link>
            </Button>
          ) : null}
          <Button asChild size="sm" className="ml-auto">
            <Link href={done ? cabinetRoutes.course(course.id) : continueHref}>
              {done ? t('open') : t('continue')}
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
