import {
  type CertificateField,
  certificateLayoutSchema,
  defaultCertificateFields,
} from '@onlinedars/shared';
import { describe, expect, it } from 'vitest';
import {
  type CertificateDesign,
  designRows,
  fieldById,
  layoutToSave,
  newDesign,
  putField,
  unfinishedRows,
  withNewFile,
} from './design';
import {
  baselineOffset,
  boxOf,
  fieldFromArea,
  fieldFromText,
  moveField,
  newBox,
  overlaps,
  resizeField,
} from './field-box';
import type { TextPiece } from './pdf-pieces';

const A4 = { width: 297, height: 210 };

function piece(text: string, x: number, baseline: number, size = 14, step = 0): TextPiece {
  const width = text.length * size * 0.18;
  const word = (w: string, i: number, at: number): TextPiece => ({
    ...base,
    id: `${text}.${i}`,
    text: w,
    box: { ...base.box, x: x + at * size * 0.18, width: w.length * size * 0.18 },
    from: [[step, at, at + w.length - 1]],
  });
  const base: TextPiece = {
    id: text,
    text,
    box: { x, y: baseline - size * 0.335, width, height: size * 0.423 },
    baseline,
    size,
    color: '#0a3a6a',
    font: { name: 'Georgia-Bold', bold: true, italic: false, serif: true },
    from: [[step, 0, text.length - 1]],
    words: [],
  };
  let at = 0;
  base.words = text.split(' ').map((w, i) => {
    const made = word(w, i, at);
    at += w.length + 1;
    return made;
  });
  return base;
}

describe('newBox', () => {
  const own = (id: string) => ({ key: 'text' as const, id, text: '' });

  it('stands in the middle of an empty page', () => {
    const box = newBox(own('t1'), [], A4);
    expect(box).toMatchObject({ key: 'text', id: 't1', text: '' });
    expect(box.x + box.width / 2).toBeCloseTo(148.5, 0);
    expect(box.y + box.height! / 2).toBeCloseTo(105, 0);
    expect(box.from).toBeUndefined();
  });

  it('goes to a free place, also next to the boxes added before', () => {
    const taken = [{ x: 40, y: 80, width: 220, height: 50 }];
    for (let n = 1; n <= 5; n++) {
      const box = boxOf(newBox(own(`t${n}`), taken, A4));
      expect(taken.some((t) => overlaps(t, box))).toBe(false);
      expect(box.x + box.width).toBeLessThanOrEqual(A4.width);
      expect(box.y + box.height).toBeLessThanOrEqual(A4.height);
      taken.push(box);
    }
  });

  it('stays on the page when nothing is free', () => {
    const page = { width: 90, height: 55 };
    const box = boxOf(newBox(own('t1'), [{ x: 0, y: 0, ...page }], page));
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(page.height);
  });
});

const centred = (text: string, baseline: number, size = 14, step = 0) =>
  piece(text, 148.5 - (text.length * size * 0.18) / 2, baseline, size, step);

describe('a field in place of a text', () => {
  const title = centred('This certificate is presented to', 70, 14, 0);
  const name = centred('Student Name', 95, 36, 1);
  const course = centred('Course Name', 130, 24, 2);
  const label = piece('Date:', 30, 180, 14, 3);
  const date = piece('01.01.2026', 46, 180, 14, 4);
  const number = piece('No. 0001', 230, 180, 14, 5);
  const all = [title, name, course, label, date, number];
  const make = (key: CertificateField['key'], p: TextPiece, fields: CertificateField[] = []) =>
    fieldFromText({ key }, p, all, new Set([course.id, date.id]), fields, A4);

  it('takes over size, colour, weight, alignment and the closest font', () => {
    expect(make('fullName', name)).toMatchObject({
      key: 'fullName',
      fontSize: 36,
      color: '#0a3a6a',
      bold: true,
      align: 'center',
      font: 'times',
      uppercase: false,
      from: [[1, 0, 11]],
    });
    expect(make('issueDate', date).align).toBe('left');
  });

  it('one line stands on the same baseline as the old text', () => {
    for (const p of [name, course, date]) {
      const f = make('fullName', p);
      const middle = f.y + f.height! / 2;
      expect(Math.abs(middle + baselineOffset(f.font!, f.fontSize) - p.baseline)).toBeLessThan(
        0.11,
      );
    }
  });

  it('gets room to grow, but never over other text or other fields', () => {
    const f1 = make('fullName', name);
    const f2 = make('courseTitle', course, [f1]);
    const f3 = make('issueDate', date, [f1, f2]);
    expect(f1.width).toBeGreaterThan(name.box.width * 1.5);
    const boxes = [f1, f2, f3].map(boxOf);
    const others = [title, label, number].map((p) => p.box);
    boxes.forEach((b, i) => {
      for (const o of [...others, ...boxes.filter((_, j) => j !== i)]) {
        expect(overlaps(b, o)).toBe(false);
      }
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(A4.width);
    });
  });

  it('capitals stay capitals, but initials and dates are not capitals', () => {
    expect(make('fullName', centred('STUDENT NAME', 95)).uppercase).toBe(true);
    expect(make('fullName', centred('Ф.И.О.', 95)).uppercase).toBe(false);
  });
});

