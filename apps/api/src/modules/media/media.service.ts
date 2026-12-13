import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { type AuthPrincipal, ErrorCode, type Role, STAFF_ROLES } from '@onlinedars/shared';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config';
import { PrismaService } from '../../prisma/prisma.service';
import { hmacSha256 } from '../auth/crypto';
import { type ObjectInfo, StorageService } from '../files/storage/storage.service';
import { isCatalogCourse } from '../courses/catalog-course';
import { CourseStateService } from '../progress/course-state.service';
import { MEDIA_COOKIE_TTL_SECONDS } from './media-url';

interface MediaClaims {
  sub: string;
  sid: string;
  typ: 'media';
}

export interface PlayableVideo {
  key: string;
  info: ObjectInfo;
}

/** How long an allowed (session, material) pair is remembered between range requests. */
const ALLOW_CACHE_MS = 15_000;
const CACHE_MAX_ENTRIES = 10_000;

/**
 * Private lesson videos. A video is never public: every request to
 * GET /media/materials/:id is checked here.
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

  /** Throws 401/403/404 unless the bearer of `token` may watch the material's video now. */
  async authorize(token: string | undefined, materialId: string): Promise<PlayableVideo> {
    const material = await this.prisma.lessonMaterial.findUnique({
      where: { id: materialId },
      select: {
        videoKey: true,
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
    if (!material?.videoKey) throw AppException.notFound();
    const { lesson } = material;
    const video = { key: material.videoKey };

    const isPublicPreview =
      lesson.isPreview && lesson.isPublished && isCatalogCourse(lesson.module.course);
    if (isPublicPreview) return this.withInfo(video);

    const claims = await this.verify(token);
    const cacheKey = `${claims.sid}:${materialId}`;
    const until = this.allowed.get(cacheKey);
    if (until && until > Date.now()) return this.withInfo(video);

    const role = await this.activeSessionRole(claims);
    if (!(STAFF_ROLES as readonly Role[]).includes(role)) {
      if (!lesson.isPublished) throw AppException.notFound();
      const courseId = lesson.module.courseId;
      await this.state.assertEnrolled(claims.sub, courseId);
      this.state.assertLessonOpen(await this.state.load(claims.sub, courseId), lesson.id);
    }
    this.remember(cacheKey);
    return this.withInfo(video);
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

  /** Stored videos never change (a new upload gets a new key), so their size can be cached. */
  private async withInfo(video: { key: string }): Promise<PlayableVideo> {
    let info = this.infoCache.get(video.key);
    if (!info) {
      const found = await this.storage.stat(video.key);
      if (!found) throw AppException.notFound();
      info = found;
      if (this.infoCache.size >= CACHE_MAX_ENTRIES) this.infoCache.clear();
      this.infoCache.set(video.key, info);
    }
    return { key: video.key, info };
  }
}
