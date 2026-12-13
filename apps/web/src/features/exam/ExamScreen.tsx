'use client';

import type { QuestionAnswer } from '@onlinedars/shared';
import { ErrorCode } from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  CheckCircle2,
  GraduationCap,
  Info,
  ListChecks,
  Lock,
  type LucideIcon,
  Play,
  RotateCcw,
  Target,
  Timer,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/client';
import { learningApi } from '@/lib/api/learning';
import type {
  ExamAttemptView,
  ExamSubmitResult,
  StudentExamStatus,
} from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { cabinetRoutes, qk } from '../cabinet/routes';
import {
  BackLink,
  IconTile,
  Pill,
  ProgressBar,
  QueryBoundary,
  ScoreCard,
  useErrorMessage,
} from '../cabinet/ui';
import { clearExamAnswers } from './exam-storage';
import { ExamRunner } from './ExamRunner';

type Phase =
  | { kind: 'status' }
  | { kind: 'running'; attempt: ExamAttemptView }
  | { kind: 'result'; result: ExamSubmitResult };

/** Errors that mean the attempt is over on the server: go back to the status view. */
const CLOSED_CODES: string[] = [ErrorCode.EXAM_TIME_OVER, 'EXAM_ATTEMPT_CLOSED'];

export function ExamScreen({ courseId }: { courseId: string }) {
  const t = useTranslations('exam');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<Phase>({ kind: 'status' });
  const status = useQuery({
    queryKey: qk.exam(courseId),
    queryFn: () => learningApi.examStatus(courseId),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: qk.exam(courseId) });
    void queryClient.invalidateQueries({ queryKey: qk.course(courseId) });
    void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    void queryClient.invalidateQueries({ queryKey: ['me', 'results'] });
    void queryClient.invalidateQueries({ queryKey: qk.certificates });
  };

  const start = useMutation({
    mutationFn: () => learningApi.startExam(courseId),
    onSuccess: (attempt) => setPhase({ kind: 'running', attempt }),
    onError: (e) => {
      toast.error(errorMessage(e));
      refreshAll();
    },
  });

  const submit = useMutation({
    mutationFn: ({
      attemptId,
      answers,
    }: {
      attemptId: string;
      answers: QuestionAnswer[];
      auto: boolean;
    }) => learningApi.submitExam(attemptId, answers),
    onSuccess: (result, vars) => {
      clearExamAnswers(vars.attemptId);
      if (vars.auto) toast.info(t('autoSubmitted'));
      setPhase({ kind: 'result', result });
      window.scrollTo?.({ top: 0 });
      refreshAll();
    },
    onError: (e, vars) => {
      toast.error(errorMessage(e));
      if (e instanceof ApiError && CLOSED_CODES.includes(e.code)) {
        clearExamAnswers(vars.attemptId);
        setPhase({ kind: 'status' });
        refreshAll();
      }
    },
  });

  return (
    <div className="mx-auto max-w-3xl">
      {phase.kind !== 'running' ? (
        <BackLink href={cabinetRoutes.course(courseId)}>{t('back')}</BackLink>
      ) : null}

      {phase.kind === 'running' ? (
        <div className="space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {phase.attempt.title}
          </h1>
          <ExamRunner
            attempt={phase.attempt}
            submitting={submit.isPending}
            onSubmit={(answers, auto) =>
              submit.mutate({ attemptId: phase.attempt.id, answers, auto })
            }
          />
        </div>
      ) : phase.kind === 'result' ? (
        <ExamResultView
          result={phase.result}
          courseId={courseId}
          onRetry={() => {
            setPhase({ kind: 'status' });
          }}
        />
      ) : (
        <QueryBoundary query={status}>
          {(s) => (
            <ExamStatusView status={s} starting={start.isPending} onStart={() => start.mutate()} />
          )}
        </QueryBoundary>
      )}
    </div>
  );
}

