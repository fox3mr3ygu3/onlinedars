/**
 * Live preview of a certificate template. Placeholders use `{{name}}`. The real PDF is rendered
 * server-side (backend-learning); keep the placeholder list in sync with its template engine.
 */
import { SINO_CERTIFICATE_HTML } from '@onlinedars/shared';

export const CERTIFICATE_PLACEHOLDERS = [
  'fullName',
  'courseTitle',
  'startDate',
  'issueDate',
  'hours',
  'certificateId',
  'serialNumber',
  'verifyUrl',
  'qrCode',
  'backgroundImageUrl',
] as const;
export type CertificatePlaceholder = (typeof CERTIFICATE_PLACEHOLDERS)[number];

export type PreviewData = Record<CertificatePlaceholder, string>;

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Replaces `{{ key }}` with HTML-escaped sample values; unknown placeholders are left as-is. */
export function renderCertificatePreview(html: string, data: PreviewData): string {
  return html.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (whole, name: string) => {
    const key = name === 'issuedAt' ? 'issueDate' : name; // the server accepts both names
    return (CERTIFICATE_PLACEHOLDERS as readonly string[]).includes(key)
      ? escapeHtml(data[key as CertificatePlaceholder])
      : whole;
  });
}

/** Placeholders the template doesn't use (shown as a hint; fullName etc. are required by the rules). */
export function missingPlaceholders(html: string): CertificatePlaceholder[] {
  const required: CertificatePlaceholder[] = [
    'fullName',
    'courseTitle',
    'issueDate',
    'certificateId',
    'verifyUrl',
  ];
  const uses = (k: string) => new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`).test(html);
  return required.filter((k) => {
    if (k === 'issueDate') return !uses('issueDate') && !uses('issuedAt');
    // The QR code carries the verify link, so a template may show either.
    if (k === 'verifyUrl') return !uses('verifyUrl') && !uses('qrCode');
    return !uses(k);
  });
}

/** New templates start from the academy's certificate (same HTML the server uses). */
export const DEFAULT_CERTIFICATE_HTML = SINO_CERTIFICATE_HTML;

/** The academy's certificate image; templates without their own background are printed on it. */
export const DEFAULT_CERTIFICATE_BACKGROUND = '/brand/sino-certificate-bg.jpg';

/** Stand-in for {{qrCode}} in the preview (the real PDF gets a scannable code of verifyUrl). */
export const SAMPLE_QR_CODE =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/>' +
      '<path d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1z" fill="none" stroke="#000" stroke-width="1.6"/>' +
      '<path d="M3 3h3v3H3zM15 3h3v3h-3zM3 15h3v3H3zM10 2h2v2h-2zM10 10h2v2h-2zM14 11h2v2h-2zM16 15h3v2h-3zM11 16h2v3h-2z"/></svg>',
  );
