import { describe, expect, it } from 'vitest';
import {
  computeCourseProgress,
  computeLocks,
  flattenLessons,
  isExamUnlocked,
  isLessonComplete,
  isPracticePassed,
  nextStep,
  rewatchTargets,
  type TreeModule,
  triesLeft,
} from './progress.logic';

const l = (id: string, isCompleted = false, isRequired = true) => ({ id, isCompleted, isRequired });

const course = (...mods: [string, ReturnType<typeof l>[]][]): TreeModule[] =>
  mods.map(([id, lessons]) => ({ id, lessons }));
/** One module with these lessons. */
const one = (...lessons: TreeModule['lessons'][number][]): TreeModule[] => [{ id: 'm1', lessons }];
const test = (isCompleted = false, isRequired = true, isStarted = isCompleted) => ({
  isCompleted,
  isRequired,
  isStarted,
});

describe('computeLocks', () => {
  it('sequential: only the first lesson is open at the start', () => {
    const tree = course(['m1', [l('a'), l('b')]], ['m2', [l('c')]]);
    const { lessonLocked, moduleLocked } = computeLocks(tree, true);
    expect(lessonLocked.get('a')).toBe(false);
    expect(lessonLocked.get('b')).toBe(true);
    expect(lessonLocked.get('c')).toBe(true);
    expect(moduleLocked.get('m1')).toBe(false);
    expect(moduleLocked.get('m2')).toBe(true);
  });

  it('sequential: completing a lesson opens the next one, across modules', () => {
    const tree = course(['m1', [l('a', true), l('b', true)]], ['m2', [l('c'), l('d')]]);
    const { lessonLocked, moduleLocked } = computeLocks(tree, true);
    expect(lessonLocked.get('c')).toBe(false);
    expect(lessonLocked.get('d')).toBe(true);
    expect(moduleLocked.get('m2')).toBe(false);
  });

  it('sequential: optional lessons never block', () => {
    const tree = course(['m1', [l('a', true), l('opt', false, false), l('b')]]);
    const { lessonLocked } = computeLocks(tree, true);
    expect(lessonLocked.get('opt')).toBe(false);
    expect(lessonLocked.get('b')).toBe(false);
  });

  it('non-sequential: everything is open', () => {
    const tree = course(['m1', [l('a'), l('b')]], ['m2', [l('c')]]);
    const { lessonLocked, moduleLocked } = computeLocks(tree, false);
    expect([...lessonLocked.values()].every((v) => v === false)).toBe(true);
    expect([...moduleLocked.values()].every((v) => v === false)).toBe(true);
  });

  it('an empty module is locked only while earlier content blocks', () => {
    expect(computeLocks(course(['m1', [l('a')]], ['m2', []]), true).moduleLocked.get('m2')).toBe(
      true,
    );
    expect(
      computeLocks(course(['m1', [l('a', true)]], ['m2', []]), true).moduleLocked.get('m2'),
    ).toBe(false);
  });
});

describe('computeCourseProgress', () => {
  it('percent is based on required lessons, floored', () => {
    const p = computeCourseProgress(one(l('a', true), l('b'), l('c'), l('x', true, false)));
    expect(p).toEqual({
      completedLessons: 2,
      totalLessons: 4,
      completedRequired: 1,
      totalRequired: 3,
      completedTests: 0,
      totalTests: 0,
      percent: 33,
    });
  });
  it('falls back to all lessons if none are required', () => {
    expect(computeCourseProgress(one(l('a', true, false), l('b', false, false))).percent).toBe(50);
  });
  it('0 for an empty course, 100 when all done', () => {
    expect(computeCourseProgress(one()).percent).toBe(0);
    expect(computeCourseProgress(one(l('a', true), l('b', true))).percent).toBe(100);
  });
});

describe('isExamUnlocked (rule 5)', () => {
  it('locked until every required lesson is complete', () => {
    expect(isExamUnlocked(one(l('a', true), l('b')))).toBe(false);
    expect(isExamUnlocked(one(l('a', true), l('b', true)))).toBe(true);
  });
  it('optional lessons do not gate the exam', () => {
    expect(isExamUnlocked(one(l('a', true), l('opt', false, false)))).toBe(true);
  });
  it('vacuously unlocked without required lessons', () => {
    expect(isExamUnlocked(one())).toBe(true);
  });
});

describe('lesson completion (rule 4)', () => {
  it('needs material viewed AND all required practices passed', () => {
    const passedAll = [
      { isRequired: true, passed: true },
      { isRequired: true, passed: true },
    ];
    expect(isLessonComplete(true, passedAll)).toBe(true);
    expect(isLessonComplete(false, passedAll)).toBe(false);
    expect(isLessonComplete(true, [{ isRequired: true, passed: false }])).toBe(false);
  });
  it('optional practices are not needed', () => {
    expect(isLessonComplete(true, [{ isRequired: false, passed: false }])).toBe(true);
  });
  it('practice passed when percent >= passScore; 0 = any submission', () => {
    expect(isPracticePassed(0, 0)).toBe(true);
    expect(isPracticePassed(59, 60)).toBe(false);
    expect(isPracticePassed(60, 60)).toBe(true);
  });
});

