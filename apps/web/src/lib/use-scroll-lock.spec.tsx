// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useScrollLock } from './use-scroll-lock';

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('useScrollLock', () => {
  it('locks the page only while open and puts the old value back', () => {
    document.body.style.overflow = 'auto';
    const { rerender } = renderHook(({ open }) => useScrollLock(open), {
      initialProps: { open: false },
    });
    expect(document.body.style.overflow).toBe('auto');
    rerender({ open: true });
    expect(document.body.style.overflow).toBe('hidden');
    rerender({ open: false });
    expect(document.body.style.overflow).toBe('auto');
  });

  it('unlocks when the drawer is removed while open', () => {
    const { unmount } = renderHook(() => useScrollLock(true));
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});
