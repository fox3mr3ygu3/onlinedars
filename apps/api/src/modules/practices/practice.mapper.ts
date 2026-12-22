import type { AdminPractice } from '@onlinedars/shared';
import type { Practice } from '@prisma/client';
import { practiceCountSelect } from '../courses/content.utils';

export type PracticeRow = Pick<
  Practice,
  'id' | 'lessonId' | 'moduleId' | 'title' | 'description' | 'position' | 'isRequired' | 'passScore'
> & { _count: { questions: number; linkedQuestions: number } };

export const practiceSelect = {
  id: true,
  lessonId: true,
  moduleId: true,
  title: true,
  description: true,
  position: true,
  isRequired: true,
  passScore: true,
  _count: practiceCountSelect,
} as const;

/**
 * `poolAvailable`: lesson-test questions a module-test practice can still pick with
 * "auto-create test"; ignored on lessons.
 */
export function toAdminPractice(p: PracticeRow, poolAvailable = 0): AdminPractice {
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
    linkedQuestionCount: p.moduleId ? p._count.linkedQuestions : 0,
    poolAvailable: p.moduleId ? poolAvailable : null,
  };
}
