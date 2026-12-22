import { documentKind, LessonMaterialType } from '@onlinedars/shared';
import { STORAGE_KEY_RE } from '../files/storage/storage.service';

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

export const documentViewUrl = (materialId: string): string =>
  `${mediaStreamUrl(materialId)}/document`;

/** Storage key of a file uploaded to the platform, or null for a link to another site. */
export function uploadKeyOf(m: {
  fileKey?: string | null;
  fileUrl?: string | null;
}): string | null {
  if (m.fileKey && STORAGE_KEY_RE.test(m.fileKey)) return m.fileKey;
  const path = /\/(\d{4}\/\d{2}\/[a-z0-9]+\.[a-z0-9]+)$/.exec(m.fileUrl ?? '')?.[1];
  const key = path ? `uploads/${path}` : '';
  return STORAGE_KEY_RE.test(key) ? key : null;
}

/**
 * Replaces the private storage key of a material with its stream URL, so the key never reaches
 * a student. Materials without an uploaded video get `videoStreamUrl: null`. `documentUrl` opens
 * an uploaded file inside the platform (null: other types, links to other sites, archives).
 */
export function toMaterialView<
  T extends { id: string; type: string; videoKey?: string | null; fileUrl?: string | null },
>(m: T): Omit<T, 'videoKey'> & { videoStreamUrl: string | null; documentUrl: string | null } {
  const { videoKey, ...rest } = m;
  const fileKey = m.type === LessonMaterialType.FILE ? uploadKeyOf(m) : null;
  return {
    ...rest,
    videoStreamUrl: videoKey ? mediaStreamUrl(m.id) : null,
    documentUrl: fileKey && documentKind(fileKey) ? documentViewUrl(m.id) : null,
  };
}
