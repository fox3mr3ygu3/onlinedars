'use client';

import {
  CERTIFICATE_FONT_IDS,
  CERTIFICATE_FONT_LIST,
  CERTIFICATE_QR_MIN_MM,
  type CertificateField,
  type CertificateFontId,
  type CertificateLayout,
} from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { CheckboxField, Field, NativeSelect } from '../common/ui';
import { boxOf, moveField, resizeField, round } from './field-box';

/** Size, font, colour and alignment of a placed field. */
export function FieldStyle({
  field,
  layout,
  onChange,
}: {
  field: CertificateField;
  layout: CertificateLayout;
  onChange: (field: CertificateField) => void;
}) {
  const t = useTranslations('admin.certificates.design');
  const { page } = layout;
  const box = boxOf(field);
  // Fields saved before boxes existed get one as soon as something only a box can do is changed.
  const patchBox = (change: Partial<CertificateField>) =>
    onChange({ ...field, height: field.height ?? round(box.height), ...change });
  const font = field.font ?? (layout.font === 'serif' ? 'times' : 'arial');
  const resize = (width: number, height: number) => {
    const moved = moveField({ ...field, width, height }, field.x, field.y, page);
    onChange(resizeField(moved, width, height, page));
  };

  if (field.key === 'qrCode') {
    return (
      <div className="mt-3">
        <NumberField
          label={t('qrSize')}
          value={field.width}
          min={CERTIFICATE_QR_MIN_MM}
          max={Math.min(page.width, page.height)}
          onChange={(width) => onChange(moveField({ ...field, width }, field.x, field.y, page))}
        />
      </div>
    );
  }
  return (
    <div className="mt-3 grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={t('size')}
          value={field.fontSize}
          min={4}
          max={200}
          onChange={(fontSize) => onChange({ ...field, fontSize })}
        />
        <Field label={t('align')}>
          {(id) => (
            <NativeSelect
              id={id}
              value={field.align}
              onChange={(e) =>
                onChange({ ...field, align: e.target.value as CertificateField['align'] })
              }
            >
              <option value="left">{t('alignLeft')}</option>
              <option value="center">{t('alignCenter')}</option>
              <option value="right">{t('alignRight')}</option>
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field
        label={t('font')}
        hint={CERTIFICATE_FONT_LIST[font].lacksUzbekCyrillic ? t('fontNoCyrillic') : undefined}
      >
        {(id) => (
          <NativeSelect
            id={id}
            value={font}
            onChange={(e) => patchBox({ font: e.target.value as CertificateFontId })}
          >
            {CERTIFICATE_FONT_IDS.map((f) => (
              <option key={f} value={f}>
                {CERTIFICATE_FONT_LIST[f].label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <CheckboxField
          label={t('bold')}
          checked={field.bold}
          onChange={(e) => onChange({ ...field, bold: e.target.checked })}
        />
        <CheckboxField
          label={t('italic')}
          checked={field.italic ?? false}
          onChange={(e) => patchBox({ italic: e.target.checked })}
        />
        <CheckboxField
          label={t('uppercase')}
          checked={field.uppercase}
          onChange={(e) => onChange({ ...field, uppercase: e.target.checked })}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="color"
            value={field.color}
            onChange={(e) => onChange({ ...field, color: e.target.value })}
            className="h-8 w-10 rounded border"
          />
          {t('color')}
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={t('width')}
          value={field.width}
          min={5}
          max={page.width}
          onChange={(width) => resize(width, box.height)}
        />
        <NumberField
          label={t('height')}
          value={round(box.height)}
          min={2}
          max={page.height}
          onChange={(height) => resize(field.width, height)}
        />
      </div>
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
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <Field label={label}>
      {(id) => (
        <Input
          id={id}
          type="number"
          min={min}
          max={max}
          step="any"
          value={typed ?? String(value)}
          onChange={(e) => {
            setTyped(e.target.value);
            const n = e.target.valueAsNumber;
            if (n >= min && n <= max) onChange(round(n));
          }}
          onBlur={() => setTyped(null)}
        />
      )}
    </Field>
  );
}
