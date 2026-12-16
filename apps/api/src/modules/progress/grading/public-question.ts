/**
 * Maps stored questions to what a student may see before submitting (CLAUDE.md rule 9):
 * no `isCorrect`, no MATCHING pairs (targets are shuffled separately), no FILL_BLANK answers.
 */
import { createHmac, randomInt } from 'node:crypto';
import { blankIndexesIn, type PublicQuestion, QuestionType } from '@onlinedars/shared';

export interface StoredOption {
  id: string;
  text: string;
  imageUrl: string | null;
  isCorrect: boolean;
  matchText: string | null;
  blankIndex: number | null;
  position: number;
}

export interface StoredQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  imageUrl: string | null;
  explanation: string | null;
  isMultiple: boolean;
  points: number;
  position: number;
  options: StoredOption[];
}

/** Fisher–Yates with a CSPRNG (order must not leak the answer). Returns a new array. */
export function shuffle<T>(items: readonly T[], rand: (max: number) => number = randomInt): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Deterministic random numbers for one seed: the same student sees the same order on reload,
 * other students (or a new try) see another one. Keyed with a server secret, so a student can't
 * work out the stored order (and with it which option the admin put first) from their own ids.
 */
export function seededRand(
  seed: string,
  secret: string = process.env.JWT_ACCESS_SECRET ?? '',
): (max: number) => number {
  let counter = 0;
  return (max) => {
    const digest = createHmac('sha256', secret).update(`${seed}:${counter++}`).digest();
    return digest.readUInt32BE(0) % max;
  };
}

/** Question types whose answer options may be shown in any order. */
const SHUFFLABLE_OPTIONS = new Set<QuestionType>([
  QuestionType.MULTIPLE_CHOICE,
  QuestionType.IMAGE_BASED,
]);

/** Public questions in the given order, with choice options shuffled by `rand`. */
export function toShuffledOptions(
  questions: readonly StoredQuestion[],
  rand: (max: number) => number,
): PublicQuestion[] {
  return questions.map((q) => {
    const pub = toPublicQuestion(q, rand);
    return SHUFFLABLE_OPTIONS.has(q.type) ? { ...pub, options: shuffle(pub.options, rand) } : pub;
  });
}

/**
 * Public questions for one student: question order and, for choice questions, option order are
 * shuffled with `rand`. True/false keeps its order; grading uses ids, so order never matters.
 */
export function toShuffledPublicQuestions(
  questions: readonly StoredQuestion[],
  rand: (max: number) => number,
): PublicQuestion[] {
  return toShuffledOptions(shuffle(questions, rand), rand);
}

export function toPublicQuestion(
  q: StoredQuestion,
  rand: (max: number) => number = randomInt,
): PublicQuestion {
  const options = [...q.options].sort((a, b) => a.position - b.position);
  const base = {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    imageUrl: q.imageUrl,
    isMultiple: q.type === QuestionType.TRUE_FALSE ? false : q.isMultiple,
    points: q.points,
  };
  switch (q.type) {
    case QuestionType.MATCHING:
      return {
        ...base,
        options: options.map((o) => ({ id: o.id, text: o.text, imageUrl: o.imageUrl })),
        matchTargets: shuffle(
          options.map((o) => o.matchText).filter((t): t is string => t != null),
          rand,
        ),
      };
    case QuestionType.FILL_BLANK:
      // Options of a FILL_BLANK question ARE the accepted answers — never send them.
      return { ...base, options: [], blankCount: blankIndexesIn(q.prompt).length };
    default:
      return {
        ...base,
        options: options.map((o) => ({ id: o.id, text: o.text, imageUrl: o.imageUrl })),
      };
  }
}

/** Prisma `select` for questions with everything grading needs. */
export const questionWithOptionsSelect = {
  id: true,
  type: true,
  prompt: true,
  imageUrl: true,
  explanation: true,
  isMultiple: true,
  points: true,
  position: true,
  options: {
    select: {
      id: true,
      text: true,
      imageUrl: true,
      isCorrect: true,
      matchText: true,
      blankIndex: true,
      position: true,
    },
    orderBy: { position: 'asc' as const },
  },
} as const;
