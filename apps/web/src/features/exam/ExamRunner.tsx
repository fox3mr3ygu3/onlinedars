'use client';

import type { QuestionAnswer } from '@onlinedars/shared';
import { Clock, Save, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ExamAttemptView } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { ConfirmDialog } from '../cabinet/ConfirmDialog';
import { ProgressBar } from '../cabinet/ui';
import {
  type AnswerMap,
  answersFromList,
  countUnanswered,
  emptyAnswer,
  isAnswered,
  toSubmission,
} from '../practice/answers';
import { QuestionView } from '../practice/questions/QuestionView';
import { loadExamAnswers, saveExamAnswers } from './exam-storage';
import { formatClock, useCountdown } from './useCountdown';

/** Seconds left at which the timer turns red. */
const WARN_MS = 60_000;

interface Props {
  attempt: ExamAttemptView;
  submitting?: boolean;
  /** `auto` = the deadline passed and the runner submitted on its own. */
  onSubmit: (answers: QuestionAnswer[], auto: boolean) => void;
}

/**
 * Timed exam: all questions on one page, server-deadline countdown, local autosave on every
 * change, manual submit with confirmation and automatic submit when the time is over.
 */
export function ExamRunner({ attempt, submitting, onSubmit }: Props) {
  const t = useTranslations('exam');
  const { questions } = attempt;
  const [answers, setAnswers] = useState<AnswerMap>(
    () => loadExamAnswers(attempt.id) ?? answersFromList(attempt.savedAnswers),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const submitted = useRef(false);
  const answersRef = useRef(answers);

  useEffect(() => {
    answersRef.current = answers;
    saveExamAnswers(attempt.id, answers);
  }, [attempt.id, answers]);

  const submit = useCallback(
    (auto: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      setConfirmOpen(false);
      onSubmit(toSubmission(questions, answersRef.current), auto);
    },
    [onSubmit, questions],
  );

  const remaining = useCountdown(attempt.expiresAt, attempt.serverTime, () => submit(true));
  const unanswered = countUnanswered(questions, answers);
  const answeredCount = questions.length - unanswered;
  const clock = formatClock(remaining);

  return (
    <div className="space-y-6">
      <div className="bg-card/95 shadow-lift sticky top-[4.5rem] z-20 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 backdrop-blur">
        <div
          role="timer"
          aria-live="off"
          aria-label={`${t('timeLeft')}: ${clock}`}
          data-testid="exam-timer"
          className={cn(
            'bg-primary/10 text-primary flex items-center gap-2 rounded-xl px-3 py-1.5 text-lg font-extrabold tabular-nums',
            remaining <= WARN_MS &&
              'animate-pulse bg-red-100 text-red-700 motion-reduce:animate-none dark:bg-red-900/40 dark:text-red-200',
          )}
        >
          <Clock className="size-4" aria-hidden="true" />
          {clock}
        </div>
        <span className="text-sm font-semibold" data-testid="exam-answered">
          {t('answered', { answered: answeredCount, total: questions.length })}
        </span>
        <span className="text-muted-foreground hidden items-center gap-1 text-xs sm:inline-flex">
          <Save className="size-3.5" aria-hidden="true" />
          {t('autosaved')}
        </span>
        <Button
          className="ml-auto"
          onClick={() => setConfirmOpen(true)}
          disabled={submitting || submitted.current}
        >
          <Send aria-hidden="true" />
          {submitting ? t('submitting') : t('submit')}
        </Button>
        <ProgressBar
          value={(answeredCount / Math.max(1, questions.length)) * 100}
          label={t('answered', { answered: answeredCount, total: questions.length })}
          className="h-1.5 basis-full"
        />
      </div>

      <nav aria-label={t('title')}>
        <ol className="flex flex-wrap gap-2">
          {questions.map((q, i) => (
            <li key={q.id}>
              <a
                href={`#exam-q-${q.id}`}
                className={cn(
                  'bg-card hover:border-primary/40 flex size-10 items-center justify-center rounded-xl border text-sm font-bold transition-colors',
                  isAnswered(q, answers[q.id]) && 'bg-primary/10 border-primary/30 text-primary',
                )}
              >
                {i + 1}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li
            key={q.id}
            id={`exam-q-${q.id}`}
            className="exam-question bg-card shadow-soft scroll-mt-48 rounded-2xl border p-4 sm:scroll-mt-36 sm:p-6"
          >
            <QuestionView
              number={i + 1}
              total={questions.length}
              question={q}
              value={answers[q.id] ?? emptyAnswer(q.id)}
              onChange={(next) => setAnswers((prev) => ({ ...prev, [q.id]: next }))}
              disabled={submitting}
            />
          </li>
        ))}
      </ol>

      <div className="flex justify-end">
        <Button size="lg" onClick={() => setConfirmOpen(true)} disabled={submitting}>
          <Send aria-hidden="true" />
          {submitting ? t('submitting') : t('submit')}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('submit')}
        description={
          unanswered > 0 ? t('confirmSubmit', { count: unanswered }) : t('confirmSubmitAll')
        }
        confirmLabel={t('confirm')}
        onConfirm={() => submit(false)}
      />
    </div>
  );
}
