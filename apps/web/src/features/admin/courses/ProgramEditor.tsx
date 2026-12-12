'use client';

import { moduleInputSchema, PRACTICES_PER_LESSON, VIDEO_MIME_TYPES } from '@onlinedars/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Pencil, Upload } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  createLesson,
  createModule,
  deleteModule,
  listModules,
  moveLesson,
  reorderLessons,
  reorderModules,
  updateLesson,
  updateModule,
} from '@/lib/api/admin/content';
import type { AdminLesson, AdminModule } from '@/lib/api/admin/types';
import { cn } from '@/lib/utils';
import { DeleteIconButton } from '../common/controls';
import { FormDialog } from '../common/FormDialog';
import { byPosition, orderIds } from '../common/reorder';
import { SortableList } from '../common/SortableList';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import {
  Badge,
  CheckboxField,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  NativeSelect,
  PageHeader,
  Textarea,
} from '../common/ui';
import { CourseTabs, useCourse } from './CourseEditor';
import { LESSON_DRAG_TYPE, moveLessonInModules } from './program/programModel';
import { QuickAdd } from './program/QuickAdd';
import { UploadList } from './program/UploadList';
import { useLessonUploads } from './program/useLessonUploads';

interface ModuleForm {
  title: string;
  description: string;
}
const toModuleInput = (v: ModuleForm) => ({
  title: v.title.trim(),
  description: v.description.trim() || null,
});

interface LessonForm {
  title: string;
  summary: string;
  durationMinutes: string;
  isRequired: boolean;
  isPreview: boolean;
}
const toLessonInput = (v: LessonForm) => ({
  title: v.title.trim(),
  summary: v.summary.trim() || null,
  durationMinutes: v.durationMinutes === '' ? null : Number(v.durationMinutes),
  isRequired: v.isRequired,
  isPreview: v.isPreview,
});

/** Persists a new order optimistically; rolls back by refetching if the API rejects it. */
function useReorder<T extends { id: string }>(
  key: readonly unknown[],
  save: (ids: string[]) => Promise<unknown>,
) {
  const qc = useQueryClient();
  const t = useTranslations('admin.common');
  const errMsg = useApiErrorMessage();
  return async (next: T[]) => {
    qc.setQueryData(
      key,
      next.map((x, i) => ({ ...x, position: i + 1 })),
    );
    try {
      await save(orderIds(next));
      toast.success(t('orderSaved'));
    } catch (e) {
      toast.error(errMsg(e));
      await qc.invalidateQueries({ queryKey: key });
    }
  };
}

