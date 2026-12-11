import type { MediaSession } from '@onlinedars/shared';
import { authFetch } from '@/lib/auth';

/**
 * Sets the httpOnly media cookie that lets <video> load private lesson videos
 * (`/api/v1/media/...`). Every video request is checked on the server; the cookie lives
 * 15 minutes, so a page that plays videos renews it (see useMediaSession).
 */
export function startMediaSession(): Promise<MediaSession> {
  return authFetch<MediaSession>('/media/session', { method: 'POST' });
}
