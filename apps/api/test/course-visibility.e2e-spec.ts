/**
 * Public and private courses. A private course is invisible to everyone (catalog, course page,
 * free preview, direction counter, access requests) except the students an admin gave access to,
 * who study it like any other course.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CourseStatus, CourseVisibility, ErrorCode, QuestionType, Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `vis${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('course visibility e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  let courseId = '';
  let directionId = '';
  let lessonId = '';
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const catalog = async () =>
    (await http.get(`/api/v1/courses?search=${RUN}`).expect(200)).body.items as { id: string }[];
  const setVisibility = (visibility: CourseVisibility) =>
    http.patch(`/api/v1/admin/courses/${courseId}`).set(auth('admin')).send({ visibility });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    for (const [who, role] of [
      ['admin', Role.ADMIN],
      ['chosen', Role.STUDENT],
      ['other', Role.STUDENT],
    ] as const) {
      const body = await createUserAndLogin(app, http, prisma, {
        fullName: `Visibility ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: PASSWORD,
        role,
      });
      ids[who] = body.user.id;
      tokens[who] = body.accessToken;
    }
    directionId = (await prisma.direction.create({ data: { slug: RUN, name: RUN } })).id;

    const created = await http
      .post('/api/v1/admin/courses')
      .set(auth('admin'))
      .send({ title: `Kurs ${RUN}`, slug: RUN, directionId, visibility: 'PRIVATE' })
      .expect(201);
    expect(created.body.visibility).toBe(CourseVisibility.PRIVATE);
    courseId = created.body.id;
    const module = await prisma.module.create({
      data: {
        courseId,
        title: 'Modul',
        position: 1,
        lessons: {
          create: {
            title: 'Dars',
            position: 1,
            isPreview: true,
            // Publishing needs 4 practices x 6 questions (checked in the database too).
            practices: {
              create: [1, 2, 3, 4].map((p) => ({
                title: `Amaliyot ${p}`,
                position: p,
                questions: {
                  create: [1, 2, 3, 4, 5, 6].map((q) => ({
                    type: QuestionType.TRUE_FALSE,
                    prompt: `Savol ${q}`,
                    position: q,
                  })),
                },
              })),
            },
          },
        },
      },
      include: { lessons: true },
    });
    lessonId = module.lessons[0]!.id;
    await prisma.lesson.update({ where: { id: lessonId }, data: { isPublished: true } });
    await prisma.course.update({
      where: { id: courseId },
      data: { status: CourseStatus.PUBLISHED },
    });
  });

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.course.deleteMany({ where: { slug: { startsWith: RUN } } });
    await prisma.direction.deleteMany({ where: { slug: RUN } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('a course is public unless the admin says otherwise', async () => {
    const res = await http
      .post('/api/v1/admin/courses')
      .set(auth('admin'))
      .send({ title: `Ochiq ${RUN}`, slug: `${RUN}-open` })
      .expect(201);
    expect(res.body.visibility).toBe(CourseVisibility.PUBLIC);
  });

  it('a private course is nowhere in public and cannot be requested', async () => {
    expect(await catalog()).toEqual([]);
    for (const key of [RUN, courseId]) {
      await http.get(`/api/v1/courses/${key}`).expect(404);
      await http.get(`/api/v1/courses/${key}/lessons/${lessonId}/preview`).expect(404);
    }
    const directions = (await http.get('/api/v1/directions?pageSize=100').expect(200)).body
      .items as { id: string; courseCount: number }[];
    expect(directions.find((d) => d.id === directionId)?.courseCount ?? 0).toBe(0);
    const res = await http
      .post('/api/v1/access-requests')
      .set(auth('other'))
      .send({ courseId })
      .expect(404);
    expect(res.body.code).toBe(ErrorCode.NOT_FOUND);
    await http.get(`/api/v1/me/courses/${courseId}`).set(auth('other')).expect(403);
  });

  it('the student an admin gave access to studies it without a request', async () => {
    await http
      .post(`/api/v1/admin/students/${ids.chosen}/enrollments`)
      .set(auth('admin'))
      .send({ courseId })
      .expect(201);
    const mine = await http.get('/api/v1/me/courses').set(auth('chosen')).expect(200);
    expect((mine.body.items as { id: string }[]).map((c) => c.id)).toEqual([courseId]);
    await http.get(`/api/v1/me/courses/${courseId}`).set(auth('chosen')).expect(200);
    await http.get(`/api/v1/me/lessons/${lessonId}`).set(auth('chosen')).expect(200);
    expect((await http.get('/api/v1/me/courses').set(auth('other'))).body.items).toEqual([]);
  });

  it('turned public, everyone sees the modules but not the materials, and can ask', async () => {
    await setVisibility(CourseVisibility.PUBLIC).expect(200);
    expect((await catalog()).map((c) => c.id)).toContain(courseId);
    const page = await http.get(`/api/v1/courses/${RUN}`).expect(200);
    expect(page.body).toMatchObject({ moduleCount: 1, modules: [{ title: 'Modul' }] });
    await http.get(`/api/v1/me/lessons/${lessonId}`).set(auth('other')).expect(403);
    const asked = await http
      .post('/api/v1/access-requests')
      .set(auth('other'))
      .send({ courseId })
      .expect(201);
    expect(asked.body.courseListed).toBe(true);

    // Private again: the open request stays for the admin, but its course page is gone.
    await setVisibility(CourseVisibility.PRIVATE).expect(200);
    const own = await http.get('/api/v1/me/access-requests').set(auth('other')).expect(200);
    expect(own.body[0]).toMatchObject({ courseId, status: 'PENDING', courseListed: false });
  });

  it('admins filter the course list by visibility', async () => {
    const list = async (v: string) =>
      (
        await http
          .get(`/api/v1/admin/courses?search=${RUN}&visibility=${v}`)
          .set(auth('admin'))
          .expect(200)
      ).body.items as { slug: string }[];
    expect((await list('PRIVATE')).map((c) => c.slug)).toEqual([RUN]);
    expect((await list('PUBLIC')).map((c) => c.slug)).toEqual([`${RUN}-open`]);
  });
});
