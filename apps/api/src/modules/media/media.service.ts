import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  type AuthPrincipal,
  documentKind,
  DocumentState,
  type DocumentStatus,
  ErrorCode,
  isOfficeFile,
  isVideoQuality,
  LessonMaterialType,
  type Role,
  STAFF_ROLES,
  type VideoStatus,
} from '@onlinedars/shared';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config';
import { PrismaService } from '../../prisma/prisma.service';
import { hmacSha256 } from '../auth/crypto';
import {
  type ObjectInfo,
  previewKeyFor,
  renditionKeyFor,
  StorageService,
} from '../files/storage/storage.service';
import { isCatalogCourse } from '../courses/catalog-course';
import { CourseStateService } from '../progress/course-state.service';
import { DocumentPreviewQueue } from '../../jobs/document-preview.queue';
import { VideoQualityQueue } from '../../jobs/video-quality.queue';
import { MEDIA_COOKIE_TTL_SECONDS, uploadKeyOf } from './media-url';

interface MediaClaims {
  sub: string;
  sid: string;
  typ: 'media';
}

export interface StoredMedia {
  key: string;
  info: ObjectInfo;
}

interface MaterialRow {
  type: string;
  videoKey: string | null;
  fileKey: string | null;
  fileUrl: string | null;
}

/** How long an allowed (session, material) pair is remembered between range requests. */
const ALLOW_CACHE_MS = 15_000;
const CACHE_MAX_ENTRIES = 10_000;

/**
 * Private lesson videos and lesson files opened inside the platform. Every request to
 * GET /media/materials/:id and .../document is checked here.
 *
 * - The lesson page calls POST /media/session (normal Bearer auth) and gets an httpOnly cookie
 *   holding a 15-minute token tied to the user's sign-in session; it renews it every 10 minutes.
 * - Each stream request re-checks that token, that the session is still active (logout,
 *   password reset and blocking end playback), and that the user may open the lesson now
 *   (enrolled, access not revoked, lesson published and unlocked). Staff may watch any video.
 *   Videos of published free-preview lessons play without signing in.
 * - An allowed (session, material) pair is cached for 15 s, because a player sends many range
 *   requests; a revoked access therefore stops playback within 15 s.
 */
