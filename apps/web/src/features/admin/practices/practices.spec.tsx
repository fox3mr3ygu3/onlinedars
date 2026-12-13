// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminPractice, AdminQuestion, Completeness } from '@/lib/api/admin/types';
import { QuestionsPanel } from '../questions/QuestionsPanel';
import { renderAdmin } from '../test-utils';
import { canAddPractice, canAddQuestion, counterState, testQuestionTotals } from './completeness';
import { PracticesBoard } from './PracticesBoard';
import { ownerOf, testHref, testState } from './testOwner';
import { TestSection } from './TestSection';

const api = vi.hoisted(() => ({
  getCompleteness: vi.fn(),
  listPractices: vi.fn(),
  createPractice: vi.fn(),
  deletePractice: vi.fn(),
  setTestEnabled: vi.fn(),
}));
vi.mock('@/lib/api/admin/content', async (orig) => ({ ...(await orig<object>()), ...api }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const practice = (i: number): AdminPractice => ({
  id: `p${i}`,
  lessonId: 'l1',
  moduleId: null,
  title: `Amaliyot ${i}`,
  description: null,
  position: i,
  isRequired: true,
  passScore: 0,
});

const completeness = (perPractice: number[], testEnabled = false): Completeness => ({
  lessonId: 'l1',
  moduleId: null,
  testEnabled,
  practices: perPractice.length,
  required: 4,
  questionsRequired: 6,
  questionsPerPractice: perPractice.map((questions, i) => ({
    practiceId: `p${i + 1}`,
    title: `Amaliyot ${i + 1}`,
    position: i + 1,
    questions,
    required: 6,
    ready: questions === 6,
  })),
  totalQuestions: perPractice.reduce((a, b) => a + b, 0),
  ready: perPractice.length === 4 && perPractice.every((q) => q === 6),
});

const question = (i: number): AdminQuestion => ({
  id: `q${i}`,
  type: 'TRUE_FALSE',
  prompt: `Savol ${i}`,
  imageUrl: null,
  explanation: null,
  isMultiple: false,
  points: 1,
  position: i,
  options: [],
});

describe('4×6 rules (pure)', () => {
  it('allows adding practices only below 4 and questions only below 6', () => {
    expect(canAddPractice(3)).toBe(true);
    expect(canAddPractice(4)).toBe(false);
    expect(canAddQuestion(5)).toBe(true);
    expect(canAddQuestion(6)).toBe(false);
  });

  it('counter state and lesson totals', () => {
    expect(counterState(3, 4)).toBe('incomplete');
    expect(counterState(4, 4)).toBe('complete');
    expect(counterState(7, 6)).toBe('over');
    expect(testQuestionTotals(completeness([6, 6, 5]))).toEqual({ have: 17, need: 24 });
  });

  it('a practice belongs to a lesson or a module', () => {
    expect(testHref(ownerOf({ lessonId: 'l1', moduleId: null }))).toBe(
      '/admin/lessons/l1/practices',
    );
    expect(testHref(ownerOf({ lessonId: null, moduleId: 'm1' }))).toBe('/admin/modules/m1/test');
  });

  it('a test is started with its first question and ready when the server says so', () => {
    expect(testState({})).toBe('none');
    expect(testState({ questionCount: 3, ready: false })).toBe('started');
    expect(testState({ questionCount: 24, ready: true })).toBe('ready');
  });
});

describe('PracticesBoard', () => {
  it('shows "Amaliyotlar 3/4" and per-practice question counters, add enabled', () => {
    renderAdmin(
      <PracticesBoard
        practices={[practice(1), practice(2), practice(3)]}
        completeness={completeness([6, 5, 0])}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('practices-counter')).toHaveTextContent('Amaliyotlar 3/4');
    expect(screen.getByTestId('practices-counter')).toHaveAttribute('data-state', 'incomplete');
    expect(screen.getByTestId('questions-counter-p1')).toHaveTextContent('Savollar 6/6');
    expect(screen.getByTestId('questions-counter-p1')).toHaveAttribute('data-state', 'complete');
    expect(screen.getByTestId('questions-counter-p2')).toHaveTextContent('Savollar 5/6');
    expect(screen.getByRole('button', { name: /Amaliyot qo'shish/ })).toBeEnabled();
  });

  it('disables "add practice" at 4/4', async () => {
    const onAdd = vi.fn();
    renderAdmin(
      <PracticesBoard
        practices={[1, 2, 3, 4].map(practice)}
        completeness={completeness([6, 6, 6, 6])}
        onAdd={onAdd}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('practices-counter')).toHaveTextContent('Amaliyotlar 4/4');
    const add = screen.getByRole('button', { name: /Amaliyot qo'shish/ });
    expect(add).toBeDisabled();
    await userEvent.click(add).catch(() => undefined);
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe('TestSection', () => {
  const owner = { kind: 'modules', id: 'm1' } as const;
  const setup = (counts: number[], enabled = false) => {
    api.getCompleteness.mockResolvedValue(completeness(counts, enabled));
    api.listPractices.mockResolvedValue(counts.map((_, i) => practice(i + 1)));
    renderAdmin(<TestSection owner={owner} />);
  };

  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
  });

  it('a test is optional: "Create test" adds its 4 practices', async () => {
    api.createPractice.mockResolvedValue({});
    setup([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Test yaratish' }));
    await waitFor(() => expect(api.createPractice).toHaveBeenCalledTimes(4));
    expect(api.createPractice.mock.calls.map(([o, b]) => [o, b.title])).toEqual(
      [1, 2, 3, 4].map((n) => [owner, `Amaliyot ${n}`]),
    );
  });

  it('cannot be switched on until it has all 24 questions', async () => {
    setup([6, 6, 6, 5]);
    expect(
      await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' }),
    ).toBeDisabled();
    expect(screen.getByTestId('test-total')).toHaveTextContent('23/24');
  });

  it('a complete test is switched on and off with the checkbox', async () => {
    api.setTestEnabled.mockResolvedValue({});
    setup([6, 6, 6, 6]);
    const box = await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' });
    api.getCompleteness.mockResolvedValue(completeness([6, 6, 6, 6], true));
    await userEvent.click(box);
    expect(api.setTestEnabled).toHaveBeenCalledWith(owner, true);
    await waitFor(() => expect(box).toBeChecked());
    await userEvent.click(box);
    expect(api.setTestEnabled).toHaveBeenLastCalledWith(owner, false);
  });

  it('says so when deleting a practice switched the test off', async () => {
    api.deletePractice.mockResolvedValue({ deleted: true, testDisabled: true });
    setup([6, 6, 6, 6], true);
    const [card] = await screen.findAllByTestId('practice-card');
    await userEvent.click(within(card!).getByRole('button', { name: "O'chirish" }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("to'liq emas")),
    );
    expect(api.deletePractice).toHaveBeenCalledWith('p1');
  });
});

describe('QuestionsPanel with the 6-question limit', () => {
  const noop = vi.fn(async () => undefined);
  it('shows "Savollar 5/6" with add enabled', () => {
    renderAdmin(
      <QuestionsPanel
        title="Savollar"
        questions={[1, 2, 3, 4, 5].map(question)}
        limit={6}
        onCreate={noop}
        onUpdate={noop}
        onDelete={noop}
      />,
    );
    expect(screen.getByTestId('questions-counter')).toHaveTextContent('Savollar 5/6');
    expect(screen.getByRole('button', { name: /Savol qo'shish/ })).toBeEnabled();
  });

  it('disables add at 6/6', () => {
    renderAdmin(
      <QuestionsPanel
        title="Savollar"
        questions={[1, 2, 3, 4, 5, 6].map(question)}
        limit={6}
        onCreate={noop}
        onUpdate={noop}
        onDelete={noop}
      />,
    );
    expect(screen.getByTestId('questions-counter')).toHaveTextContent('Savollar 6/6');
    expect(screen.getByRole('button', { name: /Savol qo'shish/ })).toBeDisabled();
    expect(within(document.body).getAllByText(/chegaraga yetildi/).length).toBeGreaterThan(0);
  });

  it('exam pools have no limit', () => {
    renderAdmin(
      <QuestionsPanel
        title="Pool"
        questions={[1, 2, 3, 4, 5, 6, 7].map(question)}
        onCreate={noop}
        onUpdate={noop}
        onDelete={noop}
      />,
    );
    expect(screen.queryByTestId('questions-counter')).toBeNull();
    expect(screen.getByRole('button', { name: /Savol qo'shish/ })).toBeEnabled();
  });
});
