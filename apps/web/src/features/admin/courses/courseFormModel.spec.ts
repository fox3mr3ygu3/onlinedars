import { CourseVisibility } from '@onlinedars/shared';
import { describe, expect, it } from 'vitest';
import type { AdminCourse } from '@/lib/api/admin/types';
import { emptyCourseForm, fromCourse, toCourseInput } from './courseFormModel';

describe('course form visibility', () => {
  it('a new course is public unless the admin picks private', () => {
    expect(toCourseInput(emptyCourseForm).visibility).toBe(CourseVisibility.PUBLIC);
    expect(
      toCourseInput({ ...emptyCourseForm, visibility: CourseVisibility.PRIVATE }).visibility,
    ).toBe(CourseVisibility.PRIVATE);
  });

  it('editing keeps the saved visibility', () => {
    const course = { title: 'A', slug: 'a', visibility: 'PRIVATE' } as AdminCourse;
    expect(toCourseInput(fromCourse(course)).visibility).toBe(CourseVisibility.PRIVATE);
  });
});
