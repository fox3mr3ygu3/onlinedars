import { Injectable } from '@nestjs/common';
import {
  type AdminCourseDetail,
  type AdminCourseListItem,
  type AdminCourseListQuery,
  type AuthPrincipal,
  type CourseInput,
  CourseStatus,
  type CourseUpdateInput,
  ErrorCode,
  type Paginated,
  Role,
} from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { courseHours } from '../certificates/template-render';
import { MaterialFilesService } from '../files/material-files.service';
import { moduleSelect, toAdminModule } from '../modules/module.mapper';
import { iso, paged, withContentErrors } from './content.utils';

const listInclude = {
  direction: { select: { id: true, slug: true, name: true } },
  _count: { select: { modules: true, enrollments: true, certificates: true } },
  modules: { select: { lessons: { select: { isPublished: true } } } },
} satisfies Prisma.CourseInclude;

const detailInclude = {
  direction: listInclude.direction,
  _count: listInclude._count,
  teachers: { select: { id: true, slug: true, fullName: true }, orderBy: { position: 'asc' } },
  modules: {
    orderBy: { position: 'asc' },
    select: moduleSelect,
  },
} satisfies Prisma.CourseInclude;

type ListRow = Prisma.CourseGetPayload<{ include: typeof listInclude }>;
type DetailRow = Prisma.CourseGetPayload<{ include: typeof detailInclude }>;

