'use client';

import { CheckCircle2, CircleAlert, Clock, Loader2, RotateCcw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { LessonUpload } from './useLessonUploads';

/** Progress of one module's files being turned into lessons. */
export function UploadList({
  uploads,
  onRetry,
  onClear,
}: {
  uploads: LessonUpload[];
  onRetry: (u: LessonUpload) => void;
  onClear: () => void;
}) {
  const t = useTranslations('admin.modules.uploads');
  if (uploads.length === 0) return null;
  const active = uploads.some((u) => u.status === 'waiting' || u.status === 'uploading');
  const done = uploads.filter((u) => u.status === 'done').length;
  return (
    <section
      className="bg-muted/40 grid gap-3 rounded-xl border p-3 sm:p-4"
      data-testid="lesson-uploads"
      aria-label={t('title', { done, total: uploads.length })}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold" aria-live="polite">
            {t('title', { done, total: uploads.length })}
          </p>
          {active && <p className="text-muted-foreground text-xs">{t('keepOpen')}</p>}
        </div>
        {!active && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t('dismiss')}
            onClick={onClear}
          >
            <X aria-hidden />
          </Button>
        )}
      </div>
      <ul className="grid max-h-60 gap-2 overflow-y-auto">
        {uploads.map((u) => (
          <li key={u.id} className="grid gap-1 text-sm" data-status={u.status}>
            <div className="flex items-center gap-2">
              {u.status === 'done' ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />
              ) : u.status === 'failed' ? (
                <CircleAlert className="text-destructive size-4 shrink-0" aria-hidden />
              ) : u.status === 'uploading' ? (
                <Loader2 className="text-primary size-4 shrink-0 animate-spin" aria-hidden />
              ) : (
                <Clock className="text-muted-foreground size-4 shrink-0" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">{u.file.name}</span>
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {u.status === 'uploading' ? `${Math.round(u.progress * 100)}%` : t(u.status)}
              </span>
              {u.status === 'failed' && (
                <Button type="button" size="sm" variant="outline" onClick={() => onRetry(u)}>
                  <RotateCcw aria-hidden />
                  {t('retry')}
                </Button>
              )}
            </div>
            {u.status === 'uploading' && (
              <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full transition-[width]"
                  style={{ width: `${Math.round(u.progress * 100)}%` }}
                />
              </div>
            )}
            {u.error && <p className="text-destructive text-xs">{u.error}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
