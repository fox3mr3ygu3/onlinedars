import { ErrorCode, QuestionType } from '@onlinedars/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../common/errors/app.exception';
import type { OwnershipService } from '../../common/ownership/ownership.service';
import { CourseStateService } from './course-state.service';
import { DashboardService } from './dashboard.service';
import { ProgressService } from './progress.service';
import { createMockPrisma, type MockPrisma } from './testing/mock-prisma';

async function expectCode(p: Promise<unknown>, code: string, status?: number) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppException);
  expect((err as AppException).code).toBe(code);
  if (status) expect((err as AppException).getStatus()).toBe(status);
}

const USER = 'u1';

/** Course c1: module m1 → lessons L1, L2 (L2 locked until L1 done), each with practices. */
function courseRow(sequentialUnlock = true) {
  return {
    id: 'c1',
    slug: 'demo',
    title: 'Demo',
    coverImageUrl: null,
    language: 'UZ',
    sequentialUnlock,
    modules: [
      {
        id: 'm1',
        title: 'M1',
        description: null,
        position: 1,
        testEnabled: false,
        practices: [] as { id: string; isRequired: boolean }[],
        lessons: [
          {
            id: 'L1',
            title: 'L1',
            position: 1,
            durationMinutes: 10,
            isRequired: true,
            testEnabled: true,
            practices: [{ id: 'p1' }],
          },
          {
            id: 'L2',
            title: 'L2',
            position: 2,
            durationMinutes: 10,
            isRequired: true,
            testEnabled: true,
            practices: [{ id: 'p2' }],
          },
        ],
      },
    ],
  };
}

const question = {
  id: 'q1',
  type: QuestionType.MULTIPLE_CHOICE,
  prompt: '2+2?',
  imageUrl: null,
  explanation: 'Because math',
  isMultiple: false,
  points: 1,
  position: 1,
  options: [
    {
      id: 'o1',
      text: '4',
      imageUrl: null,
      isCorrect: true,
      matchText: null,
      blankIndex: null,
      position: 1,
    },
    {
      id: 'o2',
      text: '5',
      imageUrl: null,
      isCorrect: false,
      matchText: null,
      blankIndex: null,
      position: 2,
    },
  ],
};

function practiceRow(id = 'p1', lessonId = 'L1', passScore = 50) {
  return {
    id,
    lessonId,
    moduleId: null,
    title: 'Practice',
    description: null,
    passScore,
    isRequired: true,
    randomQuestionCount: 0,
    lesson: { isPublished: true, testEnabled: true, module: { courseId: 'c1' } },
    questions: [question],
  };
}

let mock: MockPrisma;
let enrolled: boolean;
let progress: ProgressService;
let dashboard: DashboardService;

beforeEach(() => {
  const m = createMockPrisma();
  mock = m.mock;
  enrolled = true;
  const ownership = { isEnrolled: vi.fn(async () => enrolled) } as unknown as OwnershipService;
  const state = new CourseStateService(m.prisma, ownership);
  progress = new ProgressService(m.prisma, state);
  dashboard = new DashboardService(m.prisma, state);
  mock.course.findUnique.mockResolvedValue(courseRow());
});

