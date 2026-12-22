// @vitest-environment jsdom
import type { AdminSupportTicket } from '@onlinedars/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { SupportTicketDetail } from './SupportTicketDetail';

const api = vi.hoisted(() => ({
  getAdminSupportTicket: vi.fn(),
  listSupportAssignees: vi.fn(async () => [{ id: 'adm1', fullName: 'Admin Bir' }]),
  replyAdminSupportTicket: vi.fn(),
  updateAdminSupportTicket: vi.fn(),
}));
vi.mock('@/lib/api/support', async (orig) => ({
  ...(await orig<typeof import('@/lib/api/support')>()),
  ...api,
}));
vi.mock('../useAdminMe', () => ({
  useAdminMe: () => ({ data: { id: 'adm1', fullName: 'Admin Bir', role: 'ADMIN' } }),
}));

const base: AdminSupportTicket = {
  id: 't1',
  number: 12,
  category: 'BUG',
  status: 'OPEN',
  priority: 'NORMAL',
  subject: 'Video ochilmayapti',
  messageCount: 0,
  awaitingStudent: false,
  lastMessageAt: '2026-12-15T10:00:00.000Z',
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
  student: { id: 's1', fullName: 'Ali Valiyev', username: 'ali', email: null, phone: null },
  requesterLogin: null,
  assignee: null,
  description: null,
  steps: '1. Darsni ochdim',
  expected: 'Video ijro etiladi',
  actual: 'Qora ekran',
  contact: null,
  attachments: [],
  messages: [],
  resolvedAt: null,
  closedAt: null,
  context: { pageUrl: 'https://x.uz/cabinet/courses/c1/lessons/l1', screen: '1920x1080' },
  ip: '10.0.0.1',
  serverUserAgent: 'UA',
  matchedUser: null,
  course: { id: 'c1', title: 'Python' },
  lesson: { id: 'l1', title: '1-dars' },
};

beforeEach(() => vi.clearAllMocks());

describe('<SupportTicketDetail /> (admin)', () => {
  it('shows the bug fields and context, answers and changes the status', async () => {
    api.getAdminSupportTicket.mockResolvedValue(base);
    api.replyAdminSupportTicket.mockResolvedValue({ ...base, status: 'IN_PROGRESS' });
    api.updateAdminSupportTicket.mockResolvedValue({ ...base, status: 'RESOLVED' });
    renderAdmin(<SupportTicketDetail id="t1" />);
    expect(await screen.findByText('Qora ekran')).toBeInTheDocument();
    expect(screen.getByText('https://x.uz/cabinet/courses/c1/lessons/l1')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.queryByTestId('support-reset-password')).toBeNull();

    fireEvent.change(screen.getByLabelText('Javob yozish'), {
      target: { value: 'Qaysi brauzer?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Javob yuborish' }));
    await waitFor(() =>
      expect(api.replyAdminSupportTicket).toHaveBeenCalledWith('t1', { body: 'Qaysi brauzer?' }),
    );

    fireEvent.change(screen.getByDisplayValue('Yangi'), { target: { value: 'RESOLVED' } });
    await waitFor(() =>
      expect(api.updateAdminSupportTicket).toHaveBeenCalledWith('t1', { status: 'RESOLVED' }),
    );
  });

  it('a signed-out password request shows the matching account and the reset shortcut', async () => {
    api.getAdminSupportTicket.mockResolvedValue({
      ...base,
      category: 'PASSWORD_RESET',
      student: null,
      requesterLogin: 'ali',
      contact: '@ali_tg',
      matchedUser: {
        id: 's1',
        fullName: 'Ali Valiyev',
        username: 'ali',
        email: null,
        phone: null,
        role: 'STUDENT',
        isActive: true,
      },
    });
    renderAdmin(<SupportTicketDetail id="t1" />);
    expect(await screen.findByTestId('support-matched-user')).toHaveTextContent('Ali Valiyev');
    expect(screen.getByText('@ali_tg')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('support-reset-password'));
    expect(await screen.findByRole('dialog')).toHaveTextContent('ali');
    // A signed-out person can't read answers in the cabinet.
    expect(screen.queryByRole('button', { name: 'Javob yuborish' })).toBeNull();
  });
});
