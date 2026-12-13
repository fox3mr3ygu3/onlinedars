// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminPractice, AdminQuestion, Completeness } from '@/lib/api/admin/types';
import { QuestionsPanel } from '../questions/QuestionsPanel';
import { renderAdmin } from '../test-utils';
import { PracticesBoard } from './PracticesBoard';
import { ownerOf, testHref } from './testOwner';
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
  questionsPerPractice: perPractice.map((questions, i) => ({
    practiceId: `p${i + 1}`,
    title: `Amaliyot ${i + 1}`,
    position: i + 1,
    questions,
  })),
  totalQuestions: perPractice.reduce((a, b) => a + b, 0),
  ready: perPractice.some((q) => q > 0),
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

it('a practice belongs to a lesson or a module', () => {
  expect(testHref(ownerOf({ lessonId: 'l1', moduleId: null }))).toBe('/admin/lessons/l1/practices');
  expect(testHref(ownerOf({ lessonId: null, moduleId: 'm1' }))).toBe('/admin/modules/m1/test');
});

describe('PracticesBoard', () => {
  it('shows how many questions each practice has; more can always be added', async () => {
    const onAdd = vi.fn();
    renderAdmin(
      <PracticesBoard
        practices={[1, 2, 3, 4, 5].map(practice)}
        completeness={completeness([6, 25, 0, 1, 1])}
        onAdd={onAdd}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('questions-counter-p2')).toHaveTextContent('Savollar: 25');
    expect(screen.getByTestId('questions-counter-p3')).toHaveTextContent('Savollar: 0');
    await userEvent.click(screen.getByRole('button', { name: /Amaliyot qo'shish/ }));
    expect(onAdd).toHaveBeenCalled();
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

  it('a test is optional: "Create test" adds one practice with a pass score', async () => {
    api.createPractice.mockResolvedValue({});
    setup([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Test yaratish' }));
    await waitFor(() => expect(api.createPractice).toHaveBeenCalledTimes(1));
    expect(api.createPractice).toHaveBeenCalledWith(owner, {
      title: 'Amaliyot 1',
      isRequired: true,
      passScore: 70,
    });
  });

  it('cannot be switched on without questions', async () => {
    setup([0, 0]);
    expect(
      await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' }),
    ).toBeDisabled();
    expect(screen.getByTestId('test-total')).toHaveTextContent('Savollar: 0');
  });

  it('a test with questions is switched on and off with the checkbox', async () => {
    api.setTestEnabled.mockResolvedValue({});
    setup([3]);
    expect(await screen.findByText(/3 ta urinish bor/)).toBeInTheDocument();
    const box = await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' });
    api.getCompleteness.mockResolvedValue(completeness([3], true));
    await userEvent.click(box);
    expect(api.setTestEnabled).toHaveBeenCalledWith(owner, true);
    await waitFor(() => expect(box).toBeChecked());
    await userEvent.click(box);
    expect(api.setTestEnabled).toHaveBeenLastCalledWith(owner, false);
  });

  it('says so when deleting a practice switched the test off', async () => {
    api.deletePractice.mockResolvedValue({ deleted: true, testDisabled: true });
    setup([1], true);
    const [card] = await screen.findAllByTestId('practice-card');
    await userEvent.click(within(card!).getByRole('button', { name: "O'chirish" }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('savol qolmadi')),
    );
    expect(api.deletePractice).toHaveBeenCalledWith('p1');
  });
});

describe('QuestionsPanel', () => {
  const noop = vi.fn(async () => undefined);
  const panel = (showCount?: boolean) =>
    renderAdmin(
      <QuestionsPanel
        title="Savollar"
        questions={[1, 2, 3, 4, 5, 6, 7].map(question)}
        showCount={showCount}
        onCreate={noop}
        onUpdate={noop}
        onDelete={noop}
      />,
    );

  it('counts the questions of a practice and lets the admin add more', () => {
    panel(true);
    expect(screen.getByTestId('questions-counter')).toHaveTextContent('Savollar: 7');
    expect(screen.getByRole('button', { name: /Savol qo'shish/ })).toBeEnabled();
  });

  it('exam pools show their own counter', () => {
    panel();
    expect(screen.queryByTestId('questions-counter')).toBeNull();
  });
});
