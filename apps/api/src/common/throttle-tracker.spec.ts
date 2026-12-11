import { describe, expect, it } from 'vitest';
import { accountOf, perAccountTracker, perIpTracker } from './throttle-tracker';

describe('rate-limit keys', () => {
  it('separates accounts behind one shared IP (classroom)', () => {
    const a = perAccountTracker({ ip: '1.2.3.4', body: { login: 'Talaba01', password: 'x' } });
    const b = perAccountTracker({ ip: '1.2.3.4', body: { login: 'talaba02', password: 'x' } });
    expect(a).toBe('1.2.3.4|talaba01');
    expect(a).not.toBe(b);
    expect(perIpTracker({ ip: '1.2.3.4' })).toBe('1.2.3.4');
  });

  it('reads login or phone, and nothing else', () => {
    expect(accountOf({ phone: '+998901234567' })).toBe('+998901234567');
    expect(accountOf({ password: 'secret' })).toBe('');
    expect(accountOf(undefined)).toBe('');
    expect(accountOf({ login: 5 })).toBe('');
  });
});
