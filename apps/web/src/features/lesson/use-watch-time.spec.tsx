import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { learningApi } from '@/lib/api/learning';
import { formatClock, useWatchTime } from './use-watch-time';

vi.mock('@/lib/api/learning', () => ({ learningApi: { watch: vi.fn() } }));
const watch = vi.mocked(learningApi.watch);

const REQUIRED = 60;
let total = 0;
const visibility = (state: 'visible' | 'hidden') =>
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const open = (active = true) =>
  renderHook(() => useWatchTime('les1', { watchedSeconds: 0, requiredSeconds: REQUIRED }, active));
const reported = () => watch.mock.calls.map(([, seconds]) => seconds);

describe('useWatchTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibility('visible');
    total = 0;
    watch.mockReset().mockImplementation(async (_id, seconds) => {
      total += seconds;
      return { watchedSeconds: total, requiredSeconds: REQUIRED };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('starts the clock, reports every 20 s and is enough when the server says so', async () => {
    const { result } = open();
    await pass(0);
    expect(reported()).toEqual([0]);
    await pass(10);
    expect(result.current).toEqual({ remaining: 50, isEnough: false });
    await pass(50);
    expect(reported()).toEqual([0, 20, 20, 20]);
    expect(result.current).toEqual({ remaining: 0, isEnough: true });
    await pass(60);
    expect(reported()).toHaveLength(4);
  });

  it('stops in a hidden tab unless a video of the lesson is playing', async () => {
    const { result } = open();
    await pass(5);
    visibility('hidden');
    await pass(30);
    expect(result.current.remaining).toBe(55);
    const video = document.body.appendChild(document.createElement('video'));
    vi.spyOn(video, 'paused', 'get').mockReturnValue(false);
    await pass(10);
    expect(result.current.remaining).toBe(45);
  });

  it('sends the same seconds again when a report failed', async () => {
    const { result } = open();
    await pass(1);
    watch.mockRejectedValueOnce(new Error('offline'));
    await pass(19);
    expect(result.current).toEqual({ remaining: 40, isEnough: false });
    await pass(20);
    expect(reported()).toEqual([0, 20, 40]);
    expect(total).toBe(40);
  });

  it('reports the rest when the student leaves the lesson', async () => {
    const { unmount } = open();
    await pass(7);
    unmount();
    expect(reported()).toEqual([0, 7]);
  });

  it('does nothing for a lesson that is already viewed', async () => {
    open(false);
    await pass(30);
    expect(watch).not.toHaveBeenCalled();
  });

  it('formats the time left', () => {
    expect([0, 9, 754].map(formatClock)).toEqual(['0:00', '0:09', '12:34']);
  });
});