describe('course tree', () => {
  it('denies a student who is not enrolled (403 NOT_ENROLLED)', async () => {
    enrolled = false;
    await expectCode(progress.getCourseTree(USER, 'c1'), ErrorCode.NOT_ENROLLED, 403);
  });

  it('returns lock state: L1 open, L2 locked; exam locked', async () => {
    const tree = await progress.getCourseTree(USER, 'c1');
    const [l1, l2] = tree.modules[0]!.lessons;
    expect(l1!.isLocked).toBe(false);
    expect(l2!.isLocked).toBe(true);
    expect(tree.exam.isLocked).toBe(true);
    expect(tree.progress.percent).toBe(0);
    expect(tree.nextLessonId).toBe('L1');
  });

  it('unlocks L2 once L1 is complete; 50% progress', async () => {
    mock.lessonProgress.findMany.mockResolvedValue([
      {
        lessonId: 'L1',
        materialViewedAt: new Date(),
        completedAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    const tree = await progress.getCourseTree(USER, 'c1');
    expect(tree.modules[0]!.lessons[1]!.isLocked).toBe(false);
    expect(tree.progress.percent).toBe(50);
  });

  it('with sequentialUnlock off every lesson is open', async () => {
    mock.course.findUnique.mockResolvedValue(courseRow(false));
    const tree = await progress.getCourseTree(USER, 'c1');
    expect(tree.modules[0]!.lessons.every((l) => !l.isLocked)).toBe(true);
  });

  it('only queries progress rows of the caller', async () => {
    await progress.getCourseTree(USER, 'c1');
    expect(mock.lessonProgress.findMany.mock.calls[0]![0].where.userId).toBe(USER);
    expect(mock.practiceAttempt.findMany.mock.calls[0]![0].where.userId).toBe(USER);
  });
});

describe('lessons', () => {
  /** 8 of 10 minutes: enough to count as watched. */
  const watched = { materialViewedAt: null, rewatchFrom: null, watchedSeconds: 480 };
  const lessonRow = (id: string, isPublished = true, testEnabled = true) => ({
    id,
    title: id,
    summary: null,
    durationMinutes: 10,
    isPublished,
    testEnabled,
    moduleId: 'm1',
    module: { courseId: 'c1' },
  });

  it('404 for an unpublished lesson', async () => {
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1', false));
    await expectCode(progress.getLesson(USER, 'L1'), ErrorCode.NOT_FOUND, 404);
  });

  it('403 LESSON_LOCKED for a locked lesson', async () => {
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L2'));
    await expectCode(progress.getLesson(USER, 'L2'), ErrorCode.LESSON_LOCKED, 403);
  });

  it('403 NOT_ENROLLED before checking locks', async () => {
    enrolled = false;
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1'));
    await expectCode(progress.getLesson(USER, 'L1'), ErrorCode.NOT_ENROLLED, 403);
  });

  it('markViewed creates progress and completes the lesson when practices are passed', async () => {
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1'));
    mock.lessonProgress.findUnique
      .mockResolvedValueOnce(watched) // existing row check
      .mockResolvedValue({ materialViewedAt: new Date(), completedAt: null });
    mock.practice.findMany.mockResolvedValue([{ id: 'p1', isRequired: true }]);
    mock.practiceAttempt.findMany.mockImplementation(
      async (args: { where: { passed?: boolean } }) =>
        args.where.passed ? [{ practiceId: 'p1' }] : [],
    );
    const res = await progress.markViewed(USER, 'L1');
    expect(mock.lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { materialViewedAt: expect.any(Date), rewatchFrom: null },
      }),
    );
    expect(mock.lessonProgress.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { completedAt: expect.any(Date) } }),
    );
    expect(res.lesson.isCompleted).toBe(true);
  });

  it('markViewed does not complete the lesson while a required practice is not passed', async () => {
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1'));
    mock.lessonProgress.findUnique
      .mockResolvedValueOnce(watched)
      .mockResolvedValue({ materialViewedAt: new Date(), completedAt: null });
    mock.practice.findMany.mockResolvedValue([{ id: 'p1', isRequired: true }]);
    const res = await progress.markViewed(USER, 'L1');
    expect(res.lesson.isCompleted).toBe(false);
    expect(res.lesson.materialViewed).toBe(true);
    expect(mock.lessonProgress.update).not.toHaveBeenCalled();
  });

  it('without a test, viewing the material completes the lesson; its practices are hidden', async () => {
    const course = courseRow();
    course.modules[0]!.lessons[0]!.testEnabled = false;
    mock.course.findUnique.mockResolvedValue(course);
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1', true, false));
    mock.lessonProgress.findUnique
      .mockResolvedValueOnce(watched)
      .mockResolvedValue({ materialViewedAt: new Date(), completedAt: null });
    mock.practice.findMany.mockResolvedValue([{ id: 'p1', isRequired: true }]);
    const res = await progress.markViewed(USER, 'L1');
    expect(res.lesson).toMatchObject({ isCompleted: true, requiredPractices: 0 });
    expect(mock.lessonProgress.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { completedAt: expect.any(Date) } }),
    );
    expect((await progress.getLesson(USER, 'L1')).practices).toEqual([]);
    mock.practice.findUnique.mockResolvedValue({
      ...practiceRow(),
      lesson: { isPublished: true, testEnabled: false, module: { courseId: 'c1' } },
    });
    await expectCode(progress.getPractice(USER, 'p1'), ErrorCode.NOT_FOUND, 404);
  });

  it('markViewed keeps the first view time (idempotent)', async () => {
    mock.lesson.findUnique.mockResolvedValue(lessonRow('L1'));
    const first = new Date('2026-01-01');
    mock.lessonProgress.findUnique.mockResolvedValue({
      id: 'lp',
      materialViewedAt: first,
      completedAt: null,
    });
    await progress.markViewed(USER, 'L1');
    const data = mock.lessonProgress.update.mock.calls[0]![0].data;
    expect(data.materialViewedAt).toBeUndefined();
  });
});

