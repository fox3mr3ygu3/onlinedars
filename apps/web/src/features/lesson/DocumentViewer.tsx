'use client';

import { DocumentKind, DocumentState } from '@onlinedars/shared';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Download, FileText, Loader2, Maximize2, Minimize2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { isApiError } from '@/lib/api/client';
import type { LessonMaterialView } from '@/lib/api/learning-types';
import { getDocumentStatus } from '@/lib/api/media';
import { cn } from '@/lib/utils';
import { formatBytes } from './content';
import { PdfPages, ToolButton } from './PdfPages';
import { useMediaSession } from './use-media-session';

/** How often to ask whether an Office file has been converted, and when to stop asking. */
const POLL_MS = 2_000;
const MAX_POLLS = 120;

/**
 * A lesson file that opens inside the platform: PDF, images and text as they are, Word /
 * PowerPoint / Excel as a PDF the server makes. The file is loaded with the media cookie, so the
 * server checks access on every request, exactly like a private video.
 */
export function DocumentViewer({
  material: m,
  defaultOpen = false,
}: {
  material: LessonMaterialView;
  defaultOpen?: boolean;
}) {
  const t = useTranslations('lesson');
  const [open, setOpen] = useState(defaultOpen);
  const title = m.title ?? t('file');
  return (
    <div className="overflow-hidden rounded-lg border" data-testid="document">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <FileText className="text-primary size-6 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          {m.sizeBytes ? (
            <span className="text-muted-foreground text-xs">{formatBytes(m.sizeBytes)}</span>
          ) : null}
        </span>
        <span className="flex items-center gap-1">
          <DownloadLink url={m.fileUrl} />
          <Button
            type="button"
            size="sm"
            variant={open ? 'outline' : 'default'}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? t('viewer.close') : t('viewer.open')}
          </Button>
        </span>
      </div>
      {open && m.documentUrl ? (
        <OpenDocument id={m.id} url={m.documentUrl} title={title} fileUrl={m.fileUrl} />
      ) : null}
    </div>
  );
}

function DownloadLink({ url, labelled = false }: { url: string | null; labelled?: boolean }) {
  const t = useTranslations('lesson.viewer');
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return (
    <Button asChild size={labelled ? 'sm' : 'icon'} variant={labelled ? 'outline' : 'ghost'}>
      <a
        href={url}
        download
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('download')}
        title={t('download')}
      >
        <Download aria-hidden="true" />
        {labelled ? t('download') : null}
      </a>
    </Button>
  );
}

function OpenDocument({
  id,
  url,
  title,
  fileUrl,
}: {
  id: string;
  url: string;
  title: string;
  fileUrl: string | null;
}) {
  const t = useTranslations('lesson.viewer');
  const session = useMediaSession(true);
  const [expanded, setExpanded] = useState(false);
  const [broken, setBroken] = useState(false);

  const status = useQuery({
    queryKey: ['media', 'document', id],
    queryFn: async () => {
      try {
        return await getDocumentStatus(id);
      } catch (e) {
        // The cookie ran out while the tab slept: renew it and ask once more.
        if (isApiError(e) && e.status === 401 && (await session.renew())) {
          return getDocumentStatus(id);
        }
        throw e;
      }
    },
    enabled: session.status !== 'pending',
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (q) =>
      q.state.data?.state === DocumentState.PREPARING && q.state.dataUpdateCount < MAX_POLLS
        ? POLL_MS
        : false,
  });

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  const data = status.data;
  const denied =
    isApiError(status.error) && (status.error.status === 401 || status.error.status === 403);
  const expandButton = (
    <ToolButton
      label={expanded ? t('collapse') : t('expand')}
      onClick={() => setExpanded((x) => !x)}
    >
      {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
    </ToolButton>
  );

  let body: ReactNode;
  if (denied) {
    body = <Message icon="error">{t('forbidden')}</Message>;
  } else if (broken || status.isError || data?.state === DocumentState.FAILED) {
    body = (
      <Message icon="error" action={<DownloadLink url={fileUrl} labelled />}>
        {t('failed')}
        <Button
          type="button"
          size="sm"
          variant="link"
          onClick={() => {
            setBroken(false);
            void status.refetch();
          }}
        >
          {t('retry')}
        </Button>
      </Message>
    );
  } else if (!data) {
    body = <Message icon="loading">{t('loading')}</Message>;
  } else if (data.state === DocumentState.PREPARING) {
    body = (
      <Message icon="loading" action={<DownloadLink url={fileUrl} labelled />}>
        {t('preparing')}
      </Message>
    );
  } else if (data.kind === DocumentKind.PDF) {
    body = (
      <PdfPages url={url} title={title} onError={() => setBroken(true)} actions={expandButton} />
    );
  } else {
    body = (
      <>
        <div className="bg-card flex justify-end border-b px-2 py-1.5">{expandButton}</div>
        {data.kind === DocumentKind.IMAGE ? (
          <div className="bg-muted min-h-0 flex-1 overflow-auto p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={title}
              onError={() => setBroken(true)}
              className="mx-auto max-w-full"
            />
          </div>
        ) : (
          <TextFile url={url} title={title} onError={() => setBroken(true)} />
        )}
      </>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col border-t',
        expanded ? 'bg-background fixed inset-0 z-[60] border-t-0' : 'h-[75vh] max-h-[900px]',
      )}
      data-testid="document-body"
      data-expanded={expanded}
    >
      {expanded ? (
        <div className="bg-card flex items-center justify-between gap-3 border-b px-3 py-1.5">
          <p className="truncate font-medium">{title}</p>
          <ToolButton label={t('collapse')} onClick={() => setExpanded(false)}>
            <X aria-hidden="true" />
          </ToolButton>
        </div>
      ) : null}
      {body}
    </div>
  );
}

function Message({
  icon,
  action,
  children,
}: {
  icon: 'loading' | 'error';
  action?: ReactNode;
  children: ReactNode;
}) {
  const Icon = icon === 'loading' ? Loader2 : AlertCircle;
  return (
    <div
      role={icon === 'loading' ? 'status' : 'alert'}
      className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <Icon
        className={cn('size-7', icon === 'loading' ? 'animate-spin' : 'text-destructive')}
        aria-hidden="true"
      />
      <div className="max-w-sm">{children}</div>
      {action}
    </div>
  );
}

/** Text files come from Windows PCs too: UTF-8 when it is valid, else Cyrillic windows-1251. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1251').decode(bytes);
  }
}

function TextFile({ url, title, onError }: { url: string; title: string; onError: () => void }) {
  const t = useTranslations('lesson.viewer');
  const text = useQuery({
    queryKey: ['media', 'text', url],
    queryFn: async () => {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      return decodeText(await res.arrayBuffer());
    },
    retry: 1,
    gcTime: 0,
  });
  const { isError } = text;
  useEffect(() => {
    if (isError) onError();
  }, [isError, onError]);
  if (text.data === undefined) return <Message icon="loading">{t('loading')}</Message>;
  return (
    <pre
      tabIndex={0}
      aria-label={title}
      className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 text-sm"
    >
      {text.data}
    </pre>
  );
}
