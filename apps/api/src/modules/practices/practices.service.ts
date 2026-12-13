import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AdminPractice,
  type AdminPracticeDetail,
  ErrorCode,
  type Paginated,
  type PracticeInput,
  PRACTICES_PER_LESSON,
  type PracticeUpdateInput,
  type TestCompletenessResponse,
} from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertSamePermutation,
  computeCompleteness,
  type ContentDeleteResult,
  disableTestIfEnabled,
  listOf,
  nextPosition,
  testCountsSelect,
  type TestOwner,
  withContentErrors,
} from '../courses/content.utils';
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
    const row =
      'lessonId' in owner
        ? await tx.lesson.findUnique({ where: { id: owner.lessonId }, select: testCountsSelect })
        : await tx.module.findUnique({ where: { id: owner.moduleId }, select: testCountsSelect });
    if (!row) throw AppException.notFound();
    return computeCompleteness(owner, row);
  }

  /**
   * Switches the test on or off. Only a complete test (4 practices × 6 questions) can be on: 409
   * TEST_INCOMPLETE with the counters in `details`; a DB trigger enforces the same as a backstop.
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
            'A test needs 4 practices × 6 questions',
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
    return listOf(rows.map(toAdminPractice));
  }

  /** At most 4 practices per test (409 LESSON_PRACTICE_LIMIT; DB trigger as backstop). */
  async create(owner: TestOwner, input: PracticeInput): Promise<AdminPractice> {
    await this.assertOwner(owner);
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const agg = await tx.practice.aggregate({
          where: owner,
          _count: { _all: true },
          _max: { position: true },
        });
        if (agg._count._all >= PRACTICES_PER_LESSON) {
          throw AppException.conflict(ErrorCode.LESSON_PRACTICE_LIMIT);
        }
        const row = await tx.practice.create({
          data: { ...input, ...owner, position: nextPosition(agg._max.position) },
          select: practiceSelect,
        });
        return toAdminPractice(row);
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
    return { ...toAdminPractice(row), questions: row.questions.map(toAdminQuestion) };
  }

  update(id: string, input: PracticeUpdateInput): Promise<AdminPractice> {
    return withContentErrors(async () =>
      toAdminPractice(
        await this.prisma.practice.update({ where: { id }, data: input, select: practiceSelect }),
      ),
    );
  }

  /** Deleting a practice of a test that is on switches the test off in the same transaction. */
  remove(id: string): Promise<ContentDeleteResult> {
    return withContentErrors(() =>
      this.prisma.$transaction(async (tx) => {
        const practice = await tx.practice.findUnique({
          where: { id },
          select: { lessonId: true, moduleId: true },
        });
        if (!practice) throw AppException.notFound();
        const testDisabled = await disableTestIfEnabled(tx, practice);
        await tx.practice.delete({ where: { id } });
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