describe('an area marked by hand', () => {
  it('keeps the area; a click gives a usual size; a QR code is square and big enough', () => {
    const area = { x: 50, y: 60, width: 120, height: 14 };
    expect(fieldFromArea({ key: 'fullName' }, area, undefined, A4)).toMatchObject(area);
    const click = fieldFromArea(
      { key: 'fullName' },
      { x: 290, y: 205, width: 0, height: 0 },
      undefined,
      A4,
    );
    expect(click.x + click.width).toBeLessThanOrEqual(297);
    expect(click.y + click.height!).toBeLessThanOrEqual(210);
    const qr = fieldFromArea({ key: 'qrCode' }, { ...area, width: 8 }, undefined, A4);
    expect(qr.width).toBe(15);
    expect(qr.height).toBeUndefined();
  });

  it('choosing another place drops the old text but keeps the style', () => {
    const before = {
      ...fieldFromArea({ key: 'fullName' }, { x: 1, y: 1, width: 50, height: 10 }, undefined, A4),
      color: '#aa0000',
      from: [[1, 2, 3]] as [number, number, number][],
    };
    const area = { x: 50, y: 60, width: 120, height: 14 };
    const next = fieldFromArea({ key: 'fullName' }, area, before, A4);
    expect(next.color).toBe('#aa0000');
    expect(next.from).toBeUndefined();
  });
});

describe('moving and resizing', () => {
  const name = defaultCertificateFields(A4).find((f) => f.key === 'fullName')!;
  const qr = defaultCertificateFields(A4).find((f) => f.key === 'qrCode')!;
  it('keeps the field on the page and snaps to the middle', () => {
    expect(moveField(name, -50, 500, A4)).toMatchObject({ x: 0, y: 200.1 });
    expect(moveField(qr, 500, 500, A4)).toMatchObject({ x: 297 - qr.width, y: 210 - qr.width });
    const middle = (297 - name.width) / 2;
    expect(moveField(name, middle + 1, 10, A4, true).x).toBeCloseTo(middle, 0);
    expect(moveField(name, middle + 1, 10, A4).x).toBeCloseTo(middle + 1, 0);
  });
  it('a box ends at the edge of the page; a QR code never gets too small', () => {
    const big = resizeField({ ...name, x: 200, y: 200 }, 500, 500, A4);
    expect([big.width, big.height]).toEqual([97, 10]);
    expect(resizeField(qr, 3, 3, A4).width).toBe(15);
  });
});

describe('what is saved', () => {
  const area = { x: 20, y: 20, width: 100, height: 10 };
  const filled = (...keys: CertificateField['key'][]): CertificateDesign =>
    keys.reduce(
      (d, key, i) =>
        putField(d, fieldFromArea({ key }, { ...area, y: 20 + i * 30 }, undefined, A4)),
      newDesign(null),
    );

  it('required fields and half-done own texts are named until they are placed', () => {
    expect(unfinishedRows(newDesign(null)).map((r) => r.id)).toEqual([
      'fullName',
      'certificateId',
      'qrCode',
    ]);
    const done = filled('fullName', 'certificateId', 'qrCode');
    expect(unfinishedRows(done)).toEqual([]);
    const withText = { ...done, ownTexts: [{ id: 't1', text: 'Toshkent' }] };
    expect(unfinishedRows(withText).map((r) => r.id)).toEqual(['text-t1']);
    const placed = putField(
      withText,
      fieldFromArea({ key: 'text', id: 't1' }, area, undefined, A4),
    );
    expect(unfinishedRows(placed)).toEqual([]);
    expect(layoutToSave(placed).fields.at(-1)).toMatchObject({ key: 'text', text: 'Toshkent' });
    expect(certificateLayoutSchema.safeParse(layoutToSave(placed)).success).toBe(true);
    const empty = { ...placed, ownTexts: [{ id: 't1', text: ' ' }] };
    expect(unfinishedRows(empty).map((r) => r.id)).toEqual(['text-t1']);
  });

  it('opens a saved layout again as it was', () => {
    const layout = {
      ...layoutToSave(filled('fullName', 'certificateId', 'qrCode')),
      pdfUrl: 'https://x.uz/a.pdf',
    };
    const design = newDesign(layout);
    expect(layoutToSave(design)).toEqual(layout);
    expect(designRows(design)).toHaveLength(8);
    expect(design.on).not.toContain('hours');
  });

  it('a new version of the file keeps the fields whose text is still there', () => {
    const before = [centred('Student Name', 95, 36, 1), centred('Course Name', 130, 24, 2)];
    let design = newDesign(null);
    for (const [key, p] of [
      ['fullName', before[0]!],
      ['courseTitle', before[1]!],
    ] as const) {
      design = putField(
        design,
        fieldFromText({ key }, p, before, new Set(), design.layout.fields, A4),
      );
    }
    design = putField(design, fieldFromArea({ key: 'qrCode' }, area, undefined, A4));
    const after = [centred('Student Name', 95, 36, 7), centred('Other', 60, 24, 2)];
    const next = withNewFile(design, before, after, A4);
    expect(fieldById(next, 'fullName')!.from).toEqual([
      [7, 0, 6],
      [7, 8, 11],
    ]);
    expect(fieldById(next, 'courseTitle')).toBeUndefined();
    expect(fieldById(next, 'qrCode')).toBeDefined();
    const portrait = withNewFile(design, before, after, { width: 210, height: 297 });
    expect(portrait.layout.fields).toEqual([]);
  });
});