describe('watch time', () => {
  const now = new Date('2026-12-13T10:00:00Z');
  const row = (over: Record<string, unknown> = {}) => ({
    watchedSeconds: 100,
    lastWatchAt: new Date(now.getTime() - 30_400),
    lesson: {
      durationMinutes: 30,
      isPublished: true,
      module: { courseId: 'c1' },
      materials: [] as { id: string }[],
    },
    ...over,
  });
  const lesson = {
    id: 'L1',
    title: 'L1',
    summary: null,
    durationMinutes: 30,
    isPublished: true,
    testEnabled: true,
    moduleId: 'm1',
    module: { courseId: 'c1' },
  };

  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    mock.lesson.findUnique.mockResolvedValue(lesson);
  });
  afterEach(() => void vi.useRealTimers());

  it('the first report starts the clock without credit', async () => {
    const res = await progress.watch(USER, 'L1', 60);
    expect(res).toEqual({ watchedSeconds: 0, requiredSeconds: 23 * 60 });
    expect(mock.lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { lastWatchAt: now } }),
    );
  });

  it.each([
    [20, 20, 999],
    // Never more than the time that really passed.
    [300, 30, 400],
  ])('a report of %d s is credited with %d s', async (seconds, credit, carryMs) => {
    mock.lessonProgress.findUnique.mockResolvedValue(row());
    expect((await progress.watch(USER, 'L1', seconds)).watchedSeconds).toBe(100 + credit);
    expect(mock.lessonProgress.updateMany.mock.calls[0]![0].data).toEqual({
      watchedSeconds: { increment: credit },
      // Parts of a second are kept for the next report, the rest of the time is not.
      lastWatchAt: new Date(now.getTime() - carryMs),
    });
  });

  it.each([
    // 30.4 s passed: at 2x that is at most 60 s of the video.
    [300, 60, 400],
    [45, 45, 999],
  ])('with a video, a report of %d s is credited with %d s', async (seconds, credit, carryMs) => {
    const base = row();
    mock.lessonProgress.findUnique.mockResolvedValue({
      ...base,
      lesson: { ...base.lesson, materials: [{ id: 'mat1' }] },
    });
    expect((await progress.watch(USER, 'L1', seconds)).watchedSeconds).toBe(100 + credit);
    expect(mock.lessonProgress.updateMany.mock.calls[0]![0].data.lastWatchAt).toEqual(
      new Date(now.getTime() - carryMs),
    );
  });

  it('two reports at the same moment are credited once', async () => {
    mock.lessonProgress.findUnique.mockResolvedValue(row());
    mock.lessonProgress.updateMany.mockResolvedValue({ count: 0 });
    expect((await progress.watch(USER, 'L1', 30)).watchedSeconds).toBe(100);
  });

  it('a new visit does not count the time away; revoked access is refused', async () => {
    mock.lessonProgress.findUnique.mockResolvedValue(row());
    expect((await progress.watch(USER, 'L1', 0)).watchedSeconds).toBe(100);
    expect(mock.lessonProgress.updateMany).not.toHaveBeenCalled();
    enrolled = false;
    await expectCode(progress.watch(USER, 'L1', 10), ErrorCode.NOT_ENROLLED, 403);
  });

  it('409 WATCH_TIME_NOT_REACHED before 23 of 30 minutes, then it counts', async () => {
    const at = (watchedSeconds: number) => ({
      materialViewedAt: null,
      rewatchFrom: null,
      watchedSeconds,
    });
    mock.lessonProgress.findUnique.mockResolvedValue(at(1379));
    await expectCode(progress.markViewed(USER, 'L1'), ErrorCode.WATCH_TIME_NOT_REACHED, 409);
    expect(mock.lessonProgress.upsert).not.toHaveBeenCalled();
    mock.lessonProgress.findUnique.mockResolvedValue(at(1380));
    await progress.markViewed(USER, 'L1');
    expect(mock.lessonProgress.upsert).toHaveBeenCalled();
  });

  it('a rewatch needs the time again although the lesson was viewed before', async () => {
    mock.lessonProgress.findUnique.mockResolvedValue({
      materialViewedAt: now,
      rewatchFrom: now,
      watchedSeconds: 60,
    });
    await expectCode(progress.markViewed(USER, 'L1'), ErrorCode.WATCH_TIME_NOT_REACHED, 409);
  });
});

