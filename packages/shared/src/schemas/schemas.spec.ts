import { describe, expect, it } from 'vitest';
import { QuestionType } from '../enums';
import { loginSchema, otpRequestSchema } from './auth';
import { createStudentSchema } from './learning';
import { courseInputSchema, questionInputSchema, blankIndexesIn } from './content';
import { loginIdentifierWhere, normalizeUzPhone, parseLoginIdentifier } from './identity';
import { createAccessRequestSchema, rejectAccessRequestSchema } from './access-requests';

describe('identity helpers', () => {
  it('normalises Uzbek phone numbers', () => {
    expect(normalizeUzPhone('+998 90 123 45 67')).toBe('+998901234567');
    expect(normalizeUzPhone('901234567')).toBe('+998901234567');
    expect(normalizeUzPhone('998901234567')).toBe('+998901234567');
    expect(normalizeUzPhone('12345')).toBeNull();
  });

  it('detects username vs email vs phone logins', () => {
    expect(parseLoginIdentifier(' Ali.Valiyev ')).toEqual({
      kind: 'username',
      username: 'ali.valiyev',
    });
    expect(parseLoginIdentifier(' Ali@Example.UZ ')).toEqual({
      kind: 'email',
      email: 'ali@example.uz',
    });
    expect(parseLoginIdentifier('90 123 45 67')).toEqual({ kind: 'phone', phone: '+998901234567' });
    expect(parseLoginIdentifier('+998901234567')).toEqual({
      kind: 'phone',
      phone: '+998901234567',
    });
    expect(parseLoginIdentifier('ab')).toBeNull();
    expect(parseLoginIdentifier('1abc')).toBeNull();
    expect(parseLoginIdentifier('ali valiyev')).toBeNull();
  });

  it('builds the lookup for each kind of login', () => {
    expect(loginIdentifierWhere({ kind: 'username', username: 'ali' })).toEqual({
      username: 'ali',
    });
    expect(loginIdentifierWhere({ kind: 'email', email: 'a@b.uz' })).toEqual({ email: 'a@b.uz' });
    expect(loginIdentifierWhere({ kind: 'phone', phone: '+998901234567' })).toEqual({
      phone: '+998901234567',
    });
  });
});

describe('auth schemas', () => {
  it('rejects an unparseable login', () => {
    expect(loginSchema.safeParse({ login: 'ab', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ login: 'ali valiyev', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ login: 'ali', password: 'x' }).success).toBe(true);
  });

  it('only allows phone-verification OTPs (no public sign-up)', () => {
    expect(otpRequestSchema.safeParse({ phone: '901234567', purpose: 'REGISTER' }).success).toBe(
      false,
    );
    expect(
      otpRequestSchema.safeParse({ phone: '901234567', purpose: 'VERIFY_PHONE' }).success,
    ).toBe(true);
  });
});

describe('createStudentSchema (admin creates accounts)', () => {
  const base = { fullName: 'Ali Valiyev', username: 'ali', password: 'secret123' };

  it('requires a valid login; email and phone are optional', () => {
    const { username: _omit, ...noLogin } = base;
    expect(createStudentSchema.safeParse(noLogin).success).toBe(false);
    expect(createStudentSchema.safeParse({ ...base, username: '9ali' }).success).toBe(false);
    expect(createStudentSchema.safeParse({ ...base, username: 'a b c' }).success).toBe(false);
    expect(createStudentSchema.parse({ ...base, username: ' Ali_V ' }).username).toBe('ali_v');
    expect(createStudentSchema.safeParse(base).success).toBe(true);
  });

  it('normalises the login and needs no OTP for a phone', () => {
    const r = createStudentSchema.parse({ ...base, phone: '901234567', email: 'ALI@X.UZ' });
    expect(r.phone).toBe('+998901234567');
    expect(r.email).toBe('ali@x.uz');
    expect(r.courseIds).toEqual([]);
  });

  it('rejects short passwords', () => {
    expect(
      createStudentSchema.safeParse({ ...base, email: 'a@b.uz', password: '123' }).success,
    ).toBe(false);
  });
});

describe('content schemas', () => {
  it('courses have no price: price fields are stripped', () => {
    const parsed = courseInputSchema.parse({
      slug: 'js-asoslari',
      title: 'JS asoslari',
      isFree: false,
      price: 100,
    });
    expect(parsed).not.toHaveProperty('price');
    expect(parsed).not.toHaveProperty('isFree');
  });

  it('validates single-choice questions have exactly one correct option', () => {
    const q = {
      type: QuestionType.MULTIPLE_CHOICE,
      prompt: '2+2?',
      options: [
        { text: '4', isCorrect: true },
        { text: '5', isCorrect: true },
      ],
    };
    expect(questionInputSchema.safeParse(q).success).toBe(false);
    expect(questionInputSchema.safeParse({ ...q, isMultiple: true }).success).toBe(true);
  });

  it('validates TRUE_FALSE shape', () => {
    const q = {
      type: QuestionType.TRUE_FALSE,
      prompt: 'Yer dumaloq',
      options: [
        { text: "To'g'ri", isCorrect: true },
        { text: "Noto'g'ri", isCorrect: false },
      ],
    };
    expect(questionInputSchema.safeParse(q).success).toBe(true);
    expect(questionInputSchema.safeParse({ ...q, options: [q.options[0]] }).success).toBe(false);
  });

  it('validates MATCHING requires pairs', () => {
    const q = {
      type: QuestionType.MATCHING,
      prompt: 'Moslang',
      options: [{ text: 'HTML', matchText: 'Tuzilma' }, { text: 'CSS' }],
    };
    expect(questionInputSchema.safeParse(q).success).toBe(false);
  });

  it('validates FILL_BLANK answers match placeholders', () => {
    expect(blankIndexesIn('a {{0}} b {{1}} {{0}}')).toEqual([0, 1]);
    const q = {
      type: QuestionType.FILL_BLANK,
      prompt: '{{0}} — dasturlash tili',
      options: [{ text: 'JavaScript', blankIndex: 0 }],
    };
    expect(questionInputSchema.safeParse(q).success).toBe(true);
    expect(questionInputSchema.safeParse({ ...q, prompt: 'no blanks' }).success).toBe(false);
  });

  it('requires an image for IMAGE_BASED', () => {
    const q = {
      type: QuestionType.IMAGE_BASED,
      prompt: 'Rasmda nima?',
      options: [{ text: 'Mushuk', isCorrect: true }, { text: 'It' }],
    };
    expect(questionInputSchema.safeParse(q).success).toBe(false);
    expect(
      questionInputSchema.safeParse({ ...q, imageUrl: 'https://example.com/cat.png' }).success,
    ).toBe(true);
  });
});

describe('access request schemas', () => {
  it('accepts an optional trimmed message', () => {
    expect(createAccessRequestSchema.parse({ courseId: 'c1' })).toEqual({ courseId: 'c1' });
    expect(createAccessRequestSchema.parse({ courseId: 'c1', message: '  salom ' })).toEqual({
      courseId: 'c1',
      message: 'salom',
    });
    expect(createAccessRequestSchema.safeParse({}).success).toBe(false);
    expect(
      createAccessRequestSchema.safeParse({ courseId: 'c1', message: 'x'.repeat(1001) }).success,
    ).toBe(false);
  });

  it('requires a rejection reason', () => {
    expect(rejectAccessRequestSchema.safeParse({}).success).toBe(false);
    expect(rejectAccessRequestSchema.safeParse({ reason: '  ' }).success).toBe(false);
    expect(rejectAccessRequestSchema.safeParse({ reason: 'Guruh to`ldi' }).success).toBe(true);
  });
});
