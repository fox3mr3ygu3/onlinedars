'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Plus,
  TrendingUp,
  KeyRound,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getDashboard } from '@/lib/api/admin/management';
import { formatDateTime } from '../common/format';
import { ErrorState, LoadingState, PageHeader, Section, TableWrap } from '../common/ui';
import { useAdminMe } from '../useAdminMe';

function Stat({
  label,
  value,
  icon,
  clickable = false,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  /** The stat is inside a link. */
  clickable?: boolean;
}) {
  return (
    <div
      className={cn(
        'bg-card shadow-soft flex h-full gap-3 rounded-2xl border p-4 max-sm:flex-col sm:items-center sm:gap-4 sm:p-5',
        clickable && 'card-link',
      )}
    >
      <div className="bg-primary/10 text-primary w-fit rounded-xl p-3 max-sm:p-2.5" aria-hidden>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-muted-foreground text-sm sm:truncate">{label}</p>
        <p className="text-3xl font-extrabold tabular-nums">{value}</p>
      </div>
      {clickable && <ChevronRight className="text-primary ml-auto size-5 shrink-0" aria-hidden />}
    </div>
  );
}

export function AdminDashboard() {
  const t = useTranslations('admin');
  const me = useAdminMe();
  const q = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: getDashboard });
  const isAdmin = me.data?.role === 'ADMIN';

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        actions={
          <Button asChild>
            <Link href="/admin/courses/new">
              <Plus aria-hidden />
              {t('dashboard.newCourse')}
            </Link>
          </Button>
        }
      />
      {q.isPending ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-6">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <Stat
              label={t('dashboard.students')}
              value={q.data.students}
              icon={<Users className="size-5" />}
            />
            <Stat
              label={t('dashboard.activeCourses')}
              value={q.data.activeCourses}
              icon={<BookOpen className="size-5" />}
            />
            <Stat
              label={t('dashboard.completedLessons')}
              value={q.data.completedLessons}
              icon={<GraduationCap className="size-5" />}
            />
            <Stat
              label={t('dashboard.examsTaken')}
              value={q.data.examAttempts}
              icon={<ClipboardCheck className="size-5" />}
            />
            <Stat
              label={t('dashboard.passRate')}
              value={`${q.data.examAttempts ? Math.round((q.data.examsPassed / q.data.examAttempts) * 100) : 0}%`}
              icon={<TrendingUp className="size-5" />}
            />
            <Stat
              label={t('dashboard.certificatesIssued')}
              value={q.data.certificates}
              icon={<Award className="size-5" />}
            />
            {isAdmin && (
              <Link
                href="/admin/access-requests?status=PENDING"
                className="focus-visible:ring-ring rounded-2xl focus-visible:outline-none focus-visible:ring-2"
                data-testid="dashboard-pending-requests"
              >
                <Stat
                  label={t('dashboard.pendingRequests')}
                  value={q.data.pendingAccessRequests}
                  icon={<KeyRound className="size-5" />}
                  clickable
                />
              </Link>
            )}
          </div>
          {q.data.recentResults.length > 0 && (
            <Section title={t('dashboard.recentResults')}>
              <TableWrap>
                <thead>
                  <tr>
                    <th>{t('common.student')}</th>
                    <th>{t('common.course')}</th>
                    <th>{t('students.fields.score')}</th>
                    <th>{t('common.date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.recentResults.map((r) => (
                    <tr key={r.attemptId}>
                      <td>{r.studentName}</td>
                      <td>{r.courseTitle}</td>
                      <td className="tabular-nums">
                        {r.percent === null ? '—' : `${r.percent}%`}
                        {r.passed !== null && (
                          <span className="text-muted-foreground ml-2">
                            {t(r.passed ? 'dashboard.passed' : 'dashboard.failed')}
                          </span>
                        )}
                      </td>
                      <td>{r.submittedAt ? formatDateTime(r.submittedAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </Section>
          )}
        </div>
      )}
    </>
  );
}
