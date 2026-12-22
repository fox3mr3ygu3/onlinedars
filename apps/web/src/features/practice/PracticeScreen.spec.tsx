import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { learningApi } from '@/lib/api/learning';
import { practiceResult, practiceView } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { PracticeScreen } from './PracticeScreen';

vi.mock('@/lib/api/learning', () => ({
  learningApi: { practice: vi.fn(), submitPractice: vi.fn() },
}));

const api = vi.mocked(learningApi);

describe('practice flow', () => {
  beforeEach(() => {
    api.practice.mockReset().mockResolvedValue(practiceView);
    api.submitPractice.mockResolvedValue(practiceResult);
  });

  it('answers 6 questions step by step, submits, shows graded result with explanations', async () => {
    renderWithProviders(<PracticeScreen courseId="c1" lessonId="les1" practiceId="p1" />);
    expect(await screen.findByRole('heading', { name: '1-amaliyot' })).toBeInTheDocument();

    // 6 step buttons
    const steps = screen.getAllByRole('button', { name: /-savolga o'tish/ });
    expect(steps).toHaveLength(6);

    await userEvent.click(screen.getByLabelText('Belgilash tili'));
    await userEvent.click(screen.getByRole('button', { name: /Keyingi/ }));
    await userEvent.click(screen.getByLabelText('Chrome'));
    await userEvent.click(screen.getByRole('button', { name: /Keyingi/ }));
    await userEvent.click(screen.getByLabelText("To'g'ri"));

    // jump to last question via the step nav
    await userEvent.click(steps[5]!);
    await userEvent.click(screen.getByLabelText('HTML5'));

    // 2 unanswered (matching + fill blank) → confirm dialog
    await userEvent.click(screen.getByRole('button', { name: 'Javoblarni topshirish' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/2 ta savolga javob berilmagan/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ha, topshirish' }));

    await waitFor(() => expect(api.submitPractice).toHaveBeenCalledTimes(1));
    const [id, answers] = api.submitPractice.mock.calls[0]!;
    expect(id).toBe('p1');
    expect(answers).toHaveLength(6);
    expect(answers[0]).toEqual({ questionId: 'q1', selectedOptionIds: ['o1'] });
    expect(answers[3]).toEqual({ questionId: 'q4' });
    // no correctness data is ever sent by the client
    expect(JSON.stringify(answers)).not.toMatch(/isCorrect/);

    expect(await screen.findByTestId('practice-percent')).toHaveTextContent('83%');
    expect(screen.getByText("5/6 to'g'ri javob")).toBeInTheDocument();
    expect(screen.getByText('Amaliyot bajarildi')).toBeInTheDocument();
    expect(screen.getByTestId('result-q2')).toHaveAttribute('data-correct', 'false');
    expect(screen.getByText('Excel brauzer emas.')).toBeInTheDocument();

    // retry resets the player
    await userEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(screen.getByLabelText('Belgilash tili')).not.toBeChecked();
  });

  it('submits without confirmation when everything is answered', async () => {
    api.practice.mockResolvedValue({
      ...practiceView,
      questions: practiceView.questions.slice(0, 1),
    });
    renderWithProviders(<PracticeScreen courseId="c1" lessonId="les1" practiceId="p1" />);
    await userEvent.click(await screen.findByLabelText('Belgilash tili'));
    await userEvent.click(screen.getByRole('button', { name: 'Javoblarni topshirish' }));
    await waitFor(() => expect(api.submitPractice).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a practice of a module test leads back to that test', async () => {
    api.practice.mockResolvedValue({
      ...practiceView,
      lessonId: null,
      moduleId: 'm1',
      questions: practiceView.questions.slice(0, 1),
    });
    api.submitPractice.mockResolvedValue({
      ...practiceResult,
      lesson: null,
      moduleTest: {
        moduleId: 'm1',
        isCompleted: true,
        requiredPractices: 4,
        passedRequiredPractices: 4,
        mustRewatch: false,
      },
    });
    renderWithProviders(<PracticeScreen courseId="c1" moduleId="m1" practiceId="p1" />);
    await userEvent.click(await screen.findByLabelText('Belgilash tili'));
    await userEvent.click(screen.getByRole('button', { name: 'Javoblarni topshirish' }));
    expect(await screen.findByText('Modul testi tugatildi!')).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Modul testiga qaytish' })) {
      expect(link).toHaveAttribute('href', '/cabinet/courses/c1/modules/m1/test');
    }
  });

  describe('failed tries', () => {
    const fail = async (over: object) => {
      api.practice.mockResolvedValue({
        ...practiceView,
        questions: practiceView.questions.slice(0, 1),
      });
      api.submitPractice.mockResolvedValue({
        ...practiceResult,
        attempt: { ...practiceResult.attempt, passed: false, percent: 0 },
        ...over,
      });
      renderWithProviders(<PracticeScreen courseId="c1" lessonId="les1" practiceId="p1" />);
      expect(await screen.findByText('Qolgan urinishlar: 3')).toBeInTheDocument();
      await userEvent.click(await screen.findByLabelText('Belgilash tili'));
      await userEvent.click(screen.getByRole('button', { name: 'Javoblarni topshirish' }));
    };

    it('shows how many tries are left', async () => {
      await fail({
        triesLeft: 2,
        answersHidden: true,
        questions: practiceResult.questions.map((q) => ({
          ...q,
          correctAnswer: null,
          explanation: null,
        })),
      });
      expect(await screen.findByText('Qolgan urinishlar: 2')).toBeInTheDocument();
      expect(screen.getByText(/To'g'ri javoblar testdan o'tganingizda/)).toBeInTheDocument();
      expect(document.querySelector('[data-review]')).toBeNull();
      expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
    });

    it('after the last one the only way is back to the lesson; the result stays visible', async () => {
      await fail({ triesLeft: 3, mustRewatch: true });
      expect(await screen.findByText(/Darsni qayta ko'ring/)).toBeInTheDocument();
      expect(screen.queryByText(/To'g'ri javoblar testdan o'tganingizda/)).toBeNull();
      expect(document.querySelector('[data-review]')).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'Qayta urinish' })).toBeNull();
      expect(api.practice).toHaveBeenCalledTimes(1);
    });
  });
});
