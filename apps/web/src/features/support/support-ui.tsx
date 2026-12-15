'use client';

import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_IMAGE_MIME_TYPES,
  SUPPORT_MAX_ATTACHMENTS,
  type SupportAttachmentView,
  type SupportMessageView,
  type SupportStatus,
} from '@onlinedars/shared';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fetchSupportAttachment, uploadSupportScreenshot } from '@/lib/api/support';
import { cn } from '@/lib/utils';

/** dd.mm.yyyy hh:mm in Tashkent time (UTC+5, no DST): the same on the server and the client. */
export function supportDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  const t = new Date(d.getTime() + 5 * 3600_000);
  return `${pad(t.getUTCDate())}.${pad(t.getUTCMonth() + 1)}.${t.getUTCFullYear()} ${pad(
    t.getUTCHours(),
  )}:${pad(t.getUTCMinutes())}`;
}

export const textareaClass =
  'placeholder:text-muted-foreground dark:bg-input/30 border-input shadow-xs bg-background w-full min-w-0 rounded-xl border px-3.5 py-2.5 text-base outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:opacity-50';

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(textareaClass, 'min-h-24', className)} {...props} />;
}

const STATUS_TONE: Record<SupportStatus, string> = {
  OPEN: 'bg-primary/10 text-primary',
  IN_PROGRESS: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  RESOLVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  CLOSED: 'bg-muted text-muted-foreground',
};

export function SupportStatusBadge({ status }: { status: SupportStatus }) {
  const t = useTranslations('support.statuses');
  return (
    <span
      data-status={status}
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
        STATUS_TONE[status],
      )}
    >
      {t(status)}
    </span>
  );
}

/** Loads a private screenshot with the session's token and shows it as a blob URL. */
function useAttachmentUrl(id: string) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    let made: string | null = null;
    fetchSupportAttachment(id, ac.signal)
      .then((blob) => {
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      });
    return () => {
      ac.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return { url, failed };
}

function AttachmentThumb({ a }: { a: SupportAttachmentView }) {
  const t = useTranslations('support');
  const { url, failed } = useAttachmentUrl(a.id);
  if (failed) {
    return (
      <span className="text-muted-foreground flex size-28 items-center justify-center rounded-xl border p-2 text-center text-xs">
        {t('imageError')}
      </span>
    );
  }
  if (!url) {
    return (
      <span className="bg-muted flex size-28 items-center justify-center rounded-xl border">
        <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />
      </span>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('openImage', { name: a.originalName })}
      className="hover:border-primary block overflow-hidden rounded-xl border transition-colors"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL, not optimisable */}
      <img
        src={url}
        alt={t('screenshotAlt', { name: a.originalName })}
        className="size-28 object-cover"
        data-testid="support-screenshot"
      />
    </a>
  );
}

export function AttachmentGallery({ items }: { items: SupportAttachmentView[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((a) => (
        <li key={a.id}>
          <AttachmentThumb a={a} />
        </li>
      ))}
    </ul>
  );
}

/** The conversation, oldest first. `staffLabel`/`studentLabel` name the two sides. */
export function Conversation({
  messages,
  staffLabel,
  studentLabel,
  empty,
}: {
  messages: SupportMessageView[];
  staffLabel: string;
  studentLabel: string;
  empty: string;
}) {
  if (messages.length === 0) {
    return <p className="text-muted-foreground text-sm">{empty}</p>;
  }
  return (
    <ol className="grid gap-3" data-testid="support-conversation">
      {messages.map((m) => (
        <li
          key={m.id}
          data-from={m.fromStaff ? 'staff' : 'student'}
          className={cn(
            'max-w-[min(100%,40rem)] rounded-2xl border p-3 sm:p-4',
            m.fromStaff ? 'bg-primary/5 border-primary/20' : 'bg-card justify-self-end',
          )}
        >
          <p className="mb-1 text-xs font-semibold">
            {m.fromStaff ? (m.authorName ?? staffLabel) : (m.authorName ?? studentLabel)}
            <span className="text-muted-foreground ml-2 font-normal">
              {supportDate(m.createdAt)}
            </span>
          </p>
          <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
          {m.attachments.length > 0 && (
            <div className="mt-2">
              <AttachmentGallery items={m.attachments} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export interface PickedScreenshot {
  key: string;
  file: File;
  preview: string;
}

const MB = 1024 * 1024;

/** Chosen screenshots (not uploaded yet) and their local previews. */
export function useScreenshots() {
  const t = useTranslations('support.form');
  const [items, setItems] = useState<PickedScreenshot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  const add = (files: FileList | File[]) => {
    setError(null);
    const next = [...items];
    for (const file of Array.from(files)) {
      const mb = SUPPORT_ATTACHMENT_MAX_BYTES / MB;
      if (!(SUPPORT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
        setError(t('fileType', { name: file.name }));
        continue;
      }
      if (file.size > SUPPORT_ATTACHMENT_MAX_BYTES) {
        setError(t('fileTooLarge', { name: file.name, mb }));
        continue;
      }
      if (next.length >= SUPPORT_MAX_ATTACHMENTS) {
        setError(t('tooManyFiles', { max: SUPPORT_MAX_ATTACHMENTS }));
        break;
      }
      next.push({
        key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        preview: URL.createObjectURL(file),
      });
    }
    setItems(next);
  };

  const remove = (key: string) => {
    setItems((list) => {
      const gone = list.find((i) => i.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return list.filter((i) => i.key !== key);
    });
  };

  const clear = () => {
    items.forEach((i) => URL.revokeObjectURL(i.preview));
    setItems([]);
  };

  /** Uploads them one by one; returns the attachment ids in order. */
  const upload = async (): Promise<string[]> => {
    const ids: string[] = [];
    for (const i of items) ids.push((await uploadSupportScreenshot(i.file)).id);
    return ids;
  };

  return { items, error, add, remove, clear, upload };
}

export function ScreenshotPicker({
  shots,
  disabled,
}: {
  shots: ReturnType<typeof useScreenshots>;
  disabled?: boolean;
}) {
  const t = useTranslations('support.form');
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const full = shots.items.length >= SUPPORT_MAX_ATTACHMENTS;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {shots.items.map((s) => (
          <div key={s.key} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img
              src={s.preview}
              alt={s.file.name}
              className="size-20 rounded-xl border object-cover"
            />
            <button
              type="button"
              onClick={() => shots.remove(s.key)}
              disabled={disabled}
              aria-label={t('removeScreenshot', { name: s.file.name })}
              className="bg-background absolute -right-2 -top-2 rounded-full border p-1 shadow"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ))}
        {!full && (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus aria-hidden />
            {t('addScreenshot')}
          </Button>
        )}
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={SUPPORT_IMAGE_MIME_TYPES.join(',')}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label={t('addScreenshot')}
          data-testid="support-screenshot-input"
          onChange={(e) => {
            if (e.target.files) shots.add(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        {t('screenshotsHint', {
          max: SUPPORT_MAX_ATTACHMENTS,
          mb: SUPPORT_ATTACHMENT_MAX_BYTES / MB,
        })}
      </p>
      {shots.error && (
        <p role="alert" className="text-destructive text-sm">
          {shots.error}
        </p>
      )}
    </div>
  );
}
