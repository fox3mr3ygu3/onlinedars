import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../messages/uz.json';
import {
  renderCertificatePreview,
  missingPlaceholders,
  DEFAULT_CERTIFICATE_HTML,
  SAMPLE_QR_CODE,
} from './certificates/preview';
import { dateInputToIso, formatDateTime } from './common/format';
import { courseFieldFor, emptyCourseForm, slugify, toCourseInput } from './courses/courseFormModel';
import { nextStatuses } from './courses/CourseStatus';
import { courseInputSchema } from '@onlinedars/shared';

function keys(obj: unknown, prefix = ''): string[] {
  if (typeof obj === 'string') return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    keys(v, prefix ? `${prefix}.${k}` : k),
  );
}

describe('admin messages', () => {
  it('every admin.* message is valid ICU and formats with sample values', () => {
    const t = createTranslator({ locale: 'uz', messages, namespace: 'admin' });
    const values = {
      done: 1,
      total: 2,
      published: 1,
      practices: 4,
      questions: 24,
      module: 'x',
      field: 'x',
      count: 1,
      students: 3,
      certificates: 2,
      minutes: 23,
      tries: 3,
      n: '{{0}}',
      page: 1,
      pages: 2,
      name: 'x',
      position: 1,
      points: 1,
      pool: 1,
      list: 'x',
      course: 'x',
      student: 'x',
      date: 'x',
      percent: 1,
      max: 'x',
      login: 'x',
      title: 'x',
      files: 2,
      names: 'x',
      selected: 1,
      text: 'x',
      number: 1,
      size: 5,
      example: 'x',
      available: 5,
    };
    for (const k of keys(messages.admin)) {
      expect(() => t(k as never, values as never), k).not.toThrow();
      expect(t(k as never, values as never), k).not.toBe(`admin.${k}`);
    }
  });

  it('literal {{0}} placeholders survive ICU quoting', () => {
    const t = createTranslator({ locale: 'uz', messages, namespace: 'admin.questionEditor' });
    expect(t('promptFillBlankHint')).toContain('{{0}}');
    expect(t('blankLabel', { n: '{{1}}' })).toBe("Bo'sh joy {{1}}");
  });
});

describe('course form', () => {
  it('sends no price: courses are opened by admins only', () => {
    const input = toCourseInput({ ...emptyCourseForm, title: 'Python', slug: 'python' });
    expect(input).not.toHaveProperty('price');
    expect(input).not.toHaveProperty('isFree');
    expect(courseInputSchema.safeParse(input).success).toBe(true);
    expect(courseFieldFor(['goals'])).toBe('goalsText');
  });

  it('goals from lines, slugify', () => {
    expect(toCourseInput({ ...emptyCourseForm, goalsText: ' a \n\n b ' }).goals).toEqual([
      'a',
      'b',
    ]);
    expect(slugify("Python: O'zbekcha asoslar!")).toBe('python-ozbekcha-asoslar');
  });
});

describe('course status transitions', () => {
  it('offers sensible next statuses', () => {
    expect(nextStatuses('DRAFT')).toEqual(['PUBLISHED', 'ARCHIVED']);
    expect(nextStatuses('PUBLISHED')).toContain('HIDDEN');
    expect(nextStatuses('ARCHIVED')).toEqual(['DRAFT']);
  });
});

describe('certificate preview', () => {
  it('replaces placeholders with escaped values and keeps unknown ones', () => {
    const html = '<p>{{ fullName }} — {{courseTitle}} {{unknown}}</p>';
    const out = renderCertificatePreview(html, {
      fullName: '<script>x</script>',
      courseTitle: 'Python',
      startDate: '',
      issueDate: '',
      hours: '',
      certificateId: '',
      serialNumber: '',
      verifyUrl: '',
      qrCode: '',
      backgroundImageUrl: '',
    });
    expect(out).toBe('<p>&lt;script&gt;x&lt;/script&gt; — Python {{unknown}}</p>');
  });

  it('fills the new fields and treats {{issuedAt}} as {{issueDate}}', () => {
    const out = renderCertificatePreview(
      '{{startDate}}-{{issuedAt}} {{hours}} <img src="{{qrCode}}">',
      {
        fullName: '',
        courseTitle: '',
        startDate: '03.08.2026',
        issueDate: '17.08.2026',
        hours: '72',
        certificateId: '',
        serialNumber: '',
        verifyUrl: '',
        qrCode: SAMPLE_QR_CODE,
        backgroundImageUrl: '',
      },
    );
    expect(out).toBe(`03.08.2026-17.08.2026 72 <img src="${SAMPLE_QR_CODE}">`);
  });

  it('a QR code counts as showing the verify link', () => {
    expect(
      missingPlaceholders('{{fullName}}{{courseTitle}}{{issuedAt}}{{certificateId}}{{qrCode}}'),
    ).toEqual([]);
  });

  it('default template contains every required placeholder', () => {
    expect(missingPlaceholders(DEFAULT_CERTIFICATE_HTML)).toEqual([]);
    expect(missingPlaceholders('<p>{{fullName}}</p>')).toEqual([
      'courseTitle',
      'issueDate',
      'certificateId',
      'verifyUrl',
    ]);
  });
});

describe('dates', () => {
  it('formats in Tashkent time and converts date inputs', () => {
    expect(formatDateTime('2026-11-20T19:30:00.000Z')).toBe('21.11.2026 00:30');
    expect(formatDateTime(null)).toBe('—');
    expect(dateInputToIso('2026-11-20')).toBe('2026-11-19T19:00:00.000Z');
    expect(dateInputToIso('2026-11-20', true)).toBe('2026-11-20T18:59:59.999Z');
    expect(dateInputToIso('bad')).toBeUndefined();
  });
});