/** L1 is viewed, so its test is open. */
const viewed = (over: Record<string, unknown> = {}) => ({
  lessonId: 'L1',
  materialViewedAt: new Date(),
  completedAt: null,
  rewatchFrom: null,
  updatedAt: new Date(),
  ...over,
});
const storeAttempts = () =>
  mock.practiceAttempt.create.mockImplementation(
    async (args: { data: Record<string, unknown> }) => ({ id: 'att1', ...args.data }),
  );
const WRONG = { answers: [{ questionId: 'q1', selectedOptionIds: ['o2'] }] };

describe('3 tries, then a rewatch', () => {
  /** Failed tries after this submission, as the count inside the transaction returns them. */
  const failedTries = (n: number, alreadyPassed = 0) =>
    mock.practiceAttempt.count.mockImplementation(async (args: { where: { passed: boolean } }) =>
      args.where.passed ? alreadyPassed : n,
    );

  beforeEach(() => {
    mock.practice.findUnique.mockResolvedValue(practiceRow());
    mock.lessonProgress.findMany.mockResolvedValue([viewed()]);
    storeAttempts();
  });

  it('the test opens only after the lesson is viewed', async () => {
    mock.lessonProgress.findMany.mockResolvedValue([]);
    await expectCode(progress.getPractice(USER, 'p1'), ErrorCode.WATCH_LESSON_FIRST, 403);
    await expectCode(progress.submitPractice(USER, 'p1', WRONG), ErrorCode.WATCH_LESSON_FIRST, 403);
  });

  it('the 2nd failed try leaves one', async () => {
    failedTries(2);
    const res = await progress.submitPractice(USER, 'p1', WRONG);
    expect(res).toMatchObject({ triesLeft: 1, mustRewatch: false, answersHidden: true });
    expect(res.questions[0]).toMatchObject({
      isCorrect: false,
      correctAnswer: null,
      explanation: null,
    });
    expect(mock.lessonProgress.updateMany).not.toHaveBeenCalled();
  });

  it('the 3rd failed try sends the student back to the lesson with 3 new tries after it', async () => {
    failedTries(3);
    const res = await progress.submitPractice(USER, 'p1', WRONG);
    expect(res).toMatchObject({ triesLeft: 3, mustRewatch: true, answersHidden: false });
    expect(res.questions[0]!.correctAnswer).toEqual({ selectedOptionIds: ['o1'] });
    expect(mock.practiceAttempt.updateMany).toHaveBeenCalledWith({
      where: { userId: USER, practice: { lessonId: 'L1' }, passed: false, triesReset: false },
      data: { triesReset: true },
    });
    expect(mock.lessonProgress.updateMany).toHaveBeenCalledWith({
      where: { userId: USER, lessonId: { in: ['L1'] } },
      data: { rewatchFrom: expect.any(Date), watchedSeconds: 0, lastWatchAt: null },
    });
  });

  it('is closed until the lesson is watched again, also for a parallel request', async () => {
    mock.lessonProgress.count.mockResolvedValue(1);
    await expectCode(progress.submitPractice(USER, 'p1', WRONG), ErrorCode.WATCH_LESSON_FIRST, 403);
    expect(mock.practiceAttempt.create).not.toHaveBeenCalled();
    mock.lessonProgress.findMany.mockResolvedValue([viewed({ rewatchFrom: new Date() })]);
    await expectCode(progress.getPractice(USER, 'p1'), ErrorCode.WATCH_LESSON_FIRST, 403);
  });

  it('a passed practice can be repeated without limit', async () => {
    failedTries(5, 1);
    const res = await progress.submitPractice(USER, 'p1', WRONG);
    expect(res).toMatchObject({ triesLeft: null, mustRewatch: false, answersHidden: false });
  });

  it('failing a module test 3 times sends the student back to all its required lessons', async () => {
    const course = courseRow();
    course.modules[0]!.testEnabled = true;
    course.modules[0]!.practices = [{ id: 'mp1', isRequired: true }];
    mock.course.findUnique.mockResolvedValue(course);
    mock.practice.findUnique.mockResolvedValue({
      ...practiceRow('mp1'),
      lessonId: null,
      moduleId: 'm1',
      lesson: null,
      module: { courseId: 'c1' },
    });
    const done = (lessonId: string, rewatchFrom: Date | null = null) =>
      viewed({ lessonId, completedAt: new Date(), rewatchFrom });
    mock.lessonProgress.findMany.mockResolvedValue([done('L1'), done('L2')]);
    failedTries(3);
    expect((await progress.submitPractice(USER, 'mp1', WRONG)).mustRewatch).toBe(true);
    expect(mock.lessonProgress.updateMany.mock.calls[0]![0].where.lessonId).toEqual({
      in: ['L1', 'L2'],
    });

    // One lesson watched again: the other one is next, and the test names it.
    mock.module.findUnique.mockResolvedValue({ courseId: 'c1' });
    mock.lessonProgress.findMany.mockResolvedValue([done('L1'), done('L2', new Date())]);
    const view = await progress.getModuleTest(USER, 'm1');
    expect(view.progress.mustRewatch).toBe(true);
    expect(view.rewatchLessons).toEqual([{ id: 'L2', title: 'L2' }]);
    expect((await progress.getCourseTree(USER, 'c1')).nextLessonId).toBe('L2');
    await expectCode(progress.getPractice(USER, 'mp1'), ErrorCode.WATCH_LESSON_FIRST, 403);
  });
});

