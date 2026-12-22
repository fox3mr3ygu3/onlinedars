import { CourseStatus, Role } from '@onlinedars/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminCourse } from '@/lib/api/admin/types';
import { renderAdmin } from '../test-utils';
import { CourseDeleteButton } from './CourseDeleteButton';

const api = vi.hoisted(() => ({ deleteCourse: vi.fn(), setCourseStatus: vi.fn() }));
const me = vi.hoisted(() => ({ role: 'ADMIN' }));
const push = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/admin/content', () => api);
vi.mock('../useAdminMe', () => ({ useAdminMe: () => ({ data: me }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const course = (over: Partial<AdminCourse> = {}) =>
  ({
    id: 'c1',
    title: 'Kurs',
    status: CourseStatus.PUBLISHED,
    enrollmentCount: 3,
    certificateCount: 2,
    ...over,
  }) as AdminCourse;

async function openDialog(over?: Partial<AdminCourse>) {
  renderAdmin(<CourseDeleteButton course={course(over)} />);
  await userEvent.click(screen.getByRole('button', { name: "Kursni o'chirish" }));
}
const deleteForever = () => screen.queryByRole('button', { name: "Butunlay o'chirish" });

beforeEach(() => {
  me.role = Role.ADMIN;
  push.mockReset();
  api.deleteCourse.mockReset().mockResolvedValue(undefined);
  api.setCourseStatus.mockReset().mockResolvedValue(course({ status: CourseStatus.ARCHIVED }));
});

describe('CourseDeleteButton', () => {
  it('deletes a course with certificates after the admin ticks the box', async () => {
    await openDialog();
    expect(screen.getByText("O'quvchilar: 3. Berilgan sertifikatlar: 2.")).toBeInTheDocument();
    expect(deleteForever()).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(deleteForever()!);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/courses'));
    expect(api.deleteCourse).toHaveBeenCalledWith('c1', true);
  });

  it('archives instead', async () => {
    await openDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Arxivlash' }));
    await waitFor(() =>
      expect(api.setCourseStatus).toHaveBeenCalledWith('c1', CourseStatus.ARCHIVED),
    );
    expect(api.deleteCourse).not.toHaveBeenCalled();
  });

  it('an unused course needs no tick, an archived one is not archived again', async () => {
    me.role = Role.CONTENT_MANAGER;
    await openDialog({ enrollmentCount: 0, certificateCount: 0, status: CourseStatus.ARCHIVED });
    expect(screen.queryByRole('button', { name: 'Arxivlash' })).not.toBeInTheDocument();
    await userEvent.click(deleteForever()!);
    await waitFor(() => expect(api.deleteCourse).toHaveBeenCalledWith('c1', false));
  });

  it('a content manager can only archive a course in use', async () => {
    me.role = Role.CONTENT_MANAGER;
    await openDialog();
    expect(deleteForever()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arxivlash' })).toBeEnabled();
  });
});
