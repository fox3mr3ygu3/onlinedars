import { Injectable } from '@nestjs/common';
import { type CourseLanguage, type CourseProgress, ErrorCode } from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { OwnershipService } from '../../common/ownership/ownership.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  computeCourseProgress,
  computeLocks,
  isExamUnlocked,
  type LockState,
  type NextStep,
  nextStep,
  rewatchTargets,
} from './progress.logic';
import { poolLessonWhere } from './grading/module-pool';

export interface StateLesson {
  id: string;
  title: string;
  position: number;
  durationMinutes: number | null;
  isRequired: boolean;
  isCompleted: boolean;
  materialViewed: boolean;
  mustRewatch: boolean;
  completedAt: Date | null;
  /** 0 when the lesson has no test. */
  practicesTotal: number;
  practicesPassed: number;
}

export interface StateTest {
  isRequired: boolean;
  isCompleted: boolean;
  isStarted: boolean;
  /** The tries ran out and a lesson of the module is still to be watched again. */
  mustRewatch: boolean;
  practicesTotal: number;
  practicesPassed: number;
  requiredPractices: number;
  passedRequiredPractices: number;
}

export interface StateModule {
  id: string;
  title: string;
  description: string | null;
  position: number;
  lessons: StateLesson[];
  /** The test at the end of the module; null when it has none. */
  test: StateTest | null;
}

export interface CourseState extends NextStep {
  course: {
    id: string;
    slug: string;
    title: string;
    coverImageUrl: string | null;
    language: CourseLanguage;
    sequentialUnlock: boolean;
  };
  modules: StateModule[];
  locks: LockState;
  progress: CourseProgress;
  examUnlocked: boolean;
  lastActivityAt: Date | null;
}

/**
 * A practice without questions is still being written: students don't see it. A module-test
 * practice that draws random questions counts as soon as there is something to draw from.
 */
export const hasQuestions = {
  OR: [
    { questions: { some: {} } },
    { randomQuestionCount: { gt: 0 }, module: { lessons: { some: poolLessonWhere } } },
  ],
} satisfies Prisma.PracticeWhereInput;

/**
 * Loads one student's view of a course: published lessons and module tests in order, completion,
 * locks and progress. A module without a published lesson is not shown (nor is its test). Shared by the
 * progress, exams and dashboard endpoints so the rules are applied in exactly one place.
 */
