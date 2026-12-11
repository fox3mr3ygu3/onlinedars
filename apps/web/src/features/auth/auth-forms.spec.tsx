// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readRoleHint } from '@/lib/auth/role-cookie';
import { resetSessionForTests } from '@/lib/auth/session';
import { jsonResponse, renderWithIntl } from '@/test/render';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';

const replace = vi.fn();
let search = new URLSearchParams();
const router = { replace, push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));

const user = (role = 'STUDENT') => ({
  accessToken: 'tok',
  expiresIn: 900,
  user: {
    id: 'u1',
    email: null,
    phone: '+998901234567',
    fullName: 'Ali Valiyev',
    role,
    avatarUrl: null,
    phoneVerified: true,
    profileComplete: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
});

beforeEach(() => {
  resetSessionForTests();
  document.cookie = 'od_role=; Path=/; Max-Age=0';
  replace.mockReset();
  search = new URLSearchParams();
});
afterEach(() => vi.unstubAllGlobals());

describe('LoginForm', () => {
  it('offers no sign-up: an admin creates accounts', () => {
    renderWithIntl(<LoginForm />);
    expect(screen.queryByRole('link', { name: /ro'yxatdan/i })).toBeNull();
    expect(screen.getByTestId('no-account-hint')).toHaveTextContent('administrator');
  });

  it('validates input before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Login'), 'ali valiyev');
    await userEvent.click(screen.getByRole('button', { name: 'Kirish' }));
    expect(await screen.findByText("Loginni to'g'ri kiriting")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the translated error for wrong credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401, { code: 'INVALID_CREDENTIALS', message: 'x' })),
    );
    renderWithIntl(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Login'), 'ali@example.com');
    await userEvent.type(screen.getByLabelText('Parol'), 'wrongpass');
    await userEvent.click(screen.getByRole('button', { name: 'Kirish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Login yoki parol noto'g'ri");
  });

  it('labels the field "Login" and sends the admin-given login as typed', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(200, user()));
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<LoginForm />);
    expect(screen.queryByText('Administrator bergan login')).toBeNull();
    await userEvent.type(screen.getByLabelText('Login'), 'ali.valiyev');
    await userEvent.type(screen.getByLabelText('Parol'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Kirish' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toMatchObject({
      login: 'ali.valiyev',
    });
  });

  it('logs in by phone and follows a safe ?next=', async () => {
    search = new URLSearchParams('next=/cabinet/requests');
    const fetchMock = vi.fn(async () => jsonResponse(200, user()));
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Login'), '90 123 45 67');
    await userEvent.type(screen.getByLabelText('Parol'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Kirish' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/cabinet/requests'));
    expect(readRoleHint()).toBe('STUDENT');
  });

  it('ignores an unsafe ?next= and uses the role home', async () => {
    search = new URLSearchParams('next=//evil.com');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(200, user('ADMIN'))),
    );
    renderWithIntl(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Login'), 'a@b.uz');
    await userEvent.type(screen.getByLabelText('Parol'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Kirish' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/admin'));
  });
});

describe('ForgotPasswordForm', () => {
  it('requests a code, then resets the password', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url);
        return url.endsWith('/forgot') ? jsonResponse(202, { sent: true }) : jsonResponse(204);
      }),
    );
    renderWithIntl(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('Login'), '+998901234567');
    await userEvent.click(screen.getByRole('button', { name: 'Kod yuborish' }));
    await userEvent.type(await screen.findByLabelText('SMS kod'), '123456');
    await userEvent.type(screen.getByLabelText('Yangi parol', { selector: 'input' }), 'newsecret1');
    await userEvent.click(screen.getByRole('button', { name: "Parolni o'zgartirish" }));
    expect(await screen.findByRole('status')).toHaveTextContent("Parol o'zgartirildi");
    expect(urls).toEqual(['/api/v1/auth/password/forgot', '/api/v1/auth/password/reset']);
  });
});
