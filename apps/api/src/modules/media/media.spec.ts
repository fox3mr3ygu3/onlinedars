import { JwtService } from '@nestjs/jwt';
import {
  type AuthPrincipal,
  CourseStatus,
  CourseVisibility,
  DocumentState,
  ErrorCode,
  Role,
} from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { API_PREFIX } from '../../bootstrap';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config';
import { parseEnv } from '../../config/env';
import { MemoryStorageService } from '../files/storage/memory-storage.service';
import type { DocumentPreviewQueue } from '../../jobs/document-preview.queue';
import type { VideoQualityQueue } from '../../jobs/video-quality.queue';
import { renditionKeyFor } from '../files/storage/storage.service';
import type { CourseStateService } from '../progress/course-state.service';
import { createMockPrisma, type MockPrisma } from '../progress/testing/mock-prisma';
import { MEDIA_PATH, mediaStreamUrl, toMaterialView, uploadKeyOf } from './media-url';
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

const FILE = 'uploads/2026/12/0123456789abcdef0123456789abcdef';
const fileUrl = (ext: string) =>
  `https://x.uz/api/v1/files/2026/12/0123456789abcdef0123456789abcdef.${ext}`;

describe('documentUrl (files opened inside the platform)', () => {
  const view = (type: string, url: string | null) =>
    toMaterialView({ id: 'm1', type, fileUrl: url }).documentUrl;

  it.each(['pdf', 'pptx', 'docx', 'xls', 'txt', 'csv', 'jpg'])('.%s can be shown', (ext) => {
    expect(view('FILE', fileUrl(ext))).toBe('/api/v1/media/materials/m1/document');
  });

  it('archives, links to other sites and other material types can not', () => {
    expect(view('FILE', fileUrl('zip'))).toBeNull();
    expect(view('FILE', 'https://example.com/kitob.pdf')).toBeNull();
    expect(view('FILE', null)).toBeNull();
    expect(view('IMAGE', fileUrl('png'))).toBeNull();
  });

  it('the stored key wins over the link', () => {
    expect(uploadKeyOf({ fileKey: `${FILE}.pdf`, fileUrl: 'https://cdn/x.pdf' })).toBe(
      `${FILE}.pdf`,
    );
    expect(uploadKeyOf({ fileKey: '../../etc/passwd', fileUrl: null })).toBeNull();
  });
});

