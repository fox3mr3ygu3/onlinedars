import { JwtService } from '@nestjs/jwt';
import {
  type AuthPrincipal,
  CourseStatus,
  CourseVisibility,
  ErrorCode,
  Role,
} from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { API_PREFIX } from '../../bootstrap';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config';
import { parseEnv } from '../../config/env';
import { MemoryStorageService } from '../files/storage/memory-storage.service';
import type { CourseStateService } from '../progress/course-state.service';
import { createMockPrisma, type MockPrisma } from '../progress/testing/mock-prisma';
import { MEDIA_PATH, mediaStreamUrl, withVideoStream } from './media-url';
import { MediaService } from './media.service';
import { parseRange } from './range';

const config = new AppConfig(
  parseEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unused',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
  }),
);
const KEY = 'videos/2026/12/0123456789abcdef0123456789abcdef.mp4';

async function codeOf(p: Promise<unknown>): Promise<{ code: string; status: number }> {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(AppException);
  return { code: (e as AppException).code, status: (e as AppException).getStatus() };
}

describe('parseRange', () => {
  it('no or unusable header → whole object', () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=-', 100)).toBeNull();
    expect(parseRange('items=0-5', 100)).toBeNull();
    expect(parseRange('bytes=0-1,5-9', 100)).toBeNull();
  });

  it('start-end, open end, suffix and clamping', () => {
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=50-', 100)).toEqual({ start: 50, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-500', 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
  });

  it('unsatisfiable ranges', () => {
    expect(parseRange('bytes=100-', 100)).toBe('unsatisfiable');
    expect(parseRange('bytes=9-3', 100)).toBe('unsatisfiable');
    expect(parseRange('bytes=-0', 100)).toBe('unsatisfiable');
    expect(parseRange('bytes=0-1', 0)).toBe('unsatisfiable');
  });
});

describe('media URLs', () => {
  it('the media path sits under the API prefix', () => {
    expect(MEDIA_PATH).toBe(`/${API_PREFIX}/media`);
    expect(mediaStreamUrl('m1')).toBe(`/${API_PREFIX}/media/materials/m1`);
  });

  it('never exposes the storage key', () => {
    const out = withVideoStream({ id: 'm1', videoKey: KEY, title: 'x' });
    expect(out).toEqual({ id: 'm1', title: 'x', videoStreamUrl: '/api/v1/media/materials/m1' });
    expect(JSON.stringify(out)).not.toContain('videos/');
    expect(withVideoStream({ id: 'm2', videoKey: null })).toEqual({
      id: 'm2',
      videoStreamUrl: null,
    });
  });
});

