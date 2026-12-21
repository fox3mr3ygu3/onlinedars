'use client';

import './certificate-fonts';
import {
  CERTIFICATE_OWN_TEXT,
  CERTIFICATE_READABLE_PT,
  type CertificateField,
  certificateFieldId,
} from '@onlinedars/shared';
import { FileUp, Info, Loader2, type LucideIcon, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CheckboxField, Section } from '../common/ui';
import { type CanvasMode, CertificateCanvas } from './CertificateCanvas';
import {
  CERTIFICATE_FILE_TYPES,
  CertificateFileError,
  type CertificateSource,
} from './certificate-file';
import {
  type CertificateDesign,
  designRows,
  dropField,
  fieldById,
  type FieldRow,
  isMadeByPlatform,
  isRequiredField,
  putField,
  unfinishedRows,
} from './design';
import { boxOf, fieldFromArea, fieldFromText, newBox, overlaps } from './field-box';
import { FieldRows, type RowState } from './FieldRows';
import { isTaken, mergePieces, removedGlyphs, type TextPiece } from './pdf-pieces';
import type { PreviewData } from './preview';
import { suggestFields } from './suggest';

type Choosing = { id: string; mode: 'text' | 'words' | 'area'; picked: string[] };

/**
 * The certificate beside a form with its fields. The admin connects each field to a text on the
 * certificate by clicking it; the text gives way to the field, which takes over its style.
 */
