'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminResetPasswordSchema,
  type AdminResetPasswordInput,
  createStudentSchema,
  type CreateStudentInput,
} from '@onlinedars/shared';
import { ArrowLeft, KeyRound, Loader2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listCourses } from '@/lib/api/admin/content';
import {
  createStudent,
  getStudent,
  grantEnrollment,
  listStudents,
  resetUserPassword,
  revokeEnrollment,
} from '@/lib/api/admin/management';
import { ConfirmButton, Pagination } from '../common/controls';
import { FormDialog } from '../common/FormDialog';
import { formatDate, formatDateTime } from '../common/format';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import {
  Badge,
  CheckboxField,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  NativeSelect,
  PageHeader,
  Section,
  TableWrap,
} from '../common/ui';

const PAGE_SIZE = 20;

type CreateStudentForm = {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  courseIds: string[];
};

const emptyCreateForm: CreateStudentForm = {
  fullName: '',
  username: '',
  email: '',
  phone: '',
  password: '',
  courseIds: [],
};

/**
 * Form values → API body: blank name/email/phone are left out (the student fills in name and phone
 * on first sign-in); checkbox values may be a lone string.
 */
export function toCreateStudentInput(f: CreateStudentForm): CreateStudentInput {
  const ids = f.courseIds as string[] | string | false | undefined;
  return {
    fullName: f.fullName.trim() || undefined,
    username: f.username.trim().toLowerCase(),
    email: f.email.trim() || undefined,
    phone: f.phone.trim() || undefined,
    password: f.password,
    courseIds: Array.isArray(ids) ? ids : ids ? [ids] : [],
  };
}

/**
 * "Add student" dialog: there is no public sign-up, so this is how every student account is
 * made. Only the login and a first password are required (what the student signs in with); name,
 * email, phone and courses are optional. A student without a name enters it on first sign-in.
 */
export function CreateStudentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const qc = useQueryClient();
  const router = useRouter();
  const courses = useQuery({
    queryKey: ['admin', 'courses', { all: true }],
    queryFn: () => listCourses({ pageSize: 100 }),
    enabled: open,
  });
  return (
    <FormDialog<CreateStudentForm, CreateStudentInput>
      wide
      open={open}
      onOpenChange={onOpenChange}
      title={t('students.createTitle')}
      submitLabel={t('students.createSubmit')}
      schema={createStudentSchema}
      defaultValues={emptyCreateForm}
      toInput={toCreateStudentInput}
      onSubmit={async (input) => {
        const created = await createStudent(input);
        await qc.invalidateQueries({ queryKey: ['admin', 'students'] });
        toast.success(t('students.created'));
        router.push(`/admin/students/${created.id}`);
      }}
    >
      {(f) => (
        <>
          <p className="text-muted-foreground text-sm">{t('students.createHint')}</p>
          <Field
            label={t('students.fields.fullName')}
            hint={t('students.fullNameHint')}
            error={vmsg(f.formState.errors.fullName?.message)}
          >
            {(id, d) => (
              <Input id={id} aria-describedby={d} autoComplete="off" {...f.register('fullName')} />
            )}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={t('students.fields.username')}
              hint={t('students.usernameHint')}
              error={vmsg(f.formState.errors.username?.message)}
            >
              {(id, d) => (
                <Input
                  id={id}
                  aria-describedby={d}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  {...f.register('username')}
                />
              )}
            </Field>
            <Field
              label={t('students.password')}
              hint={t('students.passwordHint')}
              error={vmsg(f.formState.errors.password?.message)}
            >
              {(id, d) => (
                <Input
                  id={id}
                  type="text"
                  aria-describedby={d}
                  autoComplete="new-password"
                  {...f.register('password')}
                />
              )}
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={t('students.fields.email')}
              error={vmsg(f.formState.errors.email?.message)}
            >
              {(id, d) => (
                <Input
                  id={id}
                  type="email"
                  aria-describedby={d}
                  autoComplete="off"
                  {...f.register('email')}
                />
              )}
            </Field>
            <Field
              label={t('students.fields.phone')}
              error={vmsg(f.formState.errors.phone?.message)}
            >
              {(id, d) => (
                <Input
                  id={id}
                  type="tel"
                  placeholder="+998 90 123 45 67"
                  aria-describedby={d}
                  autoComplete="off"
                  {...f.register('phone')}
                />
              )}
            </Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{t('students.courses')}</legend>
            <p className="text-muted-foreground -mt-1 text-xs">{t('students.coursesHint')}</p>
            {courses.isPending ? (
              <LoadingState />
            ) : courses.error ? (
              <ErrorState error={courses.error} onRetry={() => courses.refetch()} />
            ) : courses.data.items.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t('students.noCourses')}</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2" data-testid="create-student-courses">
                {courses.data.items.map((c) => (
                  <CheckboxField
                    key={c.id}
                    label={c.title}
                    value={c.id}
                    {...f.register('courseIds')}
                  />
                ))}
              </div>
            )}
          </fieldset>
        </>
      )}
    </FormDialog>
  );
}

