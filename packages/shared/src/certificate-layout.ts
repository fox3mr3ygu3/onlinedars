import { z } from 'zod';
import {
  CERTIFICATE_FONT_IDS,
  certificateFontFamily,
  type CertificateFontId,
} from './certificate-fonts';

/**
 * A certificate made from the admin's own PDF: its page is the background, and the platform
 * prints the fields below on it. The admin moves them into place; the student's name, the unique
 * certificate number and the QR code of its check page are filled in for every certificate.
 */
export const CERTIFICATE_FIELD_KEYS = [
  'fullName',
  'courseTitle',
  'startDate',
  'issueDate',
  'hours',
  'certificateId',
  'serialNumber',
  'qrCode',
] as const;
export type CertificateFieldKey = (typeof CERTIFICATE_FIELD_KEYS)[number];

/** Always printed: whose certificate it is, and what makes it unique and checkable. */
export const CERTIFICATE_REQUIRED_FIELDS = ['fullName', 'certificateId', 'qrCode'] as const;

/** The certificate's place in the platform's register, as printed: № 00001, № 00002 … */
export const formatCertificateSerial = (n: number): string => `№ ${String(n).padStart(5, '0')}`;

/** A text the admin types once; it prints the same on every certificate of the template. */
export const CERTIFICATE_OWN_TEXT = 'text';
export const CERTIFICATE_OWN_TEXT_MAX = 20;

/** A smaller QR code can't be scanned reliably from paper. */
export const CERTIFICATE_QR_MIN_MM = 15;

const mm = z.number().min(0).max(1200);
const step = z.number().int().min(0).max(1_000_000);

export const certificateFieldSchema = z.object({
  key: z.enum([...CERTIFICATE_FIELD_KEYS, CERTIFICATE_OWN_TEXT]),
  /** Left and top edge of the field's box, in mm from the top left corner of the page. */
  x: mm,
  y: mm,
  /** Box width in mm; a QR code is as high as it is wide. Longer text wraps. */
  width: z.number().min(5).max(1200),
  /** Text size in pt (ignored for the QR code). */
  fontSize: z.number().min(4).max(200).default(14),
  align: z.enum(['left', 'center', 'right']).default('center'),
  bold: z.boolean().default(false),
  uppercase: z.boolean().default(false),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default('#111111'),
  /**
   * Box height in mm. The text stays inside the box: it wraps, then gets smaller. Templates saved
   * before boxes existed have no height, and print as they always did.
   */
  height: z.number().min(2).max(1200).optional(),
  /** Left out: the font of the whole layout. */
  font: z.enum(CERTIFICATE_FONT_IDS).optional(),
  italic: z.boolean().optional(),
  /** Own text only: tells several of them apart, and what they say. */
  id: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .optional(),
  text: z.string().trim().min(1, 'validation.required').max(300).optional(),
  /**
   * The letters of the PDF this field took the place of: [drawing step, first, last letter]. They
   * are left out of the background; kept so the admin can change the choice later.
   */
  from: z
    .array(z.tuple([step, step, step]))
    .max(2000)
    .optional(),
});
export type CertificateField = z.infer<typeof certificateFieldSchema>;

/** Unique in a layout: the key, or the id of an own text. */
export const certificateFieldId = (f: Pick<CertificateField, 'key' | 'id'>): string =>
  f.key === CERTIFICATE_OWN_TEXT ? `${f.key}-${f.id ?? ''}` : f.key;

export const certificateLayoutSchema = z
  .object({
    /** Page size in mm, taken from the PDF. */
    page: z.object({
      width: z.number().min(50).max(1200),
      height: z.number().min(50).max(1200),
    }),
    font: z.enum(['serif', 'sans']).default('serif'),
    fields: z
      .array(certificateFieldSchema)
      .min(1)
      .max(CERTIFICATE_FIELD_KEYS.length + CERTIFICATE_OWN_TEXT_MAX),
    /** The uploaded PDF, opened again in the editor to choose other text. Never printed. */
    pdfUrl: z.url().max(2048).optional(),
  })
  .superRefine((v, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: ['fields'], message });
    const keys = v.fields.map((f) => f.key);
    const ids = v.fields.map(certificateFieldId);
    if (new Set(ids).size !== ids.length) issue('validation.invalid');
    for (const f of v.fields) {
      // The platform fills in all other fields, above all the number and the QR code.
      if (f.key !== CERTIFICATE_OWN_TEXT && f.text !== undefined) issue('validation.invalid');
      if (f.key === CERTIFICATE_OWN_TEXT && (!f.text || !f.id || !f.height)) {
        issue('validation.certificateOwnText');
      }
    }
    if (CERTIFICATE_REQUIRED_FIELDS.some((k) => !keys.includes(k))) {
      issue('validation.certificateFields');
    }
    const qr = v.fields.find((f) => f.key === 'qrCode');
    if (qr && qr.width < CERTIFICATE_QR_MIN_MM) issue('validation.certificateQr');
    const isOutside = (f: CertificateField) =>
      f.x >= v.page.width ||
      f.y >= v.page.height ||
      (f.key === 'qrCode' && (f.x + f.width > v.page.width || f.y + f.width > v.page.height)) ||
      (f.height !== undefined &&
        (f.x + f.width > v.page.width + 0.1 || f.y + f.height > v.page.height + 0.1));
    if (v.fields.some(isOutside)) issue('validation.certificateOutside');
  });
export type CertificateLayout = z.infer<typeof certificateLayoutSchema>;

/** Fonts of the worker image, with their Windows look-alikes first. */
export const CERTIFICATE_FONTS: Record<CertificateLayout['font'], string> = {
  serif: "'Times New Roman', 'Liberation Serif', 'DejaVu Serif', serif",
  sans: "Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif",
};

