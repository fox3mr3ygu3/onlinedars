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
  _count: { questions: 0, linkedQuestions: 0 },
  ...over,
});

const test = (counts: number[], testEnabled = false, linked: number[] = []) => ({
  testEnabled,
  practices: counts.map((n, i) => ({
    id: `p${i}`,
    title: `P${i}`,
    position: i + 1,
    _count: { questions: n, linkedQuestions: linked[i] ?? 0 },
  })),
});

describe('PracticesService', () => {
  let prisma: PrismaMock;
  let service: PracticesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new PracticesService(asPrisma(prisma));
    prisma.lesson.findUnique.mockResolvedValue({ id: 'l1', moduleId: 'm1' });
    prisma.lesson.update.mockResolvedValue({ moduleId: 'm1' });
    prisma.module.updateMany.mockResolvedValue({ count: 0 });
    prisma.practice.count.mockResolvedValue(0);
  });

  describe('create (any number per test)', () => {
    it('appends a practice at position max+1, also after the 4th', async () => {
      prisma.practice.aggregate.mockResolvedValue({ _max: { position: 7 } });
      prisma.practice.create.mockResolvedValue(practiceRow({ id: 'p8', position: 8 }));
      const p = await service.create(
        { lessonId: 'l1' },
        { title: 'P8', isRequired: true, passScore: 70 },
      );
      expect(prisma.practice.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ lessonId: 'l1', position: 8 }) }),
      );
      expect(p).toMatchObject({ id: 'p8', questionCount: 0 });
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
      prisma.module.findUnique.mockResolvedValue({ id: 'm1', lessons: [] });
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

  describe('setTest (needs a question to be on)', () => {
    it.each([[[0]], [[0, 0]], [[]]])(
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

    it('switches a module test of any size on', async () => {
      prisma.module.findUnique.mockResolvedValue(test([5, 0, 12]));
      const c = await service.setTest({ moduleId: 'm1' }, true);
      expect(c).toMatchObject({ moduleId: 'm1', testEnabled: true, totalQuestions: 17 });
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
          'ERROR: TEST_INCOMPLETE: test of Lesson l1 has no questions',
          { clientVersion: '6.19.3' },
        ),
      );
      const e = await errorOf(() => service.setTest({ lessonId: 'l1' }, true));
      expect(e.code).toBe(ErrorCode.TEST_INCOMPLETE);
    });
  });

  describe('auto-create test (lesson-test questions linked into a module test)', () => {
    const modulePractice = () =>
      prisma.practice.findUnique.mockResolvedValue({ moduleId: 'm1', lessonId: null });
    const pool = (n: number) =>
      prisma.question.findMany.mockResolvedValue(
        Array.from({ length: n }, (_, i) => ({ id: `lq${i}` })),
      );
    const linkedNow = (count: number, max: number | null) =>
      prisma.practiceQuestionLink.aggregate.mockResolvedValue({
        _count: count,
        _max: { position: max },
      });

    beforeEach(() => {
      prisma.practice.findUniqueOrThrow.mockResolvedValue(
        practiceRow({
          lessonId: null,
          moduleId: 'm1',
          _count: { questions: 0, linkedQuestions: 3 },
        }),
      );
      prisma.question.count.mockResolvedValue(0);
    });

    it('links N random questions after the ones already there, in one transaction', async () => {
      modulePractice();
      pool(10);
      linkedNow(2, 2);
      const res = await service.autoCreate('p1', 3);
      expect(res.added).toBe(3);
      const { data } = prisma.practiceQuestionLink.createMany.mock.calls[0]![0];
      expect(data.map((d: { position: number }) => d.position)).toEqual([3, 4, 5]);
      expect(new Set(data.map((d: { questionId: string }) => d.questionId)).size).toBe(3);
      expect(data.every((d: { practiceId: string }) => d.practiceId === 'p1')).toBe(true);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      // Only questions of the module's published lessons that are not linked yet.
      expect(prisma.question.findMany).toHaveBeenCalledWith({
        where: {
          practice: { lesson: { moduleId: 'm1', isPublished: true } },
          linkedIn: { none: { practiceId: 'p1' } },
        },
        select: { id: true },
      });
      expect(res.practice).toMatchObject({ linkedQuestionCount: 3, moduleId: 'm1' });
    });

    it('adds fewer when the pool runs out', async () => {
      modulePractice();
      pool(2);
      linkedNow(0, null);
      expect((await service.autoCreate('p1', 5)).added).toBe(2);
    });

    it('409 POOL_EMPTY when there is nothing left to pick', async () => {
      modulePractice();
      pool(0);
      linkedNow(4, 4);
      const e = await errorOf(() => service.autoCreate('p1', 5));
      expect(e.code).toBe(ErrorCode.POOL_EMPTY);
      expect(e.getStatus?.()).toBe(409);
      expect(prisma.practiceQuestionLink.createMany).not.toHaveBeenCalled();
    });

    it('409 POOL_EMPTY when the practice is full', async () => {
      modulePractice();
      pool(10);
      prisma.question.count.mockResolvedValue(150);
      linkedNow(50, 50);
      expect((await errorOf(() => service.autoCreate('p1', 5))).code).toBe(ErrorCode.POOL_EMPTY);
    });

    it('a lesson practice cannot take lesson-test questions', async () => {
      prisma.practice.findUnique.mockResolvedValue({ moduleId: null, lessonId: 'l1' });
      const e = await errorOf(() => service.autoCreate('p1', 3));
      expect(e.code).toBe(ErrorCode.VALIDATION_FAILED);
      expect((await errorOf(() => service.listLinked('p1'))).code).toBe(
        ErrorCode.VALIDATION_FAILED,
      );
    });

    it('lists linked questions with the lesson they belong to', async () => {
      modulePractice();
      prisma.practiceQuestionLink.findMany.mockResolvedValue([
        {
          position: 1,
          question: {
            id: 'lq1',
            type: 'TRUE_FALSE',
            prompt: 'Savol?',
            points: 2,
            practice: { id: 'lp1', lesson: { id: 'l1', title: '1-dars' } },
          },
        },
      ]);
      const res = await service.listLinked('p1');
      expect(res.items).toEqual([
        {
          questionId: 'lq1',
          position: 1,
          type: 'TRUE_FALSE',
          prompt: 'Savol?',
          points: 2,
          lessonId: 'l1',
          lessonTitle: '1-dars',
          lessonPracticeId: 'lp1',
        },
      ]);
    });

    it('unlink keeps the question in its lesson and switches an empty live test off', async () => {
      modulePractice();
      prisma.practiceQuestionLink.deleteMany.mockResolvedValue({ count: 1 });
      prisma.practiceQuestionLink.count.mockResolvedValue(0);
      prisma.module.updateMany.mockResolvedValue({ count: 1 });
      expect(await service.unlink('p1', 'lq1')).toEqual({ deleted: true, testDisabled: true });
      expect(prisma.practiceQuestionLink.deleteMany).toHaveBeenCalledWith({
        where: { practiceId: 'p1', questionId: 'lq1' },
      });
      expect(prisma.question.delete).not.toHaveBeenCalled();
    });

    it('unlink of a question that is not linked is 404', async () => {
      modulePractice();
      prisma.practiceQuestionLink.deleteMany.mockResolvedValue({ count: 0 });
      expect((await errorOf(() => service.unlink('p1', 'x'))).code).toBe(ErrorCode.NOT_FOUND);
    });

    it('reports what is still free to pick on a module practice, null on a lesson', async () => {
      prisma.practice.update.mockResolvedValue(practiceRow({ lessonId: null, moduleId: 'm1' }));
      prisma.question.count.mockResolvedValue(7);
      expect(await service.update('p1', { title: 'T' })).toMatchObject({ poolAvailable: 7 });
      prisma.practice.update.mockResolvedValue(practiceRow());
      expect(await service.update('p1', { title: 'T' })).toMatchObject({
        poolAvailable: null,
        linkedQuestionCount: 0,
      });
    });

    it('a module test with only linked questions can be switched on', async () => {
      prisma.module.findUnique.mockResolvedValue(test([0], false, [4]));
      const c = await service.setTest({ moduleId: 'm1' }, true);
      expect(c).toMatchObject({ testEnabled: true, totalQuestions: 4 });
      prisma.module.findUnique.mockResolvedValue(test([0], false, [0]));
      const e = await errorOf(() => service.setTest({ moduleId: 'm1' }, true));
      expect(e.code).toBe(ErrorCode.TEST_INCOMPLETE);
    });
  });

  describe('remove', () => {
    it('switches a live test that lost its last question off in the same transaction', async () => {
      prisma.practice.findUnique.mockResolvedValue({ lessonId: 'l1', moduleId: null });
      prisma.question.count.mockResolvedValue(0);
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
      expect(order).toEqual(['delete', 'disable']);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('keeps the test on while other questions are left', async () => {
      prisma.practice.findUnique.mockResolvedValue({ lessonId: null, moduleId: 'm1' });
      prisma.question.count.mockResolvedValue(3);
      expect(await service.remove('p1')).toEqual({ deleted: true, testDisabled: false });
      expect(prisma.question.count).toHaveBeenCalledWith({
        where: { practice: { moduleId: 'm1' } },
      });
      expect(prisma.module.updateMany).not.toHaveBeenCalled();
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