export function ProgramEditor({ courseId }: { courseId: string }) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const course = useCourse(courseId);
  const key = ['admin', 'modules', courseId] as const;
  // Each module comes with its lessons, so the whole program is this one query.
  const modules = useQuery({
    queryKey: key,
    queryFn: async () =>
      byPosition(await listModules(courseId)).map((m) => ({
        ...m,
        lessons: byPosition(m.lessons ?? []),
      })),
    staleTime: 0, // lessons are edited on other pages
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [editing, setEditing] = useState<AdminModule | null>(null);
  const reorder = useReorder<AdminModule>(key, (ids) => reorderModules(courseId, ids));

  const practiceTitles = Array.from({ length: PRACTICES_PER_LESSON }, (_, i) =>
    t('practices.autoTitle', { n: i + 1 }),
  );
  const uploads = useLessonUploads({ practiceTitles, onLessonCreated: refresh });

  // A file dropped beside a module must not make the browser open it and leave the page.
  useEffect(() => {
    const ignore = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', ignore);
    window.addEventListener('drop', ignore);
    return () => {
      window.removeEventListener('dragover', ignore);
      window.removeEventListener('drop', ignore);
    };
  }, []);

  /** Shows the change at once, then saves it; on an error the server's order is loaded again. */
  const change = async (next: AdminModule[], save: () => Promise<unknown>, message: string) => {
    await qc.cancelQueries({ queryKey: key });
    qc.setQueryData(key, next);
    try {
      await save();
      toast.success(message);
    } catch (e) {
      toast.error(errMsg(e));
    }
    await refresh();
  };

  const move = (lessonId: string, moduleId: string, index?: number) => {
    const current = modules.data ?? [];
    const target = current.find((m) => m.id === moduleId);
    const next = moveLessonInModules(current, lessonId, moduleId, index);
    if (!target || next === current) return;
    void change(
      next,
      () => moveLesson(lessonId, moduleId, index === undefined ? undefined : index + 1),
      t('lessons.moved', { module: target.title }),
    );
  };

  return (
    <>
      <PageHeader
        title={course.data?.title ?? t('modules.title')}
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/admin/courses">{t('nav.courses')}</Link>
          </Button>
        }
      />
      <CourseTabs courseId={courseId} active="program" />
      <UploadList
        uploads={uploads.uploads}
        active={uploads.active}
        onRetry={uploads.retry}
        onClear={uploads.clear}
      />
      {modules.isPending ? (
        <LoadingState />
      ) : modules.error ? (
        <ErrorState error={modules.error} onRetry={() => modules.refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {modules.data.length === 0 ? (
            <EmptyState>{t('modules.empty')}</EmptyState>
          ) : (
            <SortableList
              items={modules.data}
              label={(m) => m.title}
              onReorder={(next) => reorder(next)}
              renderItem={(m, i, controls) => (
                <ModuleRow
                  controls={controls}
                  module={m}
                  index={i}
                  others={modules.data.filter((x) => x.id !== m.id)}
                  onEdit={() => setEditing(m)}
                  onDelete={async () => {
                    await deleteModule(m.id);
                    await refresh();
                  }}
                  onAddLesson={async (title) => {
                    await createLesson(m.id, {
                      title,
                      isRequired: true,
                      isPreview: false,
                      practiceTitles,
                    });
                    await refresh();
                  }}
                  onRenameLesson={async (id, title) => {
                    await updateLesson(id, { title });
                    await refresh();
                  }}
                  onReorderLessons={(next) =>
                    void change(
                      modules.data.map((x) => (x.id === m.id ? { ...x, lessons: next } : x)),
                      () => reorderLessons(m.id, orderIds(next)),
                      t('common.orderSaved'),
                    )
                  }
                  onMoveLesson={move}
                  onFiles={(files) => uploads.add(m.id, files)}
                />
              )}
            />
          )}
          <div className="bg-card flex rounded-xl border border-dashed p-3 sm:p-4">
            <QuickAdd
              label={t('modules.quickAdd')}
              buttonLabel={t('modules.add')}
              onAdd={async (title) => {
                await createModule(courseId, { title });
                await refresh();
              }}
            />
          </div>
        </div>
      )}

      <FormDialog<ModuleForm, ReturnType<typeof toModuleInput>>
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={t('modules.editTitle')}
        schema={moduleInputSchema}
        defaultValues={{ title: editing?.title ?? '', description: editing?.description ?? '' }}
        toInput={toModuleInput}
        onSubmit={async (input) => {
          if (!editing) return;
          await updateModule(editing.id, input);
          await refresh();
          toast.success(t('common.saved'));
        }}
      >
        {(f) => (
          <>
            <Field
              label={t('modules.fields.title')}
              error={vmsg(f.formState.errors.title?.message)}
            >
              {(id) => <Input id={id} autoFocus {...f.register('title')} />}
            </Field>
            <Field label={t('modules.fields.description')}>
              {(id) => <Textarea id={id} {...f.register('description')} />}
            </Field>
          </>
        )}
      </FormDialog>
    </>
  );
}

function ModuleRow({
  controls,
  module: m,
  index,
  others,
  onEdit,
  onDelete,
  onAddLesson,
  onRenameLesson,
  onReorderLessons,
  onMoveLesson,
  onFiles,
}: {
  controls: ReactNode;
  module: AdminModule;
  index: number;
  others: AdminModule[];
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onAddLesson: (title: string) => Promise<void>;
  onRenameLesson: (id: string, title: string) => Promise<void>;
  onReorderLessons: (next: AdminLesson[]) => void;
  onMoveLesson: (lessonId: string, moduleId: string, index?: number) => void;
  onFiles: (files: File[]) => void;
}) {
  const t = useTranslations('admin');
  const [open, setOpen] = useState(true);
  const [over, setOver] = useState<'files' | 'lesson' | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const lessons = m.lessons ?? [];

  return (
    <div
      data-testid="module-row"
      className={cn('rounded-lg', over && 'ring-primary ring-2 ring-offset-4')}
      onDragOver={(e) => {
        const types = Array.from(e.dataTransfer.types);
        const kind = types.includes('Files')
          ? 'files'
          : types.includes(LESSON_DRAG_TYPE)
            ? 'lesson'
            : null;
        if (!kind) return;
        e.preventDefault();
        setOver(kind);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
      }}
      onDropCapture={() => setOver(null)}
      onDrop={(e) => {
        const files = Array.from(e.dataTransfer.files);
        const lessonId = e.dataTransfer.getData(LESSON_DRAG_TYPE);
        if (files.length > 0) {
          e.preventDefault();
          setOpen(true);
          onFiles(files);
        } else if (lessonId) {
          e.preventDefault();
          e.stopPropagation();
          if (!lessons.some((l) => l.id === lessonId)) onMoveLesson(lessonId, m.id);
        }
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="hover:text-primary flex min-h-10 min-w-44 flex-1 items-center gap-2.5 text-left font-semibold transition-colors max-sm:basis-full"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? (
            <ChevronDown className="size-4 shrink-0" aria-hidden />
          ) : (
            <ChevronRight className="size-4 shrink-0" aria-hidden />
          )}
          <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold tabular-nums">
            {index + 1}
            <span className="sr-only">.</span>
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere] sm:truncate">{m.title}</span>
        </button>
        <Badge>{t('modules.lessonsCount', { count: lessons.length })}</Badge>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={t('common.edit')}
          onClick={onEdit}
        >
          <Pencil aria-hidden />
        </Button>
        <DeleteIconButton
          label={t('common.delete')}
          message={t('modules.deleteConfirm')}
          onConfirm={onDelete}
        />
        <div className="max-sm:ml-auto">{controls}</div>
      </div>
      {open && (
        <div className="border-primary/15 mt-3 grid grid-cols-1 gap-3 sm:ml-4 sm:border-l-2 sm:pl-5">
          {lessons.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('lessons.empty')}</p>
          ) : (
            <SortableList
              items={lessons}
              label={(l) => l.title}
              dragType={LESSON_DRAG_TYPE}
              onReceive={(lessonId, i) => onMoveLesson(lessonId, m.id, i)}
              onReorder={onReorderLessons}
              renderItem={(l, i, controls) => (
                <LessonRow
                  controls={controls}
                  lesson={l}
                  index={i}
                  modules={others}
                  onRename={(title) => onRenameLesson(l.id, title)}
                  onMove={(moduleId) => onMoveLesson(l.id, moduleId)}
                />
              )}
            />
          )}
          <div className="flex flex-wrap items-start gap-2">
            <QuickAdd
              label={t('lessons.quickAdd')}
              buttonLabel={t('lessons.add')}
              onAdd={onAddLesson}
            />
            <input
              ref={picker}
              type="file"
              multiple
              accept={VIDEO_MIME_TYPES.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-label={`${t('lessons.upload')}: ${m.title}`}
              data-testid="lesson-videos-input"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (files.length > 0) onFiles(files);
              }}
            />
            <Button type="button" className="max-sm:w-full" onClick={() => picker.current?.click()}>
              <Upload aria-hidden />
              {t('lessons.upload')}
            </Button>
          </div>
          <p className={cn('text-xs', over === 'files' ? 'text-primary' : 'text-muted-foreground')}>
            {over === 'files' ? t('lessons.dropHere') : t('lessons.uploadHint')}
          </p>
        </div>
      )}
    </div>
  );
}

