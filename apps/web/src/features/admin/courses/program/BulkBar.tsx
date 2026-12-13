'use client';

import { Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { deleteLesson, moveLesson, publishLesson, unpublishLesson } from '@/lib/api/admin/content';
import type { AdminLesson, AdminModule } from '@/lib/api/admin/types';
import { ConfirmButton } from '../../common/controls';
import { useApiErrorMessage } from '../../common/useApiErrorMessage';
import { NativeSelect } from '../../common/ui';

/**
 * Actions for the ticked lessons. Lessons are changed one by one, in course order: one that can't
 * be changed (e.g. published without its 4×6 questions) is reported and stays ticked, the others
 * still go through.
 */
export function BulkBar({
  lessons,
  modules,
  onSelect,
  onDone,
}: {
  /** The ticked lessons in course order. */
  lessons: AdminLesson[];
  modules: AdminModule[];
  onSelect: (ids: string[]) => void;
  /** Reloads the program. */
  onDone: () => Promise<unknown>;
}) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const [busy, setBusy] = useState(false);
  const count = lessons.length;
  if (count === 0) return null;

  const run = async (
    action: (lesson: AdminLesson) => Promise<unknown>,
    message: (done: number) => string,
  ) => {
    if (busy) return;
    setBusy(true);
    const failed: AdminLesson[] = [];
    let firstError: unknown;
    for (const lesson of lessons) {
      try {
        await action(lesson);
      } catch (e) {
        firstError ??= e;
        failed.push(lesson);
      }
    }
    await onDone();
    onSelect(failed.map((l) => l.id));
    setBusy(false);
    if (count > failed.length) toast.success(message(count - failed.length));
    if (failed.length > 0) {
      const names = failed.map((l) => l.title).join(', ');
      toast.error(`${t('lessons.bulk.failed', { names })} ${errMsg(firstError)}`);
    }
  };

  return (
    <div
      role="toolbar"
      aria-label={t('lessons.bulk.title')}
      data-testid="bulk-bar"
      className="bg-card shadow-lift border-primary/40 sticky top-[84px] z-20 flex flex-wrap items-center gap-2 rounded-2xl border-2 p-2.5 sm:p-3"
    >
      <span className="flex items-center gap-2 px-1 text-sm font-bold" aria-live="polite">
        {busy && <Loader2 className="text-primary size-4 animate-spin" aria-hidden />}
        {t('lessons.bulk.selected', { count })}
      </span>
      <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto sm:gap-2">
        {modules.length > 1 && (
          <NativeSelect
            className="h-9 w-32 text-sm sm:w-40"
            aria-label={t('lessons.bulk.move')}
            disabled={busy}
            value=""
            onChange={(e) => {
              const target = modules.find((m) => m.id === e.target.value);
              if (!target) return;
              void run(
                // A lesson that is already there keeps its place.
                async (l) => (l.moduleId === target.id ? undefined : moveLesson(l.id, target.id)),
                (done) => t('lessons.bulk.moved', { count: done, module: target.title }),
              );
            }}
          >
            <option value="" disabled>
              {t('modules.moveToShort')}
            </option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </NativeSelect>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          title={t('lessons.bulk.publish')}
          onClick={() =>
            void run(
              (l) => publishLesson(l.id),
              (done) => t('lessons.bulk.published', { count: done }),
            )
          }
        >
          <Eye aria-hidden />
          <span className="max-sm:sr-only">{t('lessons.bulk.publish')}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          title={t('lessons.bulk.unpublish')}
          onClick={() =>
            void run(
              (l) => unpublishLesson(l.id),
              (done) => t('lessons.bulk.unpublished', { count: done }),
            )
          }
        >
          <EyeOff aria-hidden />
          <span className="max-sm:sr-only">{t('lessons.bulk.unpublish')}</span>
        </Button>
        <ConfirmButton
          disabled={busy}
          message={deleteMessage(t, lessons)}
          onConfirm={() =>
            run(
              (l) => deleteLesson(l.id),
              (done) => t('lessons.bulk.deleted', { count: done }),
            )
          }
        >
          {t('common.delete')}
        </ConfirmButton>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={busy}
          aria-label={t('lessons.bulk.clear')}
          title={t('lessons.bulk.clear')}
          onClick={() => onSelect([])}
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/** Says what exactly disappears with the lessons, so nobody deletes students' work by accident. */
export function deleteMessage(
  t: ReturnType<typeof useTranslations<'admin'>>,
  lessons: AdminLesson[],
): string {
  const files = lessons.reduce((n, l) => n + (l.materialTypes?.length ?? 0), 0);
  const hasProgress = lessons.some((l) => (l.progressCount ?? 0) > 0);
  const what =
    lessons.length === 1
      ? t('lessons.deleteConfirm', { title: lessons[0]!.title, files })
      : t('lessons.bulk.deleteConfirm', { count: lessons.length, files });
  return [
    what,
    hasProgress
      ? lessons.length === 1
        ? t('lessons.deleteProgress', { count: lessons[0]!.progressCount! })
        : t('lessons.bulk.deleteProgress')
      : null,
    t('lessons.deleteForever'),
  ]
    .filter(Boolean)
    .join(' ');
}
