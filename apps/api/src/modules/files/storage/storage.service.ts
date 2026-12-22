/**
 * Object storage abstraction. Implementations:
 * - S3StorageService (S3 / MinIO, used when S3 is configured)
 * - LocalDiskStorageService (dev without MinIO; files served by GET /files/...)
 * - MemoryStorageService (tests)
 * Inject `StorageService`; never depend on a concrete driver.
 */
import type { Readable } from 'node:stream';
import { VIDEO_KEY_RE, type VideoQuality } from '@onlinedars/shared';

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

export interface ObjectInfo {
  size: number;
  contentType: string;
}

/** Inclusive byte range, already checked against the object's size. */
export interface ByteRange {
  start: number;
  end: number;
}

export type StorageDriver = 's3' | 'local' | 'memory';

export abstract class StorageService {
  abstract readonly driver: StorageDriver;
  /** Stores `body` under `key` (overwrites). */
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Reads an object, or null if it does not exist. */
  abstract get(key: string): Promise<StoredObject | null>;
  /** Deletes an object; deleting a missing key is not an error. */
  abstract delete(key: string): Promise<void>;
  /** Public URL the browser can load the object from (never for private `videos/` keys). */
  abstract publicUrl(key: string): string;
  /** Stores a file from disk without loading it into memory (large uploads such as videos). */
  abstract putFile(key: string, filePath: string, contentType: string): Promise<void>;
  /** Size and content type, or null if the object does not exist. */
  abstract stat(key: string): Promise<ObjectInfo | null>;
  /** Streams a byte range of an existing object (used for video playback and seeking). */
  abstract readRange(key: string, range: ByteRange): Promise<Readable>;
}

/** Keys look like `uploads/2026/11/<random>.<ext>` — validated before touching any driver. */
export const STORAGE_KEY_RE = /^uploads\/\d{4}\/\d{2}\/[a-z0-9]{16,64}\.[a-z0-9]{1,8}$/;

/**
 * Private certificate PDFs: `certificates/OD-XXXX-XXXX-XXXX.pdf`. Never served publicly; only the
 * owner downloads them through `GET /me/certificates/:id/pdf`.
 */
export const CERTIFICATE_KEY_RE = /^certificates\/OD-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}\.pdf$/;

/** PDF made from an uploaded Office file. Private: only read through GET /media/materials/:id/document. */
export const PREVIEW_KEY_RE = /^previews\/\d{4}\/\d{2}\/[a-z0-9]{16,64}\.pdf$/;

/** Where the PDF of an Office upload is kept: `uploads/2026/12/x.pptx` → `previews/2026/12/x.pdf`. */
export const previewKeyFor = (uploadKey: string): string =>
  uploadKey.replace(/^uploads\//, 'previews/').replace(/\.[a-z0-9]+$/, '.pdf');

/**
 * Support screenshots: `support/2026/12/<random>.png`. Private: only the ticket's student and admins
 * read them, through GET /support/attachments/:id.
 */
export const SUPPORT_KEY_RE = /^support\/\d{4}\/\d{2}\/[a-z0-9]{16,64}\.(jpg|png|webp)$/;

/** A smaller copy of a lesson video. Private, like the video: only read through GET /media/materials/:id. */
export const RENDITION_KEY_RE =
  /^renditions\/\d{4}\/\d{2}\/[a-z0-9]{16,64}-(360|480|720|1080)\.mp4$/;

/** `videos/2026/12/x.webm`, 720 → `renditions/2026/12/x-720.mp4`. */
export const renditionKeyFor = (videoKey: string, quality: VideoQuality): string =>
  videoKey.replace(/^videos\//, 'renditions/').replace(/\.[a-z0-9]+$/, `-${quality}.mp4`);

/** Public uploads (`uploads/…`), private videos and their copies, previews, certificate PDFs or support screenshots; nothing else. */
export function assertValidKey(key: string): void {
  const known = [
    STORAGE_KEY_RE,
    VIDEO_KEY_RE,
    RENDITION_KEY_RE,
    PREVIEW_KEY_RE,
    CERTIFICATE_KEY_RE,
    SUPPORT_KEY_RE,
  ];
  if (!known.some((re) => re.test(key))) {
    throw new Error(`Invalid storage key: ${key}`);
  }
}
