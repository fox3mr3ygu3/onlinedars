import {
  CERTIFICATE_FIELD_KEYS,
  CERTIFICATE_OWN_TEXT,
  CERTIFICATE_REQUIRED_FIELDS,
  type CertificateField,
  certificateFieldId,
  type CertificateFieldKey,
  type CertificateLayout,
} from '@onlinedars/shared';
import type { TextPiece } from './pdf-pieces';

/** One row of the form: a field of the platform, or a text of the admin's own. */
export interface FieldRow {
  id: string;
  key: CertificateField['key'];
  /** Own text only: what it says. */
  text?: string;
  ownId?: string;
}

/** What the admin is making: the layout, and the rows that are switched on but not placed yet. */
export interface CertificateDesign {
  layout: CertificateLayout;
  /** Ids of the platform's fields that are switched on. */
  on: string[];
  ownTexts: { id: string; text: string }[];
}

export const isRequiredField = (key: string) =>
  (CERTIFICATE_REQUIRED_FIELDS as readonly string[]).includes(key);

/** The platform makes the numbers and the QR code; the admin can't type anything for them. */
export const isMadeByPlatform = (key: string) =>
  key === 'certificateId' || key === 'serialNumber' || key === 'qrCode';

export function newDesign(layout: CertificateLayout | null | undefined): CertificateDesign {
  if (!layout) {
    return {
      layout: { page: { width: 297, height: 210 }, font: 'serif', fields: [] },
      on: ['fullName', 'courseTitle', 'issueDate', 'certificateId', 'qrCode'],
      ownTexts: [],
    };
  }
  return {
    layout,
    on: layout.fields.filter((f) => f.key !== CERTIFICATE_OWN_TEXT).map((f) => f.key),
    ownTexts: layout.fields.flatMap((f) =>
      f.key === CERTIFICATE_OWN_TEXT && f.id ? [{ id: f.id, text: f.text ?? '' }] : [],
    ),
  };
}

export function designRows(design: CertificateDesign): FieldRow[] {
  return [
    ...CERTIFICATE_FIELD_KEYS.map((key: CertificateFieldKey): FieldRow => ({ id: key, key })),
    ...design.ownTexts.map(({ id, text }): FieldRow => ({
      id: certificateFieldId({ key: CERTIFICATE_OWN_TEXT, id }),
      key: CERTIFICATE_OWN_TEXT,
      text,
      ownId: id,
    })),
  ];
}

export const fieldById = (design: CertificateDesign, id: string) =>
  design.layout.fields.find((f) => certificateFieldId(f) === id);

export function putField(design: CertificateDesign, field: CertificateField): CertificateDesign {
  const id = certificateFieldId(field);
  const { fields } = design.layout;
  const isNew = !fields.some((f) => certificateFieldId(f) === id);
  return {
    ...design,
    on:
      field.key === CERTIFICATE_OWN_TEXT || design.on.includes(id) ? design.on : [...design.on, id],
    layout: {
      ...design.layout,
      fields: isNew
        ? [...fields, field]
        : fields.map((f) => (certificateFieldId(f) === id ? field : f)),
    },
  };
}

export function dropField(design: CertificateDesign, id: string): CertificateDesign {
  return {
    ...design,
    layout: {
      ...design.layout,
      fields: design.layout.fields.filter((f) => certificateFieldId(f) !== id),
    },
  };
}

/** Rows that keep the template from being saved: required ones, and own texts left half done. */
export function unfinishedRows(design: CertificateDesign): FieldRow[] {
  return designRows(design).filter((row) => {
    if (row.key === CERTIFICATE_OWN_TEXT) return !row.text?.trim() || !fieldById(design, row.id);
    return isRequiredField(row.key) && !fieldById(design, row.id);
  });
}

/** The layout as it is saved. Samples are never part of it. */
export function layoutToSave(design: CertificateDesign): CertificateLayout {
  const texts = new Map(design.ownTexts.map((o) => [o.id, o.text.trim()]));
  return {
    ...design.layout,
    fields: design.layout.fields.map((f) =>
      f.key === CERTIFICATE_OWN_TEXT ? { ...f, text: texts.get(f.id ?? '') ?? f.text } : f,
    ),
  };
}

/**
 * A new version of the file. Fields stay where they are if the page has the same size and the text
 * they replaced is still in the same place; the others have to be placed again.
 */
export function withNewFile(
  design: CertificateDesign,
  before: TextPiece[],
  after: TextPiece[],
  page: CertificateLayout['page'],
): CertificateDesign {
  const old = design.layout.page;
  const isSamePage = old.width === page.width && old.height === page.height;
  const words = (pieces: TextPiece[]) => pieces.flatMap((p) => p.words);
  const contains = (f: CertificateField, p: TextPiece) =>
    f.from!.some(([s, a, b]) => p.from.some(([ps, pa, pb]) => ps === s && a <= pa && b >= pb));
  const fields = design.layout.fields.flatMap((f) => {
    if (!isSamePage) return [];
    if (!f.from?.length) return [f];
    const replaced = words(before).filter((w) => contains(f, w));
    const now = replaced.map((w) =>
      words(after).find(
        (n) =>
          n.text === w.text &&
          Math.abs(n.box.x - w.box.x) < 2 &&
          Math.abs(n.baseline - w.baseline) < 2,
      ),
    );
    if (now.length === 0 || now.some((n) => !n)) return [];
    return [{ ...f, from: now.flatMap((n) => n!.from) }];
  });
  const { pdfUrl: _old, ...layout } = design.layout;
  return { ...design, layout: { ...layout, page, fields } };
}
