'use client';

import { ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type Pdfjs = typeof import('pdfjs-dist');

const PDFJS = '/pdfjs';
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
const DEFAULT_ZOOM = ZOOMS.indexOf(1);
/** Widest a page gets at 100 %, so text lines stay readable on a large screen. */
const MAX_PAGE_WIDTH = 1000;
const GAP = 12;
/** Sharper than this costs a lot of memory on a phone and is hard to see. */
const MAX_PIXEL_RATIO = 2;

let library: Promise<Pdfjs> | null = null;

/** pdf.js is served from /pdfjs (see next.config.ts) and only loaded when a file is opened. */
function loadPdfjs(): Promise<Pdfjs> {
  library ??= (
    import(/* webpackIgnore: true */ `${PDFJS}/pdf.min.mjs` as string) as Promise<Pdfjs>
  ).then(
    (lib) => {
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
      return lib;
    },
    (e: unknown) => {
      library = null; // offline for a moment: the next try loads it again
      throw e;
    },
  );
  return library;
}

/**
 * A PDF drawn page by page. Browsers can't be trusted to show one in a frame: phones download it
 * and our own X-Frame-Options header forbids it. Only pages near the visible part are drawn, so a
 * long file does not fill the memory of a phone.
 */
export function PdfPages({
  url,
  title,
  onError,
  actions,
}: {
  url: string;
  title: string;
  onError: (e: unknown) => void;
  /** Extra toolbar buttons. */
  actions?: ReactNode;
}) {
  const t = useTranslations('lesson.viewer');
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(Math.SQRT2);
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const fail = useRef(onError);
  useEffect(() => {
    fail.current = onError;
  }, [onError]);

  useEffect(() => {
    let stopped = false;
    let destroy: (() => Promise<void>) | undefined;
    void (async () => {
      try {
        const lib = await loadPdfjs();
        if (stopped) return;
        const task = lib.getDocument({
          url,
          cMapUrl: `${PDFJS}/cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${PDFJS}/standard_fonts/`,
          wasmUrl: `${PDFJS}/wasm/`,
        });
        destroy = () => task.destroy();
        const doc = await task.promise;
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (stopped) return;
        setRatio(first.height / first.width);
        setPdf(doc);
      } catch (e) {
        if (!stopped) fail.current(e);
      }
    })();
    return () => {
      stopped = true;
      void destroy?.();
    };
  }, [url]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pages = pdf?.numPages ?? 0;
  const pageWidth = Math.floor(
    Math.min(Math.max(width - 2 * GAP, 0), MAX_PAGE_WIDTH) * (ZOOMS[zoom] ?? 1),
  );

  const pageElements = () =>
    Array.from(scroller.current?.querySelectorAll<HTMLElement>('[data-page]') ?? []);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    // The page that covers the point a third of the way down is the one being read.
    const line = el.scrollTop + el.clientHeight / 3;
    const before = pageElements().filter((p) => p.offsetTop <= line);
    setCurrent(Math.max(before.length, 1));
  };

  const goTo = (page: number) => {
    const target = pageElements()[page - 1];
    if (target) scroller.current?.scrollTo({ top: target.offsetTop - GAP });
  };

  /** Zooming keeps the same page in view. */
  const changeZoom = (step: 1 | -1) => {
    const page = current;
    setZoom((z) => Math.min(Math.max(z + step, 0), ZOOMS.length - 1));
    requestAnimationFrame(() => goTo(page));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="pdf-viewer" data-pages={pages}>
      <div className="bg-card flex flex-wrap items-center justify-between gap-1 border-b px-2 py-1.5">
        <div className="flex items-center">
          <ToolButton
            label={t('prevPage')}
            disabled={current <= 1}
            onClick={() => goTo(current - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </ToolButton>
          <span className="min-w-14 text-center text-sm tabular-nums" data-testid="pdf-page">
            {pages ? t('pageOf', { page: current, pages }) : '…'}
          </span>
          <ToolButton
            label={t('nextPage')}
            disabled={current >= pages}
            onClick={() => goTo(current + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </ToolButton>
        </div>
        <div className="flex items-center">
          <ToolButton label={t('zoomOut')} disabled={zoom === 0} onClick={() => changeZoom(-1)}>
            <ZoomOut aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label={t('zoomIn')}
            disabled={zoom === ZOOMS.length - 1}
            onClick={() => changeZoom(1)}
          >
            <ZoomIn aria-hidden="true" />
          </ToolButton>
          {actions}
        </div>
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        // Focusable, so the arrow keys scroll the file.
        tabIndex={0}
        role="region"
        aria-label={title}
        className="bg-muted focus-visible:ring-ring relative min-h-0 flex-1 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        {pdf && pageWidth > 0 ? (
          <div
            className="mx-auto flex w-max min-w-full flex-col items-center"
            style={{ gap: GAP, padding: GAP }}
          >
            {Array.from({ length: pages }, (_, i) => (
              <PdfPage
                key={i}
                pdf={pdf}
                number={i + 1}
                width={pageWidth}
                defaultRatio={ratio}
                root={scroller}
                label={t('page', { page: i + 1 })}
              />
            ))}
          </div>
        ) : (
          <div
            role="status"
            className="text-muted-foreground flex size-full items-center justify-center gap-2"
          >
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            {t('loading')}
          </div>
        )}
      </div>
    </div>
  );
}

export function ToolButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function PdfPage({
  pdf,
  number,
  width,
  defaultRatio,
  root,
  label,
}: {
  pdf: PDFDocumentProxy;
  number: number;
  width: number;
  defaultRatio: number;
  root: React.RefObject<HTMLDivElement | null>;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(defaultRatio);
  const [page, setPage] = useState<PDFPageProxy | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setNear(entries.at(-1)!.isIntersecting), {
      root: root.current,
      rootMargin: '800px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || page) return;
    let stopped = false;
    pdf.getPage(number).then(
      (p) => {
        if (stopped) return;
        const v = p.getViewport({ scale: 1 });
        setRatio(v.height / v.width);
        setPage(p);
      },
      () => undefined, // the file was closed meanwhile, or one page is broken: it stays blank
    );
    return () => {
      stopped = true;
    };
  }, [near, page, pdf, number]);

  // A new canvas per drawing: pdf.js refuses to draw twice on one that is still in use.
  const draw = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || !page) return;
      const ratioPx = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      const scale = (width / page.getViewport({ scale: 1 }).width) * ratioPx;
      const viewport = page.getViewport({ scale });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = page.render({ canvas, viewport });
      task.promise.then(
        () => canvas.setAttribute('data-drawn', 'true'),
        () => undefined, // cancelled: the page was scrolled away or resized
      );
      return () => {
        task.cancel();
        // Frees the bitmap now; Safari keeps it until the garbage collector runs.
        canvas.width = 0;
        canvas.height = 0;
      };
    },
    [page, width],
  );

  return (
    <div
      ref={box}
      data-page={number}
      className="shrink-0 bg-white shadow"
      style={{ width, height: Math.round(width * ratio) }}
    >
      {near && page ? (
        <canvas key={width} ref={draw} role="img" aria-label={label} className="block size-full" />
      ) : null}
    </div>
  );
}