function LessonRow({
  controls,
  lesson: l,
  index,
  modules,
  onRename,
  onMove,
}: {
  controls: ReactNode;
  lesson: AdminLesson;
  index: number;
  modules: AdminModule[];
  onRename: (title: string) => Promise<void>;
  onMove: (moduleId: string) => void;
}) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const [title, setTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (title !== null) {
    return (
      <form
        noValidate
        className="flex flex-wrap items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const next = title.trim();
          if (next.length < 2 || busy) return;
          if (next === l.title) return setTitle(null);
          setBusy(true);
          try {
            await onRename(next);
            setTitle(null);
          } catch (err) {
            toast.error(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Input
          autoFocus
          value={title}
          maxLength={200}
          aria-label={t('lessons.fields.title')}
          className="min-w-40 flex-1 basis-full sm:basis-40"
          aria-invalid={title.trim().length < 2}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setTitle(null);
          }}
        />
        <Button type="submit" size="sm" disabled={busy || title.trim().length < 2}>
          {t('common.save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setTitle(null)}>
          {t('common.cancel')}
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="grid min-w-0 flex-1 basis-40 max-sm:basis-full">
        <Link
          href={`/admin/lessons/${l.id}`}
          draggable={false}
          className="text-primary pointer-coarse:py-1 text-sm font-medium [overflow-wrap:anywhere] hover:underline sm:truncate"
        >
          <span className="text-muted-foreground mr-1 tabular-nums">{index + 1}.</span>
          {l.title}
        </Link>
        {l.practiceCount !== undefined && (
          <span className="text-muted-foreground text-xs">
            {t('lessons.counters', {
              practices: l.practiceCount,
              questions: l.questionCount ?? 0,
            })}
          </span>
        )}
      </div>
      {l.isPreview && <Badge tone="info">{t('lessons.previewBadge')}</Badge>}
      <Badge tone={l.isPublished ? 'success' : 'neutral'}>
        {l.isPublished ? t('lessons.published') : t('lessons.draft')}
      </Badge>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={`${t('lessons.rename')}: ${l.title}`}
        onClick={() => setTitle(l.title)}
      >
        <Pencil aria-hidden />
      </Button>
      {modules.length > 0 && (
        // Also the way to move a lesson by keyboard or on a phone, where dragging doesn't work.
        <NativeSelect
          className="pointer-coarse:h-10 h-9 w-32 text-xs max-sm:order-last max-sm:min-w-28 max-sm:flex-1"
          aria-label={`${t('modules.moveTo')}: ${l.title}`}
          value=""
          onChange={(e) => onMove(e.target.value)}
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
        asChild
        size="sm"
        variant="outline"
        className="max-sm:order-last max-sm:min-w-28 max-sm:flex-1"
      >
        <Link href={`/admin/lessons/${l.id}/practices`} draggable={false}>
          {t('lessons.practicesLink')}
        </Link>
      </Button>
      <div className="max-sm:ml-auto">{controls}</div>
    </div>
  );
}

export function LessonFields({
  f,
  vmsg,
}: {
  f: import('react-hook-form').UseFormReturn<LessonForm>;
  vmsg: (m: string | undefined) => string | undefined;
}) {
  const t = useTranslations('admin.lessons.fields');
  return (
    <>
      <Field label={t('title')} error={vmsg(f.formState.errors.title?.message)}>
        {(id) => <Input id={id} autoFocus {...f.register('title')} />}
      </Field>
      <Field label={t('summary')}>{(id) => <Textarea id={id} {...f.register('summary')} />}</Field>
      <Field label={t('durationMinutes')} error={vmsg(f.formState.errors.durationMinutes?.message)}>
        {(id) => (
          <Input
            id={id}
            type="number"
            min={0}
            inputMode="numeric"
            {...f.register('durationMinutes')}
          />
        )}
      </Field>
      <CheckboxField label={t('isRequired')} {...f.register('isRequired')} />
      <CheckboxField label={t('isPreview')} {...f.register('isPreview')} />
    </>
  );
}

export type { LessonForm };
export { toLessonInput };
