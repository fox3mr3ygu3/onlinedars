/**
 * API e2e for module tests that draw random questions from the module's lesson tests: a fully
 * random test, a mixed test (own + drawn), grading of exactly the drawn set, and the test switching
 * off once the pool is empty. Needs a migrated Postgres at DATABASE_URL; skipped when it is not set.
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
const RUN = `pool${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('module test random pool e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens = { manager: '', student: '' };
  let studentId = '';
  let courseId = '';
  let m1 = '';
  let a = '';
  let b = '';
  let mp = '';
  let mixed = '';
  /** Lesson-test practices of A and B. */
  const lessonPractice: Record<string, string> = {};
  /** Lesson-test question ids of module 1: A has 3, B has 2. */
  const poolIds: string[] = [];
  /** Lesson-test question ids of module 2: never drawn by module 1's test. */
  const otherModuleIds: string[] = [];

  const call = async (
    who: keyof typeof tokens,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    status: number,
    body?: object,
  ) => {
    const req = http[method](`/api/v1${path}`).set({ Authorization: `Bearer ${tokens[who]}` });
    return (await (body ? req.send(body) : req).expect(status)).body;
  };
  const admin = (path: string, body?: object, status = 201) =>
    call('manager', 'post', `/admin${path}`, status, body);
  const trueFalse = (prompt: string) => ({
    type: 'TRUE_FALSE',
    prompt,
    options: [{ text: 'Ha', isCorrect: true }, { text: "Yo'q" }],
  });
  /** Correct answers for the given questions, read from the DB (the client never gets them). */
  const correctAnswers = async (ids: string[]) => {
    const options = await prisma.questionOption.findMany({
      where: { questionId: { in: ids }, isCorrect: true },
      select: { id: true, questionId: true },
    });
    return ids.map((questionId) => ({
      questionId,
      selectedOptionIds: options.filter((o) => o.questionId === questionId).map((o) => o.id),
    }));
  };
  const lessonWithTest = async (
    moduleId: string,
    title: string,
    questions: number,
    ids: string[],
    enableTest = true,
  ): Promise<string> => {
    const { id } = await admin(`/modules/${moduleId}/lessons`, { title });
    await admin(`/lessons/${id}/publish`, undefined, 200);
    const practice = await admin(`/lessons/${id}/practices`, { title: `${title} test` });
    lessonPractice[id] = practice.id;
    for (let q = 1; q <= questions; q++) {
      const created = await admin(
        `/practices/${practice.id}/questions`,
        trueFalse(`${title} savol ${q}`),
      );
      ids.push(created.id);
    }
    if (enableTest) await admin(`/lessons/${id}/test`, { enabled: true }, 200);
    return id;
  };
  const finishLesson = async (lessonId: string) => {
    await call('student', 'post', `/me/lessons/${lessonId}/viewed`, 200);
    const lesson = await call('student', 'get', `/me/lessons/${lessonId}`, 200);
    for (const p of lesson.practices) {
      await call('student', 'post', `/me/practices/${p.id}/attempts`, 201, { answers: [] });
    }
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
        fullName: `Pool ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: PASSWORD,
        role,
      });
      tokens[who] = login.accessToken;
      if (who === 'student') studentId = login.user.id;
    }
    courseId = (await admin('/courses', { slug: RUN, title: `Kurs ${RUN}` })).id;
    m1 = (await admin(`/courses/${courseId}/modules`, { title: 'Modul' })).id;
    a = await lessonWithTest(m1, 'Dars A', 3, poolIds);
    b = await lessonWithTest(m1, 'Dars B', 2, poolIds);
    // Another module with its own lesson questions (its lesson test is off).
    const m2 = (await admin(`/courses/${courseId}/modules`, { title: 'Boshqa modul' })).id;
    await lessonWithTest(m2, 'Dars C', 4, otherModuleIds, false);
    await admin(`/courses/${courseId}/status`, { status: 'PUBLISHED' }, 200);
    await prisma.enrollment.create({ data: { userId: studentId, courseId, source: 'ADMIN' } });
  });

  afterAll(async () => {
    await prisma.course.deleteMany({ where: { slug: RUN } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('only a module test may draw random questions', async () => {
    const res = await admin(`/lessons/${a}/practices`, { title: 'X', randomQuestionCount: 2 }, 400);
    expect(res.code).toBe(ErrorCode.VALIDATION_FAILED);
  });

  it('a fully random module test can be switched on; it shows "N of M available"', async () => {
    const practice = await admin(`/modules/${m1}/practices`, {
      title: 'Modul testi',
      randomQuestionCount: 4,
    });
    mp = practice.id;
    expect(practice).toMatchObject({ randomQuestionCount: 4, poolSize: 5, questionCount: 0 });
    const on = await admin(`/modules/${m1}/test`, { enabled: true }, 200);
    expect(on).toMatchObject({ testEnabled: true, totalQuestions: 4, poolSize: 5, ready: true });
    expect(on.questionsPerPractice[0]).toMatchObject({ questions: 0, randomQuestions: 4 });
  });

  it('each student gets a stable draw and the same draw is graded', async () => {
    await finishLesson(a);
    await finishLesson(b);
    const test = await call('student', 'get', `/me/modules/${m1}/test`, 200);
    expect(test.practices[0]).toMatchObject({ id: mp, questionCount: 4 });

    const first = await call('student', 'get', `/me/practices/${mp}`, 200);
    const served: string[] = first.questions.map((q: { id: string }) => q.id);
    expect(served).toHaveLength(4);
    for (const id of served) expect(poolIds).toContain(id);
    // Questions of another module are never mixed in.
    for (const id of served) expect(otherModuleIds).not.toContain(id);
    expect(JSON.stringify(first)).not.toContain('isCorrect');
    const again = await call('student', 'get', `/me/practices/${mp}`, 200);
    expect(again.questions.map((q: { id: string }) => q.id).sort()).toEqual([...served].sort());

    const outside = poolIds.find((id) => !served.includes(id))!;
    const result = await call('student', 'post', `/me/practices/${mp}/attempts`, 201, {
      answers: await correctAnswers([...served, outside]),
    });
    expect(result.attempt).toMatchObject({ correctCount: 4, totalCount: 4, percent: 100 });
    const stored = await prisma.practiceAnswer.findMany({
      where: { attempt: { practiceId: mp, userId: studentId } },
      select: { questionId: true },
    });
    expect(stored.map((s) => s.questionId).sort()).toEqual([...served].sort());
  });

  it('a mixed test always has its own questions next to the drawn ones', async () => {
    mixed = (await admin(`/modules/${m1}/practices`, { title: 'Aralash', randomQuestionCount: 2 }))
      .id;
    const own = await admin(`/practices/${mixed}/questions`, trueFalse('Modulning savoli'));
    const practice = await call('student', 'get', `/me/practices/${mixed}`, 200);
    const ids = practice.questions.map((q: { id: string }) => q.id);
    expect(ids).toHaveLength(3);
    expect(ids).toContain(own.id);
  });

  it('another module is never mixed in, for any student try', async () => {
    const tries = await prisma.practiceAttempt.count({
      where: { practiceId: mp, userId: studentId },
    });
    expect(tries).toBeGreaterThan(0);
    const again = await call('student', 'get', `/me/practices/${mp}`, 200);
    for (const q of again.questions as { id: string }[]) {
      expect(poolIds).toContain(q.id);
      expect(otherModuleIds).not.toContain(q.id);
    }
    const c = await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200);
    expect(c.poolSize).toBe(5);
  });

  it('lesson tests that are switched off still feed the module test', async () => {
    await call('manager', 'delete', `/admin/practices/${mixed}`, 200);
    await admin(`/lessons/${a}/test`, { enabled: false }, 200);
    await admin(`/lessons/${b}/test`, { enabled: false }, 200);
    const c = await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200);
    expect(c).toMatchObject({ testEnabled: true, poolSize: 5, totalQuestions: 4 });
    const practice = await call('student', 'get', `/me/practices/${mp}`, 200);
    expect(practice.questions).toHaveLength(4);
  });

  it('the module test switches off once the pool is empty and it has no own questions', async () => {
    await call('manager', 'delete', `/admin/practices/${lessonPractice[a]}`, 200);
    expect(
      (await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200)).testEnabled,
    ).toBe(true);
    await call('manager', 'delete', `/admin/practices/${lessonPractice[b]}`, 200);
    const c = await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200);
    expect(c).toMatchObject({ testEnabled: false, poolSize: 0, totalQuestions: 0, ready: false });
    expect((await admin(`/modules/${m1}/test`, { enabled: true }, 409)).code).toBe(
      ErrorCode.TEST_INCOMPLETE,
    );
    // The DB trigger agrees, should a write slip past the service.
    await expect(
      prisma.module.update({ where: { id: m1 }, data: { testEnabled: true } }),
    ).rejects.toThrow(/TEST_INCOMPLETE/);
    expect(
      (await call('student', 'get', `/me/courses/${courseId}`, 200)).modules[0].test,
    ).toBeNull();
  });

  it('the trigger lets a pool-only test on again once there is a pool (lesson test off)', async () => {
    const practice = await admin(`/lessons/${a}/practices`, { title: 'Yangi' });
    await admin(`/practices/${practice.id}/questions`, trueFalse('Yangi savol'));
    await prisma.module.update({ where: { id: m1 }, data: { testEnabled: true } });
    const c = await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200);
    expect(c).toMatchObject({ testEnabled: true, poolSize: 1, totalQuestions: 1 });
  });
});