/** Same in the PDF and in the admin editor, so text sits where the admin put it. */
export const CERTIFICATE_LINE_HEIGHT = 1.2;

/** The fields as the editor first shows them, for a page of any size. */
export function defaultCertificateFields(page: CertificateLayout['page']): CertificateField[] {
  const { width: w, height: h } = page;
  const round = (n: number) => Math.round(n * 10) / 10;
  // Text sizes are meant for A4 landscape and follow the page width.
  const pt = (size: number) => Math.max(6, Math.round((size * w) / 297));
  const qr = Math.max(CERTIFICATE_QR_MIN_MM, round(Math.min(w, h) * 0.14));
  const text = (key: CertificateFieldKey, y: number, size: number, bold: boolean) =>
    certificateFieldSchema.parse({
      key,
      x: round(w * 0.1),
      y: round(h * y),
      width: round(w * 0.8),
      fontSize: pt(size),
      bold,
    });
  return [
    text('fullName', 0.38, 28, true),
    text('courseTitle', 0.52, 19, false),
    { ...text('issueDate', 0.88, 13, false), x: round(w * 0.35), width: round(w * 0.3) },
    {
      ...text('certificateId', 0.88, 12, true),
      x: round(w * 0.08),
      width: round(w * 0.27),
      align: 'left',
    },
    {
      ...text('qrCode', 0, 12, false),
      x: round(w * 0.92 - qr),
      y: round(h * 0.94 - qr),
      width: qr,
    },
  ];
}

/** Fields that may use more than one line. */
const CERTIFICATE_LONG_FIELDS: CertificateField['key'][] = [
  'fullName',
  'courseTitle',
  CERTIFICATE_OWN_TEXT,
];

/** Inline style of a field with a box; the editor's preview uses the same one. */
export function certificateBoxStyle(f: CertificateField, font: CertificateLayout['font']) {
  return {
    left: `${f.x}mm`,
    top: `${f.y}mm`,
    width: `${f.width}mm`,
    height: `${f.height}mm`,
    'font-family': f.font ? certificateFontFamily(f.font) : CERTIFICATE_FONTS[font],
    'font-size': `${f.fontSize}pt`,
    'text-align': f.align,
    color: f.color,
    'font-weight': String(f.bold ? 700 : 400),
    'font-style': f.italic ? 'italic' : 'normal',
    'text-transform': f.uppercase ? 'uppercase' : 'none',
    // A number or a date never breaks at its hyphens: it gets smaller instead.
    'white-space': CERTIFICATE_LONG_FIELDS.includes(f.key) ? 'normal' : 'nowrap',
  } as const;
}

/** Where the server puts the files of the fonts used, right before printing. */
export const CERTIFICATE_FONTS_SLOT = '<!-- certificate-fonts -->';

/** The bundled fonts a layout uses. */
export function certificateLayoutFonts(layout: CertificateLayout): CertificateFontId[] {
  return [...new Set(layout.fields.flatMap((f) => (f.font ? [f.font] : [])))];
}

/** Own text as HTML. Braces too, so `{{fullName}}` typed by the admin prints as typed. */
const escapeOwnText = (s: string) =>
  s.replace(/[&<>"'{}]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\s+/g, ' ');

/**
 * The template HTML of a layout, with the usual `{{placeholders}}`. Every value comes from the
 * validated layout (numbers, enums, a hex colour); the admin's own texts are escaped.
 */
export function buildCertificateHtml(layout: CertificateLayout): string {
  const { page, fields } = layout;
  const boxes = fields.map((f) => {
    const box = `left:${f.x}mm;top:${f.y}mm;width:${f.width}mm;`;
    if (f.key === 'qrCode') {
      return `<img class="f" src="{{qrCode}}" alt="" style="${box}height:${f.width}mm" />`;
    }
    if (f.height) {
      const style = Object.entries(certificateBoxStyle(f, layout.font))
        .map(([name, value]) => `${name}:${value}`)
        .join(';');
      const text = f.key === CERTIFICATE_OWN_TEXT ? escapeOwnText(f.text!) : `{{${f.key}}}`;
      return `<div class="b" data-fit="${f.fontSize}" style="${style}"><div>${text}</div></div>`;
    }
    const style =
      `${box}font-size:${f.fontSize}pt;text-align:${f.align};color:${f.color};` +
      `font-weight:${f.bold ? 700 : 400};text-transform:${f.uppercase ? 'uppercase' : 'none'}`;
    return `<div class="f" style="${style}">{{${f.key}}}</div>`;
  });
  // Only layouts with boxes get the new rules: the HTML of older ones stays the same.
  const boxRules = fields.some((f) => f.height && f.key !== 'qrCode')
    ? `
  .b { position: absolute; display: flex; align-items: center; line-height: ${CERTIFICATE_LINE_HEIGHT}; }
  .b > div { width: 100%; flex: none; }`
    : '';
  const fonts = certificateLayoutFonts(layout).length ? `\n${CERTIFICATE_FONTS_SLOT}` : '';
  return `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${page.width}mm ${page.height}mm; margin: 0; }
  html, body { margin: 0; padding: 0; }
  body { font-family: ${CERTIFICATE_FONTS[layout.font]}; }
  .page { position: relative; width: ${page.width}mm; height: ${page.height}mm; overflow: hidden; }
  .bg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .f { position: absolute; line-height: ${CERTIFICATE_LINE_HEIGHT}; overflow-wrap: break-word; }${boxRules}
</style>${fonts}
</head>
<body>
  <div class="page">
    <img class="bg" src="{{backgroundImageUrl}}" alt="" />
    ${boxes.join('\n    ')}
  </div>
</body>
</html>
`;
}
