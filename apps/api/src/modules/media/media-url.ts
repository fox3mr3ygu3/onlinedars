/**
 * Where uploaded lesson videos are played from. The path is same-origin for the browser (the
 * web app proxies /api/v1 in dev, Caddy routes /api/* in prod), so the httpOnly media cookie,
 * scoped to this path, is sent with every <video> request.
 */
export const MEDIA_COOKIE_NAME = 'od_media';
/** Must match API_PREFIX in bootstrap.ts (checked by media.spec.ts). */
export const MEDIA_PATH = '/api/v1/media';
/** Media cookie lifetime; the lesson page renews it well before it runs out. */
export const MEDIA_COOKIE_TTL_SECONDS = 15 * 60;
export const MEDIA_RENEW_AFTER_SECONDS = 10 * 60;

export const mediaStreamUrl = (materialId: string): string =>
  `${MEDIA_PATH}/materials/${encodeURIComponent(materialId)}`;

/**
 * Replaces the private storage key of a material with its stream URL, so the key never reaches
 * a student. Materials without an uploaded video get `videoStreamUrl: null`.
 */
export function withVideoStream<T extends { id: string; videoKey?: string | null }>(
  m: T,
): Omit<T, 'videoKey'> & { videoStreamUrl: string | null } {
  const { videoKey, ...rest } = m;
  return { ...rest, videoStreamUrl: videoKey ? mediaStreamUrl(m.id) : null };
}
