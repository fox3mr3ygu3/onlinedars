/** Fills certificate template placeholders. Values are HTML-escaped (names are user input). */

export interface CertificateTemplateData {
  fullName: string;
  courseTitle: string;
  /** Already formatted for display, e.g. "22.11.2026". Also available as {{issueDate}}. */
  issuedAt: string;
  /** Training start (enrollment date), same format. */
  startDate: string;
  /** Course length in whole hours, e.g. "72". */
  hours: string;
  /** The unique code of the check page, e.g. "OD-7K2M-Q9XD-4HPT". */
  certificateId: string;
  /** Counted up over all certificates, e.g. "№ 00001". */
  serialNumber: string;
  verifyUrl: string;
  /** QR code of verifyUrl as an image data URI: <img src="{{qrCode}}">. */
  qrCode: string;
  backgroundImageUrl: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PLACEHOLDER_RE =
  /\{\{\s*(fullName|courseTitle|issuedAt|issueDate|startDate|hours|certificateId|serialNumber|verifyUrl|qrCode|backgroundImageUrl)\s*\}\}/g;

/** Template names that differ from the data field (the admin editor offers {{issueDate}}). */
const ALIASES: Record<string, keyof CertificateTemplateData> = { issueDate: 'issuedAt' };

export function renderCertificateHtml(html: string, data: CertificateTemplateData): string {
  return html.replace(PLACEHOLDER_RE, (_m, name: string) => {
    const key = ALIASES[name] ?? (name as keyof CertificateTemplateData);
    return escapeHtml(data[key] ?? '');
  });
}

/** Whole hours for the certificate text: the sum of the course's lesson durations (min 1). */
export function courseHours(lessonMinutes: number[]): string {
  const minutes = lessonMinutes.reduce((a, b) => a + b, 0);
  return String(Math.max(1, Math.round(minutes / 60)));
}

/** dd.mm.yyyy in Asia/Tashkent (Uzbek convention). */
export function formatIssueDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('day')}.${get('month')}.${get('year')}`;
}

export const SAMPLE_TEMPLATE_DATA: Omit<
  CertificateTemplateData,
  'verifyUrl' | 'qrCode' | 'backgroundImageUrl'
> = {
  fullName: 'Ali Valiyev',
  courseTitle: 'Namuna kurs',
  issuedAt: '15.01.2026',
  startDate: '01.01.2026',
  hours: '72',
  certificateId: 'OD-0000-0000-0000',
  serialNumber: '№ 00001',
};
