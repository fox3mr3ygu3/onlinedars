import { ErrorCode, Role } from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../common/errors/app.exception';
import type { PasswordService } from '../auth/password.service';
import type { TokenService } from '../auth/token.service';
import { createMockPrisma, type MockPrisma } from '../progress/testing/mock-prisma';
import { UsersService } from './users.service';

async function expectCode(p: Promise<unknown>, code: string, status: number) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppException);
  expect((err as AppException).code).toBe(code);
  expect((err as AppException).getStatus()).toBe(status);
}

const principal = { id: 'u1', role: Role.STUDENT, sessionId: 's1' } as never;
const now = new Date('2026-12-11T10:00:00Z');
const row = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  email: null,
  phone: null,
  fullName: 'vali',
  role: Role.STUDENT,
  avatarUrl: null,
  phoneVerifiedAt: null,
  profileCompletedAt: null,
  createdAt: now,
  ...over,
});

let mock: MockPrisma;
let svc: UsersService;
let tokens: { revokeAllForUser: ReturnType<typeof vi.fn> };

beforeEach(() => {
  const m = createMockPrisma();
  mock = m.mock;
  tokens = { revokeAllForUser: vi.fn(async () => undefined) };
  svc = new UsersService(
    m.prisma,
    { hash: vi.fn(async (p: string) => `hashed:${p}`) } as unknown as PasswordService,
    tokens as unknown as TokenService,
  );
});

describe('updateOwnProfile', () => {
  it('saving a name completes a profile the admin created without one', async () => {
    mock.user.findUnique.mockResolvedValueOnce({
      email: null,
      phone: null,
      profileCompletedAt: null,
    });
    mock.user.update.mockResolvedValue(row({ fullName: 'Vali Valiyev', profileCompletedAt: now }));
    const user = await svc.updateOwnProfile(principal, { fullName: 'Vali Valiyev' });
    const data = mock.user.update.mock.calls[0]![0].data;
    expect(data.fullName).toBe('Vali Valiyev');
    expect(data.profileCompletedAt).toBeInstanceOf(Date);
    expect(user.profileComplete).toBe(true);
  });

  it('does not touch profileCompletedAt once it is set', async () => {
    mock.user.findUnique.mockResolvedValueOnce({
      email: null,
      phone: null,
      profileCompletedAt: now,
    });
    mock.user.update.mockResolvedValue(row({ profileCompletedAt: now }));
    await svc.updateOwnProfile(principal, { fullName: 'New Name' });
    expect(mock.user.update.mock.calls[0]![0].data).not.toHaveProperty('profileCompletedAt');
  });

  it('sets a new phone as unverified; an unchanged phone keeps its verification', async () => {
    mock.user.findUnique
      .mockResolvedValueOnce({ email: null, phone: null, profileCompletedAt: now })
      .mockResolvedValueOnce(null);
    mock.user.update.mockResolvedValue(row({ phone: '+998901234567' }));
    const user = await svc.updateOwnProfile(principal, { phone: '+998901234567' });
    expect(mock.user.update.mock.calls[0]![0].data).toEqual({
      phone: '+998901234567',
      phoneVerifiedAt: null,
    });
    expect(user.phone).toBe('+998901234567');

    mock.user.findUnique
      .mockResolvedValueOnce({ email: null, phone: '+998901234567', profileCompletedAt: now })
      .mockResolvedValueOnce({ id: 'u1' });
    await svc.updateOwnProfile(principal, { phone: '+998901234567' });
    expect(mock.user.update.mock.calls[1]![0].data).toEqual({});
  });

  it('409 PHONE_TAKEN when another account has the number', async () => {
    mock.user.findUnique
      .mockResolvedValueOnce({ email: null, phone: null, profileCompletedAt: now })
      .mockResolvedValueOnce({ id: 'someone-else' });
    await expectCode(
      svc.updateOwnProfile(principal, { phone: '+998901234567' }),
      ErrorCode.PHONE_TAKEN,
      409,
    );
    expect(mock.user.update).not.toHaveBeenCalled();
  });

  it('removing the phone sets it to null', async () => {
    mock.user.findUnique.mockResolvedValueOnce({
      email: null,
      phone: '+998901234567',
      profileCompletedAt: now,
    });
    mock.user.update.mockResolvedValue(row());
    await svc.updateOwnProfile(principal, { phone: null });
    expect(mock.user.update.mock.calls[0]![0].data).toEqual({ phone: null, phoneVerifiedAt: null });
  });
});

describe('resetPasswordByAdmin', () => {
  const meta = { actorId: 'admin1', ip: '1.2.3.4', userAgent: 'vitest' };

  it('sets the new password, audits without it, and signs the account out everywhere', async () => {
    mock.user.findUnique.mockResolvedValueOnce({ id: 'u1', username: 'vali', role: Role.STUDENT });
    await svc.resetPasswordByAdmin('u1', { newPassword: 'NewParol123' }, meta);
    expect(mock.user.update.mock.calls[0]![0]).toEqual({
      where: { id: 'u1' },
      data: { passwordHash: 'hashed:NewParol123' },
    });
    const audit = mock.auditLog.create.mock.calls[0]![0].data;
    expect(audit).toMatchObject({
      actorId: 'admin1',
      action: 'PASSWORD_RESET_BY_ADMIN',
      entityType: 'User',
      entityId: 'u1',
    });
    expect(JSON.stringify(audit)).not.toContain('NewParol123');
    expect(JSON.stringify(audit)).not.toContain('hashed:');
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('u1', 'admin_password_reset');
  });

  it('works for staff accounts too', async () => {
    mock.user.findUnique.mockResolvedValueOnce({
      id: 'cm1',
      username: 'content',
      role: Role.CONTENT_MANAGER,
    });
    await svc.resetPasswordByAdmin('cm1', { newPassword: 'NewParol123' }, meta);
    expect(mock.user.update).toHaveBeenCalledOnce();
  });

  it('404 for an unknown account', async () => {
    mock.user.findUnique.mockResolvedValueOnce(null);
    await expectCode(
      svc.resetPasswordByAdmin('nope', { newPassword: 'NewParol123' }, meta),
      ErrorCode.NOT_FOUND,
      404,
    );
    expect(mock.user.update).not.toHaveBeenCalled();
  });

  it('403 for your own account (use change password with the current one)', async () => {
    await expectCode(
      svc.resetPasswordByAdmin('admin1', { newPassword: 'NewParol123' }, meta),
      ErrorCode.FORBIDDEN,
      403,
    );
    expect(mock.user.update).not.toHaveBeenCalled();
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });
});
