import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Clock,
  Languages,
  Layers,
  PlayCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCourseLanguageName } from '@/features/catalog/course-language';
import { Container } from '@/features/catalog/page-section';
import type { CourseDetail } from '@/lib/api/public';
import { CourseHeroProgress } from './course-hero-progress';
import { useDuration } from './duration';
import { TeacherAvatar } from './teacher-avatar';
import { RemoteImage } from '@/components/ui/remote-image';

/** Course page header: breadcrumb, title, facts chips, instructor, cover and (for students) progress. */
export function CourseHero({ course }: { course: CourseDetail }) {
  const t = useTranslations('course');
  const tc = useTranslations('catalog');
  const tl = useTranslations('language');
  const languageName = useCourseLanguageName();
  const duration = useDuration(course.durationMinutes ?? 0);
  const modules = course.moduleCount ?? course.modules.length;
  const teacher = course.teachers[0];

  return (
    <div className="bg-tint relative overflow-hidden border-b">
      {/* Soft background shapes (pure CSS, no pictures). */}
      <div
        aria-hidden
        className="bg-primary/10 pointer-events-none absolute -top-32 left-1/3 size-[420px] rounded-full blur-3xl"
      />
      <div
        aria-hidden
        className="bg-brand-sky/15 pointer-events-none absolute -bottom-40 -right-24 size-[380px] rounded-full blur-3xl"
      />
      <Container className="relative grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <nav aria-label="breadcrumb" className="text-muted-foreground mb-5 text-sm">
            <ol className="flex flex-wrap items-center gap-1">
              <li>
                <Link href="/courses" className="hover:text-foreground">
                  {t('breadcrumbCourses')}
                </Link>
              </li>
              {course.direction && (
                <li className="flex items-center gap-1">
                  <ChevronRight className="size-3.5" aria-hidden />
                  <Link
                    href={`/courses?directionId=${encodeURIComponent(course.direction.id)}`}
                    className="hover:text-foreground"
                  >
                    {course.direction.name}
                  </Link>
                </li>
              )}
            </ol>
          </nav>
          <h1 className="max-w-3xl text-3xl font-extrabold leading-tight sm:text-5xl">
            {course.title}
          </h1>
          {course.shortDescription && (
            <p className="text-muted-foreground mt-4 max-w-2xl text-lg sm:text-xl">
              {course.shortDescription}
            </p>
          )}
          <ul className="mt-6 flex flex-wrap gap-2" aria-label={t('about')}>
            <Fact icon={BarChart3} label={t('level')} value={tc(`level_${course.level}`)} />
            {course.language && (
              <Fact icon={Languages} label={tl('course')} value={languageName(course.language)} />
            )}
            <Fact
              icon={Layers}
              label={t('modules')}
              value={t('modulesCount', { count: modules })}
            />
            <Fact
              icon={BookOpen}
              label={t('lessons')}
              value={tc('lessons', { count: course.lessonCount })}
            />
            {duration && <Fact icon={Clock} label={t('duration')} value={duration} />}
          </ul>
          {teacher && (
            <p className="mt-6 flex items-center gap-3">
              <TeacherAvatar name={teacher.fullName} photoUrl={null} className="size-10 text-sm" />
              <span>
                <span className="text-muted-foreground block text-sm">{t('instructor')}</span>
                <span className="font-semibold">
                  {course.teachers.map((x) => x.fullName).join(', ')}
                </span>
              </span>
            </p>
          )}
          <CourseHeroProgress courseId={course.id} />
        </div>
        <CourseCover
          title={course.title}
          url={course.coverImageUrl}
          hasVideo={Boolean(course.introVideoUrl)}
        />
      </Container>
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <li className="bg-background/80 flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-4 text-sm shadow-sm backdrop-blur">
      <span className="bg-primary/10 text-primary flex size-7 items-center justify-center rounded-full">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="sr-only">{label}: </span>
      <span className="font-semibold">{value}</span>
    </li>
  );
}

/** The course cover, or a geometric illustration when the course has none. */
function CourseCover({
  title,
  url,
  hasVideo,
}: {
  title: string;
  url: string | null;
  hasVideo: boolean;
}) {
  const t = useTranslations('course');
  return (
    <div className="bg-card shadow-lift relative hidden overflow-hidden rounded-3xl border p-2 sm:block">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
        {url ? (
          <RemoteImage src={url} sizes="(min-width: 1024px) 460px, 50vw" priority />
        ) : (
          <div
            role="img"
            aria-label={t('heroIllustration')}
            className="from-primary to-brand-sky relative size-full bg-gradient-to-br"
          >
            <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,.25)_1.5px,transparent_1.5px)] [background-size:18px_18px]" />
            <div className="absolute left-[12%] top-[18%] h-[38%] w-[44%] rotate-[-6deg] rounded-2xl bg-white/90 shadow-xl">
              <div className="bg-primary/20 m-4 h-2.5 w-1/2 rounded-full" />
              <div className="bg-primary/10 mx-4 h-2 w-3/4 rounded-full" />
              <div className="bg-primary/10 mx-4 mt-2 h-2 w-2/3 rounded-full" />
            </div>
            <div className="absolute bottom-[14%] right-[10%] flex size-[30%] items-center justify-center rounded-3xl bg-white/20 backdrop-blur">
              <BookOpen className="size-1/2 text-white" aria-hidden />
            </div>
          </div>
        )}
        {hasVideo && (
          <span className="bg-background/90 absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold shadow">
            <PlayCircle className="text-primary size-4" aria-hidden />
            {t('introVideo')}
          </span>
        )}
      </div>
      <span className="sr-only">{title}</span>
    </div>
  );
}
