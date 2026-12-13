import { CourseStatus, CourseVisibility } from '@onlinedars/shared';

/**
 * Prisma filter for courses anyone may know about: published and not private. Use it for every
 * public list, counter and lookup, so a private course never shows up by accident.
 */
export const CATALOG_COURSE = {
  status: CourseStatus.PUBLISHED,
  visibility: CourseVisibility.PUBLIC,
} as const;

/** The same rule for a loaded row. */
export function isCatalogCourse(c: { status: string; visibility: string }): boolean {
  return c.status === CATALOG_COURSE.status && c.visibility === CATALOG_COURSE.visibility;
}
