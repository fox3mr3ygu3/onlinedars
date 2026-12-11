/** React Query key for the student's access state in one course (shared by the course page parts). */
export const courseAccessKey = (courseId: string) => ['me', 'course-access', courseId] as const;
