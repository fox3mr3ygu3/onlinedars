'use client';

import { AccessRequestStatus, ErrorCode } from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, KeyRound, Loader2, type LucideIcon, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert, useApiErrorMessage } from '@/features/auth/form-bits';
import { formatDate } from '@/features/admin/common/format';
import { cabinetRoutes } from '@/features/cabinet/routes';
import { getCourseAccess, requestCourseAccess } from '@/lib/api/access';
import { isApiError } from '@/lib/api/client';
import { isStaff, loginRedirect, useSession } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { courseAccessKey } from './course-access-keys';
import { StaffEnrolNotice } from './student-only';

/**
 * The course page action. Anonymous → sign in to request; staff → notice (they can't enrol);
 * student → "Kirish so'rash", or the state of their request, or "Kursni ochish" when enrolled.
 * Access itself is only ever granted by an admin on the server.
 */
export function CourseAccessAction({
  courseId,
  courseSlug,
}: {
  courseId: string;
  courseSlug: string;
}) {
  const t = useTranslations('course.access');
  const { user, status } = useSession();
  const apiMessage = useApiErrorMessage();
  const queryClient = useQueryClient();
  const isStudent = status === 'authenticated' && user && !isStaff(user.role);

  const state = useQuery({
    queryKey: courseAccessKey(courseId),
    queryFn: ({ signal }) => getCourseAccess(courseId, signal),
    enabled: Boolean(isStudent),
  });

  const ask = useMutation({
    mutationFn: () => requestCourseAccess({ courseId }),
    onSuccess: (request) => {
      queryClient.setQueryData(courseAccessKey(courseId), { enrolled: false, request });
    },
    onError: (err) => {
      // Someone else's tab (or an admin) already changed the state: show the real one.
      if (
        isApiError(err) &&
        (err.code === ErrorCode.ACCESS_REQUEST_PENDING || err.code === ErrorCode.ALREADY_ENROLLED)
      ) {
        void queryClient.invalidateQueries({ queryKey: courseAccessKey(courseId) });
      }
    },
  });

  if (status === 'idle' || status === 'loading') {
    return <Placeholder />;
  }
  if (!user) {
    return (
      <div className="space-y-3">
        <NeedsApproval />
        <Button asChild size="lg" className="w-full">
          <Link href={loginRedirect(`/courses/${courseSlug}`)} data-testid="course-cta">
            {t('request')}
          </Link>
        </Button>
      </div>
    );
  }
  if (isStaff(user.role)) return <StaffEnrolNotice />;
  if (state.isPending) return <Placeholder />;
  if (state.isError) {
    return <FormAlert>{t('loadError')}</FormAlert>;
  }

  const { enrolled, request } = state.data;
  if (enrolled) {
    return (
      <div className="space-y-3" data-testid="course-access-enrolled">
        <Banner tone="success" icon={CheckCircle2} title={t('enrolledTitle')}>
          {t('enrolledText')}
        </Banner>
        <Button asChild size="lg" className="w-full">
          <Link href={cabinetRoutes.course(courseId)} data-testid="course-cta">
            {t('openCourse')}
          </Link>
        </Button>
      </div>
    );
  }

  if (request?.status === AccessRequestStatus.PENDING) {
    return (
      <Banner tone="warning" icon={Clock} title={t('pendingTitle')} testId="course-access-pending">
        <p>{t('pendingText')}</p>
        <p className="mt-1 text-xs">{t('pendingSince', { date: formatDate(request.createdAt) })}</p>
      </Banner>
    );
  }

  const rejected = request?.status === AccessRequestStatus.REJECTED;
  return (
    <div className="space-y-3">
      {rejected ? (
        <Banner
          tone="danger"
          icon={XCircle}
          title={t('rejectedTitle')}
          testId="course-access-rejected"
        >
          {request.decisionReason && t('rejectedReason', { reason: request.decisionReason })}
        </Banner>
      ) : (
        <NeedsApproval />
      )}
      {ask.isError && <FormAlert>{apiMessage(ask.error)}</FormAlert>}
      <Button
        size="lg"
        className="w-full"
        data-testid="course-cta"
        disabled={ask.isPending}
        onClick={() => ask.mutate()}
      >
        {ask.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {ask.isPending ? t('requesting') : rejected ? t('requestAgain') : t('request')}
      </Button>
    </div>
  );
}

function NeedsApproval() {
  const t = useTranslations('course.access');
  return (
    <Banner tone="info" icon={KeyRound} title={t('needsApproval')}>
      {t('note')}
    </Banner>
  );
}

const tones = {
  info: 'border-primary/25 bg-primary/5 [&_svg]:text-primary',
  success:
    'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40 [&_svg]:text-emerald-600',
  warning:
    'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 [&_svg]:text-amber-600',
  danger: 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40 [&_svg]:text-red-600',
} as const;

/** Coloured access-state box: the student sees at a glance where they stand. */
function Banner({
  tone,
  icon: Icon,
  title,
  testId,
  children,
}: {
  tone: keyof typeof tones;
  icon: LucideIcon;
  title: string;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role="status"
      data-testid={testId}
      data-tone={tone}
      className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', tones[tone])}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="text-foreground font-semibold">{title}</p>
        {children && <div className="text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

function Placeholder() {
  return <div className="bg-muted h-24 w-full animate-pulse rounded-xl" aria-hidden />;
}
