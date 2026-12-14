/**
 * Private lesson videos: an admin uploads a video (private storage), attaches it to a lesson,
 * and only students who may open that lesson can stream it — checked on every request with the
 * httpOnly media cookie. A copied link alone, another account, a revoked access or a logged-out
 * session get nothing. Uses the seeded demo course and removes everything it creates.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EnrollmentSource, Role, VIDEO_KEY_RE } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_COURSE } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { renditionKeyFor, StorageService } from '../src/modules/files/storage/storage.service';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `med${Date.now()}`;
const PASSWORD = 'Parol12345!';
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.from('0123456789abcdefghijklmnopqrstuvwxyz'),
]);

describe.skipIf(!hasDb)('private lesson video e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  let courseId = '';
  let lessonId = '';
  let wasPreview = false;
  let materialId = '';
  let streamUrl = '';
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const login = async (name: string, role: Role = Role.STUDENT) => {
    const body = await createUserAndLogin(app, http, prisma, {
      fullName: `Media ${name}`,
      email: `${name}.${RUN}@test.onlinedars.uz`,
      password: PASSWORD,
      role,
    });
    tokens[name] = body.accessToken;
    ids[name] = body.user.id;
  };
  const bearer = (name: string) => ({ Authorization: `Bearer ${tokens[name]}` });
  const enrol = (name: string) =>
    prisma.enrollment.create({
      data: { userId: ids[name]!, courseId, source: EnrollmentSource.ADMIN },
    });
  /** Calls POST /media/session and returns the `od_media=…` cookie pair. */
  const mediaCookie = async (name: string): Promise<string> => {
    const res = await http.post('/api/v1/media/session').set(bearer(name)).expect(200);
    const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const cookie = raw.find((c) => c.startsWith('od_media='));
    expect(cookie).toBeDefined();
    return cookie!.split(';')[0]!;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());

    const course = await prisma.course.findUniqueOrThrow({
      where: { slug: DEMO_COURSE.slug },
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: { lessons: { orderBy: { position: 'asc' } } },
        },
      },
    });
    courseId = course.id;
    // The first lesson is always open (no sequential lock); make it a normal (non-preview) lesson.
    const first = course.modules[0]!.lessons[0]!;
    lessonId = first.id;
    wasPreview = first.isPreview;
    await prisma.lesson.update({ where: { id: lessonId }, data: { isPreview: false } });

    await login('admin', Role.ADMIN);
    await login('student');
    await login('outsider');
    await login('revoked');
    await login('leaver');
    await enrol('student');
    await enrol('revoked');
    await enrol('leaver');
  });

  afterAll(async () => {
    if (materialId) await prisma.lessonMaterial.deleteMany({ where: { id: materialId } });
    if (lessonId) {
      await prisma.lesson.update({ where: { id: lessonId }, data: { isPreview: wasPreview } });
    }
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('admin uploads a video to private storage and attaches it to a lesson', async () => {
    await http
      .post('/api/v1/admin/files/video')
      .set(bearer('student'))
      .attach('file', MP4, { filename: 'dars.mp4', contentType: 'video/mp4' })
      .expect(403);
    await http
      .post('/api/v1/admin/files/video')
      .set(bearer('admin'))
      .attach('file', Buffer.from('<html>'), { filename: 'x.mp4', contentType: 'video/mp4' })
      .expect(400);

    const up = await http
      .post('/api/v1/admin/files/video')
      .set(bearer('admin'))
      .attach('file', MP4, { filename: 'dars.mp4', contentType: 'video/mp4' })
      .expect(201);
    expect(up.body.key).toMatch(VIDEO_KEY_RE);
    expect(up.body).not.toHaveProperty('url');

    const created = await http
      .post(`/api/v1/admin/lessons/${lessonId}/materials`)
      .set(bearer('admin'))
      .send({
        type: 'VIDEO',
        title: 'Yopiq video',
        videoKey: up.body.key,
        mimeType: up.body.mimeType,
        sizeBytes: up.body.sizeBytes,
      })
      .expect(201);
    materialId = created.body.id;
    expect(created.body.videoKey).toBe(up.body.key);
    streamUrl = created.body.videoStreamUrl;
    expect(streamUrl).toBe(`/api/v1/media/materials/${materialId}`);

    // A key that is not a private video key is refused.
    await http
      .patch(`/api/v1/admin/materials/${materialId}`)
      .set(bearer('admin'))
      .send({ videoKey: 'uploads/2026/12/0123456789abcdef0123456789abcdef.png' })
      .expect(400);
  });

  it('a public intro video gets a URL anyone can play and seek', async () => {
    await http
      .post('/api/v1/admin/files/video?visibility=public')
      .set(bearer('student'))
      .attach('file', MP4, { filename: 'intro.mp4', contentType: 'video/mp4' })
      .expect(403);
    const up = await http
      .post('/api/v1/admin/files/video?visibility=public')
      .set(bearer('admin'))
      .attach('file', MP4, { filename: 'intro.mp4', contentType: 'video/mp4' })
      .expect(201);
    expect(up.body.key).toMatch(/^uploads\//);
    expect(up.body.url.endsWith(up.body.key.replace('uploads/', ''))).toBe(true);

    // The API serves the file itself only with the local / memory storage drivers.
    const path = `/api/v1/files/${up.body.key.replace('uploads/', '')}`;
    if (process.env.STORAGE_DRIVER === 's3') return;
    const full = await http.get(path).expect(200);
    expect(full.headers['content-type']).toBe('video/mp4');
    expect(full.headers['content-disposition']).toBe('inline');
    expect(full.headers['accept-ranges']).toBe('bytes');
    const part = await http.get(path).set('Range', 'bytes=4-11').expect(206);
    expect(part.headers['content-range']).toBe(`bytes 4-11/${MP4.length}`);
    await http.get(path).set('Range', 'bytes=99999-').expect(416);
  });

  it('the student sees a stream URL, never the storage key', async () => {
    const res = await http.get(`/api/v1/me/lessons/${lessonId}`).set(bearer('student')).expect(200);
    const m = (res.body.materials as { id: string; videoStreamUrl: string | null }[]).find(
      (x) => x.id === materialId,
    );
    expect(m?.videoStreamUrl).toBe(streamUrl);
    expect(JSON.stringify(res.body)).not.toContain('videos/');
  });

  it('the link alone plays nothing; the public file route does not serve videos', async () => {
    await http.get(streamUrl).expect(401);
    await http.get(streamUrl).set(bearer('student')).expect(401);
    const key = (await prisma.lessonMaterial.findUniqueOrThrow({ where: { id: materialId } }))
      .videoKey!;
    await http.get(`/api/v1/files/${key.replace(/^videos\//, '')}`).expect(404);
  });

  it('the media cookie is httpOnly, strict, scoped to /api/v1/media and short-lived', async () => {
    const res = await http.post('/api/v1/media/session').set(bearer('student')).expect(200);
    expect(res.body.renewAfterSeconds).toBe(600);
    const cookie = ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('od_media='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/media/);
    expect(cookie).toMatch(/Max-Age=900/);
    await http.post('/api/v1/media/session').expect(401);
  });

  it('an enrolled student streams the video, with byte ranges for seeking', async () => {
    const cookie = await mediaCookie('student');
    const full = await http
      .get(streamUrl)
      .set('Cookie', cookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(full.headers['content-type']).toBe('video/mp4');
    expect(full.headers['accept-ranges']).toBe('bytes');
    expect(full.headers['cache-control']).toBe('private, no-store');
    expect((full.body as Buffer).equals(MP4)).toBe(true);

    const part = await http
      .get(streamUrl)
      .set('Cookie', cookie)
      .set('Range', 'bytes=4-7')
      .expect(206);
    expect(part.headers['content-range']).toBe(`bytes 4-7/${MP4.length}`);
    expect(part.headers['content-length']).toBe('4');

    await http.get(streamUrl).set('Cookie', cookie).set('Range', 'bytes=9999-').expect(416);
  });

  it('lists the qualities and streams one, with the same access check', async () => {
    const cookie = await mediaCookie('student');
    await http.get(`${streamUrl}/video`).expect(401);
    await http
      .get(`${streamUrl}/video`)
      .set('Cookie', await mediaCookie('outsider'))
      .expect(403);
    // The test video is only a file header, so nothing can be made from it.
    const before = await http.get(`${streamUrl}/video`).set('Cookie', cookie).expect(200);
    expect(before.body).toMatchObject({ source: null, qualities: [] });
    await http.get(`${streamUrl}?q=480`).set('Cookie', cookie).expect(404);

    const material = await prisma.lessonMaterial.findUniqueOrThrow({ where: { id: materialId } });
    const videoKey = material.videoKey!;
    const ready = { sourceQuality: 1080, qualities: [480], processedAt: new Date() };
    await app
      .get(StorageService)
      .put(renditionKeyFor(videoKey, 480), Buffer.from('small copy'), 'video/mp4');
    await prisma.videoAsset.upsert({
      where: { videoKey },
      create: { videoKey, ...ready },
      update: ready,
    });
    const after = await http.get(`${streamUrl}/video`).set('Cookie', cookie).expect(200);
    expect(after.body).toEqual({ source: 1080, qualities: [480], state: 'READY' });
    const copy = await http
      .get(`${streamUrl}?q=480`)
      .set('Cookie', cookie)
      .set('Range', 'bytes=0-4')
      .expect(206);
    expect(copy.headers['content-range']).toBe('bytes 0-4/10');
    await http.get(`${streamUrl}?q=480`).expect(401);
    await prisma.videoAsset.delete({ where: { videoKey } });
  });

  it('another account cannot watch, even with its own valid cookie', async () => {
    await http
      .get(streamUrl)
      .set('Cookie', await mediaCookie('outsider'))
      .expect(403);
  });

  it('revoked access stops playback', async () => {
    const cookie = await mediaCookie('revoked');
    await http
      .delete(`/api/v1/admin/students/${ids.revoked}/enrollments/${courseId}`)
      .set(bearer('admin'))
      .expect(204);
    await http.get(streamUrl).set('Cookie', cookie).expect(403);
  });

  it('logging out ends the media cookie too', async () => {
    const cookie = await mediaCookie('leaver');
    const loginRes = await http
      .post('/api/v1/auth/login')
      .send({ login: `leaver.${RUN}@test.onlinedars.uz`, password: PASSWORD })
      .expect(200);
    // Revoke every session of the user (what logout / a password reset does).
    await prisma.session.updateMany({
      where: { userId: ids.leaver },
      data: { revokedAt: new Date() },
    });
    expect(loginRes.body.accessToken).toBeTruthy();
    await http.get(streamUrl).set('Cookie', cookie).expect(401);
  });

  it('a free-preview lesson video plays without signing in', async () => {
    await prisma.lesson.update({ where: { id: lessonId }, data: { isPreview: true } });
    try {
      await http.get(streamUrl).set('Range', 'bytes=0-3').expect(206);
    } finally {
      await prisma.lesson.update({ where: { id: lessonId }, data: { isPreview: false } });
    }
    await http.get(streamUrl).expect(401);
  });

  it('a lesson file opens inside the platform for enrolled students only', async () => {
    const up = await http
      .post('/api/v1/admin/files')
      .set(bearer('admin'))
      .attach('file', Buffer.from('%PDF-1.7 dars'), {
        filename: 'dars.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const created = await http
      .post(`/api/v1/admin/lessons/${lessonId}/materials`)
      .set(bearer('admin'))
      .send({ type: 'FILE', title: 'Konspekt', fileUrl: up.body.url, mimeType: 'application/pdf' })
      .expect(201);
    try {
      const lesson = await http
        .get(`/api/v1/me/lessons/${lessonId}`)
        .set(bearer('student'))
        .expect(200);
      const material = (lesson.body.materials as { id: string; documentUrl: string | null }[]).find(
        (m) => m.id === created.body.id,
      );
      const url = `/api/v1/media/materials/${created.body.id}/document`;
      expect(material?.documentUrl).toBe(url);

      const cookie = await mediaCookie('student');
      const status = await http.get(`${url}/status`).set('Cookie', cookie).expect(200);
      expect(status.body).toEqual({ state: 'READY', kind: 'PDF' });
      const file = await http.get(url).set('Cookie', cookie).expect(200);
      expect(file.headers['content-type']).toBe('application/pdf');
      // Shown in the page, not saved to the student's computer.
      expect(file.headers['content-disposition']).toBe('inline');
      await http.get(url).set('Cookie', cookie).set('Range', 'bytes=0-3').expect(206);

      await http.get(url).expect(401);
      const outsider = await mediaCookie('outsider');
      await http.get(url).set('Cookie', outsider).expect(403);
      await http.get(`${url}/status`).set('Cookie', outsider).expect(403);
    } finally {
      await prisma.lessonMaterial.deleteMany({ where: { id: created.body.id } });
    }
  });

  it('staff can watch for checking content', async () => {
    await http
      .get(streamUrl)
      .set('Cookie', await mediaCookie('admin'))
      .expect(200);
  });
});