describe('media URLs', () => {
  it('the media path sits under the API prefix', () => {
    expect(MEDIA_PATH).toBe(`/${API_PREFIX}/media`);
    expect(mediaStreamUrl('m1')).toBe(`/${API_PREFIX}/media/materials/m1`);
  });

  it('never exposes the storage key', () => {
    const row = { id: 'm1', type: 'VIDEO', videoKey: KEY, title: 'x' };
    const out = toMaterialView(row);
    expect(out).toEqual({
      id: 'm1',
      type: 'VIDEO',
      title: 'x',
      videoStreamUrl: '/api/v1/media/materials/m1',
      documentUrl: null,
    });
    expect(JSON.stringify(out)).not.toContain('videos/');
    expect(toMaterialView({ id: 'm2', type: 'TEXT', videoKey: null })).toEqual({
      id: 'm2',
      type: 'TEXT',
      videoStreamUrl: null,
      documentUrl: null,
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
  let storage: MemoryStorageService;
  let previews: { request: ReturnType<typeof vi.fn> };
  let qualities: { request: ReturnType<typeof vi.fn> };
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
    storage = new MemoryStorageService();
    previews = { request: vi.fn(async () => DocumentState.PREPARING) };
    qualities = { request: vi.fn(async () => DocumentState.PREPARING) };
    await storage.put(KEY, Buffer.from('0123456789'), 'video/mp4');
    svc = new MediaService(
      m.prisma,
      jwt,
      config,
      state as unknown as CourseStateService,
      storage,
      previews as unknown as DocumentPreviewQueue,
      qualities as unknown as VideoQualityQueue,
    );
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

  describe('qualities', () => {
    const COPY = renditionKeyFor(KEY, 480);
    const asset = (change = {}) =>
      mock.videoAsset.findUnique.mockResolvedValue({
        videoKey: KEY,
        sourceQuality: 720,
        qualities: [480],
        processedAt: new Date(),
        ...change,
      });

    it('plays a copy that is ready, after the same access check', async () => {
      asset();
      await storage.put(COPY, Buffer.from('small'), 'video/mp4');
      const { token } = await svc.issue(student);
      expect(await svc.authorize(token, 'm1', '480')).toMatchObject({ key: COPY });
      expect(state.assertLessonOpen).toHaveBeenCalled();
      expect((await codeOf(svc.authorize(undefined, 'm1', '480'))).status).toBe(401);
    });

    it('404 for a copy that is still being written and for unknown sizes', async () => {
      asset({ qualities: [] });
      await storage.put(COPY, Buffer.from('half'), 'video/mp4');
      const { token } = await svc.issue(student);
      for (const q of ['480', '999', '../x', 'abc']) {
        expect((await codeOf(svc.authorize(token, 'm1', q))).status).toBe(404);
      }
    });

    it('lists what is ready; starts the work for a video uploaded earlier', async () => {
      const { token } = await svc.issue(student);
      expect(await svc.videoStatus(token, 'm1')).toEqual({
        source: null,
        qualities: [],
        state: DocumentState.PREPARING,
      });
      expect(qualities.request).toHaveBeenCalledWith(KEY);
      qualities.request.mockClear();
      asset();
      await storage.put(COPY, Buffer.from('small'), 'video/mp4');
      expect(await svc.videoStatus(token, 'm1')).toEqual({
        source: 720,
        qualities: [480],
        state: DocumentState.READY,
      });
      expect(qualities.request).not.toHaveBeenCalled();
      expect((await codeOf(svc.videoStatus(undefined, 'm1'))).status).toBe(401);
    });

    it('makes lost copies again (they are not in the backups)', async () => {
      asset();
      const { token } = await svc.issue(student);
      expect(await svc.videoStatus(token, 'm1')).toMatchObject({
        qualities: [],
        state: DocumentState.PREPARING,
      });
      expect(mock.videoAsset.deleteMany).toHaveBeenCalledWith({ where: { videoKey: KEY } });
      expect(qualities.request).toHaveBeenCalledWith(KEY);
    });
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

  describe('lesson files', () => {
    const PDF_KEY = `${FILE}.pdf`;
    const PPTX_KEY = `${FILE}.pptx`;
    const PREVIEW_KEY = 'previews/2026/12/0123456789abcdef0123456789abcdef.pdf';
    const fileMaterial = (key: string) => ({
      ...material(),
      type: 'FILE',
      videoKey: null,
      fileKey: key,
      fileUrl: null,
    });
    let token: string;

    beforeEach(async () => {
      token = (await svc.issue(student)).token;
    });

    it('a PDF is ready at once and is served as it is', async () => {
      await storage.put(PDF_KEY, Buffer.from('%PDF-1.7'), 'application/pdf');
      mock.lessonMaterial.findUnique.mockResolvedValue(fileMaterial(PDF_KEY));
      expect(await svc.documentStatus(token, 'm1')).toEqual({ state: 'READY', kind: 'PDF' });
      expect((await svc.authorizeDocument(token, 'm1')).key).toBe(PDF_KEY);
      expect(previews.request).not.toHaveBeenCalled();
    });

    it('an Office file is converted first, then its PDF is served', async () => {
      await storage.put(PPTX_KEY, Buffer.from('PK'), 'application/vnd.ms-powerpoint');
      mock.lessonMaterial.findUnique.mockResolvedValue(fileMaterial(PPTX_KEY));
      expect(await svc.documentStatus(token, 'm1')).toEqual({ state: 'PREPARING', kind: 'PDF' });
      expect(previews.request).toHaveBeenCalledWith(PPTX_KEY);
      expect((await codeOf(svc.authorizeDocument(token, 'm1'))).status).toBe(404);

      previews.request.mockResolvedValueOnce(DocumentState.FAILED);
      expect((await svc.documentStatus(token, 'm1')).state).toBe('FAILED');

      await storage.put(PREVIEW_KEY, Buffer.from('%PDF-1.7'), 'application/pdf');
      expect((await svc.documentStatus(token, 'm1')).state).toBe('READY');
      expect((await svc.authorizeDocument(token, 'm1')).key).toBe(PREVIEW_KEY);
    });

    it('has the same access checks as a video', async () => {
      await storage.put(PDF_KEY, Buffer.from('%PDF-1.7'), 'application/pdf');
      mock.lessonMaterial.findUnique.mockResolvedValue(fileMaterial(PDF_KEY));
      expect((await codeOf(svc.authorizeDocument(undefined, 'm1'))).status).toBe(401);
      expect((await codeOf(svc.documentStatus(undefined, 'm1'))).status).toBe(401);
      state.assertEnrolled.mockRejectedValue(AppException.forbidden(ErrorCode.NOT_ENROLLED));
      expect((await codeOf(svc.authorizeDocument(token, 'm1'))).code).toBe(ErrorCode.NOT_ENROLLED);
    });

    it('404 for an archive, a missing file, and a video asked for as a document', async () => {
      mock.lessonMaterial.findUnique.mockResolvedValueOnce(fileMaterial(`${FILE}.zip`));
      expect((await codeOf(svc.documentStatus(token, 'm1'))).status).toBe(404);
      mock.lessonMaterial.findUnique.mockResolvedValueOnce(fileMaterial(PPTX_KEY));
      expect((await codeOf(svc.documentStatus(token, 'm1'))).status).toBe(404);
      mock.lessonMaterial.findUnique.mockResolvedValueOnce({ ...material(), type: 'VIDEO' });
      expect((await codeOf(svc.authorizeDocument(token, 'm1'))).status).toBe(404);
    });
  });

  it('a free preview of a private course is not public', async () => {
    const m = material({ isPreview: true });
    m.lesson.module.course.visibility = CourseVisibility.PRIVATE as never;
    mock.lessonMaterial.findUnique.mockResolvedValue(m);
    expect((await codeOf(svc.authorize(undefined, 'm1'))).status).toBe(401);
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
