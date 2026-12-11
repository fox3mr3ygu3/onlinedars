import { describe, expect, it, vi } from 'vitest';
import { createOrResetAdmin, readAdminInput } from './create-admin';

function fakePrisma(existing?: { id: string }) {
  return {
    user: {
      findUnique: vi.fn(async () => existing ?? null),
      update: vi.fn(async (_args: unknown) => ({})),
      create: vi.fn(async (_args: unknown) => ({})),
    },
    session: { deleteMany: vi.fn(async () => ({ count: 2 })) },
  };
}
const hash = async (p: string) => `hashed:${p}`;

describe('create-admin CLI', () => {
  it('reads and normalises the input from the environment', () => {
    expect(
      readAdminInput({ ADMIN_USERNAME: ' Admin ', ADMIN_PASSWORD: 'Secret123!', ADMIN_EMAIL: '' }),
    ).toEqual({ username: 'admin', password: 'Secret123!', fullName: 'Administrator' });
  });

  it('names the bad variables without echoing the password', () => {
    expect(() => readAdminInput({ ADMIN_USERNAME: '1x', ADMIN_PASSWORD: 'short' })).toThrow(
      /ADMIN_USERNAME, ADMIN_PASSWORD/,
    );
    expect(() => readAdminInput({ ADMIN_USERNAME: '1x', ADMIN_PASSWORD: 'short' })).not.toThrow(
      /short/,
    );
  });

  it('creates a new ADMIN with a hashed password', async () => {
    const prisma = fakePrisma();
    const input = readAdminInput({ ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'Secret123!' });
    await expect(createOrResetAdmin(prisma as never, input, hash)).resolves.toBe('created');
    expect(prisma.user.create.mock.calls[0]![0]).toMatchObject({
      data: { username: 'admin', role: 'ADMIN', passwordHash: 'hashed:Secret123!', email: null },
    });
  });

  it('resets an existing account: new password, active ADMIN, signed out everywhere', async () => {
    const prisma = fakePrisma({ id: 'u1' });
    const input = readAdminInput({ ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'NewSecret1!' });
    await expect(createOrResetAdmin(prisma as never, input, hash)).resolves.toBe('updated');
    expect(prisma.user.update.mock.calls[0]![0]).toMatchObject({
      where: { id: 'u1' },
      data: { role: 'ADMIN', isActive: true, passwordHash: 'hashed:NewSecret1!' },
    });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
