import { Injectable, Logger } from '@nestjs/common';
import { isOfficeFile, VIDEO_KEY_RE, VIDEO_QUALITIES } from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { uploadKeyOf } from '../media/media-url';
import {
  previewKeyFor,
  renditionKeyFor,
  STORAGE_KEY_RE,
  StorageService,
} from './storage/storage.service';

/**
 * Frees the storage of deleted or replaced lesson materials. Call `keysOf` before the rows are
 * deleted and `removeUnused` after the delete is committed. A file that anything else still points
 * to stays, and a storage error is only logged: the content change itself already succeeded.
 */
/** Keys of the files one material points to (older rows may have only the file's URL). */
export function storedKeys(m: {
  fileKey: string | null;
  fileUrl: string | null;
  videoKey: string | null;
}): string[] {
  return [uploadKeyOf(m), m.videoKey].filter((k): k is string => Boolean(k));
}

@Injectable()
export class MaterialFilesService {
  private readonly logger = new Logger(MaterialFilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Storage keys of the materials matching `where`. */
  async keysOf(where: Prisma.LessonMaterialWhereInput): Promise<string[]> {
    const rows = await this.prisma.lessonMaterial.findMany({
      where,
      select: { fileKey: true, fileUrl: true, videoKey: true },
    });
    return rows.flatMap(storedKeys);
  }

  async removeUnused(keys: readonly string[]): Promise<void> {
    for (const key of new Set(keys)) {
      // Keys come from request bodies: only lesson uploads may go, never e.g. a certificate PDF.
      if (!STORAGE_KEY_RE.test(key) && !VIDEO_KEY_RE.test(key)) continue;
      try {
        if (await this.isUsed(key)) continue;
        await this.storage.delete(key);
        if (isOfficeFile(key)) await this.storage.delete(previewKeyFor(key));
        if (VIDEO_KEY_RE.test(key)) {
          // Without its row, a copy being made right now is thrown away (VideoQualityService).
          await this.prisma.videoAsset.deleteMany({ where: { videoKey: key } });
          for (const q of VIDEO_QUALITIES) await this.storage.delete(renditionKeyFor(key, q));
        }
      } catch (e) {
        this.logger.warn(`Could not remove ${key}: ${(e as Error).message}`);
      }
    }
  }

  /** The random file name is unique, so it finds the file in keys, URLs and rich text alike. */
  private async isUsed(key: string): Promise<boolean> {
    const contains = key.split('/').pop()!;
    const counts = await Promise.all([
      this.prisma.lessonMaterial.count({
        where: {
          OR: [
            { fileKey: { contains } },
            { fileUrl: { contains } },
            { videoKey: { contains } },
            { videoUrl: { contains } },
            { content: { contains } },
          ],
        },
      }),
      this.prisma.course.count({
        where: { OR: [{ coverImageUrl: { contains } }, { introVideoUrl: { contains } }] },
      }),
      this.prisma.question.count({ where: { imageUrl: { contains } } }),
      this.prisma.examQuestion.count({ where: { imageUrl: { contains } } }),
      this.prisma.questionOption.count({ where: { imageUrl: { contains } } }),
      this.prisma.teacher.count({ where: { photoUrl: { contains } } }),
      this.prisma.certificateTemplate.count({
        where: {
          OR: [
            { backgroundImageUrl: { contains } },
            { html: { contains } },
            { layout: { path: ['pdfUrl'], string_contains: contains } },
          ],
        },
      }),
    ]);
    return counts.some((n) => n > 0);
  }
}
