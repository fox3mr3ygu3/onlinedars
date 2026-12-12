'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentProps, type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useApiErrorMessage } from './useApiErrorMessage';

/** Small form/feedback primitives used across the admin panel (native elements, shadcn styling). */

const control =
  'border-input shadow-xs bg-background w-full min-w-0 rounded-xl border px-3.5 py-2.5 text-base outline-none transition-[color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive aria-invalid:ring-destructive/20';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-20', className)} {...props} />;
}

export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(control, 'h-11 py-1', className)} {...props} />;
}

export function CheckboxField({
  label,
  hint,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={cn('pointer-coarse:py-2 flex items-start gap-2', className)}>
      <input
        id={props.id ?? id}
        type="checkbox"
        className="accent-primary pointer-coarse:size-5 mt-0.5 size-4 shrink-0"
        {...props}
      />
      <div className="grid gap-0.5">
        <Label htmlFor={props.id ?? id} className="font-normal leading-snug">
          {label}
        </Label>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
    </div>
  );
}

/** Label + control + hint + error. `children` receives the generated id. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children(id, describedBy)}
      {hint && (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && <div className="mb-2">{back}</div>}
        <h1 className="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:truncate sm:text-3xl">
          {title}
        </h1>
        {description && <p className="text-muted-foreground mt-1">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Section({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('bg-card shadow-soft rounded-2xl border p-4 sm:p-6', className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const badgeTones = {
  neutral: 'bg-muted text-foreground',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  warning: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  danger: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  info: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
} as const;
export type BadgeTone = keyof typeof badgeTones;

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: ComponentProps<'span'> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold sm:whitespace-nowrap',
        badgeTones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function LoadingState({ label }: { label?: string }) {
  const t = useTranslations('admin.common');
  return (
    <div role="status" className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label ?? t('loading')}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations('admin.common');
  const msg = useApiErrorMessage();
  return (
    <div
      role="alert"
      className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm"
    >
      <AlertCircle className="text-destructive size-4" aria-hidden />
      <span className="flex-1">{error ? msg(error) : t('error')}</span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t('retry')}
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ children }: { children?: ReactNode }) {
  const t = useTranslations('admin.common');
  return (
    <p className="text-muted-foreground bg-card rounded-2xl border border-dashed p-8 text-center">
      {children ?? t('empty')}
    </p>
  );
}

/**
 * Responsive table: rows turn into cards below 768px (`.stack-table` in globals.css). The column
 * titles are copied onto the cells as `data-label`. The explicit roles keep it a table for screen
 * readers, because `display: block/grid` on table elements drops their built-in role.
 */
export function TableWrap({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null);
  // No dependency list: rows and translated titles can change on any render.
  useLayoutEffect(() => {
    const table = ref.current;
    if (!table) return;
    const titles = Array.from(table.tHead?.rows[0]?.cells ?? [], (c) => c.textContent ?? '');
    for (const section of [table.tHead, ...table.tBodies]) {
      section?.setAttribute('role', 'rowgroup');
      for (const row of section?.rows ?? []) {
        row.setAttribute('role', 'row');
        Array.from(row.cells).forEach((cell, i) => {
          cell.setAttribute('role', cell.tagName === 'TH' ? 'columnheader' : 'cell');
          if (cell.tagName === 'TD') cell.dataset.label = titles[i] ?? '';
        });
      }
    }
  });
  return (
    <div className="bg-card shadow-soft relative overflow-x-auto rounded-2xl border">
      <table
        ref={ref}
        role="table"
        className="stack-table [&_thead]:bg-tint [&_th]:text-muted-foreground [&_tbody_tr:hover]:bg-tint/60 w-full min-w-[640px] text-left text-sm [&_tbody_tr:last-child]:border-0 [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-wider [&_tr]:border-b"
      >
        {children}
      </table>
    </div>
  );
}
