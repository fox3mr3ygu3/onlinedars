import { describe, expect, it } from 'vitest';
import { uploadFieldsSchema, uploadMimeType } from './files';

describe('uploadFieldsSchema', () => {
  it('treats a missing multipart body as empty fields (purpose defaults to FILE)', () => {
    expect(uploadFieldsSchema.parse(undefined)).toEqual({ purpose: 'FILE' });
    expect(uploadFieldsSchema.parse(null)).toEqual({ purpose: 'FILE' });
  });

  it('keeps an explicit purpose and rejects unknown ones', () => {
    expect(uploadFieldsSchema.parse({ purpose: 'IMAGE' })).toEqual({ purpose: 'IMAGE' });
    expect(uploadFieldsSchema.safeParse({ purpose: 'VIDEO' }).success).toBe(false);
  });
});

describe('uploadMimeType', () => {
  it.each([
    ['a.csv', 'application/vnd.ms-excel', 'text/csv'],
    ['A.ZIP', 'application/x-zip-compressed', 'application/zip'],
    ['a.b.ppt', '', 'application/vnd.ms-powerpoint'],
    ['a.mov', 'video/quicktime', 'video/quicktime'],
    ['constructor', '', ''],
    ['a.constructor', '', ''],
  ])('%s (%s) → %s', (name, type, mime) => {
    expect(uploadMimeType({ name, type })).toBe(mime);
  });
});
