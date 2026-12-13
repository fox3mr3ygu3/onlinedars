/**
 * API e2e for optional tests and for growing a published course: a lesson without a test, a test
 * at the end of a module that must be finished to go on, and lessons added while a student is
 * already learning. Needs a migrated Postgres at DATABASE_URL; skipped when it is not set.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ErrorCode, Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `opt${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('optional tests e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens = { manager: '', student: '' };
  let studentId = '';
  let courseId = '';
  let m1 = '';
  let m2 = '';
  let a = '';
  let b = '';

  const call = async (
    who: keyof typeof tokens,
    method: 'get' | 'post' | 'delete',
    path: string,
    status: number,
    body?: object,
  ) => {
    const req = http[method](`/api/v1${path}`).set({ Authorization: `Bearer ${tokens[who]}` });
    return (await (body ? req.send(body) : req).expect(status)).body;
  };
  const admin = (path: string, body?: object, status = 201) =>
    call('manager', 'post', `/admin${path}`, status, body);
  const tree = () => call('student', 'get', `/me/courses/${courseId}`, 200);
  const view = (lessonId: string) => call('student', 'post', `/me/lessons/${lessonId}/viewed`, 200);
  const addLesson = async (moduleId: string, title: string): Promise<string> => {
    const { id } = await admin(`/modules/${moduleId}/lessons`, { title });
    await admin(`/lessons/${id}/publish`, undefined, 200);
    return id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    for (const [who, role] of [
      ['manager', Role.CONTENT_MANAGER],
      ['student', Role.STUDENT],
    ] as const) {
      const login = await createUserAndLogin(app, http, prisma, {
        fullName: `Optional ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: PASSWORD,
        role,
      });
      tokens[who] = login.accessToken;
      if (who === 'student') studentId = login.user.id;
    }
    courseId = (await admin('/courses', { slug: RUN, title: `Kurs ${RUN}` })).id;
    m1 = (await admin(`/courses/${courseId}/modules`, { title: 'Birinchi modul' })).id;
    m2 = (await admin(`/courses/${courseId}/modules`, { title: 'Ikkinchi modul' })).id;
    a = await addLesson(m1, 'Dars A');
    b = await addLesson(m2, 'Dars B');
    await admin(`/modules/${m2}/lessons`, { title: 'Qoralama' });
    await admin(`/courses/${courseId}/status`, { status: 'PUBLISHED' }, 200);
    await prisma.enrollment.create({ data: { userId: studentId, courseId, source: 'ADMIN' } });
  });

  afterAll(async () => {
    await prisma.course.deleteMany({ where: { slug: RUN } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('builds a module test; it is not shown until it is switched on', async () => {
    for (let p = 1; p <= 4; p++) {
      const practice = await admin(`/modules/${m1}/practices`, { title: `Amaliyot ${p}` });
      expect(practice).toMatchObject({ lessonId: null, moduleId: m1, position: p });
      for (let q = 1; q <= 6; q++) {
        await admin(`/practices/${practice.id}/questions`, {
          type: 'TRUE_FALSE',
          prompt: `Savol ${q}`,
          options: [{ text: 'Ha', isCorrect: true }, { text: "Yo'q" }],
        });
      }
    }
    const fifth = await admin(`/modules/${m1}/practices`, { title: 'Amaliyot 5' }, 409);
    expect(fifth.code).toBe(ErrorCode.LESSON_PRACTICE_LIMIT);
    expect((await tree()).modules[0].test).toBeNull();
    await call('student', 'get', `/me/modules/${m1}/test`, 404);
    const on = await admin(`/modules/${m1}/test`, { enabled: true }, 200);
    expect(on).toMatchObject({ moduleId: m1, testEnabled: true, totalQuestions: 24 });
    await call('student', 'post', `/admin/modules/${m1}/test`, 403, { enabled: false });
  });

  it('a lesson without a test is complete once viewed; then the module test comes', async () => {
    expect(await call('student', 'get', `/me/modules/${m1}/test`, 403)).toMatchObject({
      code: ErrorCode.LESSON_LOCKED,
    });
    expect((await view(a)).lesson.isCompleted).toBe(true);
    const t = await tree();
    expect(t).toMatchObject({ nextLessonId: null, nextTestModuleId: m1 });
    expect(t.modules[1].lessons[0].isLocked).toBe(true);
    await call('student', 'get', `/me/lessons/${b}`, 403);
    const lesson = await call('student', 'get', `/me/lessons/${a}`, 200);
    expect(lesson).toMatchObject({ practices: [], nextLessonId: null, nextTestModuleId: m1 });
  });

  it('finishing the module test opens the next module', async () => {
    const test = await call('student', 'get', `/me/modules/${m1}/test`, 200);
    expect(test.practices).toHaveLength(4);
    let last;
    for (const p of test.practices) {
      const practice = await call('student', 'get', `/me/practices/${p.id}`, 200);
      expect(practice).toMatchObject({ lessonId: null, moduleId: m1 });
      expect(JSON.stringify(practice)).not.toContain('isCorrect');
      last = await call('student', 'post', `/me/practices/${p.id}/attempts`, 201, { answers: [] });
    }
    expect(last.moduleTest).toMatchObject({ isCompleted: true, passedRequiredPractices: 4 });
    expect((await tree()).nextLessonId).toBe(b);
    expect((await call('student', 'get', '/me/dashboard', 200)).lastActivity).toMatchObject({
      type: 'PRACTICE_SUBMITTED',
      courseId,
      lessonId: null,
    });
  });

  it('a lesson added later is hidden as a draft, then comes next without closing old ones', async () => {
    await view(b);
    expect((await tree()).progress.percent).toBe(100);
    const { id: added } = await admin(`/modules/${m1}/lessons`, { title: 'Yangi dars' });
    expect((await tree()).modules[0].lessons).toHaveLength(1);

    await admin(`/lessons/${added}/publish`, undefined, 200);
    const t = await tree();
    expect(t.nextLessonId).toBe(added);
    expect(t.progress).toMatchObject({ completedLessons: 2, totalLessons: 3, percent: 75 });
    expect(t.exam.isLocked).toBe(true);
    // Finished lessons and the finished test stay open.
    await call('student', 'get', `/me/lessons/${b}`, 200);
    await call('student', 'get', `/me/modules/${m1}/test`, 200);
  });
});
