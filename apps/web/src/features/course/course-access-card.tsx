import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Layers,
  ListChecks,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { CourseDetail } from '@/lib/api/public';
import { CourseAccessAction } from './course-access-action';
import { useDuration } from './duration';
import { TeacherAvatar } from './teacher-avatar';

/** Sticky side card on the course page: access state + action, key facts, instructor, certificate. */
export function CourseAccessCard({ course }: { course: CourseDetail }) {
  const t = useTranslations('course');
  const modules = course.moduleCount ?? course.modules.length;
  const duration = useDuration(course.durationMinutes ?? 0);
  const tests = course.modules.reduce(
    (n, m) => n + (m.hasTest ? 1 : 0) + m.lessons.filter((l) => l.hasTest).length,
    0,
  );

  return (
    <aside className="bg-card shadow-lift space-y-6 rounded-3xl border p-5 sm:p-6 lg:sticky lg:top-24">
      <div className="space-y-3">
        <h2 className="text-lg font-bold">{t('access.title')}</h2>
        <CourseAccessAction courseId={course.id} courseSlug={course.slug} />
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        <Stat icon={Layers} label={t('modules')} value={String(modules)} />
        <Stat
          icon={BookOpen}
          label={t('lessons')}
          value={String(course.lessonCount)}
          testId="course-lesson-count"
        />
        {tests > 0 && <Stat icon={ListChecks} label={t('tests')} value={String(tests)} />}
        {duration && <Stat icon={Clock} label={t('duration')} value={duration} />}
      </dl>

      {course.teachers.length > 0 && (
        <div>
          <p className="text-muted-foreground mb-2 text-sm font-semibold">{t('instructor')}</p>
          <ul className="space-y-2">
            {course.teachers.map((tch) => (
              <li key={tch.id} className="flex items-center gap-3">
                <TeacherAvatar name={tch.fullName} photoUrl={null} className="size-10 text-sm" />
                <span className="min-w-0">
                  <span className="block font-semibold">{tch.fullName}</span>
                  {tch.title && (
                    <span className="text-muted-foreground block truncate text-sm">
                      {tch.title}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="text-muted-foreground mb-2 text-sm font-semibold">{t('includes')}</p>
        <ul className="space-y-2.5 text-sm">
          {tests > 0 && <Include icon={ListChecks}>{t('includesTests')}</Include>}
          <Include icon={ClipboardCheck}>{t('includesExam')}</Include>
          <Include icon={Award}>{t('includesCertificate')}</Include>
        </ul>
      </div>

      <CertificatePreview courseTitle={course.title} />
    </aside>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  testId,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  testId?: string;
}) {
  return (
    <div className="bg-tint rounded-xl p-3">
      <dt className="text-muted-foreground max-[22rem]:flex-wrap flex items-center gap-1.5 text-sm">
        <Icon className="text-primary size-4" aria-hidden />
        {label}
      </dt>
      <dd className="mt-0.5 text-lg font-bold" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

function Include({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" aria-hidden />
      </span>
      {children}
    </li>
  );
}

/** A drawn sample of the certificate (no real data): what the student earns. */
function CertificatePreview({ courseTitle }: { courseTitle: string }) {
  const t = useTranslations('course');
  return (
    <figure data-testid="certificate-preview">
      <figcaption className="text-muted-foreground mb-2 text-sm font-semibold">
        {t('certificatePreview')}
      </figcaption>
      <div
        aria-hidden
        className="from-primary/10 to-brand-sky/10 relative overflow-hidden rounded-xl border bg-gradient-to-br p-1.5"
      >
        <div className="bg-card relative rounded-lg border border-dashed px-4 py-4 text-center">
          <Award className="text-primary mx-auto size-7" />
          <p className="text-primary mt-1 text-xs font-extrabold uppercase tracking-[0.2em]">
            {t('certificateHeading')}
          </p>
          <p className="mt-2 text-base font-bold">{t('certificateName')}</p>
          <p className="text-muted-foreground text-xs">
            «{courseTitle}» {t('certificateCompleted')}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="bg-muted h-1.5 w-16 rounded-full" />
            <span className="border-primary/40 text-primary flex size-8 items-center justify-center rounded-full border-2">
              <CheckCircle2 className="size-4" />
            </span>
            <span className="bg-muted h-1.5 w-16 rounded-full" />
          </div>
        </div>
      </div>
      <p className="text-muted-foreground mt-2 text-sm">{t('certificateHint')}</p>
    </figure>
  );
}

export function CourseGoals({ goals }: { goals: string[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {goals.map((g) => (
        <li key={g} className="bg-tint flex gap-3 rounded-xl p-3.5">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <span>{g}</span>
        </li>
      ))}
    </ul>
  );
}