/**
 * ADMIN sets a new password for an account (a student who forgot theirs). The API signs the
 * account out everywhere and audits it; the admin passes the new password on.
 */
export function ResetPasswordDialog({
  open,
  onOpenChange,
  userId,
  login,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  login: string;
}) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  return (
    <FormDialog<AdminResetPasswordInput, AdminResetPasswordInput>
      open={open}
      onOpenChange={onOpenChange}
      title={t('students.resetPasswordTitle', { login })}
      submitLabel={t('students.resetPasswordSubmit')}
      schema={adminResetPasswordSchema}
      defaultValues={{ newPassword: '' }}
      toInput={(v) => v}
      onSubmit={async ({ newPassword }) => {
        await resetUserPassword(userId, newPassword);
        toast.success(t('students.resetPasswordDone'));
      }}
    >
      {(f) => (
        <>
          <p className="text-muted-foreground text-sm">{t('students.resetPasswordHint')}</p>
          <Field
            label={t('students.newPassword')}
            hint={t('students.passwordHint')}
            error={vmsg(f.formState.errors.newPassword?.message)}
          >
            {(id, d) => (
              <Input
                id={id}
                type="text"
                aria-describedby={d}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                {...f.register('newPassword')}
              />
            )}
          </Field>
        </>
      )}
    </FormDialog>
  );
}

