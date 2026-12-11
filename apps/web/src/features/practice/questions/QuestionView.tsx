'use client';

import { QuestionType } from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ChoiceQuestion } from './ChoiceQuestion';
import { FillBlankQuestion } from './FillBlankQuestion';
import { MatchingQuestion } from './MatchingQuestion';
import type { QuestionInputProps } from './types';

interface Props extends QuestionInputProps {
  number: number;
  total?: number;
  footer?: ReactNode;
}

/** One question of any of the 5 types: header, prompt, optional image, answer input. */
export function QuestionView({ number, total, footer, ...props }: Props) {
  const t = useTranslations('practice');
  const { question } = props;
  const headingId = `q-${question.id}-title`;

  return (
    <section aria-labelledby={headingId} className="space-y-4" data-question-type={question.type}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {total ? (
          <span className="text-muted-foreground font-semibold">
            {t('questionOf', { current: number, total })}
          </span>
        ) : null}
        <span className="bg-primary/10 text-primary rounded-full px-3 py-1 font-semibold">
          {t(`types.${question.type}`)}
        </span>
      </div>
      {question.type === QuestionType.FILL_BLANK ? (
        <h2 id={headingId} className="sr-only">
          {t('questionOf', { current: number, total: total ?? number })}
        </h2>
      ) : (
        <h2
          id={headingId}
          className="whitespace-pre-line text-lg font-bold leading-snug sm:text-xl"
        >
          {question.prompt}
        </h2>
      )}
      {question.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={question.imageUrl}
          alt={t('imageAlt')}
          decoding="async"
          className="bg-tint max-h-80 w-full rounded-xl border object-contain"
        />
      ) : null}
      {renderInput(props)}
      {footer}
    </section>
  );
}

function renderInput(props: QuestionInputProps) {
  switch (props.question.type) {
    case QuestionType.MATCHING:
      return <MatchingQuestion {...props} />;
    case QuestionType.FILL_BLANK:
      return <FillBlankQuestion {...props} />;
    case QuestionType.MULTIPLE_CHOICE:
    case QuestionType.TRUE_FALSE:
    case QuestionType.IMAGE_BASED:
    default:
      return <ChoiceQuestion {...props} />;
  }
}
