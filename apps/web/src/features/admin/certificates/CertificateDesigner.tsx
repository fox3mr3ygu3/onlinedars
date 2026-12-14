'use client';

import {
  CERTIFICATE_FIELD_KEYS,
  CERTIFICATE_FONTS,
  CERTIFICATE_LINE_HEIGHT,
  CERTIFICATE_QR_MIN_MM,
  CERTIFICATE_REQUIRED_FIELDS,
  type CertificateField,
  type CertificateFieldKey,
  type CertificateLayout,
  defaultCertificateFields,
  UploadPurpose,
} from '@onlinedars/shared';
import { FileUp, Loader2, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadFile } from '@/lib/api/admin/content';
import { cn } from '@/lib/utils';
import { CheckboxField, Field, NativeSelect, Section } from '../common/ui';
import { useApiErrorMessage } from '../common/useApiErrorMessage';
import { CERTIFICATE_FILE_TYPES, readCertificateFile } from './certificate-file';
import type { PreviewData } from './preview';

const PT_TO_MM = 25.4 / 72;
/** A box dragged this close to the middle of the page jumps exactly onto it. */
const SNAP_MM = 1.5;

const round = (n: number) => Math.round(n * 10) / 10;
const isRequired = (key: CertificateFieldKey) =>
  (CERTIFICATE_REQUIRED_FIELDS as readonly string[]).includes(key);

/** Keeps a moved field on the page. */
export function moveField(
  field: CertificateField,
  x: number,
  y: number,
  page: CertificateLayout['page'],
  snap = false,
): CertificateField {
  const middle = (page.width - field.width) / 2;
  const left = snap && Math.abs(x - middle) < SNAP_MM ? middle : x;
  const height = field.key === 'qrCode' ? field.width : field.fontSize * PT_TO_MM;
  const clamp = (n: number, max: number) => round(Math.min(Math.max(n, 0), Math.max(max, 0)));
  return {
    ...field,
    x: clamp(left, page.width - field.width),
    y: clamp(y, page.height - height),
  };
}