export function ExamStatusView({
  status: s,
  starting,
  onStart,
}: {
  status: StudentExamStatus;
  starting: boolean;
  onStart: () => void;
}) {
  const t = useTranslations('exam');
  const tr = useTranslations('results');
  const canStart = !s.isLocked && !!s.exam;

  return (
    <div className="space-y-6">
      <header
        className="bg-card shadow-soft relative overflow-hidden rounded-3xl border p-5 sm:p-7"
        data-testid="exam-status"
        data-locked={s.isLocked}
      >
        <div
          aria-hidden="true"
          className="bg-primary/10 pointer-events-none absolute -right-20 -top-20 size-64 rounded-full blur-3xl"
        />
        <div className="relative flex items-start gap-4">
          <IconTile
            icon={s.passed ? Award : s.isLocked ? Lock : GraduationCap}
            tone={s.passed ? 'success' : s.isLocked ? 'muted' : 'primary'}
            size="lg"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {s.exam?.title ?? t('title')}
            </h1>
            {s.isLocked ? <Pill icon={Lock}>{t('locked')}</Pill> : null}
          </div>
        </div>
        {s.exam ? (
          <ul className="relative mt-5 grid gap-3 sm:grid-cols-2">
            <Fact icon={ListChecks}>{t('questionCount', { count: s.exam.questionCount })}</Fact>
            <Fact icon={Timer}>{t('timeLimit', { minutes: s.exam.timeLimitMinutes })}</Fact>
            <Fact icon={Target}>{t('passScore', { score: s.exam.passScore })}</Fact>
            <Fact icon={RotateCcw}>
              {t('attempts', { used: s.attemptsUsed })}
              {s.attemptsLeft !== null ? ` · ${t('attemptsLeft', { count: s.attemptsLeft })}` : ''}
            </Fact>
          </ul>
        ) : null}
      </header>

      {s.isLocked && s.lockReason ? (
        <div
          role="status"
          className={cn(
            'space-y-3 rounded-2xl border p-4 sm:p-5',
            s.lockReason === 'PASSED'
              ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30'
              : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30',
          )}
        >
          <p className="flex items-center gap-2 font-semibold">
            {s.lockReason === 'PASSED' ? (
              <CheckCircle2 className="size-5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Lock className="size-5 text-amber-700" aria-hidden="true" />
            )}
            {t(`lockReason.${s.lockReason}`)}
          </p>
          {s.lockReason === 'LESSONS_INCOMPLETE' ? (
            <>
              <ProgressBar
                value={s.progress.percent}
                label={t('lessonsProgress', {
                  done: s.progress.completedRequired,
                  total: s.progress.totalRequired,
                })}
              />
              <p className="text-muted-foreground text-sm">
                {t('lessonsProgress', {
                  done: s.progress.completedRequired,
                  total: s.progress.totalRequired,
                })}
                {s.progress.totalTests > 0
                  ? ` · ${t('testsProgress', {
                      done: s.progress.completedTests,
                      total: s.progress.totalTests,
                    })}`
                  : ''}
              </p>
            </>
          ) : null}
        </div>
      ) : null}

      {s.lastResult && s.lastResult.status !== 'IN_PROGRESS' ? (
        <section className="bg-card shadow-soft flex items-center gap-4 rounded-2xl border p-4 sm:p-5">
          <IconTile
            icon={s.lastResult.passed ? CheckCircle2 : XCircle}
            tone={s.lastResult.passed ? 'success' : 'warning'}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
              {t('lastResult')}
            </h2>
            <p className="mt-0.5 font-semibold">
              {s.lastResult.percent !== null ? `${Math.round(s.lastResult.percent)}% · ` : ''}
              {s.lastResult.passed ? tr('passed') : tr('failed')} ·{' '}
              {t(`status.${s.lastResult.status}`)}
            </p>
          </div>
        </section>
      ) : null}

      {s.certificate ? (
        <Button asChild variant="outline">
          <Link href={cabinetRoutes.certificates}>
            <Award aria-hidden="true" />
            {t('result.certificate')}
          </Link>
        </Button>
      ) : null}

      {canStart ? (
        <div className="bg-tint flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5">
          <p className="text-muted-foreground flex flex-1 items-start gap-2 text-sm">
            <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('startWarning')}
          </p>
          <Button size="lg" onClick={onStart} disabled={starting} className="shrink-0">
            <Play aria-hidden="true" />
            {starting ? t('starting') : s.activeAttempt ? t('resume') : t('start')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="bg-tint flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium">
      <Icon className="text-primary size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function ExamResultView({
  result: r,
  courseId,
  onRetry,
}: {
  result: ExamSubmitResult;
  courseId: string;
  onRetry: () => void;
}) {
  const t = useTranslations('exam.result');
  const passed = !!r.passed;
  return (
    <div className="space-y-6" data-testid="exam-result" data-passed={passed}>
      <ScoreCard
        as="h1"
        percent={r.percent}
        passed={passed}
        title={t('title')}
        verdict={passed ? t('passed') : t('failed')}
        percentLabel={r.percent !== null ? `${Math.round(r.percent)}%` : undefined}
        actions={
          <>
            {r.certificate ? (
              <Button asChild>
                <Link href={cabinetRoutes.certificates}>
                  <Award aria-hidden="true" />
                  {t('certificate')}
                </Link>
              </Button>
            ) : null}
            {!passed ? (
              <Button variant="outline" onClick={onRetry}>
                <RotateCcw aria-hidden="true" />
                {t('retry')}
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={cabinetRoutes.course(courseId)}>{t('backToCourse')}</Link>
            </Button>
          </>
        }
      >
        {r.percent !== null ? (
          <p className="sr-only">{t('percent', { percent: Math.round(r.percent) })}</p>
        ) : null}
        <p className="font-medium">
          {t('score', { correct: r.correctCount, total: r.totalCount })}
        </p>
        <Pill icon={Target}>{t('passScore', { score: r.passScore })}</Pill>
      </ScoreCard>
      {/* Only per-question correctness: exam answers are never revealed. */}
      <ol className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {r.questions.map((q, i) => (
          <li
            key={q.questionId}
            className={cn(
              'flex aspect-square items-center justify-center rounded-xl border-2 text-sm',
              q.isCorrect
                ? 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40'
                : 'border-red-500/60 bg-red-50 dark:bg-red-950/40',
            )}
            aria-label={
              q.isCorrect
                ? t('questionCorrect', { number: i + 1 })
                : t('questionIncorrect', { number: i + 1 })
            }
          >
            {q.isCorrect ? (
              <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <XCircle className="size-4 text-red-700" aria-hidden="true" />
            )}
            <span className="sr-only">{i + 1}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
