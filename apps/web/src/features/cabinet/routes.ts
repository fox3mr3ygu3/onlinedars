/** Cabinet URL builders and React Query keys (one place so links and invalidation stay in sync). */
export const cabinetRoutes = {
  dashboard: '/cabinet',
  courses: '/cabinet/courses',
  course: (courseId: string) => `/cabinet/courses/${courseId}`,
  lesson: (courseId: string, lessonId: string) =>
    `/cabinet/courses/${courseId}/lessons/${lessonId}`,
  practice: (courseId: string, lessonId: string, practiceId: string) =>
    `/cabinet/courses/${courseId}/lessons/${lessonId}/practice/${practiceId}`,
  moduleTest: (courseId: string, moduleId: string) =>
    `/cabinet/courses/${courseId}/modules/${moduleId}/test`,
  moduleTestPractice: (courseId: string, moduleId: string, practiceId: string) =>
    `/cabinet/courses/${courseId}/modules/${moduleId}/test/${practiceId}`,
  exam: (courseId: string) => `/cabinet/courses/${courseId}/exam`,
  results: '/cabinet/results',
  certificates: '/cabinet/certificates',
  requests: '/cabinet/requests',
  notifications: '/cabinet/notifications',
  profile: '/cabinet/profile',
} as const;

/** Link to what the student does next: a lesson or a module's test; null when nothing is left. */
export function nextStepHref(
  courseId: string,
  next: { nextLessonId: string | null; nextTestModuleId: string | null },
): string | null {
  if (next.nextTestModuleId) return cabinetRoutes.moduleTest(courseId, next.nextTestModuleId);
  return next.nextLessonId ? cabinetRoutes.lesson(courseId, next.nextLessonId) : null;
}

export const qk = {
  dashboard: ['me', 'dashboard'] as const,
  courses: (page: number) => ['me', 'courses', page] as const,
  course: (courseId: string) => ['me', 'course', courseId] as const,
  lesson: (lessonId: string) => ['me', 'lesson', lessonId] as const,
  moduleTest: (moduleId: string) => ['me', 'module-test', moduleId] as const,
  practice: (practiceId: string) => ['me', 'practice', practiceId] as const,
  exam: (courseId: string) => ['me', 'exam', courseId] as const,
  results: (page: number) => ['me', 'results', page] as const,
  certificates: ['me', 'certificates'] as const,
  /** Public courses (the dashboard's "other courses"). */
  catalog: ['catalog', 'available'] as const,
  accessRequests: ['me', 'access-requests'] as const,
  notifications: (unreadOnly: boolean) => ['me', 'notifications', unreadOnly] as const,
  me: ['me', 'user'] as const,
};