/** Upload a PDF, drag the fields into place. The platform prints the rest for each student. */
export function CertificateDesigner({
  layout,
  background,
  sample,
  error,
  onChange,
}: {
  layout: CertificateLayout;
  background: string;
  sample: PreviewData;
  error?: string;
  onChange: (layout: CertificateLayout, background: string) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const errMsg = useApiErrorMessage();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<CertificateFieldKey>('fullName');
  const { page, fields } = layout;
  const field = fields.find((f) => f.key === selected);

  const setFields = (next: CertificateField[]) => onChange({ ...layout, fields: next }, background);
  const patch = (change: Partial<CertificateField>) =>
    setFields(fields.map((f) => (f.key === selected ? { ...f, ...change } : f)));

  const toggle = (key: CertificateFieldKey, shown: boolean) => {
    if (!shown) return setFields(fields.filter((f) => f.key !== key));
    const defaults = defaultCertificateFields(page);
    const added: CertificateField = defaults.find((f) => f.key === key) ?? {
      ...defaults.find((f) => f.key === 'issueDate')!,
      key,
      y: round(page.height * 0.65),
    };
    setFields([...fields, added]);
    setSelected(key);
  };

  const readFile = async (file: File) => {
    setBusy(true);
    try {
      let read: Awaited<ReturnType<typeof readCertificateFile>>;
      try {
        read = await readCertificateFile(file);
      } catch {
        toast.error(t('fileFailed'));
        return;
      }
      const { url } = await uploadFile(read.image, UploadPurpose.IMAGE);
      const isSamePage = read.page.width === page.width && read.page.height === page.height;
      // A new version of the same design keeps the places the admin chose.
      const next =
        background && isSamePage ? fields : fieldsFor(read.page, background ? fields : []);
      onChange({ ...layout, page: read.page, fields: next }, url);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title={t('file')}>
        <div className="grid gap-3">
          <p className="text-muted-foreground text-sm">{t('fileHint')}</p>
          <input
            ref={input}
            type="file"
            accept={CERTIFICATE_FILE_TYPES.join(',')}
            className="sr-only"
            aria-label={t('file')}
            data-testid="certificate-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void readFile(file);
            }}
          />
          <div>
            <Button type="button" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <FileUp aria-hidden />}
              {busy ? t('readingFile') : background ? t('replaceFile') : t('chooseFile')}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <p className="bg-tint flex items-start gap-2 rounded-xl p-3 text-sm">
            <ShieldCheck className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
            {t('uniqueHint')}
          </p>
        </div>
      </Section>

      <Section title={t('place')}>
        {background ? (
          <div className="grid gap-5">
            <p className="text-muted-foreground text-sm">{t('placeHint')}</p>
            <Canvas
              layout={layout}
              background={background}
              sample={sample}
              selected={selected}
              onSelect={setSelected}
              onMove={(next) => setFields(fields.map((f) => (f.key === next.key ? next : f)))}
            />
            <div className="grid gap-6 sm:grid-cols-2">
              <fieldset className="grid content-start gap-2">
                <legend className="mb-2 text-sm font-semibold">{t('shown')}</legend>
                {CERTIFICATE_FIELD_KEYS.map((key) => (
                  <CheckboxField
                    key={key}
                    label={t(`fieldNames.${key}`)}
                    hint={isRequired(key) ? t('alwaysShown') : undefined}
                    checked={fields.some((f) => f.key === key)}
                    disabled={isRequired(key)}
                    onChange={(e) => toggle(key, e.target.checked)}
                  />
                ))}
                <Field label={t('font')} className="mt-2">
                  {(id) => (
                    <NativeSelect
                      id={id}
                      value={layout.font}
                      onChange={(e) =>
                        onChange(
                          { ...layout, font: e.target.value as CertificateLayout['font'] },
                          background,
                        )
                      }
                    >
                      <option value="serif">{t('fontSerif')}</option>
                      <option value="sans">{t('fontSans')}</option>
                    </NativeSelect>
                  )}
                </Field>
              </fieldset>
              {field && <FieldSettings key={field.key} field={field} page={page} onPatch={patch} />}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="text-muted-foreground hover:border-primary hover:text-primary flex min-h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-sm"
          >
            <FileUp className="size-8" aria-hidden />
            {busy ? t('readingFile') : t('noFile')}
          </button>
        )}
      </Section>
    </>
  );
}

/** The default places for a page; fields the admin had added or removed stay so. */
function fieldsFor(
  page: CertificateLayout['page'],
  previous: CertificateField[],
): CertificateField[] {
  const defaults = defaultCertificateFields(page);
  if (previous.length === 0) return defaults;
  return previous.map(
    (f) =>
      defaults.find((d) => d.key === f.key) ?? moveField(f, f.x, round(page.height * 0.65), page),
  );
}