describe('MediaService (access check on every request)', () => {
  let mock: MockPrisma;
  let svc: MediaService;
  let jwt: JwtService;
  let state: {
    assertEnrolled: ReturnType<typeof vi.fn>;
    load: ReturnType<typeof vi.fn>;
    assertLessonOpen: ReturnType<typeof vi.fn>;
  };
  const student: AuthPrincipal = { id: 'u1', role: Role.STUDENT, sessionId: 's1' };

  const material = (over: Partial<{ isPreview: boolean; isPublished: boolean }> = {}) => ({
    videoKey: KEY,
    lesson: {
      id: 'l1',
      isPublished: over.isPublished ?? true,
      isPreview: over.isPreview ?? false,
      module: {
        courseId: 'c1',
        course: { status: CourseStatus.PUBLISHED, visibility: CourseVisibility.PUBLIC },
      },
    },
  });
  const session = (over: Record<string, unknown> = {}) => ({
    userId: 'u1',
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    user: { role: Role.STUDENT, isActive: true },
    ...over,
  });

  beforeEach(async () => {
    const m = createMockPrisma();
    mock = m.mock;
    jwt = new JwtService();
    state = {
      assertEnrolled: vi.fn(async () => undefined),
      load: vi.fn(async () => ({})),
      assertLessonOpen: vi.fn(),
    };
    const storage = new MemoryStorageService();
    await storage.put(KEY, Buffer.from('0123456789'), 'video/mp4');
    svc = new MediaService(m.prisma, jwt, config, state as unknown as CourseStateService, storage);
    mock.lessonMaterial.findUnique.mockResolvedValue(material());
    mock.session.findUnique.mockResolvedValue(session());
  });

  it('an enrolled student with the lesson open may watch; size comes from storage', async () => {
    const { token } = await svc.issue(student);
    const video = await svc.authorize(token, 'm1');
    expect(video).toEqual({ key: KEY, info: { size: 10, contentType: 'video/mp4' } });
    expect(state.assertEnrolled).toHaveBeenCalledWith('u1', 'c1');
    expect(state.assertLessonOpen).toHaveBeenCalledWith({}, 'l1');
  });

  it('401 without a cookie, with garbage, or with an access token instead of a media token', async () => {
    expect(await codeOf(svc.authorize(undefined, 'm1'))).toEqual({
      code: ErrorCode.UNAUTHORIZED,
      status: 401,
    });
    expect((await codeOf(svc.authorize('x.y.z', 'm1'))).status).toBe(401);
    const accessToken = await jwt.signAsync(
      { sub: 'u1', role: Role.STUDENT, sid: 's1' },
      { secret: config.env.JWT_ACCESS_SECRET, algorithm: 'HS256', expiresIn: 900 },
    );
    expect((await codeOf(svc.authorize(accessToken, 'm1'))).status).toBe(401);
  });

  it('401 for an expired media token', async () => {
    vi.useFakeTimers();
    try {
      const { token } = await svc.issue(student);
      vi.setSystemTime(Date.now() + 16 * 60 * 1000);
      expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it('401 after logout (session revoked) and 403 for a blocked account', async () => {
    const { token } = await svc.issue(student);
    mock.session.findUnique.mockResolvedValueOnce(session({ revokedAt: new Date() }));
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(401);
    mock.session.findUnique.mockResolvedValueOnce(
      session({ user: { role: Role.STUDENT, isActive: false } }),
    );
    expect(await codeOf(svc.authorize(token, 'm1'))).toEqual({
      code: ErrorCode.ACCOUNT_DISABLED,
      status: 403,
    });
  });

  it('a token is bound to its own user: a session of someone else is refused', async () => {
    const { token } = await svc.issue(student);
    mock.session.findUnique.mockResolvedValueOnce(session({ userId: 'other' }));
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(401);
  });

  it('403 when not enrolled (or access revoked) and when the lesson is locked', async () => {
    const { token } = await svc.issue(student);
    state.assertEnrolled.mockRejectedValueOnce(AppException.forbidden(ErrorCode.NOT_ENROLLED));
    expect((await codeOf(svc.authorize(token, 'm1'))).code).toBe(ErrorCode.NOT_ENROLLED);
    state.assertLessonOpen.mockImplementationOnce(() => {
      throw AppException.forbidden(ErrorCode.LESSON_LOCKED);
    });
    expect((await codeOf(svc.authorize(token, 'm1'))).code).toBe(ErrorCode.LESSON_LOCKED);
  });

  it('404 for a student on an unpublished lesson, a material without video, or a missing file', async () => {
    const { token } = await svc.issue(student);
    mock.lessonMaterial.findUnique.mockResolvedValueOnce(material({ isPublished: false }));
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(404);
    mock.lessonMaterial.findUnique.mockResolvedValueOnce({ ...material(), videoKey: null });
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(404);
    mock.lessonMaterial.findUnique.mockResolvedValueOnce(null);
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(404);
    mock.lessonMaterial.findUnique.mockResolvedValueOnce({
      ...material(),
      videoKey: 'videos/2026/12/ffffffffffffffffffffffffffffffff.mp4',
    });
    expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(404);
  });

  it('staff may watch any video, even of an unpublished lesson, without enrolment', async () => {
    const { token } = await svc.issue({ id: 'a1', role: Role.ADMIN, sessionId: 's9' });
    mock.lessonMaterial.findUnique.mockResolvedValueOnce(material({ isPublished: false }));
    mock.session.findUnique.mockResolvedValueOnce(
      session({ userId: 'a1', user: { role: Role.CONTENT_MANAGER, isActive: true } }),
    );
    await expect(svc.authorize(token, 'm1')).resolves.toMatchObject({ key: KEY });
    expect(state.assertEnrolled).not.toHaveBeenCalled();
  });

  it('videos of published free-preview lessons play without signing in', async () => {
    mock.lessonMaterial.findUnique.mockResolvedValueOnce(material({ isPreview: true }));
    await expect(svc.authorize(undefined, 'm1')).resolves.toMatchObject({ key: KEY });
    // ...but not while the preview lesson is unpublished.
    mock.lessonMaterial.findUnique.mockResolvedValueOnce(
      material({ isPreview: true, isPublished: false }),
    );
    expect((await codeOf(svc.authorize(undefined, 'm1'))).status).toBe(401);
  });

  it('remembers an allowed pair for 15 s, then checks again', async () => {
    vi.useFakeTimers();
    try {
      const { token } = await svc.issue(student);
      await svc.authorize(token, 'm1');
      await svc.authorize(token, 'm1');
      expect(mock.session.findUnique).toHaveBeenCalledTimes(1);
      vi.setSystemTime(Date.now() + 16_000);
      mock.session.findUnique.mockResolvedValueOnce(session({ revokedAt: new Date() }));
      expect((await codeOf(svc.authorize(token, 'm1'))).status).toBe(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it('denials are not cached', async () => {
    const { token } = await svc.issue(student);
    state.assertEnrolled.mockRejectedValueOnce(AppException.forbidden(ErrorCode.NOT_ENROLLED));
    await codeOf(svc.authorize(token, 'm1'));
    await expect(svc.authorize(token, 'm1')).resolves.toMatchObject({ key: KEY });
  });
});
