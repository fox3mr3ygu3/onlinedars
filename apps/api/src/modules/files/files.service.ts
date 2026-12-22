import { randomBytes } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import {
  ErrorCode,
  isOfficeFile,
  UPLOAD_ALLOWED_MIME,
  UPLOAD_MAX_BYTES,
  type UploadedFile,
  type UploadedVideo,
  type UploadPurpose,
  VIDEO_MIME_TYPES,
  VIDEO_UPLOAD_MAX_BYTES,
} from '@onlinedars/shared';
import { AppException } from '../../common/errors/app.exception';
import { DocumentPreviewQueue } from '../../jobs/document-preview.queue';
import { VideoQualityQueue } from '../../jobs/video-quality.queue';
import { type ByteRange, StorageService } from './storage/storage.service';

/** The subset of a multer file we use (avoids depending on @types/multer). */
export interface IncomingFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/csv': 'csv',
};

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);

/**
 * Checks the file's magic bytes against its declared MIME type, so e.g. an HTML page renamed
 * to .png is rejected. Returns true when the content matches.
 */
export function contentMatchesMime(buf: Buffer, mime: string): boolean {
  switch (mime) {
    case 'image/jpeg':
      return startsWith(buf, [0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/gif':
      return startsWith(buf, [0x47, 0x49, 0x46, 0x38]);
    case 'image/webp':
      return (
        startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case 'application/pdf':
      return startsWith(buf, [0x25, 0x50, 0x44, 0x46]);
    case 'application/zip':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return startsWith(buf, [0x50, 0x4b, 0x03, 0x04]);
    case 'application/msword':
    case 'application/vnd.ms-excel':
    case 'application/vnd.ms-powerpoint':
      return startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'text/plain':
    case 'text/csv': {
      const head = buf.subarray(0, 8192);
      return !head.includes(0) && !/<\s*(script|html|svg)/i.test(head.toString('utf8'));
    }
    default:
      return false;
  }
}

/** A multer file written to a temp file on disk (large uploads such as videos). */
export interface IncomingDiskFile {
  originalname: string;
  mimetype: string;
  size: number;
  path: string;
}

export const VIDEO_EXTENSION_BY_MIME: Record<(typeof VIDEO_MIME_TYPES)[number], string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

/** mp4 (ISO base media: `ftyp` box at offset 4) or webm (EBML header). */
export function videoMatchesMime(head: Buffer, mime: string): boolean {
  if (mime === 'video/mp4') return startsWith(head, [0x66, 0x74, 0x79, 0x70], 4);
  if (mime === 'video/webm') return startsWith(head, [0x1a, 0x45, 0xdf, 0xa3]);
  return false;
}

async function readHead(path: string, bytes = 16): Promise<Buffer> {
  const fh = await open(path, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await fh.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

/** Multer decodes multipart filenames as latin1; recover UTF-8 and strip path parts. */
export function cleanFileName(name: string): string {
  let decoded = name;
  try {
    decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (decoded.includes('�')) decoded = name;
  } catch {
    decoded = name;
  }
  const base = decoded.split(/[\\/]/).pop() ?? 'file';
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f"<>]/g, '').slice(0, 200) || 'file';
}

export function newStorageKey(ext: string, now = new Date(), prefix = 'uploads'): string {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${prefix}/${yyyy}/${mm}/${randomBytes(16).toString('hex')}.${ext}`;
}

@Injectable()
export class FilesService {
  constructor(
    private readonly storage: StorageService,
    private readonly previews: DocumentPreviewQueue,
    private readonly videoQualities: VideoQualityQueue,
  ) {}

  /** Validates type (declared MIME + magic bytes) and size per purpose, then stores the file. */
  async upload(file: IncomingFile | undefined, purpose: UploadPurpose): Promise<UploadedFile> {
    if (!file || !file.buffer || file.size === 0) {
      throw AppException.badRequest(ErrorCode.FILE_REQUIRED);
    }
    const mime = file.mimetype.toLowerCase();
    const allowed = UPLOAD_ALLOWED_MIME[purpose];
    if (!allowed.includes(mime) || !contentMatchesMime(file.buffer, mime)) {
      throw AppException.badRequest(ErrorCode.FILE_TYPE_NOT_ALLOWED, `Not allowed: ${mime}`, {
        allowed,
      });
    }
    const max = UPLOAD_MAX_BYTES[purpose];
    if (file.size > max || file.buffer.length > max) {
      throw new AppException(ErrorCode.FILE_TOO_LARGE, 413, `Max ${max} bytes`, { maxBytes: max });
    }
    const key = newStorageKey(EXTENSION_BY_MIME[mime] ?? 'bin');
    await this.storage.put(key, file.buffer, mime);
    // Start converting now, so the first student to open the lesson does not have to wait.
    if (isOfficeFile(key)) void this.previews.request(key);
    return {
      id: key,
      key,
      url: this.storage.publicUrl(key),
      mimeType: mime,
      sizeBytes: file.buffer.length,
      originalName: cleanFileName(file.originalname),
    };
  }

  /**
   * Stores an uploaded lesson video under a private `videos/` key (never served publicly; see
   * MediaService). Checks type (declared MIME + magic bytes) and size. The temp file is always
   * removed.
   */
  async uploadVideo(file: IncomingDiskFile | undefined): Promise<UploadedVideo> {
    const video = await this.storeVideo(file, 'videos');
    // Start now, so the other qualities are ready before students open the lesson.
    void this.videoQualities.request(video.key);
    return video;
  }

  /**
   * Stores a course intro video under a public `uploads/` key: it is shown to everyone on the
   * course page, so unlike lesson videos it has a URL. Same checks as `uploadVideo`.
   */
  async uploadPublicVideo(file: IncomingDiskFile | undefined): Promise<UploadedFile> {
    const video = await this.storeVideo(file, 'uploads');
    return { id: video.key, url: this.storage.publicUrl(video.key), ...video };
  }

  private async storeVideo(
    file: IncomingDiskFile | undefined,
    prefix: 'videos' | 'uploads',
  ): Promise<UploadedVideo> {
    try {
      if (!file || !file.path || file.size === 0) {
        throw AppException.badRequest(ErrorCode.FILE_REQUIRED);
      }
      const mime = file.mimetype.toLowerCase() as (typeof VIDEO_MIME_TYPES)[number];
      if (!VIDEO_MIME_TYPES.includes(mime) || !videoMatchesMime(await readHead(file.path), mime)) {
        throw AppException.badRequest(ErrorCode.FILE_TYPE_NOT_ALLOWED, `Not allowed: ${mime}`, {
          allowed: VIDEO_MIME_TYPES,
        });
      }
      if (file.size > VIDEO_UPLOAD_MAX_BYTES) {
        throw new AppException(
          ErrorCode.FILE_TOO_LARGE,
          413,
          `Max ${VIDEO_UPLOAD_MAX_BYTES} bytes`,
          {
            maxBytes: VIDEO_UPLOAD_MAX_BYTES,
          },
        );
      }
      const key = newStorageKey(VIDEO_EXTENSION_BY_MIME[mime], new Date(), prefix);
      await this.storage.putFile(key, file.path, mime);
      return {
        key,
        mimeType: mime,
        sizeBytes: file.size,
        originalName: cleanFileName(file.originalname),
      };
    } finally {
      if (file?.path) await rm(file.path, { force: true });
    }
  }

  /** For the local-disk driver's public file route. */
  read(key: string) {
    return this.storage.get(key);
  }

  stat(key: string) {
    return this.storage.stat(key);
  }

  readRange(key: string, range: ByteRange) {
    return this.storage.readRange(key, range);
  }

  get driver() {
    return this.storage.driver;
  }
}
