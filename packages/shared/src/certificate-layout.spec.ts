import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closestCertificateFont } from './certificate-fonts';
import {
  buildCertificateHtml,
  CERTIFICATE_FONTS_SLOT,
  certificateBoxStyle,
  type CertificateField,
  type CertificateLayout,
  certificateLayoutSchema,
  defaultCertificateFields,
  formatCertificateSerial,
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

describe('certificate serial number', () => {
  it('has at least five digits', () => {
    expect([1, 42, 12345, 123456].map(formatCertificateSerial)).toEqual([
      '№ 00001',
      '№ 00042',
      '№ 12345',
      '№ 123456',
    ]);
  });
  it('is an optional field, filled in for every certificate', () => {
    const plain = layout();
    const [name] = plain.fields;
    const parsed = certificateLayoutSchema.parse({
      ...plain,
      fields: [...plain.fields, { ...name!, key: 'serialNumber', height: 10 }],
    });
    expect(buildCertificateHtml(parsed)).toContain('{{serialNumber}}');
    expect(buildCertificateHtml(certificateLayoutSchema.parse(plain))).not.toContain(
      'serialNumber',
    );
  });
});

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

describe('layouts saved before fields had boxes', () => {
  it('give exactly the HTML they gave in v1.6.0', () => {
    const all = [A4, { width: 210, height: 297 }].flatMap((page) =>
      (['serif', 'sans'] as const).map((font) => {
        const fields = defaultCertificateFields(page).map((f) =>
          f.key === 'courseTitle' ? { ...f, uppercase: true, color: '#aa1122' } : f,
        );
        return buildCertificateHtml(certificateLayoutSchema.parse({ page, font, fields }));
      }),
    );
    expect(createHash('sha256').update(all.join('\n')).digest('hex')).toBe(
      '3947f86cc241d947341dc7c43227549d1be74a30c3b7930bf0fa718961bfca91',
    );
  });
});

describe('fields with a box, and own texts', () => {
  const own = (change: Partial<CertificateField> = {}): CertificateField => ({
    key: 'text',
    id: 't1',
    text: 'Toshkent',
    x: 20,
    y: 150,
    width: 60,
    height: 8,
    fontSize: 12,
    align: 'left',
    bold: false,
    uppercase: false,
    color: '#111111',
    ...change,
  });
  const parse = (...fields: CertificateField[]) =>
    certificateLayoutSchema.parse(layout((f) => [...f, ...fields]));

  it('puts the box, the font and the size to fit into the HTML', () => {
    const html = buildCertificateHtml(
      parse(own({ font: 'great-vibes', italic: true, height: 8, fontSize: 18 })),
    );
    expect(html).toContain('data-fit="18"');
    expect(html).toContain("font-family:'Great Vibes'");
    expect(html).toContain('height:8mm');
    expect(html).toContain(CERTIFICATE_FONTS_SLOT);
  });

  it('names and own texts may use more lines, a number or a date stays on one', () => {
    const boxed = certificateLayoutSchema.parse(
      layout((f) => [
        ...f.map((x) => (x.key === 'qrCode' ? x : { ...x, height: 10 })),
        own({ y: 190 }),
      ]),
    );
    for (const f of boxed.fields.filter((x) => x.key !== 'qrCode')) {
      expect(certificateBoxStyle(f, 'serif')['white-space'], f.key).toBe(
        ['fullName', 'courseTitle', 'text'].includes(f.key) ? 'normal' : 'nowrap',
      );
    }
  });

  it('several own texts print as typed, escaped and never as a placeholder', () => {
    const html = buildCertificateHtml(
      parse(
        own({ text: '<script>alert(1)</script> & "x"' }),
        own({ id: 't2', y: 170, text: '{{fullName}} {{ qrCode }}' }),
      ),
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&#60;script&#62;alert(1)&#60;/script&#62; &#38; &#34;x&#34;');
    // Only the real field is a placeholder.
    expect(html.match(/\{\{\s*fullName\s*\}\}/g)).toHaveLength(1);
    expect(html.match(/\{\{\s*qrCode\s*\}\}/g)).toHaveLength(1);
    expect(html).toContain('&#123;&#123;fullName&#125;&#125;');
  });

  it('an own text needs words, an id of its own and a box', () => {
    const errors = (f: CertificateField) => errorsOf(layout((fields) => [...fields, f]));
    expect(errors(own())).toEqual([]);
    expect(errors(own({ text: undefined }))).toContain('validation.certificateOwnText');
    expect(errors(own({ text: '   ' }))).not.toEqual([]);
    expect(errors(own({ id: undefined }))).toContain('validation.certificateOwnText');
    expect(errors(own({ height: undefined }))).toContain('validation.certificateOwnText');
    expect(errorsOf(layout((f) => [...f, own(), own()]))).toContain('validation.invalid');
  });

  it('a box must stay on the page', () => {
    expect(errorsOf(layout((f) => [...f, own({ y: 205 })]))).toEqual([
      'validation.certificateOutside',
    ]);
  });

  it.each(['certificateId', 'qrCode', 'fullName'])(
    'refuses a text for %s and drops any other value sent with it',
    (key) => {
      const withValue = (extra: object) =>
        layout((f) => f.map((x) => (x.key === key ? { ...x, ...extra } : x)));
      expect(errorsOf(withValue({ text: 'OD-MINE' }))).toContain('validation.invalid');
      const parsed = certificateLayoutSchema.parse(
        withValue({ value: 'OD-MINE', sample: 'OD-MINE' }),
      );
      expect(JSON.stringify(parsed)).not.toContain('OD-MINE');
      expect(buildCertificateHtml(parsed)).not.toContain('OD-MINE');
    },
  );
});

describe('closest font', () => {
  it.each([
    ['TimesNewRomanPS-BoldMT', true, 'times'],
    ['ArialMT', false, 'arial'],
    ['Calibri', false, 'calibri'],
    ['Montserrat-SemiBold', false, 'montserrat'],
    ['GreatVibes-Regular', false, 'great-vibes'],
    ['PlayfairDisplay-Bold', true, 'playfair'],
    ['OpenSans', false, 'roboto'],
    ['Cambria', false, 'times'],
    ['ABCDEE', true, 'times'],
    ['ABCDEE', false, 'arial'],
  ])('%s (serif: %s) → %s', (name, isSerif, font) => {
    expect(closestCertificateFont(name, isSerif)).toBe(font);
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