@Injectable()
export class CourseStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  /** 403 NOT_ENROLLED unless the user has an active enrollment. */
  async assertEnrolled(userId: string, courseId: string): Promise<void> {
    if (!(await this.ownership.isEnrolled(userId, courseId))) {
      throw AppException.forbidden(ErrorCode.NOT_ENROLLED);
    }
  }

  async load(userId: string, courseId: string): Promise<CourseState> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        slug: true,
        title: true,
        coverImageUrl: true,
        language: true,
        sequentialUnlock: true,
        modules: {
          where: { lessons: { some: { isPublished: true } } },
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            description: true,
            position: true,
            testEnabled: true,
            practices: { where: hasQuestions, select: { id: true, isRequired: true } },
            lessons: {
              where: { isPublished: true },
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                position: true,
                durationMinutes: true,
                isRequired: true,
                testEnabled: true,
                practices: { where: hasQuestions, select: { id: true } },
              },
            },
          },
        },
      },
    });
    if (!course) throw AppException.notFound();

    const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const inCourse = {
      OR: [
        { lessonId: { in: lessonIds } },
        { moduleId: { in: course.modules.filter((m) => m.testEnabled).map((m) => m.id) } },
      ],
    };
    const [progressRows, attemptRows, lastAttempt] = await Promise.all([
      this.prisma.lessonProgress.findMany({
        where: { userId, lessonId: { in: lessonIds } },
        select: {
          lessonId: true,
          materialViewedAt: true,
          completedAt: true,
          rewatchFrom: true,
          updatedAt: true,
        },
      }),
      this.prisma.practiceAttempt.findMany({
        where: { userId, practice: inCourse },
        select: { practiceId: true, passed: true },
        distinct: ['practiceId', 'passed'],
      }),
      this.prisma.practiceAttempt.findFirst({
        where: { userId, practice: inCourse },
        orderBy: { startedAt: 'desc' },
        select: { submittedAt: true, startedAt: true },
      }),
    ]);
    const progressBy = new Map(progressRows.map((p) => [p.lessonId, p]));
    const tried = new Set(attemptRows.map((a) => a.practiceId));
    const passed = new Set(attemptRows.filter((a) => a.passed).map((a) => a.practiceId));

    const modules: StateModule[] = course.modules.map((m, i) => {
      const lessons = m.lessons.map((l) => {
        const p = progressBy.get(l.id);
        const completedAt = lessonCompletedAt(p, l.testEnabled);
        const practices = l.testEnabled ? l.practices : [];
        return {
          id: l.id,
          title: l.title,
          position: l.position,
          durationMinutes: l.durationMinutes,
          isRequired: l.isRequired,
          isCompleted: completedAt !== null,
          materialViewed: Boolean(p?.materialViewedAt),
          mustRewatch: Boolean(p?.rewatchFrom),
          completedAt,
          practicesTotal: practices.length,
          practicesPassed: practices.filter((pr) => passed.has(pr.id)).length,
        };
      });
      return {
        id: m.id,
        title: m.title,
        description: m.description,
        // Counts only the modules the student sees.
        position: i + 1,
        lessons,
        test:
          m.testEnabled && m.practices.length > 0
            ? testState(
                m.practices,
                tried,
                passed,
                rewatchTargets(lessons).some((l) => l.mustRewatch),
              )
            : null,
      };
    });

    const locks = computeLocks(modules, course.sequentialUnlock);
    const activity = [
      ...progressRows.map((p) => p.updatedAt),
      lastAttempt?.submittedAt ?? lastAttempt?.startedAt,
    ].filter((d): d is Date => d instanceof Date);
    const lastActivityAt =
      activity.length > 0 ? new Date(Math.max(...activity.map((d) => d.getTime()))) : null;

    return {
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        coverImageUrl: course.coverImageUrl,
        language: course.language,
        sequentialUnlock: course.sequentialUnlock,
      },
      modules,
      locks,
      progress: computeCourseProgress(modules),
      examUnlocked: isExamUnlocked(modules),
      ...nextStep(modules, locks),
      lastActivityAt,
    };
  }

  /** Throws LESSON_LOCKED (403) if the lesson is locked for this student. */
  assertLessonOpen(state: CourseState, lessonId: string): void {
    const locked = state.locks.lessonLocked.get(lessonId);
    if (locked === undefined) throw AppException.notFound();
    if (locked) throw AppException.forbidden(ErrorCode.LESSON_LOCKED);
  }

  /** The module with its test; 404 if it has none, 403 LESSON_LOCKED if it is not open yet. */
  assertTestOpen(state: CourseState, moduleId: string): StateModule & { test: StateTest } {
    const found = state.modules.find((m) => m.id === moduleId);
    if (!found?.test) throw AppException.notFound();
    if (state.locks.testLocked.get(moduleId)) throw AppException.forbidden(ErrorCode.LESSON_LOCKED);
    return { ...found, test: found.test };
  }
}

/**
 * When the lesson was completed, or null. Without a test, viewing the material completes it, also
 * for students who viewed it while the test was still on.
 */
export function lessonCompletedAt(
  progress: { materialViewedAt: Date | null; completedAt: Date | null } | null | undefined,
  testEnabled: boolean,
): Date | null {
  return progress?.completedAt ?? (testEnabled ? null : (progress?.materialViewedAt ?? null));
}

function testState(
  practices: { id: string; isRequired: boolean }[],
  tried: ReadonlySet<string>,
  passed: ReadonlySet<string>,
  rewatching: boolean,
): StateTest {
  const required = practices.filter((p) => p.isRequired);
  const passedRequired = required.filter((p) => passed.has(p.id)).length;
  return {
    isRequired: required.length > 0,
    isCompleted: passedRequired === required.length,
    isStarted: practices.some((p) => tried.has(p.id)),
    mustRewatch: rewatching && passedRequired < required.length,
    practicesTotal: practices.length,
    practicesPassed: practices.filter((p) => passed.has(p.id)).length,
    requiredPractices: required.length,
    passedRequiredPractices: passedRequired,
  };
}
