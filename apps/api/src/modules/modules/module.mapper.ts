import type { AdminModule } from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { computeCompleteness, poolSizeOf, testCountsSelect } from '../courses/content.utils';
import { lessonSummarySelect, toAdminLessonSummary } from '../lessons/lesson.mapper';

export const moduleSelect = {
  id: true,
  courseId: true,
  title: true,
  description: true,
  position: true,
  ...testCountsSelect,
  lessons: { orderBy: { position: 'asc' }, select: lessonSummarySelect },
} satisfies Prisma.ModuleSelect;

export type ModuleRow = Prisma.ModuleGetPayload<{ select: typeof moduleSelect }>;

export function toAdminModule(m: ModuleRow): AdminModule {
  const test = computeCompleteness({ moduleId: m.id }, m, poolSizeOf(m.lessons));
  return {
    id: m.id,
    courseId: m.courseId,
    title: m.title,
    description: m.description,
    position: m.position,
    lessons: m.lessons.map(toAdminLessonSummary),
    practiceCount: test.practices,
    questionCount: test.totalQuestions,
    ready: test.ready,
    testEnabled: m.testEnabled,
  };
}
