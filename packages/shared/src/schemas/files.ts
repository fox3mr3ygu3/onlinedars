/**
 * File uploads (backend-content): POST /admin/files (multipart/form-data, field `file`,
 * optional field `purpose`). Limits are enforced on the server; the web may use them to
 * pre-check before uploading.
 */
import { z } from 'zod';

export const MB = 1024 * 1024;

export const UploadPurpose = {
  /** Lesson images, question images, course covers, teacher photos. */
  IMAGE: 'IMAGE',
  /** Downloadable lesson files (PDF, Office, archives, text). */
  FILE: 'FILE',
} as const;
export type UploadPurpose = (typeof UploadPurpose)[keyof typeof UploadPurpose];

export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

export const FILE_MIME_TYPES = [
  ...IMAGE_MIME_TYPES,
  'application/pdf',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
] as const;

/** Max bytes per purpose. */
export const UPLOAD_MAX_BYTES: Record<UploadPurpose, number> = {
  IMAGE: 5 * MB,
  FILE: 50 * MB,
};

export const UPLOAD_ALLOWED_MIME: Record<UploadPurpose, readonly string[]> = {
  IMAGE: IMAGE_MIME_TYPES,
  FILE: FILE_MIME_TYPES,
};

// A request with no multipart body arrives with `undefined` fields; treat it as `{}` so the
// controller can answer FILE_REQUIRED instead of a generic VALIDATION_FAILED.
export const uploadFieldsSchema = z.preprocess(
  (v) => v ?? {},
  z.object({
    purpose: z.enum(UploadPurpose).default(UploadPurpose.FILE),
  }),
);
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

/** Response of POST /admin/files. `id` is the storage key; store `url` (and `key`) on the entity. */
export const uploadedFileSchema = z.object({
  id: z.string(),
  key: z.string(),
  url: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  originalName: z.string(),
});
export type UploadedFile = z.infer<typeof uploadedFileSchema>;

// ───────────── viewing lesson files inside the platform ─────────────

/** How the browser shows a lesson file. Office files are converted, so they are `PDF` too. */
export const DocumentKind = { PDF: 'PDF', IMAGE: 'IMAGE', TEXT: 'TEXT' } as const;
export type DocumentKind = (typeof DocumentKind)[keyof typeof DocumentKind];

/** Converted to PDF on the server before they can be shown. */
export const OFFICE_EXTENSIONS = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'] as const;

const DOCUMENT_KIND_BY_EXTENSION: Record<string, DocumentKind> = {
  pdf: DocumentKind.PDF,
  ...Object.fromEntries(OFFICE_EXTENSIONS.map((e) => [e, DocumentKind.PDF])),
  jpg: DocumentKind.IMAGE,
  png: DocumentKind.IMAGE,
  webp: DocumentKind.IMAGE,
  gif: DocumentKind.IMAGE,
  txt: DocumentKind.TEXT,
  csv: DocumentKind.TEXT,
};

const fileExtension = (key: string) => /\.([a-z0-9]+)$/.exec(key)?.[1] ?? '';

/** Null when the file can only be downloaded (.zip). */
export function documentKind(key: string): DocumentKind | null {
  return DOCUMENT_KIND_BY_EXTENSION[fileExtension(key)] ?? null;
}

export function isOfficeFile(key: string): boolean {
  return (OFFICE_EXTENSIONS as readonly string[]).includes(fileExtension(key));
}

/** READY: load it now. PREPARING: being converted, ask again. FAILED: offer the download. */
export const DocumentState = { READY: 'READY', PREPARING: 'PREPARING', FAILED: 'FAILED' } as const;
export type DocumentState = (typeof DocumentState)[keyof typeof DocumentState];

/** GET /media/materials/:id/document/status */
export interface DocumentStatus {
  state: DocumentState;
  kind: DocumentKind;
}

// ───────────── private lesson videos ─────────────

/** Uploaded lesson videos (POST /admin/files/video). Browsers play mp4 (H.264/AAC) and webm. */
export const VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;
export const VIDEO_UPLOAD_MAX_BYTES = 2048 * MB;

/**
 * Query of POST /admin/files/video. `private` (default): lesson videos. `public`: course intro
 * videos, stored with the public uploads; the response is then an `UploadedFile` with a `url`.
 */
export const videoUploadQuerySchema = z.object({
  visibility: z.enum(['private', 'public']).default('private'),
});

/**
 * Storage key of an uploaded video: `videos/<yyyy>/<mm>/<random>.<mp4|webm>`. The `videos/`
 * prefix is never public; the file is only reachable through GET /media/materials/:id.
 */
export const VIDEO_KEY_RE = /^videos\/\d{4}\/\d{2}\/[a-z0-9]{16,64}\.(mp4|webm)$/;

/** Smaller copies the server makes of an uploaded video, lowest first (H.264 mp4). */
export const VIDEO_QUALITIES = [360, 480, 720, 1080] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

export function isVideoQuality(q: number): q is VideoQuality {
  return (VIDEO_QUALITIES as readonly number[]).includes(q);
}

/**
 * The "720p" style name of a picture size. Like on YouTube it follows the 16:9 frame the picture
 * fits in, so 1920×800 (cinema) and 1080×1920 (phone) are both 1080p.
 */
export function videoQualityOf(width: number, height: number): number {
  return Math.max(Math.min(width, height), Math.round((Math.max(width, height) * 9) / 16));
}

/** GET /media/materials/:id/video: which sizes of a lesson video can be played now. */
export interface VideoStatus {
  /** Quality of the uploaded file itself (the stream URL without `?q=`); null until measured. */
  source: number | null;
  /** Copies that are ready, lowest first: add `?q=<quality>` to the stream URL. */
  qualities: number[];
  /** PREPARING: more qualities will follow. FAILED: only the uploaded file can be played. */
  state: DocumentState;
}

/**
 * MIME type by file extension, for every type an upload endpoint accepts. Browsers take
 * `File.type` from the OS, which may not know .pptx or may report .zip and .csv as something else.
 */
export const UPLOAD_MIME_BY_EXTENSION = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  txt: 'text/plain',
  csv: 'text/csv',
} as const satisfies Record<
  string,
  (typeof VIDEO_MIME_TYPES)[number] | (typeof FILE_MIME_TYPES)[number]
>;

/** The MIME type to upload a file as: by its extension, else what the browser reported. */
export function uploadMimeType(file: { name: string; type: string }): string {
  const ext = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
  return Object.hasOwn(UPLOAD_MIME_BY_EXTENSION, ext)
    ? UPLOAD_MIME_BY_EXTENSION[ext as keyof typeof UPLOAD_MIME_BY_EXTENSION]
    : file.type.toLowerCase();
}

/** Response of POST /admin/files/video: store `key`, `mimeType`, `sizeBytes` on the material. */
export const uploadedVideoSchema = z.object({
  key: z.string().regex(VIDEO_KEY_RE),
  mimeType: z.enum(VIDEO_MIME_TYPES),
  sizeBytes: z.number().int(),
  originalName: z.string(),
});
export type UploadedVideo = z.infer<typeof uploadedVideoSchema>;

/** Response of POST /media/session: the httpOnly media cookie is valid until `expiresAt`. */
export interface MediaSession {
  expiresAt: string;
  /** Renew the cookie after this many seconds (well before it expires). */
  renewAfterSeconds: number;
}
