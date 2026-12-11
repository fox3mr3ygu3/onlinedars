// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { ResetPasswordDialog, StudentsList, toCreateStudentInput } from './Students';

const api = vi.hoisted(() => ({
  listStudents: vi.fn(),
  createStudent: vi.fn(),
  getStudent: vi.fn(),
  grantEnrollment: vi.fn(),
  revokeEnrollment: vi.fn(),
  resetUserPassword: vi.fn(),
}));
const push = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/admin/management', () => api);
vi.mock('@/lib/api/admin/content', () => ({
  listCourses: vi.fn(async () => ({
    items: [
      { id: 'c1', title: 'Python' },
      { id: 'c2', title: 'JavaScript' },
    ],
    total: 2,
  })),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  push.mockReset();
  api.listStudents.mockReset().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
  api.createStudent.mockReset().mockResolvedValue({ id: 'u9' });
});

describe('toCreateStudentInput', () => {
  it('trims the login, drops blank contacts and normalises the course list', () => {
    const base = {
      fullName: ' Ali ',
      username: ' Ali.V ',
      email: ' ',
      phone: '901234567',
      password: 'Parol12345',
    };
    expect(toCreateStudentInput({ ...base, courseIds: ['c1'] })).toEqual({
      fullName: 'Ali',
      username: 'ali.v',
      email: undefined,
      phone: '901234567',
      password: 'Parol12345',
      courseIds: ['c1'],
    });
    expect(toCreateStudentInput({ ...base, courseIds: 'c2' as never }).courseIds).toEqual(['c2']);
    expect(toCreateStudentInput({ ...base, courseIds: false as never }).courseIds).toEqual([]);
  });
});

describe('admin creates a student with course access', () => {
  it('validates before calling the API', async () => {
    renderAdmin(<StudentsList />);
    await userEvent.click(await screen.findByRole('button', { name: "Talaba qo'shish" }));
    await userEvent.click(screen.getByRole('button', { name: 'Talabani yaratish' }));
    expect(
      await screen.findByText(
        'Login 3–32 belgi: lotin harfi bilan boshlanadi, keyin harflar, raqamlar, nuqta, _ yoki -',
      ),
    ).toBeInTheDocument();
    expect(api.createStudent).not.toHaveBeenCalled();
  });

  it('sends the login, password and the ticked courses, then opens the student', async () => {
    renderAdmin(<StudentsList />);
    await userEvent.click(await screen.findByRole('button', { name: "Talaba qo'shish" }));
    await userEvent.type(screen.getByLabelText('F.I.Sh.'), 'Vali Valiyev');
    await userEvent.type(screen.getByLabelText('Login'), 'vali');
    await userEvent.type(screen.getByLabelText('Email'), 'vali@x.uz');
    await userEvent.type(screen.getByLabelText("Boshlang'ich parol"), 'Parol12345');
    await userEvent.click(await screen.findByLabelText('JavaScript'));
    await userEvent.click(screen.getByRole('button', { name: 'Talabani yaratish' }));
    await waitFor(() =>
      expect(api.createStudent).toHaveBeenCalledWith({
        fullName: 'Vali Valiyev',
        username: 'vali',
        email: 'vali@x.uz',
        phone: undefined,
        password: 'Parol12345',
        courseIds: ['c2'],
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/students/u9'));
  });
});

describe('login + password only', () => {
  it('leaves a blank name out of the API body', () => {
    expect(
      toCreateStudentInput({
        fullName: '  ',
        username: 'vali',
        email: '',
        phone: '',
        password: 'Parol12345',
        courseIds: [],
      }).fullName,
    ).toBeUndefined();
  });

  it('creates a student with only the login and password', async () => {
    renderAdmin(<StudentsList />);
    await userEvent.click(await screen.findByRole('button', { name: "Talaba qo'shish" }));
    await userEvent.type(screen.getByLabelText('Login'), 'vali');
    await userEvent.type(screen.getByLabelText("Boshlang'ich parol"), 'Parol12345');
    await userEvent.click(screen.getByRole('button', { name: 'Talabani yaratish' }));
    await waitFor(() =>
      expect(api.createStudent).toHaveBeenCalledWith(
        expect.objectContaining({ fullName: undefined, username: 'vali', password: 'Parol12345' }),
      ),
    );
  });
});

describe('admin resets a password', () => {
  it('validates the new password, then sends it for that user', async () => {
    api.resetUserPassword.mockReset().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    renderAdmin(<ResetPasswordDialog open onOpenChange={onOpenChange} userId="u1" login="vali" />);
    expect(screen.getByText('Yangi parol: vali')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Yangi parol'), 'short');
    await userEvent.click(screen.getByRole('button', { name: "Parolni o'rnatish" }));
    await waitFor(() => expect(onOpenChange).not.toHaveBeenCalled());
    expect(api.resetUserPassword).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('Yangi parol'));
    await userEvent.type(screen.getByLabelText('Yangi parol'), 'YangiParol1');
    await userEvent.click(screen.getByRole('button', { name: "Parolni o'rnatish" }));
    await waitFor(() => expect(api.resetUserPassword).toHaveBeenCalledWith('u1', 'YangiParol1'));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
