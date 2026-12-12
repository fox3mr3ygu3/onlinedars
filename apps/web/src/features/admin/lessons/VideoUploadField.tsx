'use client';

import { VIDEO_MIME_TYPES, VIDEO_UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { Film, Loader2, Upload, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { formatBytes } from '@/features/lesson/content';
import { useApiErrorMessage } from '../common/useApiErrorMessage';

/**
 * Picks a video from the computer and uploads it with progress. `upload` decides where it goes:
 * `uploadVideo` (private lesson video, the default texts) or `uploadIntroVideo` (public).
 */
export function VideoUploadField<T>({
  value,
  upload,
  onUploaded,
  onRemove,
  onBusyChange,
  label,
  hint,
}: {
  value: { sizeBytes: number | null; name: string | null } | null;
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<T>;
  onUploaded: (v: T) => void;
  onRemove: () => void;
  /** Lets a form block saving until the upload has finished. */
  onBusyChange?: (busy: boolean) => void;
  label?: ReactNode;
  hint?: string;
}) {
  const t = useTranslations('admin.lessons.materials.video');
  const errMsg = useApiErrorMessage();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const pick = async (file: File) => {
    if (!(VIDEO_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error(t('wrongType'));
      return;
    }
    if (file.size > VIDEO_UPLOAD_MAX_BYTES) {
      toast.error(t('tooLarge', { max: formatBytes(VIDEO_UPLOAD_MAX_BYTES) }));
      return;
    }
    setProgress(0);
    onBusyChange?.(true);
    try {
      const up = await upload(file, setProgress);
      onUploaded(up);
      toast.success(t('uploaded'));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setProgress(null);
      onBusyChange?.(false);
    }
  };

  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium" id={`${id}-label`}>
        {label ?? t('label')}
      </span>
      {value ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border p-2">
          <Film className="text-primary size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm" data-testid="uploaded-video">
            {value.name ?? t('uploadedVideo')}
            {value.sizeBytes ? ` · ${formatBytes(value.sizeBytes)}` : ''}
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
            <X aria-hidden />
            {t('remove')}
          </Button>
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        accept={VIDEO_MIME_TYPES.join(',')}
        className="sr-only"
        aria-labelledby={`${id}-label`}
        data-testid="video-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void pick(file);
        }}
      />
      {progress !== null ? (
        <div className="grid gap-1" role="status" aria-live="polite">
          <div className="bg-muted h-2 overflow-hidden rounded-full">
            <div
              className="bg-primary h-full transition-[width]"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
            <Loader2 className="size-3 animate-spin" aria-hidden />
            {t('uploading', { percent: Math.round(progress * 100) })}
          </span>
        </div>
      ) : (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
            <Upload aria-hidden />
            {value ? t('replace') : t('choose')}
          </Button>
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        {hint ?? t('hint', { max: formatBytes(VIDEO_UPLOAD_MAX_BYTES) })}
      </p>
    </div>
  );
}
