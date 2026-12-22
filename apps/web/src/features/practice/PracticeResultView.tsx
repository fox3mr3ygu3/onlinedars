'use client';

import type { PublicQuestion } from '@onlinedars/shared';
import { CheckCircle2, EyeOff, Lightbulb, RotateCcw, Trophy, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { PracticeResult } from '@/lib/api/learning-types';
import { cn } from '@/lib/utils';
import { Pill, ScoreCard } from '../cabinet/ui';
import { emptyAnswer } from './answers';
import { QuestionView } from './questions/QuestionView';

/** Graded result: score, pass state, then every question with the correct
 * answer and explanation (kept back by the server while the student can still try again). */
export function PracticeResultView({
  result,
  questions,
  passScore,
  actions,
}: {
  result: PracticeResult;
  questions: PublicQuestion[];
  passScore: number;
  actions?: ReactNode;
}) {
  const t = useTranslations('practice.result');
  const tPractice = useTranslations('practice');
  const { attempt } = result;
  const byId = new Map(questions.map((q) => [q.id, q]));
  // Same order the student answered in (the server shuffles it per student).
  const order = new Map(questions.map((q, i) => [q.id, i]));
  const rows = [...result.questions].sort(
    (a, b) => (order.get(a.questionId) ?? 0) - (order.get(b.questionId) ?? 0),
  );

  return (
    <div className="space-y-6">
      <ScoreCard
        percent={attempt.percent}
        passed={attempt.passed}
        title={t('title')}
        verdict={attempt.passed ? t('passed') : t('failed', { score: passScore })}
        percentLabel={t('percent', { percent: Math.round(attempt.percent) })}
        percentTestId="practice-percent"
        actions={actions}
      >
        <p className="font-medium">
          {t('score', { correct: attempt.correctCount, total: attempt.totalCount })}
        </p>
        {result.lesson?.isCompleted ? (
          <Pill tone="success" icon={Trophy}>
            {t('lessonCompleted')}
          </Pill>
        ) : result.moduleTest?.isCompleted ? (
          <Pill tone="success" icon={Trophy}>
            {t('moduleTestCompleted')}
          </Pill>
        ) : result.mustRewatch ? (
          <p className="font-semibold">{t(result.lesson ? 'rewatchLesson' : 'rewatchModule')}</p>
        ) : !attempt.passed && result.triesLeft !== null ? (
          <Pill tone="warning" icon={RotateCcw}>
            {tPractice('triesLeft', { count: result.triesLeft })}
          </Pill>
        ) : null}
      </ScoreCard>

      {result.answersHidden ? (
        <p className="bg-tint flex items-center gap-3 rounded-2xl border p-4">
          <EyeOff className="text-primary size-5 shrink-0" aria-hidden="true" />
          {t('answersHidden')}
        </p>
      ) : null}

      <ol className="space-y-4">
        {rows.map((r, i) => {
          const q = byId.get(r.questionId);
          if (!q) return null;
          return (
            <li
              key={r.questionId}
              data-testid={`result-${r.questionId}`}
              data-correct={r.isCorrect}
              className={cn(
                'bg-card shadow-soft space-y-4 rounded-2xl border border-l-4 p-4 sm:p-6',
                r.isCorrect ? 'border-l-emerald-500' : 'border-l-red-500',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Pill
                  tone={r.isCorrect ? 'success' : 'danger'}
                  icon={r.isCorrect ? CheckCircle2 : XCircle}
                >
                  {r.isCorrect ? t('correct') : t('incorrect')}
                </Pill>
                <span className="text-muted-foreground text-xs font-semibold tabular-nums">
                  ({r.pointsAwarded}/{r.points})
                </span>
              </div>
              <QuestionView
                number={i + 1}
                question={q}
                value={r.answer ?? emptyAnswer(q.id)}
                onChange={() => undefined}
                disabled
                review={r.correctAnswer ?? undefined}
              />
              {!r.answer ? <p className="text-muted-foreground text-sm">{t('noAnswer')}</p> : null}
              {r.explanation ? (
                <div className="bg-tint flex gap-3 rounded-xl p-4 text-sm">
                  <Lightbulb className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold">{t('explanation')}</p>
                    <p className="mt-0.5 whitespace-pre-line">{r.explanation}</p>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
