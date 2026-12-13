'use client';

import { type LessonMaterialInput, LessonMaterialType } from '@onlinedars/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Loader2, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatBytes } from '@/features/lesson/content';
import { LessonMaterial } from '@/features/lesson/LessonMaterials';
import {
  createMaterial,
  deleteMaterial,
  listMaterials,
  updateMaterial,
} from '@/lib/api/admin/content';
import type { AdminMaterial } from '@/lib/api/admin/types';
import { DeleteIconButton } from '../common/controls';
import { byPosition } from '../common/reorder';
import { useApiErrorMessage } from '../common/useApiErrorMessage';
import { EmptyState, ErrorState, LoadingState } from '../common/ui';
import {
  acceptOf,
  MAX_BYTES_BY_KIND,
  type UploadKind,
  uploadKind,
} from '../courses/program/programModel';
import { uploadMaterial } from '../courses/program/uploadMaterial';
import { MATERIAL_ICONS } from './materialIcons';
import { emptyDraft, fromMaterial, MaterialDialog } from './MaterialDialog';

export const materialsKey = (lessonId: string) => ['admin', 'materials', lessonId] as const;

/** A file name ("slides.pptx") rather than a title somebody typed. */
const isFileName = (title: string | null) => !title || /\.[a-z0-9]{2,5}$/i.test(title);

/**
 * Everything about a lesson's materials in one list: preview, replace the file, edit, delete, add.
 * Used on the lesson page and inside the course program, so nothing needs another page.
 */
export function MaterialsPanel({
  lessonId,
  onChanged,
}: {
  lessonId: string;
  /** After a material was added, changed or deleted. */
  onChanged?: () => unknown;
}) {
  const t = useTranslations('admin');
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: materialsKey(lessonId),
    queryFn: async () => byPosition(await listMaterials(lessonId)),
  });
  const [editing, setEditing] = useState<AdminMaterial | 'new' | null>(null);
  const [preview, setPreview] = useState<AdminMaterial | null>(null);

  const changed = async () => {
    await qc.invalidateQueries({ queryKey: materialsKey(lessonId) });
    await onChanged?.();
  };
  const nameOf = (m: AdminMaterial) => m.title || t(`lessons.materials.types.${m.type}`);

  if (q.isPending) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="grid grid-cols-1 gap-2">
      {q.data.length === 0 ? (
        <EmptyState>{t('lessons.materials.empty')}</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {q.data.map((m) => (
            <MaterialRow
              key={m.id}
              material={m}
              name={nameOf(m)}
              onPreview={() => setPreview(m)}
              onEdit={() => setEditing(m)}
              onReplace={async (input) => {
                await updateMaterial(m.id, {
                  ...input,
                  title: isFileName(m.title) ? input.title : m.title,
                });
                await changed();
              }}
              onDelete={async () => {
                await deleteMaterial(m.id);
                await changed();
                toast.success(t('common.deleted'));
              }}
            />
          ))}
        </ul>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() => setEditing('new')}
      >
        <Plus aria-hidden />
        {t('lessons.materials.add')}
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <MaterialDialog
            initial={editing === 'new' ? emptyDraft : fromMaterial(editing)}
            isNew={editing === 'new'}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              if (editing === 'new') await createMaterial(lessonId, input);
              else await updateMaterial(editing.id, input);
              await changed();
              toast.success(t('lessons.materials.saved'));
              setEditing(null);
            }}
          />
        )}
      </Dialog>
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        {preview && (
          <DialogContent
            closeLabel={t('common.close')}
            className="sm:max-w-4xl"
            aria-describedby={undefined}
          >
            <DialogHeader>
              <DialogTitle className="truncate pr-8">{nameOf(preview)}</DialogTitle>
            </DialogHeader>
            <div className="max-h-[75vh] overflow-y-auto" data-testid="material-preview">
              <LessonMaterial material={{ ...preview, title: null }} openFile />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function MaterialRow({
  material: m,
  name,
  onPreview,
  onEdit,
  onReplace,
  onDelete,
}: {
  material: AdminMaterial;
  name: string;
  onPreview: () => void;
  onEdit: () => void;
  onReplace: (input: LessonMaterialInput) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const picker = useRef<HTMLInputElement>(null);
  /** 0..1 while a replacement uploads. */
  const [progress, setProgress] = useState<number | null>(null);
  const Icon = MATERIAL_ICONS[m.type];
  const kind: UploadKind | null = m.type === LessonMaterialType.TEXT ? null : m.type;

  const replace = async (file: File) => {
    if (!kind) return;
    if (uploadKind(file) !== kind) {
      toast.error(t('lessons.materials.replaceWrongType'));
      return;
    }
    if (file.size > MAX_BYTES_BY_KIND[kind]) {
      const max = formatBytes(MAX_BYTES_BY_KIND[kind]);
      toast.error(t('modules.uploads.tooLarge', { name: file.name, max }));
      return;
    }
    setProgress(0);
    try {
      await onReplace(await uploadMaterial(file, kind, setProgress));
      toast.success(t('lessons.materials.replaced'));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <li
      data-testid="material-row"
      className="bg-card hover:border-primary/30 flex items-center gap-2 rounded-xl border p-2 transition-colors sm:gap-3"
    >
      <button
        type="button"
        onClick={onPreview}
        aria-label={`${t('common.preview')}: ${name}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
      >
        <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="group-hover:text-primary block truncate text-sm font-medium transition-colors">
            {name}
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            {progress === null
              ? materialDetails(m, t(`lessons.materials.types.${m.type}`))
              : t('lessons.materials.video.uploading', { percent: Math.round(progress * 100) })}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="max-sm:hidden"
          title={t('common.preview')}
          tabIndex={-1}
          aria-hidden
          onClick={onPreview}
        >
          <Eye aria-hidden />
        </Button>
        {kind && (
          <>
            <input
              ref={picker}
              type="file"
              accept={acceptOf(kind)}
              className="sr-only"
              tabIndex={-1}
              aria-label={`${t('lessons.materials.replace')}: ${name}`}
              data-testid="material-replace-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void replace(file);
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={progress !== null}
              title={t('lessons.materials.replace')}
              aria-label={`${t('lessons.materials.replace')}: ${name}`}
              onClick={() => picker.current?.click()}
            >
              {progress === null ? (
                <RefreshCw aria-hidden />
              ) : (
                <Loader2 className="animate-spin" aria-hidden />
              )}
            </Button>
          </>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          title={t('common.edit')}
          aria-label={`${t('common.edit')}: ${name}`}
          onClick={onEdit}
        >
          <Pencil aria-hidden />
        </Button>
        <DeleteIconButton
          label={`${t('common.delete')}: ${name}`}
          message={t('lessons.materials.deleteConfirm', { name })}
          onConfirm={onDelete}
        />
      </div>
    </li>
  );
}

/** "Video · 84 MB", "Fayl · 6 MB" or the link. */
function materialDetails(m: AdminMaterial, type: string): string {
  return [type, formatBytes(m.sizeBytes), m.videoKey ? null : m.videoUrl]
    .filter(Boolean)
    .join(' · ');
}
