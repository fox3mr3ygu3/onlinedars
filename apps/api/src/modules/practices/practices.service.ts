import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AdminLinkedQuestion,
  type AdminPractice,
  type AdminPracticeDetail,
  type AutoQuestionsResult,
  ErrorCode,
  MAX_QUESTIONS_PER_PRACTICE,
  type Paginated,
  type PracticeInput,
  type PracticeUpdateInput,
  type TestCompletenessResponse,
} from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertSamePermutation,
  cancelRewatch,
  computeCompleteness,
  type ContentDeleteResult,
  disableTestIfEmpty,
  listOf,
  nextPosition,
  testCountsSelect,
  type TestOwner,
  withContentErrors,
} from '../courses/content.utils';
import { modulePoolWhere, pickRandom } from '../progress/grading/module-pool';
import { questionInclude, toAdminQuestion } from '../questions/question.mapper';
import { practiceSelect, toAdminPractice } from './practice.mapper';

@Injectable()
export class PracticesService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- the test of a lesson or module ----------

  async completeness(
    owner: TestOwner,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<TestCompletenessResponse> {
    if ('lessonId' in owner) {
      const row = await tx.lesson.findUnique({
        where: { id: owner.lessonId },
        select: testCountsSelect,
      });
      if (!row) throw AppException.notFound();
      return computeCompleteness(owner, row);
    }
    const row = await tx.module.findUnique({
      where: { id: owner.moduleId },
      select: testCountsSelect,
    });
    if (!row) throw AppException.notFound();
    return computeCompleteness(owner, row);
  }

  /**
   * Lesson-test questions "auto-create test" can still put into a module-test practice: those of
   * the module's published lessons not in it yet. 0 for a lesson practice.
   */
  private async poolAvailable(
    practice: { id: string; moduleId: string | null },
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<number> {
    if (!practice.moduleId) return 0;
    return tx.question.count({ where: this.freePoolWhere(practice.id, practice.moduleId) });
  }

  private freePoolWhere(practiceId: string, moduleId: string): Prisma.QuestionWhereInput {
    return { ...modulePoolWhere(moduleId), linkedIn: { none: { practiceId } } };
  }

  /**
   * Switches the test on or off. Only a test with questions can be on: 409 TEST_INCOMPLETE
   * with the counters in `details`; a DB trigger enforces the same as a backstop.
   * Off keeps the practices and results. A lesson that loses its test is complete for everyone
   * who has viewed its material.
   */
  setTest(owner: TestOwner, enabled: boolean): Promise<TestCompletenessResponse> {
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const c = await this.completeness(owner, tx);
        if (c.testEnabled === enabled) return c;
        if (enabled && !c.ready) {
          throw new AppException(
            ErrorCode.TEST_INCOMPLETE,
            HttpStatus.CONFLICT,
            'A test needs at least one question',
            c,
          );
        }
        const data = { testEnabled: enabled };
        if ('lessonId' in owner) {
          await tx.lesson.update({ where: { id: owner.lessonId }, data });
          if (!enabled) {
            await tx.lessonProgress.updateMany({
              where: {
                lessonId: owner.lessonId,
                materialViewedAt: { not: null },
                completedAt: null,
              },
              data: { completedAt: new Date() },
            });
          }
        } else {
          await tx.module.update({ where: { id: owner.moduleId }, data });
        }
        if (!enabled) await cancelRewatch(tx, owner);
        return { ...c, testEnabled: enabled };
      }),
    );
  }

  // ---------- practices ----------

  async listFor(owner: TestOwner): Promise<Paginated<AdminPractice>> {
    await this.assertOwner(owner);
    const rows = await this.prisma.practice.findMany({
      where: owner,
      orderBy: { position: 'asc' },
      select: practiceSelect,
    });
    const available = await Promise.all(rows.map((p) => this.poolAvailable(p)));
    return listOf(rows.map((p, i) => toAdminPractice(p, available[i])));
  }

  /** As many as the admin wants; students see a practice once it has a question. */
  async create(owner: TestOwner, input: PracticeInput): Promise<AdminPractice> {
    await this.assertOwner(owner);
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const agg = await tx.practice.aggregate({
          where: owner,
          _max: { position: true },
        });
        const row = await tx.practice.create({
          data: { ...input, ...owner, position: nextPosition(agg._max.position) },
          select: practiceSelect,
        });
        return toAdminPractice(row, await this.poolAvailable(row, tx));
      }),
    );
  }

  /** Admin view with all questions and correct answers. */
  async get(id: string): Promise<AdminPracticeDetail> {
    const row = await this.prisma.practice.findUnique({
      where: { id },
      select: {
        ...practiceSelect,
        questions: { orderBy: { position: 'asc' }, include: questionInclude },
      },
    });
    if (!row) throw AppException.notFound();
    return {
      ...toAdminPractice(row, await this.poolAvailable(row)),
      questions: row.questions.map(toAdminQuestion),
    };
  }

  update(id: string, input: PracticeUpdateInput): Promise<AdminPractice> {
    return withContentErrors(async () => {
      const row = await this.prisma.practice.update({
        where: { id },
        data: input,
        select: practiceSelect,
      });
      return toAdminPractice(row, await this.poolAvailable(row));
    });
  }

  // ---------- auto-create test (module tests) ----------

  /** The lesson-test questions linked into a module-test practice, in order. */
  async listLinked(id: string): Promise<Paginated<AdminLinkedQuestion>> {
    await this.moduleTestPractice(id);
    const rows = await this.prisma.practiceQuestionLink.findMany({
      where: { practiceId: id },
      orderBy: { position: 'asc' },
      select: {
        position: true,
        question: {
          select: {
            id: true,
            type: true,
            prompt: true,
            points: true,
            practice: {
              select: { id: true, lesson: { select: { id: true, title: true } } },
            },
          },
        },
      },
    });
    return listOf(
      rows.map(({ position, question: q }) => ({
        questionId: q.id,
        position,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        lessonId: q.practice.lesson!.id,
        lessonTitle: q.practice.lesson!.title,
        lessonPracticeId: q.practice.id,
      })),
    );
  }

  /**
   * "Auto-create test": picks `count` questions at random from the module's lesson tests (published
   * lessons, not yet in this practice) and links them in after the ones already there. Fewer are
   * added when the pool or the per-practice limit runs out; none at all is 409 POOL_EMPTY.
   */
  autoCreate(id: string, count: number): Promise<AutoQuestionsResult> {
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const practice = await this.moduleTestPractice(id, tx);
        const [own, linked, pool] = await Promise.all([
          tx.question.count({ where: { practiceId: id } }),
          tx.practiceQuestionLink.aggregate({
            where: { practiceId: id },
            _count: true,
            _max: { position: true },
          }),
          tx.question.findMany({
            where: this.freePoolWhere(id, practice.moduleId),
            select: { id: true },
          }),
        ]);
        const room = Math.max(0, MAX_QUESTIONS_PER_PRACTICE - own - linked._count);
        const picked = pickRandom(
          pool.map((q) => q.id),
          Math.min(count, room),
        );
        if (picked.length === 0) {
          throw new AppException(
            ErrorCode.POOL_EMPTY,
            HttpStatus.CONFLICT,
            room === 0 ? 'The practice is full' : 'No lesson-test questions left to pick from',
          );
        }
        const start = linked._max.position ?? 0;
        await tx.practiceQuestionLink.createMany({
          data: picked.map((questionId, i) => ({
            practiceId: id,
            questionId,
            position: start + i + 1,
          })),
        });
        const row = await tx.practice.findUniqueOrThrow({ where: { id }, select: practiceSelect });
        return {
          added: picked.length,
          practice: toAdminPractice(row, await this.poolAvailable(row, tx)),
        };
      }),
    );
  }

  /**
   * Takes a linked question out of the module test; the question itself stays in its lesson.
   * A test that is on and is left with nothing to ask is switched off.
   */
  unlink(id: string, questionId: string): Promise<ContentDeleteResult> {
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const practice = await this.moduleTestPractice(id, tx);
        const { count } = await tx.practiceQuestionLink.deleteMany({
          where: { practiceId: id, questionId },
        });
        if (count === 0) throw AppException.notFound();
        const testDisabled = await disableTestIfEmpty(tx, practice);
        return { deleted: true as const, testDisabled };
      }),
    );
  }

  /** 404 unless `id` is a practice of a module test (only those take lesson-test questions). */
  private async moduleTestPractice(
    id: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<{ lessonId: null; moduleId: string }> {
    const row = await tx.practice.findUnique({ where: { id }, select: { moduleId: true } });
    if (!row) throw AppException.notFound();
    if (!row.moduleId) {
      throw AppException.badRequest(
        ErrorCode.VALIDATION_FAILED,
        'Only a module test takes questions from lesson tests',
        [{ path: ['id'], message: 'validation.moduleTestOnly' }],
      );
    }
    return { lessonId: null, moduleId: row.moduleId };
  }

  /** Deleting the last questions of a test that is on switches it off in the same transaction. */
  remove(id: string): Promise<ContentDeleteResult> {
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const practice = await tx.practice.findUnique({
          where: { id },
          select: { lessonId: true, moduleId: true },
        });
        if (!practice) throw AppException.notFound();
        await tx.practice.delete({ where: { id } });
        const testDisabled = await disableTestIfEmpty(tx, practice);
        return { deleted: true as const, testDisabled };
      }),
    );
  }

  async reorder(owner: TestOwner, ids: string[]): Promise<Paginated<AdminPractice>> {
    await this.assertOwner(owner);
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.practice.findMany({ where: owner, select: { id: true } });
      assertSamePermutation(
        current.map((p) => p.id),
        ids,
      );
      for (const [i, id] of ids.entries()) {
        await tx.practice.update({ where: { id }, data: { position: i + 1 } });
      }
    });
    return this.listFor(owner);
  }

  private async assertOwner(owner: TestOwner): Promise<void> {
    const select = { id: true };
    const row =
      'lessonId' in owner
        ? await this.prisma.lesson.findUnique({ where: { id: owner.lessonId }, select })
        : await this.prisma.module.findUnique({ where: { id: owner.moduleId }, select });
    if (!row) throw AppException.notFound();
  }
}