describe('practices', () => {
  beforeEach(() => {
    mock.lessonProgress.findMany.mockResolvedValue([viewed()]);
  });

  it('GET returns questions without correct answers or explanations', async () => {
    mock.practice.findUnique.mockResolvedValue(practiceRow());
    const view = await progress.getPractice(USER, 'p1');
    const json = JSON.stringify(view.questions);
    expect(json).not.toContain('isCorrect');
    expect(json).not.toContain('Because math');
  });

  it('403 LESSON_LOCKED for a practice of a locked lesson', async () => {
    mock.practice.findUnique.mockResolvedValue(practiceRow('p2', 'L2'));
    await expectCode(progress.getPractice(USER, 'p2'), ErrorCode.LESSON_LOCKED, 403);
    await expectCode(
      progress.submitPractice(USER, 'p2', { answers: [] }),
      ErrorCode.LESSON_LOCKED,
      403,
    );
    expect(mock.practiceAttempt.create).not.toHaveBeenCalled();
  });

  it('submit grades on the server, stores attempt + answers, reveals explanation', async () => {
    mock.practice.findUnique.mockResolvedValue(practiceRow());
    mock.practiceAttempt.create.mockImplementation(
      async (args: { data: Record<string, unknown> }) => ({
        id: 'att1',
        ...args.data,
      }),
    );
    const res = await progress.submitPractice(USER, 'p1', {
      answers: [{ questionId: 'q1', selectedOptionIds: ['o1'] }],
    });
    const data = mock.practiceAttempt.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      userId: USER,
      practiceId: 'p1',
      score: 1,
      maxScore: 1,
      passed: true,
    });
    expect(data.answers.create).toEqual([
      expect.objectContaining({ questionId: 'q1', isCorrect: true, pointsAwarded: 1 }),
    ]);
    expect(res.attempt.percent).toBe(100);
    expect(res.answersHidden).toBe(false);
    expect(res.questions[0]).toMatchObject({
      isCorrect: true,
      explanation: 'Because math',
      correctAnswer: { selectedOptionIds: ['o1'] },
    });
  });

  it('a wrong answer below passScore is stored as not passed', async () => {
    mock.practice.findUnique.mockResolvedValue(practiceRow('p1', 'L1', 50));
    mock.practiceAttempt.create.mockImplementation(
      async (args: { data: Record<string, unknown> }) => ({
        id: 'att1',
        ...args.data,
      }),
    );
    const res = await progress.submitPractice(USER, 'p1', {
      answers: [{ questionId: 'q1', selectedOptionIds: ['o2'] }],
    });
    expect(res.attempt.passed).toBe(false);
    expect(res.attempt.score).toBe(0);
  });

  it('client-supplied correctness is ignored (only option ids count)', async () => {
    mock.practice.findUnique.mockResolvedValue(practiceRow());
    mock.practiceAttempt.create.mockImplementation(
      async (args: { data: Record<string, unknown> }) => ({
        id: 'att1',
        ...args.data,
      }),
    );
    const forged = { questionId: 'q1', selectedOptionIds: ['o2'], isCorrect: true } as never;
    const res = await progress.submitPractice(USER, 'p1', { answers: [forged] });
    expect(res.attempt.score).toBe(0);
  });
});

