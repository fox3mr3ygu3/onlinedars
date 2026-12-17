/**
 * Helpers shared by the content modules (courses, modules, lessons, practices, questions,
 * directions, teachers, faq): Prisma/DB-trigger error mapping, list envelopes, reorder checks,
 * and the counters of a test.
 */
import { HttpStatus } from '@nestjs/common';
import { ErrorCode, type Paginated, type TestCompletenessResponse } from '@onlinedars/shared';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { drawCount, modulePoolWhere } from '../progress/grading/module-pool';

/** Error codes raised by DB triggers (migrations 0011 and 0014; message prefix). */
const TRIGGER_CODES = [ErrorCode.TEST_INCOMPLETE] as const;

function errorText(e: unknown): string {
  if (!e || typeof e !== 'object') return '';
  const parts: string[] = [];
  const err = e as { message?: unknown; meta?: unknown };
  if (typeof err.message === 'string') parts.push(err.message);
  if (err.meta && typeof err.meta === 'object') {
    for (const v of Object.values(err.meta as Record<string, unknown>)) {
      if (typeof v === 'string') parts.push(v);
    }
  }
  return parts.join(' ');
}

/**
 * Maps a Postgres `check_violation` raised by a content trigger to its ErrorCode, or null.
 * Prisma surfaces trigger errors as Known/Unknown request errors whose message contains
 * the RAISE text, e.g. "LESSON_PRACTICE_LIMIT: lesson … already has 4 practices".
 */
export function triggerErrorCode(e: unknown): (typeof TRIGGER_CODES)[number] | null {
  const text = errorText(e);
  if (!text) return null;
  for (const code of TRIGGER_CODES) {
    if (new RegExp(`\\b${code}:`).test(text)) return code;
  }
  return null;
}

/**
 * Converts known database errors into AppExceptions and rethrows everything else unchanged.
 * - trigger violations → 409 with the same ErrorCode
 * - P2002 unique violation on `slug` → 409 SLUG_TAKEN, other unique → 409 CONFLICT
 * - P2025 record not found → 404 NOT_FOUND
 * - P2003 foreign key → 400 VALIDATION_FAILED (e.g. unknown directionId)
 */
export function rethrowContentError(e: unknown): never {
  if (e instanceof AppException) throw e;
  const code = triggerErrorCode(e);
  if (code) throw new AppException(code, HttpStatus.CONFLICT);
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') {
      const target = (e.meta?.target ?? []) as string[] | string;
      const fields = Array.isArray(target) ? target : [target];
      if (fields.some((f) => String(f).includes('slug'))) {
        throw AppException.conflict(ErrorCode.SLUG_TAKEN);
      }
      throw AppException.conflict();
    }
    if (e.code === 'P2025') throw AppException.notFound();
    if (e.code === 'P2003') {
      throw AppException.badRequest(ErrorCode.VALIDATION_FAILED, 'Referenced record not found', {
        field: e.meta?.field_name,
      });
    }
  }
  throw e;
}

/** Wraps an async operation so DB errors come out as AppExceptions. */
export async function withContentErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    rethrowContentError(e);
  }
}

/** Unpaginated child lists still use the shared list envelope. */
export function listOf<T>(items: T[]): Paginated<T> {
  return { items, total: items.length, page: 1, pageSize: Math.max(items.length, 1) };
}

export function paged<T>(items: T[], total: number, page: number, pageSize: number): Paginated<T> {
  return { items, total, page, pageSize };
}

/** Throws REORDER_MISMATCH unless `ids` is exactly a permutation of `currentIds`. */
export function assertSamePermutation(currentIds: string[], ids: string[]): void {
  const unique = new Set(ids);
  const same =
    unique.size === ids.length &&
    ids.length === currentIds.length &&
    currentIds.every((id) => unique.has(id));
  if (!same) {
    throw AppException.badRequest(
      ErrorCode.REORDER_MISMATCH,
      'ids must list every child exactly once',
    );
  }
}

/** Next 1-based position after the current maximum. */
export function nextPosition(max: number | null | undefined): number {
  return (max ?? 0) + 1;
}

export interface PracticeCountRow {
  id: string;
  title: string;
  position: number;
  randomQuestionCount: number;
  _count: { questions: number };
}

/** A lesson as far as the random-question pool of its module's test is concerned. */
export interface PoolLessonRow {
  isPublished: boolean;
  testEnabled: boolean;
  practices: { _count: { questions: number } }[];
}

/** Questions a module test can draw from: those of published lessons with their test on. */
export function poolSizeOf(lessons: readonly PoolLessonRow[]): number {
  return lessons
    .filter((l) => l.isPublished && l.testEnabled)
    .reduce((n, l) => n + l.practices.reduce((m, p) => m + p._count.questions, 0), 0);
}

/** A test belongs to a lesson or stands at the end of a module. */
export type TestOwner = { lessonId: string } | { moduleId: string };

/**
 * The size of a test; it can be switched on as soon as it has a question. A module test also
 * counts the questions each student gets drawn from `poolSize` lesson-test questions.
 */
