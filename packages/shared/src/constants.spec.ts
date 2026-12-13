import { describe, expect, it } from 'vitest';
import { requiredWatchSeconds } from './constants';

describe('requiredWatchSeconds', () => {
  it.each([
    [30, 23],
    [60, 45],
    [10, 8],
    [1, 1],
  ])('a %d min lesson needs %d min', (duration, minutes) => {
    expect(requiredWatchSeconds(duration)).toBe(minutes * 60);
  });

  it('no minimum for a lesson without a length', () => {
    expect([null, undefined, 0].map(requiredWatchSeconds)).toEqual([0, 0, 0]);
  });
});
