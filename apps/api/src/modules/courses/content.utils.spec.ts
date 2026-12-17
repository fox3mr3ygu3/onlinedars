import { ErrorCode } from '@onlinedars/shared';
import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { AppException } from '../../common/errors/app.exception';
import {
  assertSamePermutation,
  computeCompleteness,
  disableTestIfEmpty,
  listOf,
  nextPosition,
  rethrowContentError,
  testHasQuestions,
  triggerErrorCode,
} from './content.utils';
import { createPrismaMock, errorOf } from './testing/prisma-mock';

const known = (code: string, message = 'x', meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: '6.19.3', meta });
const unknown = (message: string) =>
  new Prisma.PrismaClientUnknownRequestError(message, { clientVersion: '6.19.3' });

const practices = (counts: number[], linked: number[] = []) =>
  counts.map((n, i) => ({
    id: `p${i + 1}`,
    title: `P${i + 1}`,
    position: i + 1,
    _count: { questions: n, linkedQuestions: linked[i] ?? 0 },
  }));

describe('triggerErrorCode (DB triggers → ErrorCode)', () => {
  it('maps the trigger message of an unknown request error', () => {
    const message = 'db error: ERROR: TEST_INCOMPLETE: test of Lesson c3 has no questions';
    expect(triggerErrorCode(unknown(message))).toBe(ErrorCode.TEST_INCOMPLETE);
  });

  it('reads the database message from a known error meta (P2010 raw query failed)', () => {
    const e = known('P2010', 'Raw query failed', {
      message: 'ERROR: TEST_INCOMPLETE: test of Module x has no questions',
    });
    expect(triggerErrorCode(e)).toBe(ErrorCode.TEST_INCOMPLETE);
  });

  it('ignores unrelated errors', () => {
    expect(triggerErrorCode(new Error('connection reset'))).toBeNull();
    expect(triggerErrorCode(undefined)).toBeNull();
  });
});

