/**
 * Module tests may draw random questions from the module's lesson tests (CLAUDE.md rule 2).
 * The draw is never stored: it is worked out again from a seed (practice, student, number of
 * tries), so serving the test and grading it always see the same questions, and a new try gets a
 * new draw.
 */
import { MAX_QUESTIONS_PER_PRACTICE } from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { seededRand, shuffle } from './public-question';

/**
 * Questions in the lesson tests of this module's published lessons, whether the lesson test is
 * switched on or not (an admin may keep lesson tests off and only use them as the module test's
 * question bank). Only this module: other modules' questions are never mixed in. Questions of the
 * module test itself have no lesson, so they are never part of the pool.
 */
export function modulePoolWhere(moduleId: string): Prisma.QuestionWhereInput {
  return { practice: { lesson: { moduleId, isPublished: true } } };
}

/** The same pool as a `LessonWhereInput` filter: a lesson whose questions are in the pool. */
export const poolLessonWhere = {
  isPublished: true,
  practices: { some: { questions: { some: {} } } },
} as const satisfies Prisma.LessonWhereInput;

/** How many questions a practice draws: never more than the pool or than fits in one test. */
export function drawCount(randomQuestionCount: number, poolSize: number, ownCount = 0): number {
  return Math.max(
    0,
    Math.min(randomQuestionCount, poolSize, MAX_QUESTIONS_PER_PRACTICE - ownCount),
  );
}

/** Seed of one student's draw for one try. */
export const drawSeed = (practiceId: string, userId: string, tries: number) =>
  `modpool:${practiceId}:${userId}:${tries}`;

/**
 * Picks `count` questions from the pool with `rand`. The pool is sorted by id first, so the
 * result doesn't depend on the order the database returned it in.
 */
export function drawFromPool<T extends { id: string }>(
  pool: readonly T[],
  count: number,
  rand: (max: number) => number,
): T[] {
  if (count <= 0 || pool.length === 0) return [];
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return shuffle(sorted, rand).slice(0, Math.min(count, sorted.length));
}

/**
 * The questions of one try: all own questions, then the drawn ones (a pool question that is also
 * an own question is never drawn twice). The caller shuffles the order for the student.
 */
export function testQuestionsFor<T extends { id: string }>(
  input: {
    practiceId: string;
    userId: string;
    tries: number;
    own: readonly T[];
    pool: readonly T[];
    randomQuestionCount: number;
  },
  secret?: string,
): T[] {
  const ownIds = new Set(input.own.map((q) => q.id));
  const pool = input.pool.filter((q) => !ownIds.has(q.id));
  const count = drawCount(input.randomQuestionCount, pool.length, input.own.length);
  const rand = seededRand(drawSeed(input.practiceId, input.userId, input.tries), secret);
  return [...input.own, ...drawFromPool(pool, count, rand)];
}
