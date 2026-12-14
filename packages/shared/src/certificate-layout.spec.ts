import { describe, expect, it } from 'vitest';
import {
  buildCertificateHtml,
  type CertificateField,
  type CertificateLayout,
  certificateLayoutSchema,
  defaultCertificateFields,
} from './certificate-layout';
import { certificateTemplateInputSchema } from './schemas';

const A4 = { width: 297, height: 210 };
const layout = (change: (f: CertificateField[]) => CertificateField[] = (f) => f) => ({
  page: A4,
  font: 'serif' as const,
  fields: change(defaultCertificateFields(A4)),
});
const errorsOf = (value: unknown) =>
  certificateLayoutSchema.safeParse(value).error?.issues.map((i) => i.message) ?? [];

describe('certificate layout', () => {
  it.each([
    A4,
    { width: 210, height: 297 },
    { width: 508, height: 285.8 },
    { width: 90, height: 55 },
  ])('the default places fit a page of $width × $height mm', (page) => {
    expect(errorsOf({ page, fields: defaultCertificateFields(page) })).toEqual([]);
  });

  it.each(['fullName', 'certificateId', 'qrCode'])('%s can not be left out', (key) => {
    expect(errorsOf(layout((fields) => fields.filter((f) => f.key !== key)))).toEqual([
      'validation.certificateFields',
    ]);
  });

  it('refuses a QR code that is too small or sticks out of the page', () => {
    const qr = (change: Partial<CertificateField>) =>
      layout((fields) => fields.map((f) => (f.key === 'qrCode' ? { ...f, ...change } : f)));
    expect(errorsOf(qr({ width: 10 }))).toEqual(['validation.certificateQr']);
    expect(errorsOf(qr({ x: 290 }))).toEqual(['validation.certificateOutside']);
  });

  it('refuses a field that is there twice and a colour that is not a hex colour', () => {
    expect(errorsOf(layout((f) => [...f, f[0]!]))).toContain('validation.invalid');
    const injected = layout((f) => [{ ...f[0]!, color: 'red;}</style><script>' }, ...f.slice(1)]);
    expect(errorsOf(injected)).not.toEqual([]);
  });

  it('builds a page of the right size with every field as a placeholder', () => {
    const html = buildCertificateHtml(layout() as CertificateLayout);
    expect(html).toContain('size: 297mm 210mm');
    expect(html).toContain('src="{{backgroundImageUrl}}"');
    expect(html).toContain('src="{{qrCode}}"');
    for (const key of ['fullName', 'courseTitle', 'issueDate', 'certificateId']) {
      expect(html).toContain(`>{{${key}}}</div>`);
    }
    expect(html).not.toContain('{{hours}}');
  });
});

describe('certificate template input', () => {
  const base = { name: 'Sertifikat', isDefault: false };
  const pathsOf = (value: unknown) =>
    certificateTemplateInputSchema.safeParse(value).error?.issues.map((i) => i.path[0]) ?? [];

  it('needs a layout on a picture, or HTML', () => {
    expect(pathsOf({ ...base, html: '<p>{{fullName}}</p>' })).toEqual([]);
    expect(
      pathsOf({ ...base, layout: layout(), backgroundImageUrl: 'https://x.uz/a.jpg' }),
    ).toEqual([]);
    expect(pathsOf(base)).toEqual(['html']);
    expect(pathsOf({ ...base, layout: layout() })).toEqual(['backgroundImageUrl']);
  });
});
