'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { startMediaSession } from '@/lib/api/media';

export type MediaSessionStatus = 'pending' | 'ready' | 'anonymous';

/** Fallback renew interval if the API does not say (it answers 600 s for a 900 s cookie). */
const DEFAULT_RENEW_MS = 10 * 60 * 1000;

/**
 * Keeps the media cookie fresh while a private video is on the page: sets it on mount, renews it
 * every ~10 minutes and when the tab becomes visible again after the cookie may have run out.
 * Without a session (a visitor on a free-preview lesson) it reports 'anonymous'; preview videos
 * play without the cookie. `renew()` lets the player retry after a failed request.
 */
export function useMediaSession(enabled: boolean) {
  const [status, setStatus] = useState<MediaSessionStatus>('pending');
  const renewAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const renew = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    try {
      const s = await startMediaSession();
      const ms = s.renewAfterSeconds > 0 ? s.renewAfterSeconds * 1000 : DEFAULT_RENEW_MS;
      renewAt.current = Date.now() + ms;
      timer.current = setTimeout(() => void renew(), ms);
      setStatus('ready');
      return true;
    } catch {
      setStatus('anonymous');
      return false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void renew();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= renewAt.current) void renew();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, renew]);

  return { status, renew };
}
