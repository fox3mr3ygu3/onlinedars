'use client';

import {
  CERTIFICATE_OWN_TEXT,
  CERTIFICATE_OWN_TEXT_MAX,
  type CertificateField,
  type CertificateLayout,
} from '@onlinedars/shared';
import { Check, Crosshair, Plus, Trash2, TriangleAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Badge, Field } from '../common/ui';
import { type FieldRow, isMadeByPlatform, isRequiredField } from './design';
import { FieldStyle } from './FieldStyle';

export interface RowState {
  row: FieldRow;
  name: string;
  isOn: boolean;
  field: CertificateField | undefined;
  /** Text found in the PDF that may belong here. */
  suggestion?: string;
  sample: string;
  warnings: string[];
  isMissing: boolean;
}

/** One card per field: switched on or off, placed or not, with its sample and style. */
export function FieldRows({
  rows,
  layout,
  selected,
  choosing,
  canPlace,
  onSelect,
  onToggle,
  onChoose,
  onCancel,
  onAccept,
  onSample,
  onOwnText,
  onAddOwnText,
  onChange,
}: {
  rows: RowState[];
  layout: CertificateLayout;
  selected: string | null;
  choosing: string | null;
  canPlace: boolean;
  onSelect: (id: string | null) => void;
  onToggle: (row: FieldRow, on: boolean) => void;
  onChoose: (row: FieldRow) => void;
  onCancel: () => void;
  onAccept: (row: FieldRow) => void;
  onSample: (id: string, value: string) => void;
  onOwnText: (ownId: string, value: string) => void;
  onAddOwnText: () => void;
  onChange: (field: CertificateField) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const ownCount = rows.filter((r) => r.row.key === CERTIFICATE_OWN_TEXT).length;
  const list = useRef<HTMLUListElement>(null);
  const isAdding = useRef(false);
  useEffect(() => {
    // A new text box is the last row: its text can be typed right away.
    if (isAdding.current) list.current?.querySelector<HTMLElement>('li:last-child input')?.focus();
    isAdding.current = false;
  }, [ownCount]);
  return (
    <div className="grid min-w-0 content-start gap-3">
      <ul ref={list} className="grid gap-3">
        {rows.map((r) => {
          const { row, name, isOn, field } = r;
          const isOwn = row.key === CERTIFICATE_OWN_TEXT;
          const isOpen = selected === row.id && isOn;
          const isChoosing = choosing === row.id;
          return (
            <li
              key={row.id}
              data-row={row.id}
              className={cn(
                'min-w-0 rounded-2xl border p-3',
                isOpen && 'border-primary bg-tint/60',
                r.isMissing && 'border-destructive',
              )}
            >
              <div className="flex items-center gap-2.5">
                {!isOwn && (
                  <input
                    type="checkbox"
                    role="switch"
                    className="accent-primary size-5 shrink-0"
                    aria-label={t('switch', { field: name })}
                    checked={isOn}
                    disabled={isRequiredField(row.key)}
                    onChange={(e) => onToggle(row, e.target.checked)}
                  />
                )}
                <button
                  type="button"
                  className="min-w-0 flex-1 py-1 text-left"
                  aria-expanded={isOpen}
                  disabled={!isOn}
                  onClick={() => onSelect(isOpen ? null : row.id)}
                >
                  <span className={cn('block truncate font-semibold', !isOn && 'opacity-60')}>
                    {name}
                  </span>
                  {isRequiredField(row.key) && (
                    <span className="text-muted-foreground block text-xs">{t('alwaysShown')}</span>
                  )}
                </button>
                {isOn && (
                  <Badge tone={field ? 'success' : 'warning'}>
                    {field && <Check className="size-3" aria-hidden />}
                    {field ? t('placed') : t('notPlaced')}
                  </Badge>
                )}
                {isOwn && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('removeOwnText', { field: name })}
                    onClick={() => onToggle(row, false)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </div>

              {isOn && !field && r.suggestion && !isChoosing && (
                <div className="mt-2 grid gap-2 rounded-xl bg-amber-100/70 p-2.5 text-sm dark:bg-amber-900/30">
                  <p className="break-words">{t('suggestion', { text: r.suggestion })}</p>
                  <div>
                    <Button type="button" size="sm" onClick={() => onAccept(row)}>
                      <Check aria-hidden />
                      {t('useSuggestion')}
                    </Button>
                  </div>
                </div>
              )}
              {isOn && (!field || isOpen || isChoosing) && (
                <div className="mt-2">
                  {isChoosing ? (
                    <Button type="button" size="sm" variant="outline" onClick={onCancel}>
                      <X aria-hidden />
                      {t('cancelChoose')}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!canPlace}
                      aria-label={t('chooseFor', { field: name })}
                      onClick={() => onChoose(row)}
                    >
                      <Crosshair aria-hidden />
                      {field ? t('chooseOther') : t('choose')}
                    </Button>
                  )}
                </div>
              )}

              {isOpen && (
                <div className="mt-3 grid gap-3">
                  {isMadeByPlatform(row.key) ? (
                    <p className="text-muted-foreground text-sm">
                      {row.key === 'qrCode'
                        ? t('qrMade')
                        : t(row.key === 'serialNumber' ? 'serialMade' : 'numberMade', {
                            example: r.sample,
                          })}
                    </p>
                  ) : isOwn ? (
                    <Field label={t('ownText')} hint={t('ownTextHint')}>
                      {(id, describedBy) => (
                        <Input
                          id={id}
                          aria-describedby={describedBy}
                          maxLength={300}
                          value={row.text ?? ''}
                          onChange={(e) => onOwnText(row.ownId!, e.target.value)}
                        />
                      )}
                    </Field>
                  ) : (
                    <Field label={t('sample')} hint={t('sampleHint')}>
                      {(id, describedBy) => (
                        <Input
                          id={id}
                          aria-describedby={describedBy}
                          maxLength={300}
                          value={r.sample}
                          onChange={(e) => onSample(row.id, e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                  {field && (
                    <details>
                      <summary className="text-primary text-sm font-semibold">{t('more')}</summary>
                      <FieldStyle field={field} layout={layout} onChange={onChange} />
                    </details>
                  )}
                </div>
              )}

              {r.warnings.map((w) => (
                <p
                  key={w}
                  role="status"
                  className="mt-2 flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-300"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {w}
                </p>
              ))}
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={!canPlace || ownCount >= CERTIFICATE_OWN_TEXT_MAX}
          onClick={() => {
            isAdding.current = true;
            onAddOwnText();
          }}
        >
          <Plus aria-hidden />
          {t('addOwnText')}
        </Button>
      </div>
    </div>
  );
}
