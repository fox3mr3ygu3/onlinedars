/**
 * Pure lock / progress rules (CLAUDE.md rules 4, 5). No DB access, unit-tested.
 *
 * - A lesson counts as viewed after its minimum watch time (`requiredWatchSeconds`).
 * - The test of a lesson opens once the lesson is viewed. A required practice has 3 tries; when
 *   they run out, the lesson (for a module test: the module's required lessons) must be watched
 *   again, which gives 3 new tries. Passed practices and completed lessons stay so.
 * - Lesson complete = material viewed AND, if its test is on, every required practice passed.
 * - Module test complete = every required practice passed.
 * - Sequential unlock (per course): a lesson or module test unlocks when every required lesson
 *   and module test before it (module → lessons → module test) is complete. Optional lessons never
 *   block. The first lesson is always open. With sequentialUnlock off, everything is open.
 * - What a student has already opened stays open: a lesson or test added to a running course
 *   blocks only what the student has not reached yet.
 * - Course percent = completed / total over required lessons (all lessons if none are required)
 *   and required module tests, floored.
 * - The final exam unlocks when every required lesson and module test is complete.
 */
import { type CourseProgress, MAX_TEST_TRIES } from '@onlinedars/shared';

export interface TreeLesson {
  id: string;
  isRequired: boolean;
  isCompleted: boolean;
  /** The student has opened the lesson before. */
  materialViewed?: boolean;
  /** Must be watched again before a test opens for new tries. */
  mustRewatch?: boolean;
}

export interface TreeTest {
  /** At least one practice of the test is required. */
  isRequired: boolean;
  isCompleted: boolean;
  /** The student has submitted one of its practices. */
  isStarted?: boolean;
}

export interface TreeModule {
  id: string;
  lessons: TreeLesson[];
  /** The test at the end of the module, when it is on. */
  test?: TreeTest | null;
}

export interface LockState {
  lessonLocked: Map<string, boolean>;
  /** By module id; only modules with a test. */
  testLocked: Map<string, boolean>;
  moduleLocked: Map<string, boolean>;
}

/** Modules and lessons must already be sorted by position. */
export function computeLocks(modules: readonly TreeModule[], sequentialUnlock: boolean): LockState {
  const lessonLocked = new Map<string, boolean>();
  const testLocked = new Map<string, boolean>();
  const moduleLocked = new Map<string, boolean>();
  let blocked = false;
  for (const m of modules) {
    const blockedBefore = blocked;
    for (const l of m.lessons) {
      const reached = l.isCompleted || Boolean(l.materialViewed);
      lessonLocked.set(l.id, sequentialUnlock && blocked && !reached);
      if (l.isRequired && !l.isCompleted) blocked = true;
    }
    if (m.test) {
      const reached = Boolean(m.test.isStarted);
      testLocked.set(m.id, sequentialUnlock && blocked && !reached);
      if (m.test.isRequired && !m.test.isCompleted) blocked = true;
    }
    const anyOpen =
      m.lessons.some((l) => !lessonLocked.get(l.id)) || testLocked.get(m.id) === false;
    // A module without content is locked only if the previous content is still blocking.
    moduleLocked.set(
      m.id,
      m.lessons.length === 0 && !m.test ? sequentialUnlock && blockedBefore : !anyOpen,
    );
  }
  return { lessonLocked, testLocked, moduleLocked };
}

const requiredTests = (modules: readonly TreeModule[]) =>
  modules.flatMap((m) => (m.test?.isRequired ? [m.test] : []));

export function computeCourseProgress(modules: readonly TreeModule[]): CourseProgress {
  const lessons = flattenLessons(modules);
  const done = (xs: readonly { isCompleted: boolean }[]) => xs.filter((x) => x.isCompleted).length;
  const required = lessons.filter((l) => l.isRequired);
  const tests = requiredTests(modules);
  const counted = [...(required.length > 0 ? required : lessons), ...tests];
  return {
    completedLessons: done(lessons),
    totalLessons: lessons.length,
    completedRequired: done(required),
    totalRequired: required.length,
    completedTests: done(tests),
    totalTests: tests.length,
    percent: counted.length === 0 ? 0 : Math.floor((done(counted) * 100) / counted.length),
  };
}

/** Exam gate: all required lessons and module tests complete (vacuously true without them). */
export function isExamUnlocked(modules: readonly TreeModule[]): boolean {
  return (
    flattenLessons(modules).every((l) => !l.isRequired || l.isCompleted) &&
    requiredTests(modules).every((t) => t.isCompleted)
  );
}

export interface NextStep {
  nextLessonId: string | null;
  nextTestModuleId: string | null;
}

/** Where the student should continue: the first open, not completed lesson or module test. */
export function nextStep(modules: readonly TreeModule[], locks: LockState): NextStep {
  for (const m of modules) {
    for (const l of m.lessons) {
      if ((!l.isCompleted || l.mustRewatch) && !locks.lessonLocked.get(l.id)) {
        return { nextLessonId: l.id, nextTestModuleId: null };
      }
    }
    if (m.test && !m.test.isCompleted && !locks.testLocked.get(m.id)) {
      return { nextLessonId: null, nextTestModuleId: m.id };
    }
  }
  return { nextLessonId: null, nextTestModuleId: null };
}

/** The lessons a student watches again after failing the module's test: the required ones. */
export function rewatchTargets<T extends { isRequired: boolean }>(lessons: readonly T[]): T[] {
  const required = lessons.filter((l) => l.isRequired);
  return required.length > 0 ? required : [...lessons];
}

/**
 * Failed tries left, or null when they are not limited: a passed or optional practice, or one
 * where any submission passes.
 */
export function triesLeft(
  p: { isRequired: boolean; passScore: number; passed: boolean },
  failedTries: number,
): number | null {
  if (p.passed || !p.isRequired || p.passScore === 0) return null;
  return Math.max(0, MAX_TEST_TRIES - failedTries);
}

export interface PracticeOutcome {
  isRequired: boolean;
  passed: boolean;
}

/** Practice passed when percent ≥ passScore (passScore 0 = any submission passes). */
export function isPracticePassed(percent: number, passScore: number): boolean {
  return percent >= passScore;
}

export function isLessonComplete(
  materialViewed: boolean,
  practices: readonly PracticeOutcome[],
): boolean {
  return materialViewed && practices.filter((p) => p.isRequired).every((p) => p.passed);
}

export function flattenLessons(modules: readonly TreeModule[]): TreeLesson[] {
  return modules.flatMap((m) => m.lessons);
}
