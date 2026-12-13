import { ErrorCode } from '@onlinedars/shared';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  asPrisma,
  createPrismaMock,
  errorOf,
  type PrismaMock,
} from '../courses/testing/prisma-mock';
import { PracticesService } from './practices.service';

const practiceRow = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  lessonId: 'l1',
  moduleId: null,
  title: 'Amaliyot',
  description: null,
  position: 1,
  isRequired: true,
  passScore: 0,
  _count: { questions: 0 },
  ...over,
});

describe('PracticesService', () => {
  let prisma: PrismaMock;
  let service: PracticesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new PracticesService(asPrisma(prisma));
    prisma.lesson.findUnique.mockResolvedValue({ id: 'l1' });
  });

  describe('create (max 4 per test)', () => {
    it('appends the 4th practice at position max+1', async () => {
      prisma.practice.aggregate.mockResolvedValue({ _count: { _all: 3 }, _max: { position: 3 } });
      prisma.practice.create.mockResolvedValue(practiceRow({ id: 'p4', position: 4 }));
      const p = await service.create(
        { lessonId: 'l1' },
        {
          title: 'P4',
          isRequired: true,
          passScore: 0,
        },
      );
      expect(prisma.practice.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ lessonId: 'l1', position: 4 }) }),
      );
      expect(p).toMatchObject({ id: 'p4', questionCount: 0, questionsRequired: 6 });
    });

    it('rejects a 5th practice with 409 LESSON_PRACTICE_LIMIT and does not insert', async () => {
      prisma.practice.aggregate.mockResolvedValue({ _count: { _all: 4 }, _max: { position: 4 } });
      const e = await errorOf(() =>
        service.create({ lessonId: 'l1' }, { title: 'P5', isRequired: true, passScore: 0 }),
      );
      expect(e.code).toBe(ErrorCode.LESSON_PRACTICE_LIMIT);
      expect(e.getStatus?.()).toBe(409);
      expect(prisma.practice.create).not.toHaveBeenCalled();
    });

    it('maps the DB trigger error (race past the service check) to LESSON_PRACTICE_LIMIT', async () => {
      prisma.practice.aggregate.mockResolvedValue({ _count: { _all: 3 }, _max: { position: 3 } });
      prisma.practice.create.mockRejectedValue(
        new Prisma.PrismaClientUnknownRequestError(
          'ERROR: LESSON_PRACTICE_LIMIT: lesson l1 already has 4 practices',
          { clientVersion: '6.19.3' },
        ),
      );
      const e = await errorOf(() =>
        service.create({ lessonId: 'l1' }, { title: 'P', isRequired: true, passScore: 0 }),
      );
      expect(e.code).toBe(ErrorCode.LESSON_PRACTICE_LIMIT);
    });

    it('404 for an unknown lesson', async () => {
      prisma.lesson.findUnique.mockResolvedValue(null);
      const e = await errorOf(() =>
        service.create({ lessonId: 'nope' }, { title: 'P', isRequired: true, passScore: 0 }),
      );
      expect(e.code).toBe(ErrorCode.NOT_FOUND);
    });
  });

  describe('the test of a module', () => {
    it('adds practices to the module', async () => {
      prisma.module.findUnique.mockResolvedValue({ id: 'm1' });
      prisma.practice.aggregate.mockResolvedValue({
        _count: { _all: 0 },
        _max: { position: null },
      });
      prisma.practice.create.mockResolvedValue(practiceRow({ lessonId: null, moduleId: 'm1' }));
      const p = await service.create(
        { moduleId: 'm1' },
        { title: 'P1', isRequired: true, passScore: 0 },
      );
      expect(prisma.practice.create.mock.calls[0]![0].data).toMatchObject({
        moduleId: 'm1',
        position: 1,
      });
      expect(p).toMatchObject({ lessonId: null, moduleId: 'm1' });
    });

    it('404 for an unknown module', async () => {
      prisma.module.findUnique.mockResolvedValue(null);
      expect((await errorOf(() => service.listFor({ moduleId: 'x' }))).code).toBe(
        ErrorCode.NOT_FOUND,
      );
    });
  });

  describe('setTest (4×6 to be on)', () => {
    const test = (counts: number[], testEnabled = false) => ({
      testEnabled,
      practices: counts.map((n, i) => ({
        id: `p${i}`,
        title: `P${i}`,
        position: i + 1,
        _count: { questions: n },
      })),
    });

    it.each([[[6, 6, 6]], [[6, 6, 6, 5]], [[]]])(
      'refuses %j with 409 TEST_INCOMPLETE and the counters in details',
      async (counts) => {
        prisma.lesson.findUnique.mockResolvedValue(test(counts));
        const e = await errorOf(() => service.setTest({ lessonId: 'l1' }, true));
        expect(e.code).toBe(ErrorCode.TEST_INCOMPLETE);
        expect(e.getStatus?.()).toBe(409);
        expect(e.details).toMatchObject({ ready: false, practices: counts.length });
        expect(prisma.lesson.update).not.toHaveBeenCalled();
      },
    );

    it('switches a complete module test on', async () => {
      prisma.module.findUnique.mockResolvedValue(test([6, 6, 6, 6]));
      const c = await service.setTest({ moduleId: 'm1' }, true);
      expect(c).toMatchObject({ moduleId: 'm1', testEnabled: true, totalQuestions: 24 });
      expect(prisma.module.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { testEnabled: true },
      });
    });

    it('off: completes the lesson for students who were only waiting for the test', async () => {
      prisma.lesson.findUnique.mockResolvedValue(test([6, 6, 6, 6], true));
      const c = await service.setTest({ lessonId: 'l1' }, false);
      expect(c.testEnabled).toBe(false);
      expect(prisma.lessonProgress.updateMany).toHaveBeenCalledWith({
        where: { lessonId: 'l1', materialViewedAt: { not: null }, completedAt: null },
        data: { completedAt: expect.any(Date) },
      });
    });

    it('changes nothing when the test already is in that state', async () => {
      prisma.lesson.findUnique.mockResolvedValue(test([6, 6, 6, 6], true));
      await service.setTest({ lessonId: 'l1' }, true);
      expect(prisma.lesson.update).not.toHaveBeenCalled();
    });

    it('maps the DB trigger if a race slips past the check', async () => {
      prisma.lesson.findUnique.mockResolvedValue(test([6, 6, 6, 6]));
      prisma.lesson.update.mockRejectedValue(
        new Prisma.PrismaClientUnknownRequestError(
          'ERROR: TEST_INCOMPLETE: test of Lesson l1 needs 4 practices x 6 questions',
          { clientVersion: '6.19.3' },
        ),
      );
      const e = await errorOf(() => service.setTest({ lessonId: 'l1' }, true));
      expect(e.code).toBe(ErrorCode.TEST_INCOMPLETE);
    });
  });

  describe('remove', () => {
    it('switches a test that is on off in the same transaction', async () => {
      prisma.practice.findUnique.mockResolvedValue({ lessonId: 'l1', moduleId: null });
      const order: string[] = [];
      prisma.lesson.updateMany.mockImplementation(async () => {
        expect(prisma.inTransaction).toBe(true);
        order.push('disable');
        return { count: 1 };
      });
      prisma.practice.delete.mockImplementation(async () => {
        expect(prisma.inTransaction).toBe(true);
        order.push('delete');
        return {};
      });
      const res = await service.remove('p1');
      expect(res).toEqual({ deleted: true, testDisabled: true });
      expect(order).toEqual(['disable', 'delete']);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('reports testDisabled=false when the test was off', async () => {
      prisma.practice.findUnique.mockResolvedValue({ lessonId: 'l1', moduleId: null });
      prisma.lesson.updateMany.mockResolvedValue({ count: 0 });
      prisma.practice.delete.mockResolvedValue({});
      expect(await service.remove('p1')).toEqual({ deleted: true, testDisabled: false });
    });

    it('404 for an unknown practice', async () => {
      prisma.practice.findUnique.mockResolvedValue(null);
      expect((await errorOf(() => service.remove('x'))).code).toBe(ErrorCode.NOT_FOUND);
      expect(prisma.practice.delete).not.toHaveBeenCalled();
    });
  });

  it('get returns questions with correct answers for staff', async () => {
    prisma.practice.findUnique.mockResolvedValue({
      ...practiceRow({ _count: { questions: 1 } }),
      questions: [
        {
          id: 'q1',
          practiceId: 'p1',
          type: 'TRUE_FALSE',
          prompt: 'Yer yumaloqmi?',
          imageUrl: null,
          explanation: 'Ha',
          isMultiple: false,
          points: 1,
          position: 1,
          options: [
            {
              id: 'o1',
              text: "To'g'ri",
              imageUrl: null,
              isCorrect: true,
              matchText: null,
              blankIndex: null,
              position: 1,
            },
            {
              id: 'o2',
              text: "Noto'g'ri",
              imageUrl: null,
              isCorrect: false,
              matchText: null,
              blankIndex: null,
              position: 2,
            },
          ],
        },
      ],
    });
    const p = await service.get('p1');
    expect(p.questions[0]!.options.map((o) => o.isCorrect)).toEqual([true, false]);
  });

  it('reorder rejects ids that are not exactly the lesson practices', async () => {
    prisma.practice.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    const e = await errorOf(() => service.reorder({ lessonId: 'l1' }, ['p1']));
    expect(e.code).toBe(ErrorCode.REORDER_MISMATCH);
    expect(prisma.practice.update).not.toHaveBeenCalled();
  });

  it('reorder writes positions 1..n', async () => {
    prisma.practice.findMany
      .mockResolvedValueOnce([{ id: 'p1' }, { id: 'p2' }])
      .mockResolvedValueOnce([]);
    await service.reorder({ lessonId: 'l1' }, ['p2', 'p1']);
    expect(prisma.practice.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'p2' },
      data: { position: 1 },
    });
    expect(prisma.practice.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'p1' },
      data: { position: 2 },
    });
  });
});
