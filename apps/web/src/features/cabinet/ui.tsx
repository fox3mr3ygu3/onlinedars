'use client';

import { ErrorCode } from '@onlinedars/shared';
import { AlertCircle, ArrowLeft, Loader2, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';

const KNOWN = new Set<string>(Object.values(ErrorCode));

/** i18n key `errors.<CODE>` for any thrown value. */
export function errorKey(e: unknown): string {
  if (e instanceof ApiError && KNOWN.has(e.code)) return `errors.${e.code}`;
  return `errors.${ErrorCode.INTERNAL_ERROR}`;
}

export function useErrorMessage() {
  const t = useTranslations();
  return (e: unknown) => t(errorKey(e) as 'errors.INTERNAL_ERROR');
}

export function Loading({ className }: { className?: string }) {
  const t = useTranslations('cabinet.state');
  return (
    <div
      role="status"
      className={cn('text-muted-foreground flex items-center gap-2 py-10', className)}
    >
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      <span>{t('loading')}</span>
    </div>
  );
}

/** Error box; 401 shows a login link (the auth layer usually redirects before this). */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations('cabinet.state');
  const message = useErrorMessage();
  const unauthorized = error instanceof ApiError && error.status === 401;
  return (
    <div
      role="alert"
      className="border-destructive/30 bg-destructive/5 flex flex-col items-start gap-3 rounded-2xl border p-4"
    >
      <p className="flex items-center gap-2 font-medium">
        <AlertCircle className="text-destructive size-4" aria-hidden="true" />
        {unauthorized ? t('loginRequired') : message(error)}
      </p>
      {unauthorized ? (
        <Button asChild size="sm">
          <Link href="/login?next=/cabinet">{t('login')}</Link>
        </Button>
      ) : onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t('retry')}
        </Button>
      ) : null}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  refetch: () => unknown;
}

/** Renders loading / error / data for a TanStack query. */
export function QueryBoundary<T>({
  query,
  children,
}: {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <Loading />;
  if (query.error || query.data === undefined)
    return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <>{children(query.data)}</>;
}

export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label}
      className={cn('bg-secondary h-2 w-full overflow-hidden rounded-full', className)}
    >
      <div
        className="to-primary from-brand-sky h-full rounded-full bg-gradient-to-r transition-all"
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
      {children}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground rounded-2xl border border-dashed p-8 text-center">
      {children}
    </div>
  );
}

/** "← Back to …" link above inner cabinet screens. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-primary group mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-medium transition-colors"
    >
      <span className="bg-card shadow-soft group-hover:border-primary/30 flex size-8 items-center justify-center rounded-full border transition-colors">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </span>
      {children}
    </Link>
  );
}

const pillTones = {
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  warning: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  danger: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
} as const;
export type PillTone = keyof typeof pillTones;

/** Small rounded status/fact chip. Pair colour with an icon or text, never colour alone. */
export function Pill({
  tone = 'neutral',
  icon: Icon,
  className,
  children,
}: {
  tone?: PillTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
        pillTones[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

const tileTones = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
  muted: 'bg-muted text-muted-foreground',
} as const;

/** Square icon tile (`bg-primary/10` + lucide icon) used in card headers and lists. */
export function IconTile({
  icon: Icon,
  tone = 'primary',
  size = 'md',
  label,
  className,
}: {
  icon: LucideIcon;
  tone?: keyof typeof tileTones;
  size?: 'sm' | 'md' | 'lg';
  /** Accessible name; omit for decorative tiles. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'sm' && 'size-9 rounded-xl',
        size === 'md' && 'size-11 rounded-xl',
        size === 'lg' && 'size-14 rounded-2xl',
        tileTones[tone],
        className,
      )}
    >
      <Icon
        className={size === 'lg' ? 'size-7' : size === 'sm' ? 'size-4' : 'size-5'}
        aria-hidden={label ? undefined : true}
        aria-label={label}
      />
    </span>
  );
}

/** Card for a graded result: big percentage ring, verdict and actions. */
export function ScoreCard({
  percent,
  passed,
  title,
  verdict,
  percentLabel,
  percentTestId,
  children,
  actions,
  as: Heading = 'h2',
}: {
  percent: number | null;
  passed: boolean;
  title: string;
  verdict: ReactNode;
  /** Visible percentage text (e.g. "83%"). */
  percentLabel?: string;
  percentTestId?: string;
  children?: ReactNode;
  actions?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  const v = percent === null ? 0 : Math.max(0, Math.min(100, Math.round(percent)));
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <section
      role="status"
      className={cn(
        'bg-card shadow-lift relative overflow-hidden rounded-3xl border p-5 sm:p-7',
        passed ? 'border-emerald-500/40' : 'border-amber-500/40',
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-16 -top-16 size-56 rounded-full blur-3xl',
          passed ? 'bg-emerald-200/50' : 'bg-amber-200/50',
        )}
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-muted" />
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c - (c * v) / 100}
              className={cn(
                'transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none',
                passed ? 'stroke-emerald-500' : 'stroke-amber-500',
              )}
            />
          </svg>
          {percentLabel ? (
            <span
              className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold tabular-nums"
              data-testid={percentTestId}
            >
              {percentLabel}
            </span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Heading className="text-muted-foreground text-sm font-bold uppercase tracking-wider">
            {title}
          </Heading>
          <p
            className={cn(
              'text-xl font-extrabold tracking-tight sm:text-2xl',
              passed
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-800 dark:text-amber-200',
            )}
          >
            {verdict}
          </p>
          {children}
        </div>
      </div>
      {actions ? <div className="relative mt-5 flex flex-wrap gap-2">{actions}</div> : null}
    </section>
  );
}

/** Formats an ISO date for display in Tashkent time. */
export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  // Asia/Tashkent is UTC+5 without DST — deterministic on server and client.
  const t = new Date(d.getTime() + 5 * 3600_000);
  const date = `${pad(t.getUTCDate())}.${pad(t.getUTCMonth() + 1)}.${t.getUTCFullYear()}`;
  return withTime ? `${date} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}` : date;
}
