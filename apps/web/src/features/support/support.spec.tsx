// @vitest-environment jsdom
import type { MySupportTicket } from '@onlinedars/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captureSupportContext, safeFromPath } from '@/lib/api/support';
import { renderWithProviders } from '@/test/render';
import { PasswordHelpForm } from './PasswordHelpForm';
import { ReportProblemForm } from './ReportProblemForm';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const search = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search.value,
}));

const api = vi.hoisted(() => ({
  createSupportTicket: vi.fn(),
  requestPasswordHelp: vi.fn(),
  uploadSupportScreenshot: vi.fn(),
}));
vi.mock('@/lib/api/support', async (orig) => ({
  ...(await orig<typeof import('@/lib/api/support')>()),
  ...api,
}));

const ticket = { id: 't1', number: 7 } as MySupportTicket;

beforeEach(() => {
  vi.clearAllMocks();
  search.value = new URLSearchParams();
});

describe('support context', () => {
  const win = {
    location: { origin: 'https://sino.uz' },
    navigator: { userAgent: 'UA', language: 'uz' },
    screen: { width: 1920, height: 1080 },
    innerWidth: 1280,
    innerHeight: 720,
  } as unknown as Window;

  it('takes the page, device and the course / lesson in the path', () => {
    expect(captureSupportContext('/cabinet/courses/c1/lessons/l2?x=1', win)).toMatchObject({
      pageUrl: 'https://sino.uz/cabinet/courses/c1/lessons/l2?x=1',
      userAgent: 'UA',
      screen: '1920x1080',
      viewport: '1280x720',
      language: 'uz',
      courseId: 'c1',
      lessonId: 'l2',
    });
    expect(captureSupportContext('/cabinet/courses/c1', win)).toMatchObject({
      courseId: 'c1',
      lessonId: undefined,
    });
  });

  it('accepts only same-site paths as the page', () => {
    expect(safeFromPath('/cabinet')).toBe('/cabinet');
    expect(safeFromPath('//evil.com/x')).toBeNull();
    expect(safeFromPath('https://evil.com')).toBeNull();
    expect(safeFromPath('/\\evil.com')).toBeNull();
    expect(captureSupportContext('https://evil.com', win).pageUrl).toBeUndefined();
  });
});

describe('<ReportProblemForm />', () => {
  it('a bug asks for steps / expected / actual; other types only for details', () => {
    renderWithProviders(<ReportProblemForm />);
    expect(screen.getByLabelText('Nima qildingiz? (bosqichlar)')).toBeInTheDocument();
    expect(screen.getByLabelText("Aslida nima bo'ldi?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Dars yoki savoldagi xato/ }));
    expect(screen.queryByLabelText('Nima qildingiz? (bosqichlar)')).toBeNull();
    expect(screen.getByLabelText('Batafsil')).toBeInTheDocument();
  });

  it('shows field errors and sends nothing when invalid', async () => {
    renderWithProviders(<ReportProblemForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    expect(
      await screen.findByText("Aslida nima bo'lganini yozing (kamida 5 belgi)"),
    ).toBeInTheDocument();
    expect(api.createSupportTicket).not.toHaveBeenCalled();
  });

  it('asks before sending a bug without a screenshot, then sends with the context', async () => {
    search.value = new URLSearchParams({ from: '/cabinet/courses/c1/lessons/l2' });
    api.createSupportTicket.mockResolvedValue(ticket);
    renderWithProviders(<ReportProblemForm />);
    fireEvent.change(screen.getByLabelText('Qisqacha mavzu'), {
      target: { value: 'Video ochilmayapti' },
    });
    fireEvent.change(screen.getByLabelText("Aslida nima bo'ldi?"), {
      target: { value: 'Qora ekran chiqdi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    const send = await screen.findByRole('button', { name: 'Rasmsiz yuborish' });
    expect(api.createSupportTicket).not.toHaveBeenCalled();
    fireEvent.click(send);
    await waitFor(() => expect(api.createSupportTicket).toHaveBeenCalledTimes(1));
    const body = api.createSupportTicket.mock.calls[0]![0];
    expect(body).toMatchObject({
      category: 'BUG',
      subject: 'Video ochilmayapti',
      actual: 'Qora ekran chiqdi',
      attachmentIds: [],
      context: { courseId: 'c1', lessonId: 'l2' },
    });
    expect(body.context.pageUrl).toMatch(/\/cabinet\/courses\/c1\/lessons\/l2$/);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/cabinet/support/t1'));
  });

  it('uploads the chosen screenshot first and sends its id', async () => {
    api.uploadSupportScreenshot.mockResolvedValue({ id: 'a1' });
    api.createSupportTicket.mockResolvedValue(ticket);
    globalThis.URL.createObjectURL ??= () => 'blob:x';
    globalThis.URL.revokeObjectURL ??= () => undefined;
    renderWithProviders(<ReportProblemForm />);
    fireEvent.change(screen.getByLabelText('Qisqacha mavzu'), { target: { value: 'Tugma' } });
    fireEvent.change(screen.getByLabelText("Aslida nima bo'ldi?"), {
      target: { value: "Hech narsa bo'lmadi" },
    });
    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('support-screenshot-input'), {
      target: { files: [file] },
    });
    // A PDF is refused on the client.
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('support-screenshot-input'), {
      target: { files: [pdf] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('a.pdf');
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(api.createSupportTicket).toHaveBeenCalledTimes(1));
    expect(api.uploadSupportScreenshot).toHaveBeenCalledWith(file);
    expect(api.createSupportTicket.mock.calls[0]![0].attachmentIds).toEqual(['a1']);
  });
});

describe('<PasswordHelpForm />', () => {
  it('validates, sends login + contact and always says "received"', async () => {
    api.requestPasswordHelp.mockResolvedValue({ sent: true });
    renderWithProviders(<PasswordHelpForm />);
    fireEvent.click(screen.getByRole('button', { name: "So'rov yuborish" }));
    expect(api.requestPasswordHelp).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Login, email yoki telefon'), {
      target: { value: 'ali' },
    });
    fireEvent.change(screen.getByLabelText('Telefon yoki Telegram'), {
      target: { value: '@ali' },
    });
    fireEvent.click(screen.getByRole('button', { name: "So'rov yuborish" }));
    expect(await screen.findByText("So'rovingiz qabul qilindi")).toBeInTheDocument();
    expect(api.requestPasswordHelp.mock.calls[0]![0]).toMatchObject({
      login: 'ali',
      contact: '@ali',
    });
  });
});
