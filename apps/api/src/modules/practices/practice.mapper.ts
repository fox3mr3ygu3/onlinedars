import type { AdminPractice } from '@onlinedars/shared';
import type { Practice } from '@prisma/client';

export type PracticeRow = Pick<
  Practice,
  | 'id'
  | 'lessonId'
  | 'moduleId'
  | 'title'
  | 'description'
  | 'position'
  | 'isRequired'
  | 'passScore'
  | 'randomQuestionCount'
> & { _count: { questions: number } };

export const practiceSelect = {
  id: true,
  lessonId: true,
  moduleId: true,
  title: true,
  description: true,
  position: true,
  isRequired: true,
  passScore: true,
  randomQuestionCount: true,
  _count: { select: { questions: true } },
} as const;

/**
 * `poolSize`: questions a module-test practice can draw from (see poolSizeOf); ignored on lessons.
 */
export function toAdminPractice(p: PracticeRow, poolSize = 0): AdminPractice {
  return {
    id: p.id,
    lessonId: p.lessonId,
    moduleId: p.moduleId,
    title: p.title,
    description: p.description,
    position: p.position,
    isRequired: p.isRequired,
    passScore: p.passScore,
    questionCount: p._count.questions,
    randomQuestionCount: p.randomQuestionCount,
    poolSize: p.moduleId ? poolSize : null,
  };
}
