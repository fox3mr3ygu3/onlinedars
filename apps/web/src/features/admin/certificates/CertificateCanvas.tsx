'use client';

import {
  CERTIFICATE_FONTS,
  CERTIFICATE_LINE_HEIGHT,
  certificateBoxStyle,
  type CertificateField,
  certificateFieldId,
  type CertificateLayout,
  fitCertificateText,
} from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils';
import { isMadeByPlatform } from './design';
import { moveField, resizeField } from './field-box';
import type { Box, TextPiece } from './pdf-pieces';

/** CSS pixels per mm: the page is laid out in its real size and then scaled to the screen. */
const PX_PER_MM = 96 / 25.4;

export type CanvasMode = 'move' | 'choose' | 'area';

/** `font-size` → `fontSize`, for React. */
function reactStyle(css: Record<string, string>): CSSProperties {
  return Object.fromEntries(
    Object.entries(css).map(([k, v]) => [
      k.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()),
      v,
    ]),
  );
}

/**
 * The certificate as it will be printed. Fields are laid out with the same styles and the same
 * fitting as in the PDF, at the page's real size; only the whole page is scaled to the screen.
 */
export function CertificateCanvas({
  layout,
  background,
  values,
  names,
  selected,
  mode,
  pieces,
  picked,
  suggested,
  onSelect,
  onChange,
  onPick,
  onArea,
  onSizes,
}: {
  layout: CertificateLayout;
  background: string;
  /** Field id → text shown in it (an image address for the QR code). */
  values: Record<string, string>;
  names: Record<string, string>;
  selected: string | null;
  mode: CanvasMode;
  /** Texts that can be clicked now. */
  pieces: TextPiece[];
  picked: string[];
  suggested: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onChange: (field: CertificateField) => void;
  onPick: (piece: TextPiece) => void;
  onArea: (area: Box) => void;
  /** Field id → the size in pt its text got. */
  onSizes: (sizes: Record<string, number>) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const outer = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [fontsLoaded, setFontsLoaded] = useState(0);
  const [area, setArea] = useState<Box | null>(null);
  const drag = useRef<{ field: CertificateField; px: number; py: number; resize: boolean } | null>(
    null,
  );
  const start = useRef<{ x: number; y: number } | null>(null);
  const { page, fields } = layout;

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth) setScale(el.clientWidth / (page.width * PX_PER_MM));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [page.width]);

  useEffect(() => {
    // Fonts arrive after the first drawing; the text has to be measured again then.
    const loaded = () => setFontsLoaded((n) => n + 1);
    document.fonts?.addEventListener?.('loadingdone', loaded);
    return () => document.fonts?.removeEventListener?.('loadingdone', loaded);
  }, []);

  const boxed = useMemo(() => fields.filter((f) => f.height && f.key !== 'qrCode'), [fields]);
  const report = useRef(onSizes);
  useEffect(() => {
    report.current = onSizes;
  }, [onSizes]);
  useLayoutEffect(() => {
    if (!paper.current) return;
    const sizes = fitCertificateText(paper.current);
    report.current(Object.fromEntries(boxed.map((f, i) => [certificateFieldId(f), sizes[i]!])));
  }, [boxed, values, fontsLoaded, layout.font]);

  const mmPerPx = 1 / (scale * PX_PER_MM);
  const toMm = (e: PointerEvent) => {
    const rect = outer.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * mmPerPx, y: (e.clientY - rect.top) * mmPerPx };
  };

  const startDrag = (e: PointerEvent, field: CertificateField, resize: boolean) => {
    if (mode !== 'move') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { field, px: e.clientX, py: e.clientY, resize };
    onSelect(certificateFieldId(field));
  };
  const onDrag = (e: PointerEvent) => {
    if (!drag.current) return;
    const { field, px, py, resize } = drag.current;
    const dx = (e.clientX - px) * mmPerPx;
    const dy = (e.clientY - py) * mmPerPx;
    // A finger is never quite still: a tap must not move the field.
    if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) < 3) return;
    onChange(
      resize
        ? resizeField(field, field.width + dx, (field.height ?? field.width) + dy, page)
        : moveField(field, field.x + dx, field.y + dy, page, true),
    );
  };
  const endDrag = () => (drag.current = null);

  const onKeyDown = (e: KeyboardEvent, field: CertificateField) => {
    const step = e.shiftKey ? 5 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move || mode !== 'move') return;
    e.preventDefault();
    const [dx, dy] = move;
    onChange(
      e.altKey
        ? resizeField(field, field.width + dx, (field.height ?? field.width) + dy, page)
        : moveField(field, field.x + dx, field.y + dy, page),
    );
  };

  const boxStyle = (b: Box): CSSProperties => ({
    left: `${b.x}mm`,
    top: `${b.y}mm`,
    width: `${b.width}mm`,
    height: `${b.height}mm`,
  });

  return (
    <div
      ref={outer}
      data-testid="certificate-canvas"
      data-mode={mode}
      className={cn(
        'relative w-full overflow-hidden rounded border bg-white bg-[length:100%_100%] bg-no-repeat',
        mode === 'area' && 'cursor-crosshair touch-none',
      )}
      style={{
        aspectRatio: `${page.width} / ${page.height}`,
        backgroundImage: `url("${background}")`,
      }}
    >
      <div
        ref={paper}
        className="absolute left-0 top-0 origin-top-left"
        style={{
          width: `${page.width}mm`,
          height: `${page.height}mm`,
          transform: `scale(${scale})`,
          // Lines and handles keep their size on the screen.
          ['--px' as string]: `${1 / scale}px`,
        }}
      >
        {fields.map((f) => {
          const id = certificateFieldId(f);
          const isSelected = selected === id;
          const isQr = f.key === 'qrCode';
          const style: CSSProperties = isQr
            ? boxStyle({ ...f, height: f.width })
            : f.height
              ? {
                  ...reactStyle(certificateBoxStyle(f, layout.font)),
                  display: 'flex',
                  alignItems: 'center',
                  lineHeight: CERTIFICATE_LINE_HEIGHT,
                }
              : {
                  // Saved before fields had boxes: shown the way it prints.
                  left: `${f.x}mm`,
                  top: `${f.y}mm`,
                  width: `${f.width}mm`,
                  fontFamily: CERTIFICATE_FONTS[layout.font],
                  fontSize: `${f.fontSize}pt`,
                  lineHeight: CERTIFICATE_LINE_HEIGHT,
                  overflowWrap: 'break-word',
                  textAlign: f.align,
                  fontWeight: f.bold ? 700 : 400,
                  textTransform: f.uppercase ? 'uppercase' : 'none',
                  color: f.color,
                };
          return (
            <div
              key={id}
              role="button"
              tabIndex={mode === 'move' ? 0 : -1}
              aria-label={names[id]}
              aria-pressed={isSelected}
              data-field={id}
              {...(f.height && !isQr && { 'data-fit': f.fontSize })}
              onFocus={() => mode === 'move' && onSelect(id)}
              onKeyDown={(e) => onKeyDown(e, f)}
              onPointerDown={(e) => startDrag(e, f, false)}
              onPointerMove={onDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className={cn(
                'absolute select-none outline-dashed [outline-width:var(--px)]',
                mode === 'move' ? 'cursor-move touch-none' : 'pointer-events-none opacity-50',
                isSelected
                  ? 'outline-primary bg-primary/10 z-20 [outline-width:calc(var(--px)*2)]'
                  : 'z-10 outline-slate-400',
              )}
              style={style}
            >
              {isQr ? (
                // eslint-disable-next-line @next/next/no-img-element -- an inline SVG
                <img src={values[id]} alt="" className="block w-full" draggable={false} />
              ) : (
                <div className="w-full flex-none">{values[id]}</div>
              )}
              {isMadeByPlatform(f.key) && (
                <span
                  aria-hidden
                  className="bg-primary/90 absolute bottom-full right-0 rounded-t font-sans font-semibold normal-case leading-none text-white [font-size:calc(var(--px)*9)] [font-style:normal] [padding:calc(var(--px)*3)]"
                >
                  {t('example')}
                </span>
              )}
              {isSelected && mode === 'move' && (f.height || isQr) && (
                <span
                  aria-hidden
                  data-testid="resize-handle"
                  onPointerDown={(e) => startDrag(e, f, true)}
                  onPointerMove={onDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute cursor-nwse-resize touch-none [bottom:calc(var(--px)*-14)] [height:calc(var(--px)*28)] [right:calc(var(--px)*-14)] [width:calc(var(--px)*28)]"
                >
                  <span className="border-primary absolute rounded-sm bg-white [border-width:calc(var(--px)*2)] [inset:calc(var(--px)*8)]" />
                </span>
              )}
            </div>
          );
        })}

        {mode !== 'area' &&
          pieces.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-label={t('pieceLabel', { text: p.text })}
              aria-pressed={picked.includes(p.id)}
              data-piece={p.text}
              onClick={() => onPick(p)}
              className={cn(
                'hover:bg-primary/20 absolute rounded-[1px] outline-dashed [outline-width:var(--px)]',
                mode === 'choose' ? 'outline-primary z-30' : 'z-[5] outline-transparent',
                'hover:outline-primary focus-visible:outline-primary',
                suggested.has(p.id) && 'bg-amber-300/30 outline-amber-500',
                picked.includes(p.id) && 'bg-primary/30 outline-primary',
              )}
              style={boxStyle(p.box)}
            />
          ))}
        {area && (
          <div
            className="border-primary bg-primary/20 pointer-events-none absolute z-40 border-dashed [border-width:calc(var(--px)*2)]"
            style={boxStyle(area)}
          />
        )}
      </div>
      {mode === 'area' && (
        <div
          role="button"
          tabIndex={0}
          aria-label={t('areaLabel')}
          data-testid="certificate-area"
          className="absolute inset-0 z-50 touch-none"
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            onArea({ x: page.width / 2, y: page.height / 2, width: 0, height: 0 });
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            start.current = toMm(e);
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            const { x, y } = toMm(e);
            const s = start.current;
            setArea({
              x: Math.min(s.x, x),
              y: Math.min(s.y, y),
              width: Math.abs(x - s.x),
              height: Math.abs(y - s.y),
            });
          }}
          onPointerUp={() => {
            const s = start.current;
            start.current = null;
            setArea(null);
            if (s) onArea(area ?? { ...s, width: 0, height: 0 });
          }}
          onPointerCancel={() => {
            start.current = null;
            setArea(null);
          }}
        />
      )}
    </div>
  );
}
