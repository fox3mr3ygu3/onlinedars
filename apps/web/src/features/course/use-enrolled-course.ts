'use client';

import { useQuery } from '@tanstack/react-query';
import { qk } from '@/features/cabinet/routes';
import { getCourseAccess } from '@/lib/api/access';
import { learningApi } from '@/lib/api/learning';
import type { StudentCourseTree } from '@/lib/api/learning-types';
import { isStaff, useSession } from '@/lib/auth';
import { courseAccessKey } from './course-access-keys';

/**
 * The signed-in student's own progress in this course, or null (visitor, staff, not enrolled,
 * still loading). Shares query keys with the access card and the cabinet, so nothing is fetched
 * twice. The server decides what a student may see; this only reads `/me/*`.
 */
export function useEnrolledCourse(courseId: string | undefined): StudentCourseTree | null {
  const { user, status } = useSession();
  const isStudent =
    Boolean(courseId) && status === 'authenticated' && Boolean(user) && !isStaff(user!.role);

  const access = useQuery({
    queryKey: courseAccessKey(courseId ?? ''),
    queryFn: ({ signal }) => getCourseAccess(courseId!, signal),
    enabled: isStudent,
  });
  const enrolled = isStudent && access.data?.enrolled === true;

  const tree = useQuery({
    queryKey: qk.course(courseId ?? ''),
    queryFn: () => learningApi.course(courseId!),
    enabled: enrolled,
  });
  return enrolled ? (tree.data ?? null) : null;
}
