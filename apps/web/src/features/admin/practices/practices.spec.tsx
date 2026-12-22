// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AdminLinkedQuestion,
  AdminPractice,
  AdminQuestion,
  Completeness,
} from '@/lib/api/admin/types';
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
  listLinkedQuestions: vi.fn(),
  autoCreateQuestions: vi.fn(),
  unlinkQuestion: vi.fn(),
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
  linked: number[] = [],
): Completeness => {
  const links = perPractice.map((_, i) => linked[i] ?? 0);
  const totalQuestions = perPractice.reduce((a, b) => a + b, 0) + links.reduce((a, b) => a + b, 0);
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
      linkedQuestions: links[i]!,
    })),
    totalQuestions,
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
    expect(screen.queryByTestId('linked-counter-p1')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Amaliyot qo'shish/ }));
    expect(onAdd).toHaveBeenCalled();
  });

  it('shows the lesson-test questions put in by auto-create next to the own ones', () => {
    renderAdmin(
      <PracticesBoard
        practices={[1, 2].map(practice)}
        completeness={completeness([0, 2], true, [4, 0])}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('questions-counter-p1')).toHaveTextContent('Savollar: 0');
    expect(screen.getByTestId('linked-counter-p1')).toHaveTextContent('+4 dars testlaridan');
    expect(screen.queryByTestId('linked-counter-p2')).toBeNull();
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

  it('a module test with only linked lesson-test questions can be switched on', async () => {
    api.getCompleteness.mockResolvedValue(completeness([0], false, [4]));
    api.listPractices.mockResolvedValue([practice(1)]);
    renderAdmin(<TestSection owner={owner} />);
    expect(await screen.findByRole('checkbox', { name: 'Talabalar uchun yoqilgan' })).toBeEnabled();
    expect(screen.getByTestId('test-total')).toHaveTextContent('Savollar: 4');
  });

  it('an empty module test points to auto-create', async () => {
    api.getCompleteness.mockResolvedValue(completeness([0], false, [0]));
    api.listPractices.mockResolvedValue([practice(1)]);
    renderAdmin(<TestSection owner={owner} />);
    expect(await screen.findByText(/Avtomatik test yaratish/)).toBeInTheDocument();
  });

  it('the new-practice form has no per-student random field any more', async () => {
    setup([1]);
    await userEvent.click(await screen.findByRole('button', { name: /Amaliyot qo'shish/ }));
    expect(await screen.findByLabelText('Amaliyot nomi')).toBeInTheDocument();
    expect(screen.queryByText(/tasodifiy/)).toBeNull();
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

describe('PracticeEditor (auto-create test of a module test)', () => {
  const modulePractice = (over: Partial<AdminPractice> = {}): AdminPractice => ({
    ...practice(1),
    lessonId: null,
    moduleId: 'm1',
    questionCount: 1,
    linkedQuestionCount: 1,
    poolAvailable: 12,
    ...over,
  });
  const linked: AdminLinkedQuestion = {
    questionId: 'lq1',
    position: 1,
    type: 'TRUE_FALSE',
    prompt: 'Dars savoli',
    points: 1,
    lessonId: 'l7',
    lessonTitle: '3-dars',
    lessonPracticeId: 'lp7',
  };

  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
    api.listQuestions.mockResolvedValue([question(1)]);
    api.listLinkedQuestions.mockResolvedValue([linked]);
  });

  it('lists linked questions after the own ones, marked with their lesson', async () => {
    api.getPractice.mockResolvedValue(modulePractice());
    renderAdmin(<PracticeEditor practiceId="p1" />);
    const row = await screen.findByTestId('linked-question-row');
    expect(row).toHaveTextContent('2-savol');
    expect(row).toHaveTextContent('Dars: 3-dars');
    expect(row).toHaveTextContent('Dars savoli');
    expect(within(row).getByRole('link', { name: 'Darsda tahrirlash' })).toHaveAttribute(
      'href',
      '/admin/practices/lp7',
    );
    expect(screen.getByTestId('questions-counter')).toHaveTextContent('Savollar: 2');
    expect(api.listLinkedQuestions).toHaveBeenCalledWith('p1');
  });

  it('auto-create picks N questions once and refreshes the list', async () => {
    api.getPractice.mockResolvedValue(modulePractice());
    api.autoCreateQuestions.mockResolvedValue({
      added: 4,
      practice: modulePractice({ linkedQuestionCount: 5, poolAvailable: 8 }),
    });
    renderAdmin(<PracticeEditor practiceId="p1" />);
    const box = await screen.findByTestId('auto-create');
    expect(box).toHaveTextContent('12 ta savol bor');
    expect(box).toHaveTextContent('barcha talabalar uchun bir xil');
    const field = within(box).getByLabelText('Nechta savol');
    await userEvent.clear(field);
    await userEvent.type(field, '4');
    await userEvent.click(within(box).getByRole('button', { name: "Tanlab qo'shish" }));
    await waitFor(() => expect(api.autoCreateQuestions).toHaveBeenCalledWith('p1', 4));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("4 ta savol qo'shildi"));
    await waitFor(() => expect(api.listLinkedQuestions).toHaveBeenCalledTimes(2));
  });

  it('refuses more than are available', async () => {
    api.getPractice.mockResolvedValue(modulePractice({ poolAvailable: 3 }));
    renderAdmin(<PracticeEditor practiceId="p1" />);
    const box = await screen.findByTestId('auto-create');
    const field = within(box).getByLabelText('Nechta savol');
    await userEvent.clear(field);
    await userEvent.type(field, '9');
    expect(within(box).getByRole('button', { name: "Tanlab qo'shish" })).toBeDisabled();
  });

  it('says so when nothing is left to pick', async () => {
    api.getPractice.mockResolvedValue(modulePractice({ poolAvailable: 0 }));
    renderAdmin(<PracticeEditor practiceId="p1" />);
    expect(await screen.findByTestId('auto-create')).toHaveTextContent(
      "qo'shiladigan savol qolmadi",
    );
    expect(screen.queryByRole('button', { name: "Tanlab qo'shish" })).toBeNull();
  });

  it('removes a linked question from the test only', async () => {
    api.getPractice.mockResolvedValue(modulePractice());
    api.unlinkQuestion.mockResolvedValue({ deleted: true, testDisabled: true });
    renderAdmin(<PracticeEditor practiceId="p1" />);
    const row = await screen.findByTestId('linked-question-row');
    await userEvent.click(within(row).getByRole('button', { name: 'Testdan olib tashlash' }));
    expect(await screen.findByText(/o'z darsida qoladi/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(api.unlinkQuestion).toHaveBeenCalledWith('p1', 'lq1'));
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
  });

  it('a lesson practice has no auto-create and loads no linked questions', async () => {
    api.getPractice.mockResolvedValue({ ...practice(1), poolAvailable: null });
    renderAdmin(<PracticeEditor practiceId="p1" />);
    expect(await screen.findByLabelText("O'tish bali (%)")).toBeInTheDocument();
    expect(await screen.findByTestId('question-row')).toBeInTheDocument();
    expect(screen.queryByTestId('auto-create')).toBeNull();
    expect(api.listLinkedQuestions).not.toHaveBeenCalled();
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
