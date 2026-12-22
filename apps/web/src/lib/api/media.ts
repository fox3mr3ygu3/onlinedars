import type { DocumentStatus, MediaSession, VideoStatus } from '@onlinedars/shared';
import { authFetch } from '@/lib/auth';
import { apiFetch } from './client';

/**
 * Sets the httpOnly media cookie that lets <video> load private lesson videos
 * (`/api/v1/media/...`). Every video request is checked on the server; the cookie lives
 * 15 minutes, so a page that plays videos renews it (see useMediaSession).
 */
export function startMediaSession(): Promise<MediaSession> {
  return authFetch<MediaSession>('/media/session', { method: 'POST' });
}

/** The qualities a lesson video can be played in (checked with the media cookie, like the video). */
export function getVideoStatus(streamUrl: string): Promise<VideoStatus> {
  const materialId = streamUrl.split('/').pop()!;
  return apiFetch<VideoStatus>(`/media/materials/${materialId}/video`, { cache: 'no-store' });
}

/** Whether a lesson file can be shown now (checked with the media cookie, like a video). */
export function getDocumentStatus(materialId: string): Promise<DocumentStatus> {
  return apiFetch<DocumentStatus>(
    `/media/materials/${encodeURIComponent(materialId)}/document/status`,
    { cache: 'no-store' },
  );
}