describe('module test', () => {
  const done = (lessonId: string) => ({
    lessonId,
    materialViewedAt: new Date(),
    completedAt: new Date(),
    updatedAt: new Date(),
  });

  beforeEach(() => {
    const course = courseRow();
    course.modules[0]!.testEnabled = true;
    course.modules[0]!.practices = [{ id: 'mp1', isRequired: true }];
    mock.course.findUnique.mockResolvedValue(course);
    mock.module.findUnique.mockResolvedValue({ courseId: 'c1' });
    mock.practice.findUnique.mockResolvedValue({
      ...practiceRow('mp1'),
      lessonId: null,
      moduleId: 'm1',
      lesson: null,
      module: { courseId: 'c1' },
    });
  });

  it('is locked until the lessons of the module are complete', async () => {
    mock.lessonProgress.findMany.mockResolvedValue([done('L1')]);
    const tree = await progress.getCourseTree(USER, 'c1');
    expect(tree.modules[0]!.test).toMatchObject({ isLocked: true, isCompleted: false });
    await expectCode(progress.getModuleTest(USER, 'm1'), ErrorCode.LESSON_LOCKED, 403);
    await expectCode(progress.getPractice(USER, 'mp1'), ErrorCode.LESSON_LOCKED, 403);
  });

  it('is the next step after the last lesson and keeps the exam locked', async () => {
    mock.lessonProgress.findMany.mockResolvedValue([done('L1'), done('L2')]);
    const tree = await progress.getCourseTree(USER, 'c1');
    expect(tree).toMatchObject({ nextLessonId: null, nextTestModuleId: 'm1' });
    expect(tree.progress).toMatchObject({ completedLessons: 2, totalTests: 1, percent: 66 });
    expect(tree.exam.isLocked).toBe(true);
    const view = await progress.getModuleTest(USER, 'm1');
    expect(view).toMatchObject({ moduleId: 'm1', prevLessonId: 'L2', nextLessonId: null });
    expect(view.progress).toMatchObject({ isCompleted: false, requiredPractices: 1 });
  });

  it('a submission returns the test progress instead of a lesson', async () => {
    mock.lessonProgress.findMany.mockResolvedValue([done('L1'), done('L2')]);
    mock.practiceAttempt.create.mockImplementation(
      async (args: { data: Record<string, unknown> }) => {
        mock.practiceAttempt.findMany.mockResolvedValue([{ practiceId: 'mp1', passed: true }]);
        return { id: 'att1', ...args.data };
      },
    );
    const res = await progress.submitPractice(USER, 'mp1', {
      answers: [{ questionId: 'q1', selectedOptionIds: ['o1'] }],
    });
    expect(res.lesson).toBeNull();
    expect(res.moduleTest).toMatchObject({ moduleId: 'm1', isCompleted: true });
    expect(res.course.percent).toBe(100);
  });

  describe('random questions from the lesson tests', () => {
    /** Lesson-test questions of the module; q1 (2+2) is the only correct-able one by id. */
    const pool = ['la', 'lb', 'lc', 'ld', 'le'].map((id) => ({
      ...question,
      id,
      options: question.options.map((o) => ({ ...o, id: `${id}-${o.id}` })),
    }));
    const modulePractice = (own: (typeof question)[], randomQuestionCount: number) => ({
      ...practiceRow('mp1'),
      lessonId: null,
      moduleId: 'm1',
      lesson: null,
      module: { courseId: 'c1' },
      randomQuestionCount,
      questions: own,
    });
    const created = () => {
      mock.practiceAttempt.create.mockImplementation(
        async (args: { data: Record<string, unknown> }) => ({ id: 'att1', ...args.data }),
      );
    };

    beforeEach(() => {
      mock.lessonProgress.findMany.mockResolvedValue([done('L1'), done('L2')]);
      mock.question.findMany.mockResolvedValue(pool);
    });

    it('a fully random test serves the draw and grades exactly that draw', async () => {
      mock.practice.findUnique.mockResolvedValue(modulePractice([], 3));
      const view = await progress.getPractice(USER, 'mp1');
      const served = view.questions.map((q) => q.id);
      expect(served).toHaveLength(3);
      for (const id of served) expect(pool.map((q) => q.id)).toContain(id);
      // Stable on reload.
      expect((await progress.getPractice(USER, 'mp1')).questions.map((q) => q.id)).toEqual(served);
      expect(mock.question.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          // Only this module's published lessons (their test on or off): no other module mixes in.
          where: { practice: { lesson: { moduleId: 'm1', isPublished: true } } },
        }),
      );

      created();
      const notDrawn = pool.find((q) => !served.includes(q.id))!;
      const res = await progress.submitPractice(USER, 'mp1', {
        answers: [
          ...served.map((id) => ({ questionId: id, selectedOptionIds: [`${id}-o1`] })),
          // An answer to a question outside this try is ignored.
          { questionId: notDrawn.id, selectedOptionIds: [`${notDrawn.id}-o1`] },
        ],
      });
      const data = mock.practiceAttempt.create.mock.calls[0]![0].data;
      expect(data.answers.create.map((a: { questionId: string }) => a.questionId).sort()).toEqual(
        [...served].sort(),
      );
      expect(data).toMatchObject({ score: 3, maxScore: 3, totalCount: 3, passed: true });
      expect(res.questions.map((q) => q.questionId).sort()).toEqual([...served].sort());
    });

    it('own questions are always in the test, next to the drawn ones', async () => {
      mock.practice.findUnique.mockResolvedValue(modulePractice([question], 2));
      const ids = (await progress.getPractice(USER, 'mp1')).questions.map((q) => q.id);
      expect(ids).toHaveLength(3);
      expect(ids).toContain('q1');
    });

    it('a new try draws again', async () => {
      mock.practice.findUnique.mockResolvedValue(modulePractice([], 2));
      const draws = new Set<string>();
      for (let tries = 0; tries < 6; tries++) {
        mock.practiceAttempt.count.mockResolvedValue(tries);
        const ids = (await progress.getPractice(USER, 'mp1')).questions.map((q) => q.id);
        draws.add([...ids].sort().join());
      }
      expect(draws.size).toBeGreaterThan(1);
    });

    it('grading uses the try counted inside the submission lock', async () => {
      mock.practice.findUnique.mockResolvedValue(modulePractice([], 2));
      mock.practiceAttempt.count.mockResolvedValue(4);
      const served = (await progress.getPractice(USER, 'mp1')).questions.map((q) => q.id);
      created();
      await progress.submitPractice(USER, 'mp1', { answers: [] });
      expect(mock.$executeRaw).toHaveBeenCalled();
      const graded = mock.practiceAttempt.create.mock.calls[0]![0].data.answers.create.map(
        (a: { questionId: string }) => a.questionId,
      );
      expect(graded.sort()).toEqual([...served].sort());
    });

    it('never asks for more than the pool has', async () => {
      mock.practice.findUnique.mockResolvedValue(modulePractice([], 50));
      expect((await progress.getPractice(USER, 'mp1')).questions).toHaveLength(pool.length);
    });

    it('404 when there is nothing to ask: no own questions and an empty pool', async () => {
      mock.question.findMany.mockResolvedValue([]);
      mock.practice.findUnique.mockResolvedValue(modulePractice([], 3));
      await expectCode(progress.getPractice(USER, 'mp1'), ErrorCode.NOT_FOUND, 404);
    });

    it('the test overview counts own plus drawn questions', async () => {
      mock.practice.findMany.mockResolvedValue([
        {
          id: 'mp1',
          title: 'T',
          description: null,
          position: 1,
          isRequired: true,
          passScore: 50,
          randomQuestionCount: 10,
          _count: { questions: 2 },
        },
      ]);
      mock.question.count.mockResolvedValue(4);
      const view = await progress.getModuleTest(USER, 'm1');
      expect(view.practices[0]).toMatchObject({ questionCount: 6 });
    });
  });

  it('404 for a module without a test, 403 without access', async () => {
    mock.course.findUnique.mockResolvedValue(courseRow());
    await expectCode(progress.getModuleTest(USER, 'm1'), ErrorCode.NOT_FOUND, 404);
    enrolled = false;
    await expectCode(progress.getModuleTest(USER, 'm1'), ErrorCode.NOT_ENROLLED, 403);
  });
});

describe('dashboard', () => {
  it('aggregates enrolled courses and stats for the caller only', async () => {
    mock.enrollment.findMany.mockResolvedValue([{ courseId: 'c1', enrolledAt: new Date() }]);
    mock.practiceAttempt.count.mockResolvedValue(3);
    const d = await dashboard.getDashboard(USER);
    expect(d.stats.enrolledCourses).toBe(1);
    expect(d.stats.practiceAttempts).toBe(3);
    expect(d.courses[0]!.progress.totalLessons).toBe(2);
    expect(mock.enrollment.findMany.mock.calls[0]![0].where).toEqual({
      userId: USER,
      revokedAt: null,
    });
    expect(d.lastActivity).toBeNull();
  });

  it('paginates my courses', async () => {
    mock.enrollment.findMany.mockResolvedValue([
      { courseId: 'c1', enrolledAt: new Date() },
      { courseId: 'c1', enrolledAt: new Date() },
    ]);
    const page = await dashboard.listCourses(USER, { page: 2, pageSize: 1 });
    expect(page).toMatchObject({ total: 2, page: 2, pageSize: 1 });
    expect(page.items).toHaveLength(1);
  });
});
