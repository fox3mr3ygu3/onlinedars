/**
 * "Report a problem" (support tickets). Students send and follow their own reports; signed-out
 * users can only ask for a password reset; admins work the inbox. The API checks ownership and
 * roles on every call: these functions only send.
 */
import {
  type AdminSupportTicket,
  type AdminSupportTicketList,
  ErrorCode,
  type CreateSupportTicketInput,
  type MySupportTicket,
  type PasswordResetRequestInput,
  type SupportAssignee,
  type SupportAttachmentView,
  type SupportContext,
  type SupportReplyInput,
  type SupportSummary,
  type SupportTicketSummary,
  type UpdateSupportTicketInput,
} from '@onlinedars/shared';
import { authFetch, getSession, refreshSession } from '@/lib/auth';
import { adminUploadWithProgress } from './admin/http';
import { ApiError, apiBaseUrl, apiFetch, buildQuery } from './client';

const enc = encodeURIComponent;

// ── student ──

/** Uploads one screenshot (jpeg/png/webp ≤ 5 MB); pass the id in `attachmentIds`. */
export function uploadSupportScreenshot(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<SupportAttachmentView> {
  const form = new FormData();
  form.append('file', file, file.name);
  // Same session handling as the admin uploads (token + one refresh after a 401).
  return adminUploadWithProgress<SupportAttachmentView>('/support/attachments', form, onProgress);
}

export const createSupportTicket = (input: CreateSupportTicketInput) =>
  authFetch<MySupportTicket>('/support/tickets', { method: 'POST', body: input });

export const listMySupportTickets = () =>
  authFetch<SupportTicketSummary[]>('/me/support/tickets', { cache: 'no-store' });

export const getMySupportTicket = (id: string) =>
  authFetch<MySupportTicket>(`/me/support/tickets/${enc(id)}`, { cache: 'no-store' });

export const replyMySupportTicket = (id: string, input: SupportReplyInput) =>
  authFetch<MySupportTicket>(`/me/support/tickets/${enc(id)}/messages`, {
    method: 'POST',
    body: input,
  });

/** Signed out: always `{ sent: true }`, whether or not the login exists. */
export const requestPasswordHelp = (input: PasswordResetRequestInput) =>
  apiFetch<{ sent: true }>('/support/password-reset', { method: 'POST', body: input });

/** A screenshot's bytes (they are private: the session's token is needed). */
export async function fetchSupportAttachment(id: string, signal?: AbortSignal): Promise<Blob> {
  const url = `${apiBaseUrl()}/support/attachments/${enc(id)}`;
  const send = (token: string | null | undefined) =>
    fetch(url, {
      credentials: 'include',
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  let res = await send((await getSession())?.accessToken);
  if (res.status === 401) {
    const fresh = await refreshSession();
    if (fresh) res = await send(fresh.accessToken);
  }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      res.status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.INTERNAL_ERROR,
      res.statusText,
    );
  }
  return res.blob();
}

// ── admin ──

export interface AdminSupportQuery {
  status?: string;
  active?: boolean;
  category?: string;
  priority?: string;
  assignee?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export const listAdminSupportTickets = (q: AdminSupportQuery) =>
  authFetch<AdminSupportTicketList>(
    `/admin/support/tickets${buildQuery({ ...q, active: q.active ? 'true' : undefined })}`,
  );

export const getSupportSummary = () => authFetch<SupportSummary>('/admin/support/summary');

export const listSupportAssignees = () => authFetch<SupportAssignee[]>('/admin/support/assignees');

export const getAdminSupportTicket = (id: string) =>
  authFetch<AdminSupportTicket>(`/admin/support/tickets/${enc(id)}`);

export const replyAdminSupportTicket = (id: string, input: SupportReplyInput) =>
  authFetch<AdminSupportTicket>(`/admin/support/tickets/${enc(id)}/messages`, {
    method: 'POST',
    body: input,
  });

export const updateAdminSupportTicket = (id: string, input: UpdateSupportTicketInput) =>
  authFetch<AdminSupportTicket>(`/admin/support/tickets/${enc(id)}`, {
    method: 'PATCH',
    body: input,
  });

// ── context ──

const LESSON_PATH = /\/cabinet\/courses\/([^/?#]+)(?:\/lessons\/([^/?#]+))?/;

/** Only a same-site path is accepted as "the page I was on" (`?from=` comes from the URL). */
export function safeFromPath(from: string | null | undefined): string | null {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.includes('\\')) return null;
  return from.slice(0, 1000);
}

/**
 * What the browser can tell about where and on what the student was: page, browser, screen,
 * language, app version and the course / lesson in the path. Sent with the report.
 */
export function captureSupportContext(
  fromPath: string | null,
  win: Pick<Window, 'location' | 'navigator' | 'screen' | 'innerWidth' | 'innerHeight'> = window,
): SupportContext {
  const path = safeFromPath(fromPath);
  const pageUrl = path ? `${win.location.origin}${path}` : undefined;
  const m = path?.match(LESSON_PATH);
  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }
  return {
    pageUrl,
    userAgent: win.navigator.userAgent.slice(0, 500),
    screen: `${win.screen.width}x${win.screen.height}`,
    viewport: `${win.innerWidth}x${win.innerHeight}`,
    language: win.navigator.language?.slice(0, 20),
    timezone,
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION || undefined,
    courseId: m?.[1] ? decodeURIComponent(m[1]).slice(0, 64) : undefined,
    lessonId: m?.[2] ? decodeURIComponent(m[2]).slice(0, 64) : undefined,
  };
}
