import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  MAX_PLAYBACK_SPEED,
  MAX_TEST_TRIES,
  requiredWatchSeconds,
} from '@onlinedars/shared';
import type {
  LessonProgressState,
  LessonViewedResult,
  LessonWatchResult,
  ModuleTestState,
  PracticeAttemptSummary,
  PracticeResult,
  PracticeSubmitInput,
  PracticeSummary,
  QuestionType,
  StudentCourseTree,
  StudentLessonView,
  StudentModuleTestView,
  StudentPracticeView,
} from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  type CourseState,
  CourseStateService,
  hasQuestions,
  lessonCompletedAt,
  type StateModule,
} from './course-state.service';
import { correctAnswerOf, gradeAll, indexAnswers, percentOf } from './grading/grading';
import {
  questionWithOptionsSelect,
  type StoredQuestion,
  seededRand,
  toShuffledPublicQuestions,
} from './grading/public-question';
import { drawCount, modulePoolWhere, testQuestionsFor } from './grading/module-pool';
import {
  isLessonComplete,
  isPracticePassed,
  type PracticeOutcome,
  rewatchTargets,
  triesLeft,
} from './progress.logic';
import { toMaterialView } from '../media/media-url';

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly state: CourseStateService,
  ) {}

  // ───────────── course tree ─────────────

  async getCourseTree(userId: string, courseId: string): Promise<StudentCourseTree> {
    await this.state.assertEnrolled(userId, courseId);
    const s = await this.state.load(userId, courseId);
    const [exam, certificate] = await Promise.all([
      this.prisma.exam.findUnique({
        where: { courseId },
        select: { id: true, isActive: true },
      }),
      this.prisma.certificate.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true, publicId: true, revokedAt: true },
      }),
    ]);
    const examPassed = exam
      ? (await this.prisma.examAttempt.count({
          where: { examId: exam.id, userId, passed: true },
        })) > 0
      : false;
    return {
      ...s.course,
      progress: s.progress,
      nextLessonId: s.nextLessonId,
      nextTestModuleId: s.nextTestModuleId,
      modules: s.modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        position: m.position,
        isLocked: s.locks.moduleLocked.get(m.id) ?? false,
        completedLessons: m.lessons.filter((l) => l.isCompleted).length,
        totalLessons: m.lessons.length,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          position: l.position,
          durationMinutes: l.durationMinutes,
          isRequired: l.isRequired,
          isLocked: s.locks.lessonLocked.get(l.id) ?? false,
          materialViewed: l.materialViewed,
          isCompleted: l.isCompleted,
          completedAt: iso(l.completedAt),
          mustRewatch: l.mustRewatch,
          practicesTotal: l.practicesTotal,
          practicesPassed: l.practicesPassed,
        })),
        test: m.test && {
          isLocked: s.locks.testLocked.get(m.id) ?? false,
          isCompleted: m.test.isCompleted,
          mustRewatch: m.test.mustRewatch,
          practicesTotal: m.test.practicesTotal,
          practicesPassed: m.test.practicesPassed,
        },
      })),
      exam: {
        exists: Boolean(exam?.isActive),
        isLocked: !s.examUnlocked,
        passed: examPassed,
      },
      certificate:
        certificate && !certificate.revokedAt
          ? { id: certificate.id, publicId: certificate.publicId }
          : null,
    };
  }

  // ───────────── lessons ─────────────

  /** Lesson + its course state; 404 for unknown/unpublished, 403 if not enrolled or locked. */
  private async openLesson(userId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        title: true,
        summary: true,
        durationMinutes: true,
        isPublished: true,
        testEnabled: true,
        moduleId: true,
        module: { select: { courseId: true } },
      },
    });
    if (!lesson || !lesson.isPublished) throw AppException.notFound();
    const courseId = lesson.module.courseId;
    await this.state.assertEnrolled(userId, courseId);
    const s = await this.state.load(userId, courseId);
    this.state.assertLessonOpen(s, lessonId);
    return { lesson, courseId, state: s };
  }

  async getLesson(userId: string, lessonId: string): Promise<StudentLessonView> {
    const { lesson, courseId, state } = await this.openLesson(userId, lessonId);
    const [materials, practices, progress] = await Promise.all([
      this.prisma.lessonMaterial.findMany({
        where: { lessonId },
        orderBy: { position: 'asc' },
        select: {
          id: true,
          type: true,
          title: true,
          content: true,
          fileUrl: true,
          mimeType: true,
          sizeBytes: true,
          videoUrl: true,
          videoKey: true,
          position: true,
        },
      }),
      lesson.testEnabled ? this.practiceSummaries(userId, { lessonId }) : [],
      this.lessonProgressState(userId, lessonId),
    ]);

    const module = state.modules.find((m) => m.id === lesson.moduleId);
    // A module test that is still to be done comes after the module's last lesson.
    const testNext =
      module?.lessons.at(-1)?.id === lessonId &&
      module.test &&
      !module.test.isCompleted &&
      !state.locks.testLocked.get(module.id);

    return {
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      durationMinutes: lesson.durationMinutes,
      courseId,
      moduleId: lesson.moduleId,
      materials: materials.map(toMaterialView),
      // Nothing is at stake any more once the lesson is complete.
      practices: progress.isCompleted
        ? practices.map((p) => ({ ...p, triesLeft: null }))
        : practices,
      progress,
      prevLessonId: this.neighbour(state, lessonId, -1),
      nextLessonId: testNext ? null : this.neighbour(state, lessonId, 1),
      nextTestModuleId: testNext ? module.id : null,
    };
  }

  /** The lesson before/after this one in course order, if it is open. */
  private neighbour(state: CourseState, lessonId: string | undefined, step: 1 | -1): string | null {
    const ordered = state.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const idx = ordered.indexOf(lessonId ?? '');
    const id = idx < 0 ? undefined : ordered[idx + step];
    return id && !state.locks.lessonLocked.get(id) ? id : null;
  }

  /** The practices of a test with the student's own best results. */
  private async practiceSummaries(
    userId: string,
    owner: { lessonId: string } | { moduleId: string },
  ): Promise<PracticeSummary[]> {
    const [practices, attempts, poolSize] = await Promise.all([
      this.prisma.practice.findMany({
        where: { ...owner, ...hasQuestions },
        orderBy: { position: 'asc' },
        select: {
          id: true,
          title: true,
          description: true,
          position: true,
          isRequired: true,
          passScore: true,
          randomQuestionCount: true,
          _count: { select: { questions: true } },
        },
      }),
      this.prisma.practiceAttempt.findMany({
        where: { userId, practice: owner },
        select: { practiceId: true, score: true, maxScore: true, passed: true, triesReset: true },
      }),
      'moduleId' in owner
        ? this.prisma.question.count({ where: modulePoolWhere(owner.moduleId) })
        : 0,
    ]);
    return practices.map((p) => {
      const mine = attempts.filter((a) => a.practiceId === p.id);
      const passed = mine.some((a) => a.passed);
      const failed = mine.filter((a) => !a.passed && !a.triesReset).length;
      return {
        id: p.id,
        title: p.title,
        description: p.description,
        position: p.position,
        isRequired: p.isRequired,
        passScore: p.passScore,
        // Own questions plus the ones each student gets drawn from the lesson tests.
        questionCount:
          p._count.questions + drawCount(p.randomQuestionCount, poolSize, p._count.questions),
        attempts: mine.length,
        bestPercent: mine.reduce<number | null>(
          (b, a) => Math.max(b ?? 0, percentOf(a.score, a.maxScore)),
          null,
        ),
        passed,
        triesLeft: triesLeft({ ...p, passed }, failed),
      };
    });
  }

  // ───────────── module tests ─────────────

  /** The test at the end of a module; 404 if it has none, 403 if not enrolled or not open yet. */
  async getModuleTest(userId: string, moduleId: string): Promise<StudentModuleTestView> {
    const row = await this.prisma.module.findUnique({
      where: { id: moduleId },
      select: { courseId: true },
    });
    if (!row) throw AppException.notFound();
    await this.state.assertEnrolled(userId, row.courseId);
    const s = await this.state.load(userId, row.courseId);
    const module = this.state.assertTestOpen(s, moduleId);
    const last = module.lessons.at(-1)?.id;
    return {
      moduleId,
      courseId: row.courseId,
      title: module.title,
      practices: await this.practiceSummaries(userId, { moduleId }),
      progress: moduleTestState(module),
      rewatchLessons: module.test.mustRewatch
        ? rewatchTargets(module.lessons)
            .filter((l) => l.mustRewatch)
            .map((l) => ({ id: l.id, title: l.title }))
        : [],
      prevLessonId: last && !s.locks.lessonLocked.get(last) ? last : null,
      nextLessonId: this.neighbour(s, last, 1),
    };
  }

  /**
   * Adds the lesson time since the page's last report. The server credits no more than the time
   * that really passed since then, or twice that in a lesson with a video, which can be played at
   * 2×. So neither a script nor a second tab can make the clock run faster than the player does.
   * The first report of a visit starts the clock.
   */
  async watch(userId: string, lessonId: string, seconds: number): Promise<LessonWatchResult> {
    const key = { userId_lessonId: { userId, lessonId } };
    const row = await this.prisma.lessonProgress.findUnique({
      where: key,
      select: {
        watchedSeconds: true,
        lastWatchAt: true,
        lesson: {
          select: {
            durationMinutes: true,
            isPublished: true,
            module: { select: { courseId: true } },
            materials: { where: { type: 'VIDEO' }, select: { id: true }, take: 1 },
          },
        },
      },
    });
    const now = new Date();
    if (!row?.lastWatchAt || seconds === 0) {
      const { lesson } = await this.openLesson(userId, lessonId);
      await this.prisma.lessonProgress.upsert({
        where: key,
        create: { userId, lessonId, lastWatchAt: now },
        update: { lastWatchAt: now },
      });
      return {
        watchedSeconds: row?.watchedSeconds ?? 0,
        requiredSeconds: requiredWatchSeconds(lesson.durationMinutes),
      };
    }
    if (!row.lesson.isPublished) throw AppException.notFound();
    await this.state.assertEnrolled(userId, row.lesson.module.courseId);
    const elapsedMs = Math.max(0, now.getTime() - row.lastWatchAt.getTime());
    const maxSpeed = row.lesson.materials.length > 0 ? MAX_PLAYBACK_SPEED : 1;
    const credit = Math.min(seconds, Math.floor((elapsedMs * maxSpeed) / 1000));
    // The rest of a second counts next time, or every report would lose some time.
    const carryMs = Math.min(999, elapsedMs - Math.ceil((credit * 1000) / maxSpeed));
    // Matching lastWatchAt: of two reports at the same moment only one is credited.
    const { count } = await this.prisma.lessonProgress.updateMany({
      where: { userId, lessonId, lastWatchAt: row.lastWatchAt },
      data: {
        watchedSeconds: { increment: credit },
        lastWatchAt: new Date(now.getTime() - carryMs),
      },
    });
    return {
      watchedSeconds: row.watchedSeconds + (count > 0 ? credit : 0),
      requiredSeconds: requiredWatchSeconds(row.lesson.durationMinutes),
    };
  }

  /**
   * Marks the lesson as viewed: 409 WATCH_TIME_NOT_REACHED before its minimum watch time. After a
   * rewatch this opens the test again. A lesson viewed before stays viewed.
   */
  async markViewed(userId: string, lessonId: string): Promise<LessonViewedResult> {
    const { lesson: row, courseId } = await this.openLesson(userId, lessonId);
    const key = { userId_lessonId: { userId, lessonId } };
    const existing = await this.prisma.lessonProgress.findUnique({
      where: key,
      select: { materialViewedAt: true, rewatchFrom: true, watchedSeconds: true },
    });
    const now = new Date();
    if (existing?.materialViewedAt && !existing.rewatchFrom) {
      // Touch updatedAt so "last activity" reflects the visit.
      await this.prisma.lessonProgress.update({ where: key, data: { updatedAt: now } });
    } else {
      const requiredSeconds = requiredWatchSeconds(row.durationMinutes);
      const watchedSeconds = existing?.watchedSeconds ?? 0;
      if (watchedSeconds < requiredSeconds) {
        throw new AppException(
          ErrorCode.WATCH_TIME_NOT_REACHED,
          HttpStatus.CONFLICT,
          'The minimum watch time is not reached',
          { watchedSeconds, requiredSeconds },
        );
      }
      const data = { materialViewedAt: now, rewatchFrom: null };
      await this.prisma.lessonProgress.upsert({
        where: key,
        create: { userId, lessonId, ...data },
        update: data,
      });
    }
    const lesson = await this.recomputeLesson(userId, lessonId);
    const s = await this.state.load(userId, courseId);
    return { lesson, course: s.progress };
  }

  /** Current progress of one lesson (no writes). */
  async lessonProgressState(userId: string, lessonId: string): Promise<LessonProgressState> {
    return (await this.loadLessonOutcomes(userId, lessonId)).state;
  }

  private async loadLessonOutcomes(userId: string, lessonId: string) {
    const [lesson, progress, allPractices, passed] = await Promise.all([
      this.prisma.lesson.findUnique({
        where: { id: lessonId },
        select: { testEnabled: true, durationMinutes: true },
      }),
      this.prisma.lessonProgress.findUnique({
        where: { userId_lessonId: { userId, lessonId } },
        select: {
          materialViewedAt: true,
          completedAt: true,
          rewatchFrom: true,
          watchedSeconds: true,
        },
      }),
      this.prisma.practice.findMany({
        where: { lessonId, ...hasQuestions },
        select: { id: true, isRequired: true },
      }),
      this.prisma.practiceAttempt.findMany({
        where: { userId, passed: true, practice: { lessonId } },
        select: { practiceId: true },
        distinct: ['practiceId'],
      }),
    ]);
    const testEnabled = Boolean(lesson?.testEnabled);
    const practices = testEnabled ? allPractices : [];
    const completedAt = lessonCompletedAt(progress, testEnabled);
    const passedIds = new Set(passed.map((p) => p.practiceId));
    const outcomes: PracticeOutcome[] = practices.map((p) => ({
      isRequired: p.isRequired,
      passed: passedIds.has(p.id),
    }));
    const required = outcomes.filter((o) => o.isRequired);
    const state: LessonProgressState = {
      lessonId,
      materialViewed: Boolean(progress?.materialViewedAt) && !progress?.rewatchFrom,
      isCompleted: completedAt !== null,
      completedAt: iso(completedAt),
      requiredPractices: required.length,
      passedRequiredPractices: required.filter((o) => o.passed).length,
      mustRewatch: Boolean(progress?.rewatchFrom),
      watchedSeconds: progress?.watchedSeconds ?? 0,
      requiredSeconds: requiredWatchSeconds(lesson?.durationMinutes),
    };
    return { state, outcomes, isStored: Boolean(progress?.completedAt) };
  }

  /**
   * Sets LessonProgress.completedAt the first time the lesson becomes complete. Completion is
   * sticky: later failed attempts never un-complete a lesson.
   */
  async recomputeLesson(userId: string, lessonId: string): Promise<LessonProgressState> {
    const { state, outcomes, isStored } = await this.loadLessonOutcomes(userId, lessonId);
    if (isStored || !isLessonComplete(state.materialViewed, outcomes)) return state;
    const completedAt = new Date();
    await this.prisma.lessonProgress.update({
      where: { userId_lessonId: { userId, lessonId } },
      data: { completedAt },
    });
    return { ...state, isCompleted: true, completedAt: completedAt.toISOString() };
  }

  // ───────────── practices ─────────────

  private async openPractice(userId: string, practiceId: string) {
    const practice = await this.prisma.practice.findUnique({
      where: { id: practiceId },
      select: {
        id: true,
        lessonId: true,
        moduleId: true,
        title: true,
        description: true,
        passScore: true,
        isRequired: true,
        randomQuestionCount: true,
        lesson: {
          select: { isPublished: true, testEnabled: true, module: { select: { courseId: true } } },
        },
        module: { select: { courseId: true } },
        questions: { orderBy: { position: 'asc' }, select: questionWithOptionsSelect },
      },
    });
    const { lesson } = practice ?? {};
    if (!practice || (lesson && !(lesson.isPublished && lesson.testEnabled))) {
      throw AppException.notFound();
    }
    const courseId = (lesson?.module ?? practice.module)!.courseId;
    await this.state.assertEnrolled(userId, courseId);
    const s: CourseState = await this.state.load(userId, courseId);
    if (practice.lessonId) this.state.assertLessonOpen(s, practice.lessonId);
    else this.state.assertTestOpen(s, practice.moduleId!);
    const own = practice.questions as unknown as StoredQuestion[];
    // A module test may also draw questions from the module's lesson tests (rule 2).
    const pool =
      practice.moduleId && practice.randomQuestionCount > 0
        ? ((await this.prisma.question.findMany({
            where: modulePoolWhere(practice.moduleId),
            select: questionWithOptionsSelect,
          })) as unknown as StoredQuestion[])
        : [];
    if (own.length === 0 && drawCount(practice.randomQuestionCount, pool.length) === 0) {
      throw AppException.notFound();
    }
    /**
     * The questions of the student's try number `tries` (= attempts so far): own questions plus
     * a draw from the pool that is the same every time for that try, so the test that was served
     * is the test that gets graded.
     */
    const questionsFor = (tries: number): StoredQuestion[] =>
      testQuestionsFor({
        practiceId,
        userId,
        tries,
        own,
        pool,
        randomQuestionCount: practice.randomQuestionCount,
      });

    const passed =
      (await this.prisma.practiceAttempt.count({ where: { userId, practiceId, passed: true } })) >
      0;
    const module = s.modules.find((m) =>
      practice.lessonId
        ? m.lessons.some((l) => l.id === practice.lessonId)
        : m.id === practice.moduleId,
    )!;
    const ownLesson = module.lessons.find((l) => l.id === practice.lessonId);
    const mustWatch = ownLesson
      ? !ownLesson.materialViewed || ownLesson.mustRewatch
      : Boolean(module.test?.mustRewatch);
    // A passed practice stays open for repetition.
    if (!passed && mustWatch) throw AppException.forbidden(ErrorCode.WATCH_LESSON_FIRST);
    return {
      practice,
      questionsFor,
      courseId,
      passed,
      // A set added to a lesson the student has completed is extra practice for them.
      isRequired: practice.isRequired && !ownLesson?.isCompleted,
      rewatchIds: ownLesson ? [ownLesson.id] : rewatchTargets(module.lessons).map((l) => l.id),
    };
  }

  /** Runs out of tries: the lessons must be watched again, which gives 3 new tries. */
  private async startRewatch(
    tx: Prisma.TransactionClient,
    userId: string,
    owner: { lessonId: string } | { moduleId: string },
    lessonIds: string[],
  ): Promise<void> {
    await tx.practiceAttempt.updateMany({
      where: { userId, practice: owner, passed: false, triesReset: false },
      data: { triesReset: true },
    });
    const data = { rewatchFrom: new Date(), watchedSeconds: 0, lastWatchAt: null };
    await tx.lessonProgress.createMany({
      data: lessonIds.map((lessonId) => ({ userId, lessonId, ...data })),
      skipDuplicates: true,
    });
    await tx.lessonProgress.updateMany({
      where: { userId, lessonId: { in: lessonIds } },
      data,
    });
  }

  async getPractice(userId: string, practiceId: string): Promise<StudentPracticeView> {
    const { practice, questionsFor, courseId, passed, isRequired } = await this.openPractice(
      userId,
      practiceId,
    );
    const [attempts, failed, tries] = await Promise.all([
      this.prisma.practiceAttempt.findMany({
        where: { userId, practiceId },
        orderBy: { startedAt: 'desc' },
        take: 20,
        select: attemptSummarySelect,
      }),
      this.prisma.practiceAttempt.count({
        where: { userId, practiceId, passed: false, triesReset: false },
      }),
      this.prisma.practiceAttempt.count({ where: { userId, practiceId } }),
    ]);
    // Each student gets their own order, stable on reload; every new try reshuffles.
    const rand = seededRand(`practice:${practiceId}:${userId}:${tries}`);
    return {
      id: practice.id,
      lessonId: practice.lessonId,
      moduleId: practice.moduleId,
      courseId,
      title: practice.title,
      description: practice.description,
      passScore: practice.passScore,
      isRequired: practice.isRequired,
      questions: toShuffledPublicQuestions(questionsFor(tries), rand),
      attempts: attempts.map(toAttemptSummary),
      triesLeft: triesLeft({ isRequired, passScore: practice.passScore, passed }, failed),
    };
  }

  async submitPractice(
    userId: string,
    practiceId: string,
    input: PracticeSubmitInput,
  ): Promise<PracticeResult> {
    const opened = await this.openPractice(userId, practiceId);
    const { practice, courseId, rewatchIds } = opened;
    const now = new Date();

    const owner = practice.lessonId
      ? { lessonId: practice.lessonId }
      : { moduleId: practice.moduleId! };
    const rule = { isRequired: opened.isRequired, passScore: practice.passScore };
    const result = await this.prisma.$transaction(async (tx) => {
      // One submission of a test at a time, so parallel requests can't get extra tries.
      const lock = `test:${practice.lessonId ?? practice.moduleId}:${userId}`;
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lock}))`;
      // The same try number as when the test was served, so the same drawn questions are graded.
      // Answers to questions outside this try are ignored (indexAnswers / gradeAll).
      const tries = await tx.practiceAttempt.count({ where: { userId, practiceId } });
      const questions = opened.questionsFor(tries);
      const graded = gradeAll(questions, input.answers);
      const passed = isPracticePassed(graded.percent, practice.passScore);
      const byId = indexAnswers(questions, input.answers);
      const isRewatching = await tx.lessonProgress.count({
        where: { userId, lessonId: { in: rewatchIds }, rewatchFrom: { not: null } },
      });
      if (!opened.passed && isRewatching > 0) {
        throw AppException.forbidden(ErrorCode.WATCH_LESSON_FIRST);
      }
      const attempt = await tx.practiceAttempt.create({
        data: {
          userId,
          practiceId,
          score: graded.score,
          maxScore: graded.maxScore,
          correctCount: graded.correctCount,
          totalCount: graded.totalCount,
          passed,
          startedAt: now,
          submittedAt: now,
          answers: {
            create: graded.questions.map((g) => ({
              questionId: g.questionId,
              answer: (byId.get(g.questionId) ?? {
                questionId: g.questionId,
              }) as unknown as Prisma.InputJsonValue,
              isCorrect: g.isCorrect,
              pointsAwarded: g.pointsAwarded,
            })),
          },
        },
        select: attemptSummarySelect,
      });
      const failed = await tx.practiceAttempt.count({
        where: { userId, practiceId, passed: false, triesReset: false },
      });
      const left = triesLeft({ ...rule, passed: passed || opened.passed }, failed);
      const done = { questions, graded, byId, attempt };
      if (left !== 0) return { ...done, left, mustRewatch: false };
      await this.startRewatch(tx, userId, owner, rewatchIds);
      return { ...done, left: MAX_TEST_TRIES, mustRewatch: true };
    });
    const { questions, graded, byId, attempt, left, mustRewatch } = result;

    const lesson = practice.lessonId ? await this.recomputeLesson(userId, practice.lessonId) : null;
    const s = await this.state.load(userId, courseId);
    const module = s.modules.find((m) => m.id === practice.moduleId);
    const qById = new Map(questions.map((q) => [q.id, q]));
    // Shown once the practice is passed or the tries ran out; always where tries are not limited.
    const answersHidden = left !== null && !mustRewatch;

    return {
      attempt: toAttemptSummary(attempt),
      questions: graded.questions.map((g) => {
        const q = qById.get(g.questionId) as StoredQuestion;
        return {
          ...g,
          type: q.type as QuestionType,
          answer: byId.get(g.questionId) ?? null,
          correctAnswer: answersHidden ? null : correctAnswerOf(q),
          explanation: answersHidden ? null : q.explanation,
        };
      }),
      lesson,
      moduleTest: module?.test ? moduleTestState({ ...module, test: module.test }) : null,
      triesLeft: left,
      mustRewatch,
      answersHidden,
      course: s.progress,
    };
  }
}

function moduleTestState(
  m: StateModule & { test: NonNullable<StateModule['test']> },
): ModuleTestState {
  return {
    moduleId: m.id,
    isCompleted: m.test.isCompleted,
    requiredPractices: m.test.requiredPractices,
    passedRequiredPractices: m.test.passedRequiredPractices,
    mustRewatch: m.test.mustRewatch,
  };
}

const attemptSummarySelect = {
  id: true,
  score: true,
  maxScore: true,
  correctCount: true,
  totalCount: true,
  passed: true,
  submittedAt: true,
} as const;

function toAttemptSummary(a: {
  id: string;
  score: number;
  maxScore: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  submittedAt: Date | null;
}): PracticeAttemptSummary {
  return {
    id: a.id,
    score: a.score,
    maxScore: a.maxScore,
    percent: percentOf(a.score, a.maxScore),
    correctCount: a.correctCount,
    totalCount: a.totalCount,
    passed: a.passed,
    submittedAt: iso(a.submittedAt),
  };
}
