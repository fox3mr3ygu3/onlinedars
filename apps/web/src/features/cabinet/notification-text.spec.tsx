// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import type { MyNotification } from '@/lib/api/me';
import en from '../../../messages/en.json';
import ru from '../../../messages/ru.json';
import uz from '../../../messages/uz.json';
import { renderWithProviders } from '@/test/render';
import { notificationText } from './notification-text';
import { NotificationsList } from './NotificationsList';

const api = vi.hoisted(() => ({
  meApi: { notifications: vi.fn(), markNotificationRead: vi.fn() },
}));
vi.mock('@/lib/api/me', () => api);

const tr = (messages: typeof uz) =>
  createTranslator({ locale: 'uz', messages, namespace: 'notifications' }) as unknown as (
    key: string,
    values?: Record<string, string>,
  ) => string;

const note = (over: Partial<MyNotification>): MyNotification => ({
  id: 'n1',
  type: 'SYSTEM',
  title: 'Stored title',
  body: 'Stored body',
  data: null,
  readAt: null,
  createdAt: '2026-12-15T10:00:00.000Z',
  ...over,
});

// An old certificate row, as written before this fix: a bare key and only the ID.
const oldCert = note({
  type: 'CERTIFICATE_ISSUED',
  title: 'certificateIssued',
  body: 'OD-2TXZ-2EBB-5DXH',
  data: { certificateId: 'c1', publicId: 'OD-2TXZ-2EBB-5DXH', courseId: 'k1' },
});

describe('notificationText', () => {
  it('never shows the bare certificateIssued key, in any language', () => {
    for (const m of [uz, ru, en]) {
      const text = notificationText(oldCert, tr(m));
      expect(text.title).not.toBe('certificateIssued');
      expect(text.body).toContain('OD-2TXZ-2EBB-5DXH');
    }
    expect(notificationText(oldCert, tr(en)).title).toBe('Certificate issued');
  });

  it('names the course on new certificate notifications', () => {
    const n = note({
      type: 'CERTIFICATE_ISSUED',
      data: { publicId: 'OD-1', courseTitle: 'GPN' },
    });
    expect(notificationText(n, tr(ru)).body).toBe('Сертификат по курсу «GPN»: OD-1');
  });

  it('translates access notifications instead of the stored Uzbek text', () => {
    const granted = note({
      type: 'ACCESS_GRANTED',
      title: 'Kursga kirish berildi',
      data: { courseTitle: 'GPN' },
    });
    expect(notificationText(granted, tr(en))).toEqual({
      title: 'Course access granted',
      body: 'You now have access to "GPN".',
    });
    const rejected = note({
      type: 'ACCESS_REJECTED',
      data: { courseTitle: 'GPN', reason: 'Not yet' },
    });
    expect(notificationText(rejected, tr(ru)).body).toBe('«GPN»: Not yet');
  });

  it('falls back to the stored text for other types or missing data', () => {
    expect(notificationText(note({}), tr(en))).toEqual({
      title: 'Stored title',
      body: 'Stored body',
    });
    expect(notificationText(note({ type: 'ACCESS_GRANTED' }), tr(en)).title).toBe('Stored title');
  });
});

describe('<NotificationsList />', () => {
  it('shows a readable certificate notification', async () => {
    api.meApi.notifications.mockResolvedValue({
      items: [oldCert],
      total: 1,
      page: 1,
      pageSize: 50,
      unreadCount: 1,
    });
    renderWithProviders(<NotificationsList />);
    expect(await screen.findByText('Sertifikat berildi')).toBeInTheDocument();
    expect(screen.queryByText('certificateIssued')).not.toBeInTheDocument();
  });
});
