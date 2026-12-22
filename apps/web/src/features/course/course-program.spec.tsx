// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LessonNode, StudentCourseTree } from '@/lib/api/learning-types';
import type { CourseModuleOutline } from '@/lib/api/public';
import { renderWithProviders } from '@/test/render';
import { CourseProgram, lessonState } from './course-program';

const session = vi.hoisted(() => ({
  value: { status: 'unauthenticated', user: null } as {
    status: string;
    user: { id: string; role: string } | null;
  },
}));
const access = vi.hoisted(() => ({ getCourseAccess: vi.fn() }));
const learning = vi.hoisted(() => ({ course: vi.fn() }));

vi.mock('@/lib/auth', async (orig) => ({
  ...(await orig<typeof import('@/lib/auth')>()),
  useSession: () => session.value,
}));
vi.mock('@/lib/api/access', () => access);
vi.mock('@/lib/api/learning', () => ({ learningApi: learning }));

const modules: CourseModuleOutline[] = [
  {
    id: 'm1',
    title: 'Asoslar',
    description: null,
    lessons: [
      {
        id: 'l1',
        title: 'Kirish',
        durationMinutes: 15,
        materialTypes: ['TEXT', 'VIDEO'],
        hasTest: true,
      },
      { id: 'l2', title: 'Reklama', durationMinutes: 17, isPreview: true, materialTypes: [] },
    ],
  },
  {
    id: 'm2',
    title: 'Chuqur',
    description: null,
    lessons: [{ id: 'l3', title: 'Tahlil', durationMinutes: null }],
  },
];

const node = (id: string, over: Partial<LessonNode> = {}): LessonNode => ({
  id,
  title: id,
  position: 1,
  durationMinutes: null,
  isRequired: true,
  isLocked: false,
  materialViewed: false,
  mustRewatch: false,
  isCompleted: false,
  completedAt: null,
  practicesTotal: 4,
  practicesPassed: 0,
  ...over,
});

const tree = (): StudentCourseTree =>
  ({
    id: 'c1',
    slug: 'smm',
    title: 'SMM',
    coverImageUrl: null,
    sequentialUnlock: true,
    progress: {
      completedLessons: 1,
      totalLessons: 3,
      completedRequired: 1,
      totalRequired: 3,
      percent: 33,
    },
    modules: [
      {
        id: 'm1',
        title: 'Asoslar',
        description: null,
        position: 1,
        isLocked: false,
        completedLessons: 1,
        totalLessons: 2,
        lessons: [node('l1', { isCompleted: true }), node('l2')],
      },
      {
        id: 'm2',
        title: 'Chuqur',
        description: null,
        position: 2,
        isLocked: true,
        completedLessons: 0,
        totalLessons: 1,
        lessons: [node('l3', { isLocked: true })],
      },
    ],
    exam: { exists: true, isLocked: true, passed: false },
    certificate: null,
    nextLessonId: 'l2',
    nextTestModuleId: null,
  }) as StudentCourseTree;

beforeEach(() => {
  session.value = { status: 'unauthenticated', user: null };
  access.getCourseAccess.mockReset();
  learning.course.mockReset();
});

describe('lessonState', () => {
  it('completed beats locked and current; unknown lesson is null', () => {
    expect(lessonState(node('a', { isCompleted: true, isLocked: true }), 'a')).toBe('completed');
    expect(lessonState(node('a', { isLocked: true }), 'a')).toBe('locked');
    expect(lessonState(node('a'), 'a')).toBe('current');
    expect(lessonState(node('a'), 'b')).toBe('open');
    expect(lessonState(undefined, 'a')).toBeNull();
  });
});

