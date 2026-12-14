import { describe, expect, it } from 'vitest';
import { cutPoints, type TextPiece } from './pdf-pieces';
import { suggestFields } from './suggest';

/** Pieces of text in rows from top to bottom, cut the way the PDF reader cuts them. */
function page(...rows: string[][]): TextPiece[] {
  return rows.flatMap((row, r) => {
    let x = 20;
    return row.flatMap((text) => {
      const points = [0, ...cutPoints(text), text.length];
      const parts = points.slice(1).map((end, i) => text.slice(points[i], end).trim());
      const pieces = parts.filter(Boolean).map((part): TextPiece => {
        const width = part.length * 2;
        const piece = {
          id: `${r}-${x}`,
          text: part,
          box: { x, y: r * 20 + 10, width, height: 5 },
          baseline: r * 20 + 14,
          size: 12,
          color: '#000000',
          font: { name: 'Arial', bold: false, italic: false, serif: false },
          from: [] as TextPiece['from'],
          words: [],
        };
        x += width + 1;
        return piece;
      });
      x += 40;
      return pieces;
    });
  });
}
const found = (...rows: string[][]) =>
  Object.fromEntries(suggestFields(page(...rows)).map((s) => [s.key, s.piece.text]));

describe('suggested fields', () => {
  it('English', () => {
    expect(
      found(
        ['CERTIFICATE OF COMPLETION'],
        ['This certificate is proudly presented to'],
        ['Student Name'],
        ['for successfully completing the course'],
        ['Course Name'],
        ['Start date: 01.01.2026', 'Issue date: 15.01.2026'],
        ['Hours: 72', 'Certificate No: 000123', 'QR code'],
      ),
    ).toEqual({
      fullName: 'Student Name',
      courseTitle: 'Course Name',
      startDate: '01.01.2026',
      issueDate: '15.01.2026',
      hours: '72',
      certificateId: '000123',
      qrCode: 'QR code',
    });
  });

  it('Uzbek', () => {
    expect(
      found(
        ['SERTIFIKAT'],
        ['Ushbu sertifikat quyidagi shaxsga berildi:'],
        ['Ism Familiya'],
        ['Kurs nomi'],
        ['Boshlanish sanasi: 01.01.2026', 'Berilgan sana: 15.01.2026'],
        ['72 soat', '№ 000123'],
      ),
    ).toEqual({
      fullName: 'Ism Familiya',
      courseTitle: 'Kurs nomi',
      startDate: '01.01.2026',
      issueDate: '15.01.2026',
      hours: '72',
      certificateId: '000123',
    });
  });

  it('Russian', () => {
    expect(
      found(
        ['СЕРТИФИКАТ'],
        ['Настоящим подтверждается, что'],
        ['Ф.И.О.'],
        ['Название курса'],
        ['Дата начала: 01.01.2026', 'Дата выдачи: 15.01.2026'],
        ['Объём: 72 часа', '№ 000123'],
      ),
    ).toEqual({
      fullName: 'Ф.И.О.',
      courseTitle: 'Название курса',
      startDate: '01.01.2026',
      issueDate: '15.01.2026',
      hours: '72',
      certificateId: '000123',
    });
  });

  it.each([
    'STUDENT NAME',
    'Full Name',
    '[Name]',
    '{{Name}}',
    "Recipient's Name",
    'John Doe',
    'Ism Familiya',
    'ISM FAMILIYA SHARIFI',
    'Familiya Ism Sharif',
    "O'quvchi ismi",
    'F.I.SH.',
    'F.I.O.',
    'Исм Фамилия',
    'ФИО',
    'Ф.И.О',
    'Ф.И.Ш.',
    'Фамилия Имя Отчество',
    'Имя Фамилия',
  ])('%s is a name', (text) => {
    expect(found([text])).toEqual({ fullName: text });
  });

  it.each(['Date', 'Sana', 'Дата', 'Issue Date', 'DD.MM.YYYY', 'КК.ОО.ЙЙЙЙ'])(
    '%s is a date',
    (text) => {
      expect(found([text])).toEqual({ issueDate: text });
    },
  );

  it.each(['Course', 'Kurs', 'Курс', 'Course Title Goes Here', "O'quv kursi nomi", 'Kurs mavzusi'])(
    '%s is a course',
    (text) => {
      expect(found([text])).toEqual({ courseTitle: text });
    },
  );

  it('an empty line to write on is the place, not its label', () => {
    expect(found(['Ism: ____________'], ['Sana: __________'])).toEqual({
      fullName: '____________',
      issueDate: '__________',
    });
  });

  it('two dates without words are the start and the end', () => {
    expect(found(['01.01.2026 - 15.01.2026'])).toEqual({
      startDate: '01.01.2026',
      issueDate: '15.01.2026',
    });
  });

  it.each(['CERTIFICATE', 'Certificate', 'СЕРТИФИКАТ', 'SERTIFIKAT'])(
    'the title %s is not the number',
    (title) => {
      expect(found([title], ['No. 000123'])).toEqual({ certificateId: '000123' });
      expect(found([title])).toEqual({});
    },
  );

  it('a sample text for the number is found without a value', () => {
    expect(found(['Certificate Number'])).toEqual({ certificateId: 'Certificate Number' });
    expect(found(['Sertifikat raqami'])).toEqual({ certificateId: 'Sertifikat raqami' });
  });

  it('ordinary sentences and years are left alone', () => {
    expect(
      found(
        ['This certificate is proudly presented to'],
        ['Direktor'],
        ['Toshkent 2026'],
        ['успешно завершил(а) курс'],
        ["o'quv kursini muvaffaqiyatli tamomlagani uchun"],
      ),
    ).toEqual({});
  });
});