@Injectable()
export class MediaService {
  private readonly allowed = new Map<string, number>();
  private readonly infoCache = new Map<string, ObjectInfo>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
    private readonly state: CourseStateService,
    private readonly storage: StorageService,
    private readonly previews: DocumentPreviewQueue,
    private readonly videoQualities: VideoQualityQueue,
  ) {}

  /** A secret derived from the access-token secret, so a media token is never a valid access token. */
  private get secret(): string {
    return hmacSha256(this.config.env.JWT_ACCESS_SECRET, 'od-media-cookie-v1');
  }

  async issue(user: AuthPrincipal): Promise<{ token: string; expiresAt: Date }> {
    const claims: MediaClaims = { sub: user.id, sid: user.sessionId, typ: 'media' };
    const token = await this.jwt.signAsync(claims, {
      secret: this.secret,
      expiresIn: MEDIA_COOKIE_TTL_SECONDS,
      algorithm: 'HS256',
    });
    return { token, expiresAt: new Date(Date.now() + MEDIA_COOKIE_TTL_SECONDS * 1000) };
  }

  /**
   * Throws 401/403/404 unless the bearer of `token` may watch the material's video now. With
   * `quality`, the copy of that size; 404 when there is none (yet).
   */
  async authorize(
    token: string | undefined,
    materialId: string,
    quality?: string,
  ): Promise<StoredMedia> {
    const videoKey = await this.openVideo(token, materialId);
    if (!quality) return this.withInfo(videoKey);
    const q = Number(quality);
    if (!isVideoQuality(q)) throw AppException.notFound();
    const key = renditionKeyFor(videoKey, q);
    // The row, not the storage, says when a copy is complete: the worker may still be writing it.
    if (!this.infoCache.has(key)) {
      const asset = await this.prisma.videoAsset.findUnique({ where: { videoKey } });
      if (!asset?.qualities.includes(q)) throw AppException.notFound();
    }
    return this.withInfo(key);
  }

  /**
   * The sizes a video can be played in. Copies of a video uploaded before this existed, or lost
   * since (they are not in the backups), are made when someone first opens it.
   */
  async videoStatus(token: string | undefined, materialId: string): Promise<VideoStatus> {
    const videoKey = await this.openVideo(token, materialId);
    const asset = await this.prisma.videoAsset.findUnique({ where: { videoKey } });
    const source = asset?.sourceQuality ?? null;
    let qualities = asset?.qualities ?? [];
    if (asset?.processedAt) {
      const keys = qualities.filter(isVideoQuality).map((q) => renditionKeyFor(videoKey, q));
      const found = await Promise.all(keys.map((key) => this.storage.stat(key)));
      if (found.every(Boolean)) return { source, qualities, state: DocumentState.READY };
      await this.prisma.videoAsset.deleteMany({ where: { videoKey } });
      for (const key of keys) this.infoCache.delete(key);
      qualities = [];
    }
    return { source, qualities, state: await this.videoQualities.request(videoKey) };
  }

  private async openVideo(token: string | undefined, materialId: string): Promise<string> {
    return (await this.openMaterial(token, materialId, (m) => Boolean(m.videoKey))).videoKey!;
  }

  /**
   * Whether a lesson file can be shown now. PDFs, images and text are shown as they are; Office
   * files are converted to PDF by the worker (started on upload, or here for older files).
   */
  async documentStatus(token: string | undefined, materialId: string): Promise<DocumentStatus> {
    const { uploadKey, viewKey, kind } = await this.openDocument(token, materialId);
    if (await this.storage.stat(viewKey)) return { state: DocumentState.READY, kind };
    // A missing original can't be converted; a missing preview can.
    if (viewKey === uploadKey || !(await this.storage.stat(uploadKey)))
      throw AppException.notFound();
    return { state: await this.previews.request(uploadKey), kind };
  }

  /** The file to show. 404 until `documentStatus` says READY. */
  async authorizeDocument(token: string | undefined, materialId: string): Promise<StoredMedia> {
    return this.withInfo((await this.openDocument(token, materialId)).viewKey);
  }

  private async openDocument(token: string | undefined, materialId: string) {
    const isViewable = (m: MaterialRow) =>
      m.type === LessonMaterialType.FILE && documentKind(uploadKeyOf(m) ?? '') !== null;
    const uploadKey = uploadKeyOf(await this.openMaterial(token, materialId, isViewable))!;
    return {
      uploadKey,
      viewKey: isOfficeFile(uploadKey) ? previewKeyFor(uploadKey) : uploadKey,
      kind: documentKind(uploadKey)!,
    };
  }

  /** Loads the material and checks access to its lesson; 404 when `usable` is false. */
  private async openMaterial(
    token: string | undefined,
    materialId: string,
    usable: (m: MaterialRow) => boolean,
  ): Promise<MaterialRow> {
    const material = await this.prisma.lessonMaterial.findUnique({
      where: { id: materialId },
      select: {
        type: true,
        videoKey: true,
        fileKey: true,
        fileUrl: true,
        lesson: {
          select: {
            id: true,
            isPublished: true,
            isPreview: true,
            module: {
              select: { courseId: true, course: { select: { status: true, visibility: true } } },
            },
          },
        },
      },
    });
    if (!material || !usable(material)) throw AppException.notFound();
    const { lesson } = material;

    const isPublicPreview =
      lesson.isPreview && lesson.isPublished && isCatalogCourse(lesson.module.course);
    if (isPublicPreview) return material;

    const claims = await this.verify(token);
    const cacheKey = `${claims.sid}:${materialId}`;
    const until = this.allowed.get(cacheKey);
    if (until && until > Date.now()) return material;

    const role = await this.activeSessionRole(claims);
    if (!(STAFF_ROLES as readonly Role[]).includes(role)) {
      if (!lesson.isPublished) throw AppException.notFound();
      const courseId = lesson.module.courseId;
      await this.state.assertEnrolled(claims.sub, courseId);
      this.state.assertLessonOpen(await this.state.load(claims.sub, courseId), lesson.id);
    }
    this.remember(cacheKey);
    return material;
  }

  private async verify(token: string | undefined): Promise<MediaClaims> {
    if (!token) throw AppException.unauthorized();
    try {
      const claims = await this.jwt.verifyAsync<MediaClaims>(token, {
        secret: this.secret,
        algorithms: ['HS256'],
      });
      if (claims.typ !== 'media' || !claims.sub || !claims.sid) throw new Error('bad claims');
      return claims;
    } catch {
      throw AppException.unauthorized();
    }
  }

  /** Same rules as JwtAuthGuard: the sign-in session must still be valid and the user active. */
  private async activeSessionRole(claims: MediaClaims): Promise<Role> {
    const session = await this.prisma.session.findUnique({
      where: { id: claims.sid },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { role: true, isActive: true } },
      },
    });
    if (
      !session ||
      session.userId !== claims.sub ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      throw AppException.unauthorized();
    }
    if (!session.user.isActive) throw AppException.forbidden(ErrorCode.ACCOUNT_DISABLED);
    return session.user.role;
  }

  private remember(cacheKey: string): void {
    if (this.allowed.size >= CACHE_MAX_ENTRIES) this.allowed.clear();
    this.allowed.set(cacheKey, Date.now() + ALLOW_CACHE_MS);
  }

  /** Stored files never change (a new upload gets a new key), so their size can be cached. */
  private async withInfo(key: string): Promise<StoredMedia> {
    let info = this.infoCache.get(key);
    if (!info) {
      const found = await this.storage.stat(key);
      if (!found) throw AppException.notFound();
      info = found;
      if (this.infoCache.size >= CACHE_MAX_ENTRIES) this.infoCache.clear();
      this.infoCache.set(key, info);
    }
    return { key, info };
  }
}