export function StudentsList() {
  const t = useTranslations('admin');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['admin', 'students', { search, page }],
    queryFn: () => listStudents({ search, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader
        title={t('students.title')}
        actions={
          <Button onClick={() => setCreating(true)}>
            <UserPlus aria-hidden />
            {t('students.create')}
          </Button>
        }
      />
      <CreateStudentDialog open={creating} onOpenChange={setCreating} />
      <Input
        type="search"
        className="mb-4 sm:max-w-sm"
        aria-label={t('common.search')}
        placeholder={t('students.searchPlaceholder')}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      {q.isPending ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <TableWrap>
            <thead>
              <tr>
                <th>{t('students.fields.fullName')}</th>
                <th>{t('students.fields.username')}</th>
                <th>{t('students.fields.phone')}</th>
                <th>{t('students.fields.email')}</th>
                <th>{t('students.fields.enrollments')}</th>
                <th>{t('students.fields.createdAt')}</th>
                <th>{t('students.fields.lastLoginAt')}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link
                      href={`/admin/students/${s.id}`}
                      className="text-primary font-medium hover:underline"
                    >
                      {s.fullName}
                    </Link>{' '}
                    {!s.isActive && <Badge tone="danger">{t('students.blocked')}</Badge>}
                  </td>
                  <td>{s.username ?? '—'}</td>
                  <td>{s.phone ?? '—'}</td>
                  <td>{s.email ?? '—'}</td>
                  <td className="tabular-nums">{s.enrollments}</td>
                  <td>{formatDate(s.createdAt)}</td>
                  <td>{formatDateTime(s.lastLoginAt)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        className="bg-muted h-2 w-24 overflow-hidden rounded-full"
      >
        <div className="bg-primary h-full" style={{ width: `${v}%` }} />
      </div>
      <span className="text-xs tabular-nums">{v}%</span>
    </div>
  );
}

export function StudentDetail({ studentId }: { studentId: string }) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const key = ['admin', 'student', studentId] as const;
  const q = useQuery({ queryKey: key, queryFn: () => getStudent(studentId) });
  const courses = useQuery({
    queryKey: ['admin', 'courses', { all: true }],
    queryFn: () => listCourses({ pageSize: 100 }),
  });
  const [courseId, setCourseId] = useState('');
  const [granting, setGranting] = useState(false);
  const [resetting, setResetting] = useState(false);

  if (q.isPending) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  // GET /admin/students/:id answers { student, enrollments, results, certificates, practiceStats }.
  const { student: s, enrollments, results, certificates } = q.data;
  const activeIds = new Set(enrollments.filter((e) => !e.revokedAt).map((e) => e.courseId));

  return (
    <>
      <PageHeader
        title={s.fullName}
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/admin/students">
              <ArrowLeft aria-hidden />
              {t('students.title')}
            </Link>
          </Button>
        }
      />
      <ResetPasswordDialog
        open={resetting}
        onOpenChange={setResetting}
        userId={s.id}
        login={s.username ?? s.email ?? s.phone ?? s.fullName}
      />
      <div className="grid grid-cols-1 gap-6">
        <Section
          title={t('students.profile')}
          actions={
            <Button variant="outline" size="sm" onClick={() => setResetting(true)}>
              <KeyRound aria-hidden />
              {t('students.resetPassword')}
            </Button>
          }
        >
          {!s.profileComplete && (
            <p className="mb-3">
              <Badge tone="warning">{t('students.profileIncomplete')}</Badge>
            </p>
          )}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">{t('students.fields.username')}</dt>
            <dd>{s.username ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('students.fields.phone')}</dt>
            <dd>{s.phone ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('students.fields.email')}</dt>
            <dd>{s.email ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('students.fields.createdAt')}</dt>
            <dd>{formatDateTime(s.createdAt)}</dd>
            <dt className="text-muted-foreground">{t('students.fields.lastLoginAt')}</dt>
            <dd>{formatDateTime(s.lastLoginAt)}</dd>
            <dt className="text-muted-foreground">{t('students.fields.status')}</dt>
            <dd>
              <Badge tone={s.isActive ? 'success' : 'danger'}>
                {s.isActive ? t('common.active') : t('students.blocked')}
              </Badge>
            </dd>
          </dl>
        </Section>

        <Section title={t('students.enrollments')}>
          <form
            className="mb-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!courseId) return;
              setGranting(true);
              try {
                await grantEnrollment(studentId, courseId);
                setCourseId('');
                await qc.invalidateQueries({ queryKey: key });
                toast.success(t('students.granted'));
              } catch (err) {
                toast.error(errMsg(err));
              } finally {
                setGranting(false);
              }
            }}
          >
            <NativeSelect
              aria-label={t('students.grantSelect')}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="sm:max-w-sm"
            >
              <option value="">{t('students.grantSelect')}</option>
              {(courses.data?.items ?? [])
                .filter((c) => !activeIds.has(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
            </NativeSelect>
            <Button type="submit" disabled={!courseId || granting}>
              {granting && <Loader2 className="animate-spin" aria-hidden />}
              {t('students.grant')}
            </Button>
          </form>
          {enrollments.length === 0 ? (
            <EmptyState>{t('students.noEnrollments')}</EmptyState>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <th>{t('common.course')}</th>
                  <th>{t('students.fields.createdAt')}</th>
                  <th>{t('students.progress')}</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {enrollments.map((e) => (
                  <tr key={e.courseId}>
                    <td>
                      <div className="font-medium">{e.courseTitle}</div>
                      <div className="text-muted-foreground text-xs">
                        {t(`students.sources.${e.source}`)}
                        {e.revokedAt &&
                          ` · ${t('students.revokedAt', { date: formatDate(e.revokedAt) })}`}
                      </div>
                    </td>
                    <td>{formatDate(e.enrolledAt)}</td>
                    <td>
                      <ProgressBar
                        value={e.progress.percent}
                        label={`${t('students.progress')}: ${e.courseTitle}`}
                      />
                    </td>
                    <td className="text-right">
                      {!e.revokedAt && (
                        <ConfirmButton
                          variant="outline"
                          message={t('students.revokeConfirm', { course: e.courseTitle })}
                          onConfirm={async () => {
                            await revokeEnrollment(studentId, e.courseId);
                            await qc.invalidateQueries({ queryKey: key });
                            toast.success(t('students.revoked'));
                          }}
                        >
                          {t('students.revoke')}
                        </ConfirmButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Section>

        <Section title={t('students.results')}>
          {results.length === 0 ? (
            <EmptyState>{t('students.noResults')}</EmptyState>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <th>{t('common.course')}</th>
                  <th>{t('students.fields.resultTitle')}</th>
                  <th className="text-right">{t('students.fields.score')}</th>
                  <th>{t('students.fields.status')}</th>
                  <th>{t('common.date')}</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.attemptId}>
                    <td>{r.courseTitle}</td>
                    <td>
                      <Badge tone="info">{t('students.resultKinds.EXAM')}</Badge> {r.examTitle}
                    </td>
                    <td className="text-right tabular-nums">
                      {r.percent === null ? '—' : `${Math.round(r.percent)}%`}
                    </td>
                    <td>
                      <Badge tone={r.passed ? 'success' : 'danger'}>
                        {r.passed ? t('students.passed') : t('students.failed')}
                      </Badge>
                    </td>
                    <td>{formatDateTime(r.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Section>

        {certificates && certificates.length > 0 && (
          <Section title={t('students.certificates')}>
            <ul className="grid gap-2 text-sm">
              {certificates.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{c.courseTitle}</span>
                  <span className="text-muted-foreground">{formatDate(c.issuedAt)}</span>
                  <Link
                    href={`/verify/${c.publicId}`}
                    className="text-primary font-mono text-xs hover:underline"
                  >
                    {c.publicId}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}
