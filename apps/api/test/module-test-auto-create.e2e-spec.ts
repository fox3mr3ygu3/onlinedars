/**
 * API e2e for "auto-create test": an admin links N random lesson-test questions into a module
 * test once; every student then gets the same questions, graded as served. Linked questions are
 * not copies, can be taken out again, and the test switches off when none is left. Needs a
 * migrated Postgres at DATABASE_URL; skipped when it is not set.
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
const RUN = `auto${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('module test auto-create e2e', () => {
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
  /** The questions auto-create linked into `mp`. */
  let linked: string[] = [];
  /** Lesson-test question ids: A has 3, B has 2. */
  const poolIds: string[] = [];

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
  const lessonWithTest = async (title: string, questions: number): Promise<string> => {
    const { id } = await admin(`/modules/${m1}/lessons`, { title });
    await admin(`/lessons/${id}/publish`, undefined, 200);
    const practice = await admin(`/lessons/${id}/practices`, { title: `${title} test` });
    for (let q = 1; q <= questions; q++) {
      const created = await admin(
        `/practices/${practice.id}/questions`,
        trueFalse(`${title} savol ${q}`),
      );
      poolIds.push(created.id);
    }
    await admin(`/lessons/${id}/test`, { enabled: true }, 200);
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
    a = await lessonWithTest('Dars A', 3);
    b = await lessonWithTest('Dars B', 2);
    await admin(`/courses/${courseId}/status`, { status: 'PUBLISHED' }, 200);
    await prisma.enrollment.create({ data: { userId: studentId, courseId, source: 'ADMIN' } });
  });

  afterAll(async () => {
    await prisma.course.deleteMany({ where: { slug: RUN } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.$disconnect();
    await app?.close();
  });

  const linkedIds = async (practiceId: string): Promise<string[]> =>
    (
      await call('manager', 'get', `/admin/practices/${practiceId}/linked-questions`, 200)
    ).items.map((q: { questionId: string }) => q.questionId);

  it('only a module test takes lesson-test questions', async () => {
    const lessonPractice = (await call('manager', 'get', `/admin/lessons/${a}/practices`, 200))
      .items[0];
    const res = await admin(`/practices/${lessonPractice.id}/auto-questions`, { count: 2 }, 400);
    expect(res.code).toBe(ErrorCode.VALIDATION_FAILED);
  });

  it('auto-create links N random lesson-test questions, without copying them', async () => {
    const practice = await admin(`/modules/${m1}/practices`, { title: 'Modul testi' });
    mp = practice.id;
    expect(practice).toMatchObject({ questionCount: 0, linkedQuestionCount: 0, poolAvailable: 5 });
    const questionsBefore = await prisma.question.count({ where: { practice: { lessonId: a } } });

    const res = await admin(`/practices/${mp}/auto-questions`, { count: 3 });
    expect(res.added).toBe(3);
    expect(res.practice).toMatchObject({ linkedQuestionCount: 3, poolAvailable: 2 });
    linked = await linkedIds(mp);
    expect(linked).toHaveLength(3);
    for (const id of linked) expect(poolIds).toContain(id);
    expect(await prisma.question.count({ where: { practice: { lessonId: a } } })).toBe(
      questionsBefore,
    );
    const list = await call('manager', 'get', `/admin/practices/${mp}/linked-questions`, 200);
    expect(list.items[0]).toMatchObject({ lessonTitle: expect.stringMatching(/^Dars [AB]$/) });

    const on = await admin(`/modules/${m1}/test`, { enabled: true }, 200);
    expect(on).toMatchObject({ testEnabled: true, totalQuestions: 3, ready: true });
    expect(on.questionsPerPractice[0]).toMatchObject({ questions: 0, linkedQuestions: 3 });
  });

  it('pressing it again adds more; never more than are left', async () => {
    const res = await admin(`/practices/${mp}/auto-questions`, { count: 10 });
    expect(res.added).toBe(2);
    linked = await linkedIds(mp);
    expect([...linked].sort()).toEqual([...poolIds].sort());
    const empty = await admin(`/practices/${mp}/auto-questions`, { count: 1 }, 409);
    expect(empty.code).toBe(ErrorCode.POOL_EMPTY);
  });

  it('every student gets the same questions and exactly those are graded', async () => {
    await finishLesson(a);
    await finishLesson(b);
    const test = await call('student', 'get', `/me/modules/${m1}/test`, 200);
    expect(test.practices[0]).toMatchObject({ id: mp, questionCount: 5 });

    const served = (await call('student', 'get', `/me/practices/${mp}`, 200)).questions.map(
      (q: { id: string }) => q.id,
    );
    expect([...served].sort()).toEqual([...linked].sort());
    const view = await call('student', 'get', `/me/practices/${mp}`, 200);
    expect(JSON.stringify(view)).not.toContain('isCorrect');

    const result = await call('student', 'post', `/me/practices/${mp}/attempts`, 201, {
      answers: await correctAnswers(linked),
    });
    expect(result.attempt).toMatchObject({ correctCount: 5, totalCount: 5, percent: 100 });
    // The next try asks the same questions.
    const next = (await call('student', 'get', `/me/practices/${mp}`, 200)).questions.map(
      (q: { id: string }) => q.id,
    );
    expect([...next].sort()).toEqual([...linked].sort());
  });

  it('an edit in the lesson shows in the module test (linked, not copied)', async () => {
    const [first] = linked;
    await call('manager', 'patch', `/admin/questions/${first}`, 200, {
      prompt: 'Tahrirlangan savol',
    });
    const view = await call('student', 'get', `/me/practices/${mp}`, 200);
    expect(view.questions.find((q: { id: string }) => q.id === first).prompt).toBe(
      'Tahrirlangan savol',
    );
  });

  it('taking questions out keeps them in the lesson; the last one switches the test off', async () => {
    for (const [i, id] of linked.entries()) {
      const res = await call(
        'manager',
        'delete',
        `/admin/practices/${mp}/linked-questions/${id}`,
        200,
      );
      expect(res).toEqual({ deleted: true, testDisabled: i === linked.length - 1 });
    }
    expect(await prisma.question.count({ where: { id: { in: linked } } })).toBe(linked.length);
    const c = await call('manager', 'get', `/admin/modules/${m1}/completeness`, 200);
    expect(c).toMatchObject({ testEnabled: false, totalQuestions: 0, ready: false });
    expect((await admin(`/modules/${m1}/test`, { enabled: true }, 409)).code).toBe(
      ErrorCode.TEST_INCOMPLETE,
    );
    // The DB trigger agrees, should a write slip past the service.
    await expect(
      prisma.module.update({ where: { id: m1 }, data: { testEnabled: true } }),
    ).rejects.toThrow(/TEST_INCOMPLETE/);
  });

  it('the trigger counts linked questions of published lessons only', async () => {
    await admin(`/practices/${mp}/auto-questions`, { count: 5 });
    await prisma.lesson.updateMany({ where: { id: { in: [a, b] } }, data: { isPublished: false } });
    await expect(
      prisma.module.update({ where: { id: m1 }, data: { testEnabled: true } }),
    ).rejects.toThrow(/TEST_INCOMPLETE/);
    await prisma.lesson.updateMany({ where: { id: { in: [a, b] } }, data: { isPublished: true } });
    await prisma.module.update({ where: { id: m1 }, data: { testEnabled: true } });
  });
});
