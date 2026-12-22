import { ArrowRight, BookOpen, Layers } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { CourseCard as CourseCardData } from '@/lib/api/public';
import { RemoteImage } from '@/components/ui/remote-image';
import { CourseLanguageTag } from './course-language';

/** Catalog card: cover, name, short description, lesson count, link to the course page. */
export function CourseCard({ course }: { course: CourseCardData }) {
  const t = useTranslations('catalog');
  return (
    <article className="bg-card shadow-soft card-link group relative flex w-full flex-col overflow-hidden rounded-2xl border">
      <div className="bg-muted relative m-2 mb-0 aspect-[16/9] overflow-hidden rounded-xl">
        {course.coverImageUrl ? (
          <RemoteImage
            src={course.coverImageUrl}
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="from-primary to-brand-sky flex size-full items-center justify-center bg-gradient-to-br text-white">
            <BookOpen className="size-12 opacity-90" aria-hidden />
          </div>
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {course.direction && (
            <span className="bg-background/90 min-w-0 truncate rounded-full px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur">
              {course.direction.name}
            </span>
          )}
          <CourseLanguageTag language={course.language} className="ml-auto" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug">
          <Link
            href={`/courses/${course.slug}`}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {course.title}
          </Link>
        </h3>
        {course.shortDescription && (
          <p className="text-muted-foreground line-clamp-3 text-sm">{course.shortDescription}</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 border-t pt-4 text-sm">
          <span className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
            {course.moduleCount ? (
              <span className="inline-flex items-center gap-1.5" data-testid="module-count">
                <Layers className="text-primary size-4" aria-hidden />
                {t('modules', { count: course.moduleCount })}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5" data-testid="lesson-count">
              <BookOpen className="text-primary size-4" aria-hidden />
              {t('lessons', { count: course.lessonCount })}
            </span>
          </span>
          <span className="text-primary inline-flex shrink-0 items-center gap-1 font-semibold">
            {t('more')}
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </div>
      </div>
    </article>
  );
}

export function CourseGrid({ courses }: { courses: CourseCardData[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((c) => (
        <li key={c.id} className="flex">
          <CourseCard course={c} />
        </li>
      ))}
    </ul>
  );
}
