import type { AuthUser } from '@onlinedars/shared';
import { describe, expect, it } from 'vitest';
import { mustCompleteProfile } from '@/components/layout/student/CabinetShell';
import { profileFormSchema, profilePatch } from './profile-forms';

const user = {
  id: 'u1',
  fullName: 'Ali Valiyev',
  email: null,
  phone: '+998901234567',
  role: 'STUDENT',
  avatarUrl: null,
  profileComplete: true,
} as unknown as AuthUser;

describe('profilePatch', () => {
  it('sends only changed fields; an emptied phone becomes null', () => {
    expect(profilePatch(user, { fullName: 'Ali Valiyev', email: '', phone: '' })).toEqual({
      phone: null,
    });
    expect(profilePatch(user, { fullName: ' Vali ', email: '', phone: '+998901234567' })).toEqual({
      fullName: 'Vali',
    });
  });

  it('always sends the name while the profile is incomplete', () => {
    const incomplete = { ...user, fullName: 'vali', profileComplete: false };
    expect(
      profilePatch(incomplete, { fullName: 'vali', email: '', phone: '+998901234567' }),
    ).toEqual({ fullName: 'vali' });
  });
});

describe('profileFormSchema', () => {
  it('accepts an empty phone and rejects a malformed one', () => {
    expect(
      profileFormSchema.safeParse({ fullName: 'Ali Valiyev', email: '', phone: '' }).success,
    ).toBe(true);
    expect(
      profileFormSchema.safeParse({ fullName: 'Ali Valiyev', email: '', phone: '12' }).success,
    ).toBe(false);
  });
});

describe('mustCompleteProfile', () => {
  it('sends an incomplete profile to the profile page, from anywhere else', () => {
    expect(mustCompleteProfile({ profileComplete: false }, '/cabinet')).toBe(true);
    expect(mustCompleteProfile({ profileComplete: false }, '/cabinet/profile')).toBe(false);
    expect(mustCompleteProfile({ profileComplete: true }, '/cabinet')).toBe(false);
    expect(mustCompleteProfile(undefined, '/cabinet')).toBe(false);
  });
});