export function CertificateDesigner({
  design,
  background,
  source,
  isOpening,
  sample,
  error,
  showMissing,
  onDesign,
  onFile,
}: {
  design: CertificateDesign;
  background: string;
  source: CertificateSource | null;
  isOpening: boolean;
  sample: PreviewData;
  error?: string;
  /** After a refused save: mark the rows that are not finished. */
  showMissing: boolean;
  onDesign: (update: (d: CertificateDesign) => CertificateDesign) => void;
  onFile: (file: File) => Promise<{ source: CertificateSource | null }>;
}) {
  const t = useTranslations('admin.certificates.design');
  const ts = useTranslations('admin.certificates.sample');
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  /** A text clicked before its field was chosen. */
  const [loose, setLoose] = useState<TextPiece | null>(null);
  const [samples, setSamples] = useState<Record<string, string>>({});
  const [isLong, setIsLong] = useState(false);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [isPicture, setIsPicture] = useState(false);
  /** Fields that were switched off, in case they come back. */
  const switchedOff = useRef(new Map<string, CertificateField>());

  const { page, fields } = design.layout;
  const rows = useMemo(() => designRows(design), [design]);
  const rowOf = (id: string) => rows.find((r) => r.id === id)!;
  const pieces = useMemo(() => source?.pieces ?? [], [source]);
  const suggestions = useMemo(() => suggestFields(pieces), [pieces]);
  const removed = useMemo(() => removedGlyphs(fields), [fields]);
  const freePieces = useMemo(() => pieces.filter((p) => !isTaken(p, removed)), [pieces, removed]);
  const open = suggestions.filter(
    (s) => design.on.includes(s.key) && !fieldById(design, s.key) && !isTaken(s.piece, removed),
  );
  const suggestionFor = (id: string) => open.find((s) => s.key === id)?.piece;

  const names = useMemo(() => {
    let own = 0;
    return Object.fromEntries(
      rows.map((r) => [
        r.id,
        r.key === CERTIFICATE_OWN_TEXT
          ? t('ownTextName', { number: ++own })
          : t(`fieldNames.${r.key}`),
      ]),
    );
  }, [rows, t]);

  const values = useMemo(() => {
    const long: Record<string, string> = isLong
      ? { fullName: ts('longFullName'), courseTitle: ts('longCourseTitle') }
      : {};
    return Object.fromEntries(
      rows.map((r) => {
        if (r.key === CERTIFICATE_OWN_TEXT) return [r.id, r.text?.trim() || t('ownTextEmpty')];
        if (isMadeByPlatform(r.key)) return [r.id, sample[r.key]];
        return [r.id, long[r.id] ?? (samples[r.id] || sample[r.key])];
      }),
    );
  }, [rows, isLong, sample, samples, t, ts]);

  // ---------- placing ----------

  const setOwnText = (ownId: string, text: string) =>
    onDesign((d) => ({
      ...d,
      ownTexts: d.ownTexts.map((o) => (o.id === ownId ? { ...o, text } : o)),
    }));

  const place = (row: FieldRow, make: (d: CertificateDesign) => CertificateField) => {
    onDesign((d) => putField(d, make(d)));
    setSelected(row.id);
    setChoosing(null);
    setLoose(null);
  };

  const placeOnText = (row: FieldRow, piece: TextPiece) => {
    // "A. Karimov" in the design becomes the own text, unless one is typed already.
    const text = row.key === CERTIFICATE_OWN_TEXT ? row.text?.trim() || piece.text : undefined;
    if (text) setOwnText(row.ownId!, text);
    const shared = new Set(open.filter((s) => s.key !== row.id).map((s) => s.piece.id));
    const base = { key: row.key, ...(row.ownId && { id: row.ownId, text }) };
    place(row, (d) => fieldFromText(base, piece, pieces, shared, d.layout.fields, page));
  };

  const startChoosing = (row: FieldRow) => {
    setSelected(row.id);
    setLoose(null);
    // A QR code is no text, and a scan has none to click.
    const mode = row.key === 'qrCode' || pieces.length === 0 ? 'area' : 'text';
    setChoosing({ id: row.id, mode, picked: [] });
    preview.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };

  /** On an empty place, ready to be dragged; no text of the design is used up. */
  const freeBox = (base: Parameters<typeof newBox>[0]) =>
    newBox(base, [...fields.map(boxOf), ...freePieces.map((p) => p.box)], page);

  const toggle = (row: FieldRow, on: boolean) => {
    setChoosing(null);
    if (!on) {
      const field = fieldById(design, row.id);
      if (field) switchedOff.current.set(row.id, field);
      if (selected === row.id) setSelected(null);
      onDesign((d) => ({
        ...dropField(d, row.id),
        on: d.on.filter((id) => id !== row.id),
        ownTexts: d.ownTexts.filter((o) => o.id !== row.ownId),
      }));
      return;
    }
    const before = switchedOff.current.get(row.id);
    const canReturn = before && !isTaken({ from: before.from ?? [] }, removed);
    if (canReturn) onDesign((d) => putField(d, before));
    // Designs seldom have a place for it, so it comes with a box of its own.
    else if (row.key === 'serialNumber') onDesign((d) => putField(d, freeBox({ key: row.key })));
    else onDesign((d) => ({ ...d, on: [...d.on, row.id] }));
    setSelected(row.id);
  };

  const addOwnText = () => {
    let n = 1;
    while (design.ownTexts.some((o) => o.id === `t${n}`)) n++;
    const id = `t${n}`;
    const box = freeBox({ key: CERTIFICATE_OWN_TEXT, id, text: '' });
    onDesign((d) => putField({ ...d, ownTexts: [...d.ownTexts, { id, text: '' }] }, box));
    setSelected(certificateFieldId(box));
    setChoosing(null);
    setLoose(null);
  };

  const readFile = async (file: File) => {
    setBusy(true);
    try {
      const read = await onFile(file);
      setIsPicture(!read.source);
      setSelected(null);
      setChoosing(null);
      setLoose(null);
      switchedOff.current.clear();
    } catch (e) {
      toast.error(e instanceof CertificateFileError ? t(`fileErrors.${e.code}`) : t('fileFailed'));
    } finally {
      setBusy(false);
    }
  };

  // While choosing again for a placed field, its own old text can be clicked too.
  const clickable = useMemo(() => {
    if (!choosing) return freePieces;
    const others = removedGlyphs(fields.filter((f) => certificateFieldId(f) !== choosing.id));
    return pieces
      .flatMap((p) => (choosing.mode === 'words' && p.words.length > 1 ? p.words : [p]))
      .filter((p) => !isTaken(p, others));
  }, [choosing, fields, freePieces, pieces]);

  const pick = (piece: TextPiece) => {
    if (!choosing) return setLoose(piece);
    if (choosing.mode === 'text') return placeOnText(rowOf(choosing.id), piece);
    const { picked } = choosing;
    setChoosing({
      ...choosing,
      picked: picked.includes(piece.id)
        ? picked.filter((id) => id !== piece.id)
        : [...picked, piece.id],
    });
  };

  // ---------- rows ----------

  const unfinished = new Set(showMissing ? unfinishedRows(design).map((r) => r.id) : []);
  const warningsOf = (row: FieldRow, field: CertificateField | undefined): string[] => {
    const warnings: string[] = [];
    if (unfinished.has(row.id)) {
      warnings.push(field ? t('warnings.noText') : t('warnings.notPlaced'));
    }
    if (!field) return warnings;
    const size = sizes[row.id];
    if (size !== undefined && size < CERTIFICATE_READABLE_PT) {
      warnings.push(t('warnings.small', { size }));
    }
    const box = boxOf(field);
    if (
      fields.some((f) => f !== field && overlaps(box, boxOf(f))) ||
      freePieces.some((p) => overlaps(box, p.box, 1))
    ) {
      warnings.push(t('warnings.overlap'));
    }
    return warnings;
  };
  const sampleOf = (row: FieldRow) => {
    if (row.key === CERTIFICATE_OWN_TEXT) return '';
    if (row.key === 'serialNumber') return sample.serialNumber;
    if (isMadeByPlatform(row.key)) return sample.certificateId;
    return samples[row.id] ?? sample[row.key];
  };
  const rowStates: RowState[] = rows.map((row) => {
    const field = fieldById(design, row.id);
    return {
      row,
      field,
      name: names[row.id]!,
      isOn:
        row.key === CERTIFICATE_OWN_TEXT || isRequiredField(row.key) || design.on.includes(row.id),
      suggestion: suggestionFor(row.id)?.text,
      sample: sampleOf(row),
      warnings: warningsOf(row, field),
      isMissing: unfinished.has(row.id),
    };
  });

  const canvasMode: CanvasMode = !choosing ? 'move' : choosing.mode === 'area' ? 'area' : 'choose';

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
          {source && source.pageCount > 1 && <Note>{t('firstPageOnly')}</Note>}
          {(isPicture || (source && pieces.length === 0)) && <Note>{t('noText')}</Note>}
          {!source && !isOpening && design.layout.pdfUrl && <Note>{t('reopenFailed')}</Note>}
          <Note icon={ShieldCheck}>{t('uniqueHint')}</Note>
        </div>
      </Section>

      <Section title={t('place')}>
        {background ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div ref={preview} className="grid min-w-0 scroll-mt-24 gap-3 lg:sticky lg:top-24">
              <div aria-live="polite" className="text-sm">
                {choosing ? (
                  <ChoosingBar
                    name={names[choosing.id]!}
                    choosing={choosing}
                    hasText={pieces.length > 0 && choosing.id !== 'qrCode'}
                    onMode={(mode) => setChoosing({ ...choosing, mode, picked: [] })}
                    onUse={() => {
                      const words = clickable.filter((p) => choosing.picked.includes(p.id));
                      const merged = mergePieces(words);
                      if (merged) placeOnText(rowOf(choosing.id), merged);
                    }}
                  />
                ) : loose ? (
                  <div className="bg-tint grid gap-2 rounded-xl p-3">
                    <p className="break-words">{t('whichField', { text: loose.text })}</p>
                    <div className="flex flex-wrap gap-2">
                      {rowStates
                        .filter((r) => r.isOn && !r.field && r.row.key !== 'qrCode')
                        .map(({ row, name }) => (
                          <Button
                            key={row.id}
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => placeOnText(row, loose)}
                          >
                            {name}
                          </Button>
                        ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setLoose(null)}
                      >
                        {t('cancelChoose')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    {isOpening ? t('openingFile') : t('placeHint')}
                  </p>
                )}
              </div>
              <CertificateCanvas
                layout={design.layout}
                background={background}
                values={values}
                names={names}
                selected={selected}
                mode={canvasMode}
                pieces={clickable}
                picked={choosing?.picked ?? (loose ? [loose.id] : [])}
                suggested={new Set(open.map((s) => s.piece.id))}
                onSelect={setSelected}
                onChange={(field) => onDesign((d) => putField(d, field))}
                onPick={pick}
                onArea={(area) => {
                  const row = rowOf(choosing!.id);
                  const base = {
                    key: row.key,
                    ...(row.ownId && { id: row.ownId, text: row.text }),
                  };
                  place(row, (d) => fieldFromArea(base, area, fieldById(d, row.id), page));
                }}
                onSizes={(next) =>
                  setSizes((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
                }
              />
              <CheckboxField
                label={t('longText')}
                hint={t('longTextHint')}
                checked={isLong}
                onChange={(e) => setIsLong(e.target.checked)}
              />
            </div>
            <FieldRows
              rows={rowStates}
              layout={design.layout}
              selected={selected}
              choosing={choosing?.id ?? null}
              canPlace={!isOpening}
              onSelect={setSelected}
              onToggle={toggle}
              onChoose={startChoosing}
              onCancel={() => setChoosing(null)}
              onAccept={(row) => placeOnText(row, suggestionFor(row.id)!)}
              onSample={(id, value) => setSamples((s) => ({ ...s, [id]: value }))}
              onOwnText={setOwnText}
              onAddOwnText={addOwnText}
              onChange={(field) => onDesign((d) => putField(d, field))}
            />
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

function Note({ icon: Icon = Info, children }: { icon?: LucideIcon; children: string }) {
  return (
    <p className="bg-tint flex items-start gap-2 rounded-xl p-3 text-sm">
      <Icon className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

/** What to do now, and the other ways to do it. */
function ChoosingBar({
  name,
  choosing,
  hasText,
  onMode,
  onUse,
}: {
  name: string;
  choosing: Choosing;
  hasText: boolean;
  onMode: (mode: Choosing['mode']) => void;
  onUse: () => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const { mode, picked } = choosing;
  return (
    <div className="bg-primary/10 grid gap-2 rounded-xl p-3">
      <p className="font-medium">{t(`choosing.${mode}`, { field: name })}</p>
      {hasText && (
        <div className="flex flex-wrap gap-2">
          {mode === 'words' && (
            <Button type="button" size="sm" disabled={picked.length === 0} onClick={onUse}>
              {t('useWords', { count: picked.length })}
            </Button>
          )}
          {(['text', 'words', 'area'] as const)
            .filter((m) => m !== mode)
            .map((m) => (
              <Button key={m} type="button" size="sm" variant="outline" onClick={() => onMode(m)}>
                {t(`modes.${m}`)}
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}
