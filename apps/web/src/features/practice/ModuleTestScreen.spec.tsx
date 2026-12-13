import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StudentModuleTestView } from '@/lib/api/learning-types';
import { renderWithProviders } from '@/test/render';
import { ModuleTestView } from './ModuleTestScreen';

const test: StudentModuleTestView = {
  moduleId: 'm1',
  courseId: 'c1',
  title: 'Kirish',
  practices: [1, 2, 3, 4].map((n) => ({
    id: `p${n}`,
    title: `${n}-amaliyot`,
    description: null,
    position: n,
    isRequired: true,
    passScore: 0,
    questionCount: 6,
    attempts: 0,
    bestPercent: null,
    passed: false,
    triesLeft: null,
  })),
  progress: {
    moduleId: 'm1',
    isCompleted: false,
    requiredPractices: 4,
    passedRequiredPractices: 0,
    mustRewatch: false,
  },
  rewatchLessons: [],
  prevLessonId: 'l2',
  nextLessonId: null,
};

describe('ModuleTestView', () => {
  it('links its practices and the lesson before it; no way forward yet', () => {
    renderWithProviders(<ModuleTestView test={test} />);
    expect(screen.getByRole('link', { name: '1-amaliyot' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/modules/m1/test/p1',
    );
    expect(screen.getByRole('link', { name: 'Oldingi dars' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/lessons/l2',
    );
    expect(screen.queryByRole('link', { name: 'Keyingi dars' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Davom etish uchun');
  });

  it('once completed it leads to the next module', () => {
    renderWithProviders(
      <ModuleTestView
        test={{
          ...test,
          nextLessonId: 'l3',
          progress: { ...test.progress, isCompleted: true, passedRequiredPractices: 4 },
        }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Modul testi tugatildi');
    expect(screen.getByRole('link', { name: 'Keyingi dars' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/lessons/l3',
    );
  });

  it('when the tries ran out it names the lessons to watch again and is closed', () => {
    renderWithProviders(
      <ModuleTestView
        test={{
          ...test,
          progress: { ...test.progress, mustRewatch: true },
          rewatchLessons: [{ id: 'l1', title: 'Birinchi dars' }],
        }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Urinishlar tugadi');
    expect(screen.getByRole('link', { name: 'Birinchi dars' })).toHaveAttribute(
      'href',
      '/cabinet/courses/c1/lessons/l1',
    );
    expect(screen.queryByRole('link', { name: '1-amaliyot' })).toBeNull();
  });
});
