'use client';

import { AccessRequestStatus, ErrorCode, type MyAccessRequest } from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Clock, Layers, Loader2, Lock, Send } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CourseLanguageTag } from '@/features/catalog/course-language';
import { RemoteImage } from '@/components/ui/remote-image';
import { courseAccessKey } from '@/features/course/course-access-keys';
import { listMyAccessRequests, requestCourseAccess } from '@/lib/api/access';
import { isApiError } from '@/lib/api/client';
import { type CourseCard, getCourses } from '@/lib/api/public';
import { qk } from './routes';
import { Pill, useErrorMessage } from './ui';

/** The API's largest page; the dashboard shows a few of them and links to the catalog. */
const FETCH = 100;
export const AVAILABLE_SHOWN = 6;

/**
 * Public courses the student does not have yet: what they are, and a button to ask an admin for
 * access. Private courses never reach the browser (the API leaves them out of the catalog).
 * A failed load hides the section; it must not break the dashboard.
 */
export function AvailableCourses({ ownedIds }: { ownedIds: string[] }) {
  const t = useTranslations('cabinet.available');
  const catalog = useQuery({
    queryKey: qk.catalog,
    queryFn: () => getCourses({ page: 1, pageSize: FETCH }),
  });
  const requests = useQuery({ queryKey: qk.accessRequests, queryFn: listMyAccessRequests });

  const courses = (catalog.data?.items ?? []).filter((c) => !ownedIds.includes(c.id));
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="available-courses">
      <div className="mb-1 flex items-center justify-between">
        <h2 id="available-courses" className="text-lg font-bold">
          {t('title')}
        </h2>
        <Link href="/courses" className="text-primary text-sm hover:underline">
          {t('all')}
        </Link>
      </div>
      <p className="text-muted-foreground mb-4 text-sm">{t('hint')}</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {courses.slice(0, AVAILABLE_SHOWN).map((c) => (
          <AvailableCourse
            key={c.id}
            course={c}
            request={requests.data?.find((r) => r.courseId === c.id)}
            ready={!requests.isPending}
          />
        ))}
      </ul>
    </section>
  );
}

function AvailableCourse({
  course: c,
  request,
  ready,
}: {
  course: CourseCard;
  request: MyAccessRequest | undefined;
  /** The student's requests are loaded, so the button can't offer what was already asked. */
  ready: boolean;
}) {
  const t = useTranslations('cabinet.available');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const href = `/courses/${c.slug}`;
  const ask = useMutation({
    mutationFn: () => requestCourseAccess({ courseId: c.id }),
    onSuccess: (created) => {
      queryClient.setQueryData<MyAccessRequest[]>(qk.accessRequests, (prev) => [
        created,
        ...(prev ?? []).filter((r) => r.id !== created.id),
      ]);
      queryClient.setQueryData(courseAccessKey(c.id), { enrolled: false, request: created });
      toast.success(t('sent'));
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      // Another tab or an admin changed the state meanwhile: show the real one.
      if (isApiError(e) && e.code === ErrorCode.ACCESS_REQUEST_PENDING) {
        void queryClient.invalidateQueries({ queryKey: qk.accessRequests });
      }
      if (isApiError(e) && e.code === ErrorCode.ALREADY_ENROLLED) {
        void queryClient.invalidateQueries({ queryKey: qk.dashboard });
      }
    },
  });
  const pending = request?.status === AccessRequestStatus.PENDING;

  return (
    <li
      className="bg-card shadow-soft card-link group relative flex flex-col overflow-hidden rounded-2xl border"
      data-testid={`available-course-${c.id}`}
    >
      <div className="relative m-2 mb-0 aspect-video overflow-hidden rounded-xl">
        {c.coverImageUrl ? (
          <RemoteImage
            src={c.coverImageUrl}
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
          />
        ) : (
          <div className="from-primary to-brand-sky flex size-full items-center justify-center bg-gradient-to-br text-white">
            <BookOpen className="size-12 opacity-90" aria-hidden="true" />
          </div>
        )}
        <CourseLanguageTag language={c.language} className="absolute left-2 top-2" />
        <span className="bg-background/90 absolute right-2 top-2 flex size-8 items-center justify-center rounded-full shadow-sm">
          <Lock className="text-muted-foreground size-4" aria-hidden="true" />
          <span className="sr-only">{t('locked')}</span>
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="text-lg font-bold leading-snug">
          <Link
            href={href}
            className="group-hover:text-primary transition-colors after:absolute after:inset-0 focus-visible:outline-none"
          >
            {c.title}
          </Link>
        </h3>
        <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="text-primary size-4" aria-hidden="true" />
            {t('modules', { count: c.moduleCount ?? 0 })}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="text-primary size-4" aria-hidden="true" />
            {t('lessons', { count: c.lessonCount })}
          </span>
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 [&>a]:relative [&>a]:z-10 [&>button]:relative [&>button]:z-10">
          <Button asChild size="sm" variant="outline">
            <Link href={href}>{t('program')}</Link>
          </Button>
          {pending ? (
            <Pill tone="warning" icon={Clock}>
              {t('pending')}
            </Pill>
          ) : (
            <Button size="sm" disabled={!ready || ask.isPending} onClick={() => ask.mutate()}>
              {ask.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Send aria-hidden="true" />
              )}
              {t('request')}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
