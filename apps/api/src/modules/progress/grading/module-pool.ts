/**
 * "Auto-create test" (CLAUDE.md rule 2): an admin fills a module test with questions picked at
 * random, once, from the module's lesson tests. They are linked, not copied, and every student
 * gets the same ones (their order is shuffled per student like any other question).
 */
import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { shuffle } from './public-question';

/** What auto-create picks from: the questions of the module's published lessons. */
export function modulePoolWhere(moduleId: string): Prisma.QuestionWhereInput {
  return { practice: { lesson: { moduleId, isPublished: true } } };
}

/**
 * A linked question students get: its lesson is published. A link to a lesson that was
 * unpublished later stays, and counts again once the lesson is back.
 */
export const linkedVisibleWhere = {
  question: { practice: { lesson: { isPublished: true } } },
} as const satisfies Prisma.PracticeQuestionLinkWhereInput;

/**
 * Picks `count` of `ids` at random (fewer if there are not that many). Sorted first, so with a
 * fixed `rand` the result doesn't depend on the order the database returned them in.
 */
export function pickRandom(
  ids: readonly string[],
  count: number,
  rand: (max: number) => number = randomInt,
): string[] {
  if (count <= 0 || ids.length === 0) return [];
  const sorted = [...ids].sort();
  return shuffle(sorted, rand).slice(0, Math.min(count, sorted.length));
}
