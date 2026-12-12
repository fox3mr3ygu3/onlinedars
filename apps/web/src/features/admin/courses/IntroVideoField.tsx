'use client';

import { VIDEO_UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatBytes } from '@/features/lesson/content';
import { uploadIntroVideo } from '@/lib/api/admin/content';
import { Field } from '../common/ui';
import { VideoUploadField } from '../lessons/VideoUploadField';
import { isUploadedVideoUrl } from './courseFormModel';

type Source = 'upload' | 'link';

/**
 * The course's public intro video: a file from the admin's computer or a link. Both end up in
 * `introVideoUrl`; switching the source keeps the current video until it is replaced.
 */
export function IntroVideoField({
  value,
  onChange,
  onBusyChange,
  error,
}: {
  value: string;
  onChange: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
  error?: string;
}) {
  const t = useTranslations('admin');
  const [source, setSource] = useState<Source>(
    value && !isUploadedVideoUrl(value) ? 'link' : 'upload',
  );
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<{ name: string; sizeBytes: number } | null>(null);
  const uploaded = isUploadedVideoUrl(value);
  // The visible label sits above the source buttons; the inputs keep it for screen readers.
  const label = <span className="sr-only">{t('courses.fields.introVideo')}</span>;

  return (
    <div className="grid content-start gap-2">
      <span className="text-sm font-medium" aria-hidden>
        {t('courses.fields.introVideo')}
      </span>
      <div
        role="radiogroup"
        aria-label={t('lessons.materials.video.source')}
        className="flex flex-wrap gap-2"
      >
        {(['upload', 'link'] as const).map((src) => (
          <Button
            key={src}
            type="button"
            size="sm"
            role="radio"
            aria-checked={source === src}
            variant={source === src ? 'default' : 'outline'}
            disabled={uploading}
            onClick={() => setSource(src)}
          >
            {t(`lessons.materials.video.${src}`)}
          </Button>
        ))}
      </div>
      {source === 'upload' ? (
        <>
          <VideoUploadField
            label={label}
            hint={t('courses.fields.introVideoUploadHint', {
              max: formatBytes(VIDEO_UPLOAD_MAX_BYTES),
            })}
            value={
              uploaded ? { name: file?.name ?? null, sizeBytes: file?.sizeBytes ?? null } : null
            }
            upload={uploadIntroVideo}
            onUploaded={(v) => {
              setFile({ name: v.originalName, sizeBytes: v.sizeBytes });
              onChange(v.url);
            }}
            onRemove={() => {
              setFile(null);
              onChange('');
            }}
            onBusyChange={(busy) => {
              setUploading(busy);
              onBusyChange(busy);
            }}
          />
          {uploaded && (
            <video
              src={value}
              controls
              preload="metadata"
              className="aspect-video w-full max-w-md rounded-lg border bg-black"
              data-testid="intro-video-preview"
            />
          )}
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </>
      ) : (
        <Field label={label} hint={t('courses.fields.introVideoHint')} error={error}>
          {(id, d) => (
            <Input
              id={id}
              type="url"
              inputMode="url"
              placeholder="https://www.youtube.com/watch?v=..."
              aria-describedby={d}
              aria-invalid={!!error}
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
        </Field>
      )}
    </div>
  );
}