export function computeCompleteness(
  owner: TestOwner,
  test: { testEnabled: boolean; practices: PracticeCountRow[] },
  poolSize = 0,
): TestCompletenessResponse {
  const isModule = 'moduleId' in owner;
  const pool = isModule ? poolSize : 0;
  const practices = [...test.practices].sort((a, b) => a.position - b.position);
  const questionsPerPractice = practices.map((p) => ({
    practiceId: p.id,
    title: p.title,
    position: p.position,
    questions: p._count.questions,
    randomQuestions: drawCount(isModule ? p.randomQuestionCount : 0, pool, p._count.questions),
  }));
  const totalQuestions = questionsPerPractice.reduce(
    (s, p) => s + p.questions + p.randomQuestions,
    0,
  );
  return {
    lessonId: 'lessonId' in owner ? owner.lessonId : null,
    moduleId: isModule ? owner.moduleId : null,
    testEnabled: test.testEnabled,
    practices: practices.length,
    questionsPerPractice,
    totalQuestions,
    poolSize: pool,
    ready: totalQuestions > 0,
  };
}

/** Prisma `select` (lesson or module) that loads what computeCompleteness needs. */
export const testCountsSelect = {
  testEnabled: true,
  practices: {
    select: {
      id: true,
      title: true,
      position: true,
      randomQuestionCount: true,
      _count: { select: { questions: true } },
    },
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.LessonSelect & Prisma.ModuleSelect;

/** Prisma `select` (module) that loads what poolSizeOf needs. */
export const poolCountsSelect = {
  lessons: {
    select: {
      isPublished: true,
      testEnabled: true,
      practices: { select: { _count: { select: { questions: true } } } },
    },
  },
} satisfies Prisma.ModuleSelect;

/**
 * Whether a test has a question for students: an own question or, for a module test, a practice
 * that draws from a non-empty pool of lesson-test questions.
 */
export async function testHasQuestions(
  tx: Prisma.TransactionClient,
  owner: TestOwner,
): Promise<boolean> {
  if ((await tx.question.count({ where: { practice: owner } })) > 0) return true;
  if ('lessonId' in owner) return false;
  const drawing = await tx.practice.count({
    where: { moduleId: owner.moduleId, randomQuestionCount: { gt: 0 } },
  });
  return drawing > 0 && (await tx.question.count({ where: modulePoolWhere(owner.moduleId) })) > 0;
}

async function disableIfEmpty(tx: Prisma.TransactionClient, owner: TestOwner): Promise<boolean> {
  if (await testHasQuestions(tx, owner)) return false;
  const data = { testEnabled: false };
  const { count } =
    'lessonId' in owner
      ? await tx.lesson.updateMany({ where: { id: owner.lessonId, testEnabled: true }, data })
      : await tx.module.updateMany({ where: { id: owner.moduleId, testEnabled: true }, data });
  if (count > 0) await cancelRewatch(tx, owner);
  return count > 0;
}

/**
 * A live module test whose only questions were drawn from its lesson tests is switched off once
 * that pool is empty (a lesson-test question, practice or lesson removed, a lesson unpublished or
 * its test switched off). Returns true if it was on.
 */
export function disableModuleTestIfEmpty(
  tx: Prisma.TransactionClient,
  moduleId: string,
): Promise<boolean> {
  return disableIfEmpty(tx, { moduleId });
}

/**
 * A live test that just lost its last question is switched off in the same transaction (the DB
 * trigger doesn't cover deletes); the lesson itself stays published. Returns true if it was on.
 * A lesson test's questions also feed its module test's random draw, so that is checked too.
 */
export async function disableTestIfEmpty(
  tx: Prisma.TransactionClient,
  practice: { lessonId: string | null; moduleId: string | null },
): Promise<boolean> {
  const owner: TestOwner = practice.lessonId
    ? { lessonId: practice.lessonId }
    : { moduleId: practice.moduleId! };
  const disabled = await disableIfEmpty(tx, owner);
  if ('lessonId' in owner) {
    const lesson = await tx.lesson.findUnique({
      where: { id: owner.lessonId },
      select: { moduleId: true },
    });
    if (lesson) await disableModuleTestIfEmpty(tx, lesson.moduleId);
  }
  return disabled;
}

/** A test that is switched off must not keep students rewatching lessons for it. */
export async function cancelRewatch(tx: Prisma.TransactionClient, owner: TestOwner): Promise<void> {
  await tx.lessonProgress.updateMany({
    where:
      'lessonId' in owner
        ? { lessonId: owner.lessonId, rewatchFrom: { not: null } }
        : // A lesson that is not complete is being rewatched for its own test.
          {
            lesson: { moduleId: owner.moduleId },
            completedAt: { not: null },
            rewatchFrom: { not: null },
          },
    data: { rewatchFrom: null },
  });
}

/** Response of DELETE on a practice or question. */
export interface ContentDeleteResult {
  deleted: true;
  /** True when the test was on and has been switched off because it has no questions left. */
  testDisabled: boolean;
}

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);
