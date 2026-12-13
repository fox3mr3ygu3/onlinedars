import type { TestOwner } from '@/lib/api/admin/content';
import type { AdminPractice } from '@/lib/api/admin/types';

/** Query keys of a test; both start with the owner, so one invalidate reloads the whole test. */
export const testKeys = {
  all: (o: TestOwner) => ['admin', 'test', o.kind, o.id] as const,
  completeness: (o: TestOwner) => [...testKeys.all(o), 'completeness'] as const,
  practices: (o: TestOwner) => [...testKeys.all(o), 'practices'] as const,
};

export function ownerOf(p: Pick<AdminPractice, 'lessonId' | 'moduleId'>): TestOwner {
  return p.moduleId
    ? { kind: 'modules', id: p.moduleId }
    : { kind: 'lessons', id: p.lessonId ?? '' };
}

/** Page where the test is built. */
export function testHref(o: TestOwner): string {
  return o.kind === 'modules' ? `/admin/modules/${o.id}/test` : `/admin/lessons/${o.id}/practices`;
}

export type TestState = 'none' | 'started' | 'ready';

/** How far a test is: no questions yet, some, or all 24 (it can be switched on). */
export function testState(x: { questionCount?: number; ready?: boolean }): TestState {
  if (x.ready) return 'ready';
  return (x.questionCount ?? 0) > 0 ? 'started' : 'none';
}