describe('rethrowContentError', () => {
  it('turns a trigger violation into 409 with the same code', async () => {
    const e = await errorOf(() =>
      rethrowContentError(unknown('TEST_INCOMPLETE: test of Lesson p has no questions')),
    );
    expect(e).toBeInstanceOf(AppException);
    expect(e.code).toBe(ErrorCode.TEST_INCOMPLETE);
    expect(e.getStatus?.()).toBe(409);
  });

  it('maps unique slug → SLUG_TAKEN, other unique → CONFLICT', async () => {
    expect(
      (await errorOf(() => rethrowContentError(known('P2002', 'u', { target: ['slug'] })))).code,
    ).toBe(ErrorCode.SLUG_TAKEN);
    expect(
      (await errorOf(() => rethrowContentError(known('P2002', 'u', { target: ['email'] })))).code,
    ).toBe(ErrorCode.CONFLICT);
  });

  it('maps not found and foreign key errors', async () => {
    const nf = await errorOf(() => rethrowContentError(known('P2025')));
    expect(nf.code).toBe(ErrorCode.NOT_FOUND);
    expect(nf.getStatus?.()).toBe(404);
    const fk = await errorOf(() =>
      rethrowContentError(known('P2003', 'fk', { field_name: 'directionId' })),
    );
    expect(fk.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(fk.getStatus?.()).toBe(400);
  });

  it('rethrows AppExceptions and unknown errors unchanged', async () => {
    const app = AppException.forbidden();
    expect(await errorOf(() => rethrowContentError(app))).toBe(app);
    const other = new Error('boom');
    expect(await errorOf(() => rethrowContentError(other))).toBe(other);
  });
});

describe('computeCompleteness (size of a test)', () => {
  it.each([
    [[], 0, false],
    [[0, 0], 0, false],
    [[1], 1, true],
    [[3, 0, 25], 28, true],
  ])('%j: %d questions, ready %s', (counts, totalQuestions, ready) => {
    const c = computeCompleteness(
      { lessonId: 'l1' },
      { testEnabled: false, practices: practices(counts) },
    );
    expect(c).toMatchObject({
      lessonId: 'l1',
      moduleId: null,
      practices: counts.length,
      totalQuestions,
      ready,
    });
  });

  it('reports per-practice counters in position order', () => {
    const rows = practices([6, 3]).reverse();
    const c = computeCompleteness({ moduleId: 'm' }, { testEnabled: true, practices: rows });
    expect(c.questionsPerPractice.map((p) => [p.position, p.questions])).toEqual([
      [1, 6],
      [2, 3],
    ]);
    expect(c).toMatchObject({ lessonId: null, moduleId: 'm', testEnabled: true });
  });

  it('a module test counts the lesson-test questions linked into it', () => {
    const c = computeCompleteness(
      { moduleId: 'm' },
      { testEnabled: false, practices: practices([0, 2], [5, 8]) },
    );
    expect(c.questionsPerPractice.map((p) => [p.questions, p.linkedQuestions])).toEqual([
      [0, 5],
      [2, 8],
    ]);
    expect(c).toMatchObject({ totalQuestions: 15, ready: true });
  });

  it('a test with only linked questions is ready; with none it is not', () => {
    const ready = (linked: number) =>
      computeCompleteness(
        { moduleId: 'm' },
        { testEnabled: false, practices: practices([0], [linked]) },
      ).ready;
    expect(ready(1)).toBe(true);
    expect(ready(0)).toBe(false);
  });
});

describe('small helpers', () => {
  it('assertSamePermutation accepts a permutation and rejects anything else', async () => {
    expect(() => assertSamePermutation(['a', 'b', 'c'], ['c', 'a', 'b'])).not.toThrow();
    for (const ids of [
      ['a', 'b'],
      ['a', 'b', 'b'],
      ['a', 'b', 'x'],
      ['a', 'b', 'c', 'd'],
    ]) {
      const e = await errorOf(() => assertSamePermutation(['a', 'b', 'c'], ids));
      expect(e.code).toBe(ErrorCode.REORDER_MISMATCH);
    }
  });

  it('nextPosition appends after the max', () => {
    expect(nextPosition(null)).toBe(1);
    expect(nextPosition(4)).toBe(5);
  });

  it('listOf wraps items in the list envelope', () => {
    expect(listOf([1, 2])).toEqual({ items: [1, 2], total: 2, page: 1, pageSize: 2 });
  });

  it('disableTestIfEmpty only touches a live test without questions, of the practice owner', async () => {
    const prisma = createPrismaMock();
    prisma.question.count.mockResolvedValue(0);
    prisma.lesson.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await disableTestIfEmpty(prisma as never, { lessonId: 'l1', moduleId: null })).toBe(
      true,
    );
    expect(prisma.lesson.updateMany).toHaveBeenCalledWith({
      where: { id: 'l1', testEnabled: true },
      data: { testEnabled: false },
    });
    // Nobody has to rewatch a lesson for a test that is gone.
    expect(prisma.lessonProgress.updateMany).toHaveBeenCalledWith({
      where: { lessonId: 'l1', rewatchFrom: { not: null } },
      data: { rewatchFrom: null },
    });
    prisma.module.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await disableTestIfEmpty(prisma as never, { lessonId: null, moduleId: 'm1' })).toBe(
      false,
    );
    expect(prisma.module.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', testEnabled: true },
      data: { testEnabled: false },
    });

    prisma.lesson.updateMany.mockClear();
    prisma.question.count.mockResolvedValue(1);
    expect(await disableTestIfEmpty(prisma as never, { lessonId: 'l1', moduleId: null })).toBe(
      false,
    );
    expect(prisma.lesson.updateMany).not.toHaveBeenCalled();
  });
  it('a module test with a linked question of a published lesson is not empty', async () => {
    const prisma = createPrismaMock();
    prisma.question.count.mockResolvedValue(0);
    prisma.practiceQuestionLink.count.mockResolvedValueOnce(3);
    expect(await testHasQuestions(prisma as never, { moduleId: 'm1' })).toBe(true);
    expect(prisma.practiceQuestionLink.count).toHaveBeenLastCalledWith({
      where: {
        practice: { moduleId: 'm1' },
        question: { practice: { lesson: { isPublished: true } } },
      },
    });
    prisma.practiceQuestionLink.count.mockResolvedValueOnce(0);
    expect(await testHasQuestions(prisma as never, { moduleId: 'm1' })).toBe(false);
    // A lesson test never counts links.
    expect(await testHasQuestions(prisma as never, { lessonId: 'l1' })).toBe(false);
    expect(prisma.practiceQuestionLink.count).toHaveBeenCalledTimes(2);
  });

  it('losing the last lesson-test question also switches off a module test of links only', async () => {
    const prisma = createPrismaMock();
    prisma.question.count.mockResolvedValue(0);
    prisma.practiceQuestionLink.count.mockResolvedValue(0);
    prisma.lesson.findUnique.mockResolvedValue({ moduleId: 'm1' });
    prisma.lesson.updateMany.mockResolvedValue({ count: 0 });
    prisma.module.updateMany.mockResolvedValue({ count: 1 });
    expect(await disableTestIfEmpty(prisma as never, { lessonId: 'l1', moduleId: null })).toBe(
      false,
    );
    expect(prisma.module.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', testEnabled: true },
      data: { testEnabled: false },
    });
  });
});
