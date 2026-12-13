import { MAX_WATCH_REPORT_SECONDS } from '@onlinedars/shared';
import { useEffect, useState } from 'react';
import { learningApi } from '@/lib/api/learning';

/** How often the time spent on the lesson is sent to the server. */
export const WATCH_REPORT_SECONDS = 20;
/** A longer gap between two ticks means the computer slept or the browser froze the page. */
const MAX_TICK_MS = 5_000;

/** The student is on the page, or a video of the lesson plays while they look at another tab. */
function isWatching(): boolean {
  return (
    document.visibilityState === 'visible' ||
    [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended)
  );
}

/**
 * Counts the time the lesson is open and reports it. The server has the last word: it credits no
 * more than the time that really passed, so `isEnough` turns true only on its answer.
 */
export function useWatchTime(
  lessonId: string,
  start: { watchedSeconds: number; requiredSeconds: number },
  active: boolean,
): { remaining: number; isEnough: boolean } {
  const required = start.requiredSeconds;
  const [credited, setCredited] = useState(start.watchedSeconds);
  const [pending, setPending] = useState(0);
  // A fresh answer of the lesson endpoint, e.g. 0 again when a rewatch begins.
  useEffect(() => setCredited(start.watchedSeconds), [start.watchedSeconds]);
  const isEnough = credited >= required;
  const isCounting = active && !isEnough;

  useEffect(() => {
    if (!isCounting) return;
    let alive = true;
    let pendingMs = 0;
    let known = 0;
    let isSending = false;
    let retryAt = 0;

    const report = async (seconds: number) => {
      pendingMs -= seconds * 1000;
      isSending = true;
      try {
        const res = await learningApi.watch(lessonId, seconds);
        known = res.watchedSeconds;
        if (alive) setCredited(known);
      } catch {
        // Offline or a server restart: send the same seconds with the next report.
        pendingMs += seconds * 1000;
        retryAt = Date.now() + WATCH_REPORT_SECONDS * 1000;
      } finally {
        isSending = false;
        if (alive) setPending(Math.floor(pendingMs / 1000));
      }
    };
    const flush = () => {
      const seconds = Math.min(Math.floor(pendingMs / 1000), MAX_WATCH_REPORT_SECONDS);
      if (seconds > 0 && !isSending && Date.now() >= retryAt) void report(seconds);
    };

    // Starts the clock on the server.
    void report(0);
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      if (isWatching()) pendingMs += Math.min(now - last, MAX_TICK_MS);
      last = now;
      const seconds = Math.floor(pendingMs / 1000);
      setPending(seconds);
      if (seconds >= WATCH_REPORT_SECONDS || known + seconds >= required) flush();
    }, 1000);
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [lessonId, isCounting, required]);

  return { remaining: Math.max(0, required - credited - pending), isEnough };
}

/** 754 → "12:34". */
export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