describe('<CourseProgram />', () => {
  it('visitor: plain program with material tags, practices and preview link, no states', () => {
    renderWithProviders(<CourseProgram modules={modules} courseSlug="smm" courseId="c1" />);
    const rows = screen.getAllByTestId('program-lesson');
    expect(rows).toHaveLength(3);
    // Types are shown in a fixed order: video first.
    expect(rows[0]).toHaveTextContent(/Video.*Matn.*Test/);
    expect(rows[1]).not.toHaveTextContent('Test');
    expect(rows[0]).not.toHaveAttribute('data-state');
    expect(within(rows[1]!).getByTestId('lesson-preview-link')).toHaveAttribute(
      'href',
      '/courses/smm/preview/l2',
    );
    expect(screen.getByText('2 ta dars · 32 daq')).toBeInTheDocument();
    expect(screen.queryByTestId('module-progress')).toBeNull();
    expect(access.getCourseAccess).not.toHaveBeenCalled();
  });

  it('enrolled student: completed / current / locked rows, module progress, lesson links', async () => {
    session.value = { status: 'authenticated', user: { id: 'u1', role: 'STUDENT' } };
    access.getCourseAccess.mockResolvedValue({ enrolled: true, request: null });
    learning.course.mockResolvedValue(tree());
    renderWithProviders(<CourseProgram modules={modules} courseSlug="smm" courseId="c1" />);

    await waitFor(() =>
      expect(screen.getAllByTestId('program-lesson')[0]).toHaveAttribute('data-state', 'completed'),
    );
    const rows = screen.getAllByTestId('program-lesson');
    expect(rows[1]).toHaveAttribute('data-state', 'current');
    expect(rows[2]).toHaveAttribute('data-state', 'locked');
    expect(screen.getAllByTestId('module-progress').map((x) => x.textContent)).toEqual([
      '1/2 tugallandi',
      '0/1 tugallandi',
    ]);
    expect(within(rows[1]!).getByRole('link', { name: 'Reklama' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/lessons/l2',
    );
    // Locked lessons are not links; enrolled students get no "free preview" link.
    expect(within(rows[2]!).queryByRole('link')).toBeNull();
    expect(screen.queryByTestId('lesson-preview-link')).toBeNull();
  });

  it('a module test is listed after the lessons; enrolled students open it when it is their turn', async () => {
    const withTest = modules.map((m) => ({ ...m, hasTest: true }));
    const { unmount } = renderWithProviders(<CourseProgram modules={withTest} courseId="c1" />);
    const plain = screen.getAllByTestId('program-module-test');
    expect(plain).toHaveLength(2);
    expect(within(plain[0]!).queryByRole('link')).toBeNull();
    unmount();

    session.value = { status: 'authenticated', user: { id: 'u1', role: 'STUDENT' } };
    access.getCourseAccess.mockResolvedValue({ enrolled: true, request: null });
    const t = tree();
    const test = {
      isCompleted: false,
      mustRewatch: false,
      practicesTotal: 4,
      practicesPassed: 0,
    };
    t.modules[0]!.test = { ...test, isLocked: false };
    t.modules[1]!.test = { ...test, isLocked: true };
    learning.course.mockResolvedValue(t);
    renderWithProviders(<CourseProgram modules={withTest} courseId="c1" />);
    expect(await screen.findByRole('link', { name: 'Modul yakunidagi test' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/modules/m1/test',
    );
    expect(screen.getAllByTestId('program-module-test')[1]).toHaveAttribute('data-state', 'locked');
  });

  it('staff: no /me requests, plain program', () => {
    session.value = { status: 'authenticated', user: { id: 'a1', role: 'ADMIN' } };
    renderWithProviders(<CourseProgram modules={modules} courseSlug="smm" courseId="c1" />);
    expect(access.getCourseAccess).not.toHaveBeenCalled();
    expect(learning.course).not.toHaveBeenCalled();
    expect(screen.getAllByTestId('program-lesson')[0]).not.toHaveAttribute('data-state');
  });
});

it('a visitor sees a lock on every lesson except a free preview', () => {
  renderWithProviders(<CourseProgram modules={modules} courseSlug="smm" courseId="c1" />);
  const rows = screen.getAllByTestId('program-lesson');
  const locked = rows.filter((r) => within(r).queryByTestId('lesson-needs-access'));
  expect(rows.length - locked.length).toBe(1);
  expect(locked[0]).toHaveTextContent('Kirish ruxsati kerak');
});