describe('nextStep', () => {
  it('first open, not completed lesson', () => {
    const tree = course(['m1', [l('a', true), l('b')]], ['m2', [l('c')]]);
    expect(nextStep(tree, computeLocks(tree, true)).nextLessonId).toBe('b');
  });
  it('null when all done', () => {
    const tree = course(['m1', [l('a', true)]]);
    expect(nextStep(tree, computeLocks(tree, true))).toEqual({
      nextLessonId: null,
      nextTestModuleId: null,
    });
  });
  it('flattenLessons keeps order', () => {
    expect(flattenLessons(course(['m1', [l('a')]], ['m2', [l('b')]])).map((x) => x.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('module tests', () => {
  const withTest = (t: ReturnType<typeof test>, firstDone = true): TreeModule[] => [
    { id: 'm1', lessons: [l('a', firstDone)], test: t },
    { id: 'm2', lessons: [l('b')] },
  ];

  it('opens after the lessons of its module and blocks the next module until finished', () => {
    const before = computeLocks(withTest(test(), false), true);
    expect(before.testLocked.get('m1')).toBe(true);

    const open = computeLocks(withTest(test()), true);
    expect(open.testLocked.get('m1')).toBe(false);
    expect(open.lessonLocked.get('b')).toBe(true);
    expect(open.moduleLocked.get('m2')).toBe(true);

    const passed = computeLocks(withTest(test(true)), true);
    expect(passed.lessonLocked.get('b')).toBe(false);
  });

  it('is the next step once its lessons are done', () => {
    const tree = withTest(test());
    expect(nextStep(tree, computeLocks(tree, true))).toEqual({
      nextLessonId: null,
      nextTestModuleId: 'm1',
    });
  });

  it('counts in the progress and gates the exam', () => {
    const lessonsDone: TreeModule[] = [{ id: 'm1', lessons: [l('a', true)], test: test() }];
    expect(computeCourseProgress(lessonsDone)).toMatchObject({
      completedLessons: 1,
      completedTests: 0,
      totalTests: 1,
      percent: 50,
    });
    expect(isExamUnlocked(lessonsDone)).toBe(false);
    expect(isExamUnlocked([{ ...lessonsDone[0]!, test: test(true) }])).toBe(true);
  });

  it('a test without required practices blocks nothing', () => {
    const tree = withTest(test(true, false, false));
    expect(computeLocks(tree, true).lessonLocked.get('b')).toBe(false);
    expect(computeCourseProgress(tree).totalTests).toBe(0);
    expect(isExamUnlocked([tree[0]!])).toBe(true);
  });

  it('is open from the start when lessons are not sequential', () => {
    expect(computeLocks(withTest(test(), false), false).testLocked.get('m1')).toBe(false);
  });
});

describe('content added to a running course', () => {
  it('a new lesson blocks only what the student has not opened yet', () => {
    const opened = { ...l('opened'), materialViewed: true };
    const tree = one(l('done', true), l('new'), l('doneLater', true), opened, l('never'));
    const { lessonLocked } = computeLocks(tree, true);
    expect(Object.fromEntries(lessonLocked)).toEqual({
      done: false,
      new: false,
      doneLater: false,
      opened: false,
      never: true,
    });
    expect(nextStep(tree, computeLocks(tree, true)).nextLessonId).toBe('new');
    expect(isExamUnlocked(tree)).toBe(false);
  });
});

describe('tries and rewatching', () => {
  const p = { isRequired: true, passScore: 70, passed: false };

  it('counts down from 3 and never below 0', () => {
    expect([0, 1, 2, 3, 4].map((n) => triesLeft(p, n))).toEqual([3, 2, 1, 0, 0]);
  });

  it.each([
    ['passed', { ...p, passed: true }],
    ['optional', { ...p, isRequired: false }],
    ['passed by any submission', { ...p, passScore: 0 }],
  ])('no limit for a practice that is %s', (_name, practice) => {
    expect(triesLeft(practice, 3)).toBeNull();
  });

  it('rewatching a module means its required lessons, or all when none is required', () => {
    const optional = { id: 'o', isRequired: false };
    expect(rewatchTargets([{ id: 'r', isRequired: true }, optional])).toEqual([
      { id: 'r', isRequired: true },
    ]);
    expect(rewatchTargets([optional])).toEqual([optional]);
  });

  it('a completed lesson to rewatch is the next step', () => {
    const tree = one({ ...l('a', true), mustRewatch: true }, l('b'));
    expect(nextStep(tree, computeLocks(tree, true)).nextLessonId).toBe('a');
  });
});
