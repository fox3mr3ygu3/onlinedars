'use client';

import { QuestionType } from '@onlinedars/shared';
import { Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { selectOption } from '../answers';
import type { QuestionInputProps } from './types';

/**
 * MULTIPLE_CHOICE (single → radios, multi → checkboxes), TRUE_FALSE and IMAGE_BASED options.
 * Native inputs keep it keyboard- and screen-reader-friendly.
 */
export function ChoiceQuestion({
  question,
  value,
  onChange,
  disabled,
  review,
}: QuestionInputProps) {
  const t = useTranslations('practice');
  const name = useId();
  const multiple = question.isMultiple && question.type !== QuestionType.TRUE_FALSE;
  const selected = value.selectedOptionIds ?? [];
  const correct = review?.selectedOptionIds;
  const isTrueFalse = question.type === QuestionType.TRUE_FALSE;

  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="text-muted-foreground mb-2 text-sm">
        {multiple ? t('chooseMany') : t('chooseOne')}
      </legend>
      <div className={cn('grid gap-2', isTrueFalse && 'grid-cols-2')}>
        {question.options.map((o) => {
          const checked = selected.includes(o.id);
          const isRight = correct?.includes(o.id);
          const reviewState = correct
            ? isRight
              ? 'correct'
              : checked
                ? 'wrong'
                : undefined
            : undefined;
          return (
            <label
              key={o.id}
              data-review={reviewState}
              className={cn(
                'bg-card flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 transition-all',
                'hover:border-primary/40 hover:bg-tint has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-[3px]',
                checked && 'border-primary bg-primary/5 shadow-soft',
                reviewState === 'correct' &&
                  'border-emerald-500 bg-emerald-50 hover:border-emerald-500 hover:bg-emerald-50 dark:bg-emerald-950/40',
                reviewState === 'wrong' &&
                  'border-red-500 bg-red-50 hover:border-red-500 hover:bg-red-50 dark:bg-red-950/40',
                disabled && 'hover:bg-card cursor-default hover:border-inherit',
              )}
            >
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={name}
                value={o.id}
                checked={checked}
                onChange={() => onChange(selectOption(value, o.id, multiple))}
                className="accent-primary size-[18px] shrink-0"
              />
              <span className="flex flex-1 flex-col gap-2">
                {o.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={o.imageUrl}
                    alt={o.text}
                    loading="lazy"
                    decoding="async"
                    className="max-h-40 rounded-lg object-contain"
                  />
                ) : null}
                <span className="font-medium">{o.text}</span>
              </span>
              {reviewState === 'correct' ? (
                <Check className="size-5 text-emerald-700" aria-label={t('result.correct')} />
              ) : reviewState === 'wrong' ? (
                <X className="size-5 text-red-700" aria-label={t('result.incorrect')} />
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
