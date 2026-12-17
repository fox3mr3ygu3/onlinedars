// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminPractice, AdminQuestion, Completeness } from '@/lib/api/admin/types';
import { QuestionsPanel } from '../questions/QuestionsPanel';
import { renderAdmin } from '../test-utils';
import { PracticeEditor } from './PracticeEditor';
import { PracticesBoard } from './PracticesBoard';
import { ownerOf, testHref } from './testOwner';
import { TestSection } from './TestSection';

const api = vi.hoisted(() => ({
  getCompleteness: vi.fn(),
  listPractices: vi.fn(),
  createPractice: vi.fn(),
  deletePractice: vi.fn(),
  setTestEnabled: vi.fn(),
  getPractice: vi.fn(),
  listQuestions: vi.fn(),
  updatePractice: vi.fn(),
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

const completeness = (
  perPractice: number[],
  testEnabled = false,
  random: number[] = [],
  poolSize = 0,
): Completeness => {
  const drawn = perPractice.map((_, i) => Math.min(random[i] ?? 0, poolSize));
  const totalQuestions = perPractice.reduce((a, b) => a + b, 0) + drawn.reduce((a, b) => a + b, 0);
  return {
    lessonId: 'l1',
    moduleId: null,
    testEnabled,
    practices: perPractice.length,
    questionsPerPractice: perPractice.map((questions, i) => ({
      practiceId: `p${i + 1}`,
      title: `Amaliyot ${i + 1}`,
      position: i + 1,
      questions,
      randomQuestions: drawn[i]!,
    })),
    totalQuestions,
    poolSize,
    ready: totalQuestions > 0,
  };
};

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
    expect(screen.queryByTestId('random-counter-p1')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Amaliyot qo'shish/ }));
    expect(onAdd).toHaveBeenCalled();
  });

  it('shows the questions drawn from the lesson tests next to the own ones', () => {
    renderAdmin(
      <PracticesBoard
        practices={[1, 2].map(practice)}
        completeness={completeness([0, 2], true, [4, 0], 9)}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('questions-counter-p1')).toHaveTextContent('Savollar: 0');
    expect(screen.getByTestId('random-counter-p1')).toHaveTextContent('+4 tasodifiy');
    expect(screen.queryByTestId('random-counter-p2')).toBeNull();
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
      randomQuestionCount: 0,
    });
  });

  it('a module test with no own questions can be switched on when it draws from the pool', async () => {
    api.getCompleteness.mockResolvedValue(completeness([0], false, [4], 9));
    api.listPractices.mockResolvedValue([practice(1)]);
    renderAdmin(<TestSection owner={owner} />);
    expect(await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' })).toBeEnabled();
    expect(screen.getByTestId('test-total')).toHaveTextContent('Savollar: 4');
  });

  it('a module test that cannot draw says how to get it ready', async () => {
    api.getCompleteness.mockResolvedValue(completeness([0], false, [4], 0));
    api.listPractices.mockResolvedValue([practice(1)]);
    renderAdmin(<TestSection owner={owner} />);
    expect(await screen.findByText(/dars testlaridan tasodifiy savollar/)).toBeInTheDocument();
  });

  it('a new module practice can draw random questions ("N available")', async () => {
    api.createPractice.mockResolvedValue({});
    setup([1]);
    await userEvent.click(await screen.findByRole('button', { name: /Amaliyot qo'shish/ }));
    const field = await screen.findByLabelText('Dars testlaridan tasodifiy savollar soni');
    expect(screen.getByText(/0 ta mavjud/)).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '5');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() =>
      expect(api.createPractice).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ randomQuestionCount: 5 }),
      ),
    );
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

describe('PracticeEditor (random questions of a module test)', () => {
  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
    api.listQuestions.mockResolvedValue([]);
  });

  it('a module practice edits how many questions are drawn, with the pool size', async () => {
    api.getPractice.mockResolvedValue({
      ...practice(1),
      lessonId: null,
      moduleId: 'm1',
      randomQuestionCount: 3,
      poolSize: 12,
    });
    api.updatePractice.mockImplementation(async (_id: string, input: object) => ({
      ...practice(1),
      lessonId: null,
      moduleId: 'm1',
      poolSize: 12,
      ...input,
    }));
    renderAdmin(<PracticeEditor practiceId="p1" />);
    const field = await screen.findByLabelText('Dars testlaridan tasodifiy savollar soni');
    expect(field).toHaveValue(3);
    expect(screen.getByText(/12 ta mavjud/)).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '8');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() =>
      expect(api.updatePractice).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ randomQuestionCount: 8 }),
      ),
    );
  });

  it('a lesson practice has no such field', async () => {
    api.getPractice.mockResolvedValue({ ...practice(1), randomQuestionCount: 0, poolSize: null });
    renderAdmin(<PracticeEditor practiceId="p1" />);
    expect(await screen.findByLabelText("O'tish bali (%)")).toBeInTheDocument();
    expect(screen.queryByLabelText('Dars testlaridan tasodifiy savollar soni')).toBeNull();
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
