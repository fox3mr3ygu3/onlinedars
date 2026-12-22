/** Pure exam rules (CLAUDE.md rule 5): question draw, timing, attempts, pass. Unit-tested. */
import { randomInt } from 'node:crypto';
import { EXAM_SUBMIT_GRACE_SECONDS } from '@onlinedars/shared';
import { shuffle } from '../progress/grading/public-question';

/**
 * Picks `count` question ids from the pool (already sorted by position), then orders them.
 * Two separate settings: `randomPick` takes a uniform random subset (else the first `count`
 * by position); `shuffleOrder` shows the picked ones in random order (else by position).
 * A pool smaller than `count` yields the whole pool.
 */
export function drawQuestionIds(
  poolIds: readonly string[],
  count: number,
  randomPick: boolean,
  shuffleOrder: boolean,
  rand: (max: number) => number = randomInt,
): string[] {
  const n = Math.max(0, Math.min(count, poolIds.length));
  const picked = randomPick ? new Set(shuffle(poolIds, rand).slice(0, n)) : null;
  const inOrder = picked ? poolIds.filter((id) => picked.has(id)) : poolIds.slice(0, n);
  return shuffleOrder ? shuffle(inOrder, rand) : inOrder;
}

/**
 * Lesson-test questions a final exam may draw from (`includeLessonQuestions`): those of the
 * course's published lessons, every module, the lesson test on or off. Used where they are, never
 * copied. Module-test questions are not included.
 */
export function courseLessonQuestionsWhere(courseId: string) {
  return { practice: { lesson: { isPublished: true, module: { courseId } } } };
}

/** Lesson-test questions in course order: module, lesson, practice, question. */
export const courseLessonQuestionsOrder = [
  { practice: { lesson: { module: { position: 'asc' as const } } } },
  { practice: { lesson: { position: 'asc' as const } } },
  { practice: { position: 'asc' as const } },
  { position: 'asc' as const },
];

export function computeExpiresAt(startedAt: Date, timeLimitMinutes: number): Date {
  return new Date(startedAt.getTime() + timeLimitMinutes * 60_000);
}

/** A submit is accepted until expiresAt + grace (network latency, slow clients). */
export function isWithinDeadline(
  now: Date,
  expiresAt: Date,
  graceSeconds: number = EXAM_SUBMIT_GRACE_SECONDS,
): boolean {
  return now.getTime() <= expiresAt.getTime() + graceSeconds * 1000;
}

/** null = unlimited. */
export function attemptsLeft(maxAttempts: number | null, used: number): number | null {
  if (maxAttempts == null) return null;
  return Math.max(0, maxAttempts - used);
}

export function isExamPassed(percent: number, passScore: number): boolean {
  return percent >= passScore;
}

/** Parses `ExamAttempt.questionIds` (Json) defensively. */
export function parseQuestionIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
