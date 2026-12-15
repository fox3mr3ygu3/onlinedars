// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { ExamEditor } from './ExamEditor';

// Mocked at the HTTP level: the replies have the API's real shape (`{ courseId, exam, … }`).
const server = vi.hoisted(() => ({
  exam: null as Record<string, unknown> | null,
  adminFetch: vi.fn(),
}));
vi.mock('@/lib/api/admin/http', async (original) => ({
  ...(await original<typeof import('@/lib/api/admin/http')>()),
  adminFetch: server.adminFetch,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const SAVED = {
  id: 'e1',
  title: 'Python imtihoni',
  questionCount: 2,
  timeLimitMinutes: 20,
  passScore: 80,
  maxAttempts: 3,
  shuffleQuestions: false,
  isActive: true,
  updatedAt: '2026-12-13T10:00:00.000Z',
};
const config = () => ({
  courseId: 'c1',
  exam: server.exam,
  poolSize: 0,
  poolTooSmall: !!server.exam,
  attempts: 0,
});
const questionCalls = () =>
  server.adminFetch.mock.calls.filter(([path]) => String(path).includes('/exam/questions'));

beforeEach(() => {
  server.exam = null;
  server.adminFetch
    .mockReset()
    .mockImplementation(async (path: string, options: { method?: string; body?: object } = {}) => {
      if (path.startsWith('/admin/courses/c1/exam/questions')) {
        if (!server.exam) throw new Error('EXAM_NOT_AVAILABLE');
        return { items: [], total: 0, page: 1, pageSize: 100 };
      }
      if (path === '/admin/courses/c1/exam') {
        if (options.method === 'PUT') server.exam = { ...SAVED, ...options.body };
        return config();
      }
      if (path === '/admin/courses/c1') return { id: 'c1', title: 'Python' };
      throw new Error(`Unexpected request: ${path}`);
    });
});

describe('<ExamEditor />', () => {
  it('shows the saved settings, not the defaults', async () => {
    server.exam = SAVED;
    renderAdmin(<ExamEditor courseId="c1" />);
    expect(await screen.findByLabelText('Imtihon nomi')).toHaveValue('Python imtihoni');
    expect(screen.getByLabelText('Savollar soni (har bir urinishda)')).toHaveValue(2);
    expect(screen.getByLabelText('Vaqt chegarasi (daqiqa)')).toHaveValue(20);
    expect(screen.getByLabelText("O'tish bali (%)")).toHaveValue(80);
    expect(screen.getByLabelText("Urinishlar soni (bo'sh — cheklanmagan)")).toHaveValue(3);
    expect(screen.getByLabelText('Savollarni aralashtirish')).not.toBeChecked();
    // The pool is compared with the saved number of questions.
    expect(await screen.findByText(/sonidan \(2\) kam/)).toBeInTheDocument();
    expect(screen.queryByTestId('exam-not-saved')).not.toBeInTheDocument();
  });

  it('says plainly that a course without a saved exam has none, until it is saved', async () => {
    renderAdmin(<ExamEditor courseId="c1" />);
    const notice = await screen.findByTestId('exam-not-saved');
    expect(notice).toHaveTextContent("Bu kursda yakuniy imtihon hali yo'q");
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(screen.queryByTestId('exam-not-saved')).not.toBeInTheDocument());
  });

  it('opens the question pool right after a new exam is saved', async () => {
    renderAdmin(<ExamEditor courseId="c1" />);
    const count = await screen.findByLabelText('Savollar soni (har bir urinishda)');
    expect(count).toHaveValue(20);
    expect(screen.queryByText('Imtihon savollar bazasi')).not.toBeInTheDocument();
    expect(questionCalls()).toHaveLength(0);

    await userEvent.clear(count);
    await userEvent.type(count, '5');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    expect(await screen.findByText('Imtihon savollar bazasi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Savol qo'shish" })).toBeEnabled();
    await waitFor(() =>
      expect(screen.getByLabelText('Savollar soni (har bir urinishda)')).toHaveValue(5),
    );
  });
});