function Canvas({
  layout,
  background,
  sample,
  selected,
  onSelect,
  onMove,
}: {
  layout: CertificateLayout;
  background: string;
  sample: PreviewData;
  selected: CertificateFieldKey;
  onSelect: (key: CertificateFieldKey) => void;
  onMove: (field: CertificateField) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ field: CertificateField; px: number; py: number } | null>(null);
  const { page } = layout;
  const percent = (mm: number, of: number) => `${(mm / of) * 100}%`;

  const onPointerMove = (e: PointerEvent) => {
    const width = box.current?.clientWidth;
    if (!drag.current || !width) return;
    const { field, px, py } = drag.current;
    const mm = page.width / width;
    const x = field.x + (e.clientX - px) * mm;
    onMove(moveField(field, x, field.y + (e.clientY - py) * mm, page, true));
  };

  const onKeyDown = (e: KeyboardEvent, field: CertificateField) => {
    const step = e.shiftKey ? 5 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    onMove(moveField(field, field.x + move[0], field.y + move[1], page));
  };

  return (
    <div
      ref={box}
      data-testid="certificate-canvas"
      className="relative w-full overflow-hidden rounded border bg-white bg-[length:100%_100%] bg-no-repeat [container-type:inline-size]"
      style={{
        aspectRatio: `${page.width} / ${page.height}`,
        backgroundImage: `url("${background}")`,
        fontFamily: CERTIFICATE_FONTS[layout.font],
      }}
    >
      {layout.fields.map((f) => (
        <div
          key={f.key}
          role="button"
          tabIndex={0}
          aria-label={t(`fieldNames.${f.key}`)}
          aria-pressed={selected === f.key}
          data-field={f.key}
          onFocus={() => onSelect(f.key)}
          onKeyDown={(e) => onKeyDown(e, f)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            drag.current = { field: f, px: e.clientX, py: e.clientY };
            onSelect(f.key);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          className={cn(
            'absolute cursor-move touch-none select-none break-words outline-dashed outline-1',
            selected === f.key
              ? 'outline-primary bg-primary/10 z-10 outline-2'
              : 'outline-slate-400',
          )}
          style={{
            left: percent(f.x, page.width),
            top: percent(f.y, page.height),
            width: percent(f.width, page.width),
            // cqw = 1 % of the canvas width, so text scales with it like on paper.
            fontSize: `${((f.fontSize * PT_TO_MM) / page.width) * 100}cqw`,
            lineHeight: CERTIFICATE_LINE_HEIGHT,
            textAlign: f.align,
            fontWeight: f.bold ? 700 : 400,
            textTransform: f.uppercase ? 'uppercase' : 'none',
            color: f.color,
          }}
        >
          {f.key === 'qrCode' ? (
            // eslint-disable-next-line @next/next/no-img-element -- an inline SVG
            <img src={sample.qrCode} alt="" className="block w-full" draggable={false} />
          ) : (
            sample[f.key]
          )}
        </div>
      ))}
    </div>
  );
}

function FieldSettings({
  field,
  page,
  onPatch,
}: {
  field: CertificateField;
  page: CertificateLayout['page'];
  onPatch: (change: Partial<CertificateField>) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const isQr = field.key === 'qrCode';
  const resize = (width: number) => {
    const next = moveField({ ...field, width }, field.x, field.y, page);
    onPatch({ width, x: next.x, y: next.y });
  };
  return (
    <div className="bg-tint/60 grid content-start gap-3 rounded-2xl p-4">
      <p className="text-sm font-semibold">
        {t('selected', { field: t(`fieldNames.${field.key}`) })}
      </p>
      <NumberField
        label={isQr ? t('qrSize') : t('width')}
        value={field.width}
        min={isQr ? CERTIFICATE_QR_MIN_MM : 5}
        max={isQr ? Math.min(page.width, page.height) : page.width}
        onChange={resize}
      />
      {!isQr && (
        <>
          <NumberField
            label={t('size')}
            value={field.fontSize}
            min={4}
            max={200}
            onChange={(fontSize) => onPatch({ fontSize })}
          />
          <Field label={t('align')}>
            {(id) => (
              <NativeSelect
                id={id}
                value={field.align}
                onChange={(e) => onPatch({ align: e.target.value as CertificateField['align'] })}
              >
                <option value="left">{t('alignLeft')}</option>
                <option value="center">{t('alignCenter')}</option>
                <option value="right">{t('alignRight')}</option>
              </NativeSelect>
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <CheckboxField
              label={t('bold')}
              checked={field.bold}
              onChange={(e) => onPatch({ bold: e.target.checked })}
            />
            <CheckboxField
              label={t('uppercase')}
              checked={field.uppercase}
              onChange={(e) => onPatch({ uppercase: e.target.checked })}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="color"
                value={field.color}
                onChange={(e) => onPatch({ color: e.target.value })}
                className="h-8 w-10 rounded border"
              />
              {t('color')}
            </label>
          </div>
        </>
      )}
    </div>
  );
}

/** Keeps what is being typed; only numbers in range reach the certificate. */
function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  return (
    <Field label={label}>
      {(id) => (
        <Input
          id={id}
          type="number"
          min={min}
          max={max}
          step="any"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = e.target.valueAsNumber;
            if (n >= min && n <= max) onChange(round(n));
          }}
          onBlur={() => setText(String(value))}
        />
      )}
    </Field>
  );
}
