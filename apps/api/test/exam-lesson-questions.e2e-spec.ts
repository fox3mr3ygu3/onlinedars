/**
 * API e2e for a final exam that also draws from the course's lesson-test questions: they are used
 * where they are (never copied), only published lessons of this course count, and an attempt with
 * them is graded on the server. Random pick and shuffle are separate settings.
 * Needs a migrated Postgres at DATABASE_URL; skipped when it is not set.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `examlq${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('final exam with lesson-test questions e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens = { manager: '', student: '' };
  let studentId = '';
  let courseId = '';
  let lessonA = '';
  /** Lesson-test questions of the published lesson: the exam may draw these. */
  const publishedIds: string[] = [];
  /** Questions of a draft lesson and of another course: never in the exam. */
  const outsideIds: string[] = [];
  let ownId = '';

  const call = async (
    who: keyof typeof tokens,
    method: 'get' | 'post' | 'put' | 'delete',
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
  const lessonWithTest = async (
    moduleId: string,
    title: string,
    questions: number,
    ids: string[],
    publish: boolean,
  ): Promise<string> => {
    const { id } = await admin(`/modules/${moduleId}/lessons`, { title });
    if (publish) await admin(`/lessons/${id}/publish`, undefined, 200);
    const practice = await admin(`/lessons/${id}/practices`, { title: `${title} test` });
    for (let q = 1; q <= questions; q++) {
      ids.push((await admin(`/practices/${practice.id}/questions`, trueFalse(`${title} ${q}`))).id);
    }
    if (publish) await admin(`/lessons/${id}/test`, { enabled: true }, 200);
    return id;
  };
  const examConfig = (over: object = {}) => ({
    title: `Imtihon ${RUN}`,
    questionCount: 10,
    timeLimitMinutes: 10,
    passScore: 50,
    maxAttempts: null,
    includeLessonQuestions: true,
    randomPick: true,
    shuffleQuestions: true,
    isActive: true,
    ...over,
  });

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
        fullName: `Exam ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: PASSWORD,
        role,
      });
      tokens[who] = login.accessToken;
      if (who === 'student') studentId = login.user.id;
    }
    courseId = (await admin('/courses', { slug: RUN, title: `Kurs ${RUN}` })).id;
    const m1 = (await admin(`/courses/${courseId}/modules`, { title: 'Modul' })).id;
    lessonA = await lessonWithTest(m1, 'Dars A', 3, publishedIds, true);
    await lessonWithTest(m1, 'Qoralama dars', 2, outsideIds, false);
    await admin(`/courses/${courseId}/status`, { status: 'PUBLISHED' }, 200);
    // Another course with its own lesson questions.
    const other = (await admin('/courses', { slug: `${RUN}-b`, title: `Boshqa ${RUN}` })).id;
    const om = (await admin(`/courses/${other}/modules`, { title: 'Modul' })).id;
    await lessonWithTest(om, 'Boshqa dars', 2, outsideIds, true);
    await prisma.enrollment.create({ data: { userId: studentId, courseId, source: 'ADMIN' } });
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('the exam counts this course’s published lesson-test questions, without copying them', async () => {
    await call('manager', 'put', `/admin/courses/${courseId}/exam`, 200, examConfig());
    ownId = (await admin(`/courses/${courseId}/exam/questions`, trueFalse('Imtihon savoli'))).id;
    const cfg = await call('manager', 'get', `/admin/courses/${courseId}/exam`, 200);
    expect(cfg).toMatchObject({ poolSize: 4, ownQuestions: 1, lessonQuestions: 3 });
    expect(cfg.exam).toMatchObject({
      includeLessonQuestions: true,
      randomPick: true,
      shuffleQuestions: true,
    });
    expect(await prisma.examQuestion.count({ where: { exam: { courseId } } })).toBe(1);
  });

  it('switched off, the lesson questions leave the pool again', async () => {
    await call(
      'manager',
      'put',
      `/admin/courses/${courseId}/exam`,
      200,
      examConfig({ includeLessonQuestions: false }),
    );
    expect(await call('manager', 'get', `/admin/courses/${courseId}/exam`, 200)).toMatchObject({
      poolSize: 1,
      lessonQuestions: 3,
    });
    await call('manager', 'put', `/admin/courses/${courseId}/exam`, 200, examConfig());
  });

  it('an attempt draws from own and lesson questions only, and is graded on the server', async () => {
    await call('student', 'post', `/me/lessons/${lessonA}/viewed`, 200);
    const lesson = await call('student', 'get', `/me/lessons/${lessonA}`, 200);
    for (const p of lesson.practices) {
      const answers = await prisma.question.findMany({
        where: { practiceId: p.id },
        select: { id: true, options: { where: { isCorrect: true }, select: { id: true } } },
      });
      await call('student', 'post', `/me/practices/${p.id}/attempts`, 201, {
        answers: answers.map((a) => ({
          questionId: a.id,
          selectedOptionIds: a.options.map((o) => o.id),
        })),
      });
    }
    const view = await call('student', 'post', `/me/courses/${courseId}/exam/attempts`, 201);
    const ids: string[] = view.questions.map((q: { id: string }) => q.id);
    expect([...ids].sort()).toEqual([ownId, ...publishedIds].sort());
    for (const id of ids) expect(outsideIds).not.toContain(id);
    expect(JSON.stringify(view)).not.toContain('isCorrect');

    const correct = await prisma.questionOption.findMany({
      where: {
        isCorrect: true,
        OR: [{ questionId: { in: ids } }, { examQuestionId: { in: ids } }],
      },
      select: { id: true, questionId: true, examQuestionId: true },
    });
    const result = await call('student', 'post', `/me/exam-attempts/${view.id}/submit`, 200, {
      answers: ids.map((questionId) => ({
        questionId,
        selectedOptionIds: correct
          .filter((o) => (o.questionId ?? o.examQuestionId) === questionId)
          .map((o) => o.id),
      })),
    });
    expect(result).toMatchObject({ percent: 100, passed: true });
  });
});