function baseItem(
  c: ListRow | DetailRow,
  lessons: { isPublished: boolean }[],
): AdminCourseListItem {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    status: c.status,
    visibility: c.visibility,
    level: c.level,
    language: c.language,
    sequentialUnlock: c.sequentialUnlock,
    coverImageUrl: c.coverImageUrl,
    direction: c.direction,
    moduleCount: c._count.modules,
    lessonCount: lessons.length,
    publishedLessonCount: lessons.filter((l) => l.isPublished).length,
    enrollmentCount: c._count.enrollments,
    certificateCount: c._count.certificates,
    publishedAt: iso(c.publishedAt),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export function toAdminCourseListItem(c: ListRow): AdminCourseListItem {
  return baseItem(
    c,
    c.modules.flatMap((m) => m.lessons),
  );
}

export function toAdminCourseDetail(c: DetailRow): AdminCourseDetail {
  return {
    ...baseItem(
      c,
      c.modules.flatMap((m) => m.lessons),
    ),
    introVideoUrl: c.introVideoUrl,
    shortDescription: c.shortDescription,
    description: c.description,
    goals: c.goals,
    directionId: c.directionId,
    certificateTemplateId: c.certificateTemplateId,
    teachers: c.teachers,
    modules: c.modules.map(toAdminModule),
  };
}

/**
 * A course may become PUBLISHED as soon as one lesson is published. Draft lessons stay hidden
 * from students and can be published later, one by one.
 */
export function assertCoursePublishable(lessons: { isPublished: boolean }[]): void {
  if (!lessons.some((l) => l.isPublished)) {
    throw AppException.conflict(ErrorCode.COURSE_INCOMPLETE, 'Course has no published lessons');
  }
}

@Injectable()
export class AdminCoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: MaterialFilesService,
    private readonly audit: AuditService,
  ) {}

  async list(q: AdminCourseListQuery): Promise<Paginated<AdminCourseListItem>> {
    const where: Prisma.CourseWhereInput = {
      ...(q.search
        ? {
            OR: [
              { title: { contains: q.search, mode: 'insensitive' } },
              { slug: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.visibility ? { visibility: q.visibility } : {}),
      ...(q.directionId ? { directionId: q.directionId } : {}),
      ...(q.level ? { level: q.level } : {}),
      ...(q.language ? { language: q.language } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: listInclude,
        orderBy: [{ updatedAt: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.course.count({ where }),
    ]);
    return paged(rows.map(toAdminCourseListItem), total, q.page, q.pageSize);
  }

  async get(id: string): Promise<AdminCourseDetail> {
    const row = await this.prisma.course.findUnique({ where: { id }, include: detailInclude });
    if (!row) throw AppException.notFound();
    return toAdminCourseDetail(row);
  }

  /** New courses always start as DRAFT. */
  async create(input: CourseInput, actor: AuthPrincipal): Promise<AdminCourseDetail> {
    const { teacherIds, directionId, certificateTemplateId, ...rest } = input;
    return withContentErrors(async () => {
      const row = await this.prisma.course.create({
        data: {
          ...rest,
          status: CourseStatus.DRAFT,
          ...(directionId ? { direction: { connect: { id: directionId } } } : {}),
          ...(certificateTemplateId
            ? { certificateTemplate: { connect: { id: certificateTemplateId } } }
            : {}),
          createdBy: { connect: { id: actor.id } },
          teachers: { connect: teacherIds.map((id) => ({ id })) },
        },
        include: detailInclude,
      });
      return toAdminCourseDetail(row);
    });
  }

  async update(id: string, input: CourseUpdateInput): Promise<AdminCourseDetail> {
    const current = await this.prisma.course.findUnique({ where: { id }, select: { id: true } });
    if (!current) throw AppException.notFound();
    const { teacherIds, directionId, certificateTemplateId, ...rest } = input;
    return withContentErrors(async () => {
      const row = await this.prisma.course.update({
        where: { id },
        data: {
          ...rest,
          ...(directionId !== undefined
            ? { direction: directionId ? { connect: { id: directionId } } : { disconnect: true } }
            : {}),
          ...(certificateTemplateId !== undefined
            ? {
                certificateTemplate: certificateTemplateId
                  ? { connect: { id: certificateTemplateId } }
                  : { disconnect: true },
              }
            : {}),
          ...(teacherIds !== undefined
            ? { teachers: { set: teacherIds.map((t) => ({ id: t })) } }
            : {}),
        },
        include: detailInclude,
      });
      return toAdminCourseDetail(row);
    });
  }

  /**
   * DRAFT / PUBLISHED / HIDDEN / ARCHIVED. Publishing requires one published lesson.
   * HIDDEN and ARCHIVED remove the course from the public catalog; enrolled students keep access
   * (enforced by backend-learning).
   */
  async setStatus(id: string, status: CourseStatus): Promise<AdminCourseDetail> {
    return this.prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({
        where: { id },
        select: {
          status: true,
          publishedAt: true,
          modules: { select: { lessons: { select: { isPublished: true } } } },
        },
      });
      if (!course) throw AppException.notFound();
      if (status === CourseStatus.PUBLISHED) {
        assertCoursePublishable(course.modules.flatMap((m) => m.lessons));
      }
      const row = await tx.course.update({
        where: { id },
        data: {
          status,
          ...(status === CourseStatus.PUBLISHED && !course.publishedAt
            ? { publishedAt: new Date() }
            : {}),
        },
        include: detailInclude,
      });
      return toAdminCourseDetail(row);
    });
  }

  /**
   * Deletes the course with its lessons, tests and exam. A course with students or certificates
   * needs `withStudents` (else 409 COURSE_NOT_DELETABLE) and an ADMIN, because it also takes the
   * students' access, progress and results. Issued certificates always stay: they are detached
   * from the course and keep what their PDF needs. Archiving is the reversible way. Audited.
   */
  async remove(
    id: string,
    opts: { withStudents: boolean },
    actor: AuthPrincipal,
    client: { ip: string | null; userAgent: string | null },
  ): Promise<void> {
    const keys = await this.files.keysOf({ lesson: { module: { courseId: id } } });
    await withContentErrors(() =>
      this.prisma.$transaction(
        async (tx) => {
          // Nobody can be enrolled in or certified for the course from here on.
          await tx.$queryRaw`SELECT 1 FROM "Course" WHERE "id" = ${id} FOR UPDATE`;
          const course = await tx.course.findUnique({
            where: { id },
            select: {
              title: true,
              slug: true,
              status: true,
              certificateTemplateId: true,
              modules: { select: { lessons: { select: { durationMinutes: true } } } },
              _count: { select: { enrollments: true, certificates: true } },
            },
          });
          if (!course) throw AppException.notFound();
          const { enrollments, certificates } = course._count;
          if (enrollments + certificates > 0) {
            if (!opts.withStudents) throw AppException.conflict(ErrorCode.COURSE_NOT_DELETABLE);
            if (actor.role !== Role.ADMIN) throw AppException.forbidden();
          }
          if (certificates > 0) {
            await tx.certificate.updateMany({
              where: { courseId: id },
              data: {
                courseHours: courseHours(
                  course.modules.flatMap((m) => m.lessons.map((l) => l.durationMinutes ?? 0)),
                ),
              },
            });
            await tx.certificate.updateMany({
              where: { courseId: id, templateId: null },
              data: { templateId: course.certificateTemplateId },
            });
            await tx.$executeRaw`
              UPDATE "Certificate" c SET "trainingStartedAt" = e."enrolledAt"
              FROM "Enrollment" e
              WHERE c."courseId" = ${id} AND e."courseId" = c."courseId" AND e."userId" = c."userId"`;
          }
          await tx.course.delete({ where: { id } });
          await this.audit.log(
            {
              actorId: actor.id,
              action: 'COURSE_DELETED',
              entityType: 'Course',
              entityId: id,
              before: {
                title: course.title,
                slug: course.slug,
                status: course.status,
                enrollments,
                certificates,
              },
              ...client,
            },
            tx,
          );
        },
        { timeout: 60_000 },
      ),
    );
    await this.files.removeUnused(keys);
  }
}
