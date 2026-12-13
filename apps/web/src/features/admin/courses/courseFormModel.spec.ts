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

  it('a new course is Uzbek unless chosen otherwise; editing keeps the saved language', () => {
    expect(toCourseInput(emptyCourseForm).language).toBe('UZ');
    const course = { title: 'A', slug: 'a', language: 'RU' } as AdminCourse;
    expect(toCourseInput(fromCourse(course)).language).toBe('RU');
  });

  it('editing keeps the saved visibility', () => {
    const course = { title: 'A', slug: 'a', visibility: 'PRIVATE' } as AdminCourse;
    expect(toCourseInput(fromCourse(course)).visibility).toBe(CourseVisibility.PRIVATE);
  });
});
