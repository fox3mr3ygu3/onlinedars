'use client';

import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { blankCountOf, setBlank, splitBlankPrompt } from '../answers';
import type { QuestionInputProps } from './types';

function normalize(s: string) {
  return s.trim().toLowerCase();
}

/** FILL_BLANK: the prompt with `{{n}}` placeholders rendered as inline text inputs. */
export function FillBlankQuestion({
  question,
  value,
  onChange,
  disabled,
  review,
}: QuestionInputProps) {
  const t = useTranslations('practice');
  const count = blankCountOf(question);
  const parts = splitBlankPrompt(question.prompt);

  return (
    <p className="text-lg font-medium leading-[3rem]">
      {parts.map((p, i) => {
        if (p.kind === 'text') return <Fragment key={i}>{p.text}</Fragment>;
        const current = value.blanks?.[p.index] ?? '';
        const accepted = review?.blanks?.[p.index];
        const reviewState = accepted
          ? accepted.some((a) => normalize(a) === normalize(current))
            ? 'correct'
            : 'wrong'
          : undefined;
        return (
          <span key={i} className="mx-1 inline-flex flex-col align-middle">
            <input
              type="text"
              value={current}
              disabled={disabled}
              data-review={reviewState}
              aria-label={t('blankLabel', { number: p.index + 1 })}
              placeholder={t('blankPlaceholder')}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => onChange(setBlank(value, p.index, e.target.value, count))}
              className={cn(
                'border-input bg-tint h-10 w-36 rounded-xl border-2 px-3 text-base font-medium outline-none transition-colors',
                'focus-visible:border-primary focus-visible:bg-card focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                reviewState === 'correct' &&
                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
                reviewState === 'wrong' && 'border-red-500 bg-red-50 dark:bg-red-950/40',
              )}
            />
            {reviewState === 'wrong' && accepted ? (
              <span className="text-xs font-semibold leading-5 text-emerald-700">
                {accepted.join(' / ')}
              </span>
            ) : null}
          </span>
        );
      })}
    </p>
  );
}
