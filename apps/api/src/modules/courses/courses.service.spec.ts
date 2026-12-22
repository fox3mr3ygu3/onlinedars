import { CourseStatus, CourseVisibility, ErrorCode, Role } from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import { AdminCoursesService, assertCoursePublishable } from './admin-courses.service';
import { catalogOrder, catalogWhere, CoursesService } from './courses.service';
import {
  allKeys,
  asPrisma,
  createPrismaMock,
  errorOf,
  noFiles,
  type PrismaMock,
} from './testing/prisma-mock';

const audit = { log: vi.fn() };
beforeEach(() => audit.log.mockReset());

const query = (over: Record<string, unknown> = {}) => ({
  page: 1,
  pageSize: 20,
  sort: 'newest' as const,
  ...over,
});

const courseRow = () => ({
  id: 'c1',
  slug: 'python',
  title: 'Python',
  shortDescription: 'Qisqa',
  description: 'Uzun',
  goals: ['Maqsad'],
  coverImageUrl: null,
  level: 'BEGINNER',
  language: 'RU',
  status: 'PUBLISHED',
  sequentialUnlock: true,
  directionId: 'd1',
  certificateTemplateId: null,
  createdById: null,
  publishedAt: new Date('2026-11-01T00:00:00Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
  direction: { id: 'd1', slug: 'it', name: 'IT' },
  teachers: [{ id: 't1', slug: 'ali', fullName: 'Ali', title: null, photoUrl: null }],
  exam: { isActive: true },
  modules: [
    {
      id: 'm1',
      title: 'Kirish',
      description: null,
      position: 1,
      lessons: [
        {
          id: 'l1',
          title: 'Dars 1',
          summary: null,
          durationMinutes: 10,
          position: 1,
          isPreview: false,
          materials: [{ type: 'VIDEO' }, { type: 'TEXT' }, { type: 'VIDEO' }],
        },
        {
          id: 'l2',
          title: 'Dars 2',
          summary: null,
          durationMinutes: null,
          position: 2,
          isPreview: false,
          materials: [],
        },
      ],
    },
    // Module with no published lessons is hidden from the program.
    { id: 'm2', title: 'Bo‘sh', description: null, position: 2, lessons: [] },
  ],
});

describe('public catalog', () => {
  let prisma: PrismaMock;
  let service: CoursesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new CoursesService(asPrisma(prisma));
  });

  it('only ever queries PUBLISHED, PUBLIC courses, whatever the filters', () => {
    for (const q of [query(), query({ search: 'py', directionId: 'd1' })]) {
      expect(catalogWhere(q).status).toBe(CourseStatus.PUBLISHED);
      expect(catalogWhere(q).visibility).toBe(CourseVisibility.PUBLIC);
    }
  });

  it('builds search + filters (search or q alias, direction slug, teacher, level)', () => {
    const w = catalogWhere(
      query({ q: 'web', direction: 'it', teacherId: 't1', level: 'ADVANCED', language: 'RU' }),
    );
    expect(w).toMatchObject({
      OR: [
        { title: { contains: 'web', mode: 'insensitive' } },
        { shortDescription: { contains: 'web', mode: 'insensitive' } },
      ],
      direction: { slug: 'it' },
      teachers: { some: { id: 't1' } },
      level: 'ADVANCED',
      language: 'RU',
    });
    expect(catalogWhere(query({ search: 'a', q: 'b' })).OR?.[0]).toEqual({
      title: { contains: 'a', mode: 'insensitive' },
    });
  });

  it('orders by the requested sort', () => {
    expect(catalogOrder('title')[0]).toEqual({ title: 'asc' });
    expect(catalogOrder('popular')[0]).toEqual({ enrollments: { _count: 'desc' } });
  });

  it('lists with pagination envelope and counters', async () => {
    prisma.course.findMany.mockResolvedValue([courseRow()]);
    prisma.course.count.mockResolvedValue(41);
    const res = await service.listPublic(query({ page: 3, pageSize: 20 }));
    expect(prisma.course.findMany.mock.calls[0]![0]).toMatchObject({ skip: 40, take: 20 });
    expect(res).toMatchObject({ total: 41, page: 3, pageSize: 20 });
    expect(res.items[0]).toMatchObject({
      language: 'RU',
      lessonCount: 2,
      moduleCount: 1,
      durationMinutes: 10,
      publishedAt: '2026-11-01T00:00:00.000Z',
    });
  });

  it('course detail: program of published lessons, never any practice/answer data', async () => {
    prisma.course.findFirst.mockResolvedValue(courseRow());
    const d = await service.getPublicBySlug('python');
    expect(prisma.course.findFirst.mock.calls[0]![0].where).toEqual({
      OR: [{ slug: 'python' }, { id: 'python' }],
      status: CourseStatus.PUBLISHED,
      visibility: CourseVisibility.PUBLIC,
    });
    expect(d.modules.map((m) => m.id)).toEqual(['m1']);
    expect(d.hasExam).toBe(true);
    const keys = allKeys(d);
    for (const k of ['practices', 'questions', 'options', 'isCorrect', 'matchText', 'blankIndex']) {
      expect(keys.has(k)).toBe(false);
    }
    // The Prisma query itself must not load practices either.
    expect(JSON.stringify(prisma.course.findFirst.mock.calls[0]![0])).not.toContain('practices');
  });

  it('course detail lists each lesson material types once, never material content', async () => {
    prisma.course.findFirst.mockResolvedValue(courseRow());
    const d = await service.getPublicBySlug('python');
    expect(d.modules[0]!.lessons.map((l) => l.materialTypes)).toEqual([['VIDEO', 'TEXT'], []]);
    const keys = allKeys(d);
    for (const k of ['materials', 'content', 'videoUrl', 'fileUrl', 'fileKey']) {
      expect(keys.has(k)).toBe(false);
    }
    const select = JSON.stringify(prisma.course.findFirst.mock.calls[0]![0]);
    expect(select).toContain('"materials":{"select":{"type":true}}');
  });

  it('course detail also resolves by id (links may carry the course id), still PUBLISHED only', async () => {
    prisma.course.findFirst.mockResolvedValue(courseRow());
    const d = await service.getPublicBySlug('c1');
    expect(d.id).toBe('c1');
    expect(prisma.course.findFirst.mock.calls[0]![0].where).toEqual({
      OR: [{ slug: 'c1' }, { id: 'c1' }],
      status: CourseStatus.PUBLISHED,
      visibility: CourseVisibility.PUBLIC,
    });
  });

  it('404 for a course that is not published', async () => {
    prisma.course.findFirst.mockResolvedValue(null);
    expect((await errorOf(() => service.getPublicBySlug('draft'))).code).toBe(ErrorCode.NOT_FOUND);
  });
});

describe('admin course rules', () => {
  it('assertCoursePublishable needs one published lesson; drafts do not block', async () => {
    expect(() =>
      assertCoursePublishable([{ isPublished: true }, { isPublished: false }]),
    ).not.toThrow();
    for (const lessons of [[], [{ isPublished: false }, { isPublished: false }]]) {
      const e = await errorOf(() => assertCoursePublishable(lessons));
      expect(e.code).toBe(ErrorCode.COURSE_INCOMPLETE);
      expect(e.getStatus?.()).toBe(409);
    }
  });

  describe('AdminCoursesService', () => {
    let prisma: PrismaMock;
    let service: AdminCoursesService;

    beforeEach(() => {
      prisma = createPrismaMock();
      service = new AdminCoursesService(
        asPrisma(prisma),
        noFiles(),
        audit as unknown as AuditService,
      );
    });

    it('setStatus(PUBLISHED) is refused while no lesson is published', async () => {
      prisma.course.findUnique.mockResolvedValue({
        status: 'DRAFT',
        publishedAt: null,
        modules: [{ lessons: [{ id: 'l1', isPublished: false }] }],
      });
      const e = await errorOf(() => service.setStatus('c1', CourseStatus.PUBLISHED));
      expect(e.code).toBe(ErrorCode.COURSE_INCOMPLETE);
      expect(prisma.course.update).not.toHaveBeenCalled();
    });

    it('setStatus(PUBLISHED) stamps publishedAt the first time; HIDDEN needs no checks', async () => {
      prisma.course.findUnique.mockResolvedValue({
        status: 'DRAFT',
        publishedAt: null,
        modules: [{ lessons: [{ isPublished: true }, { isPublished: false }] }],
      });
      prisma.course.update.mockResolvedValue({
        ...courseRow(),
        _count: { modules: 1, enrollments: 0 },
        teachers: [],
        modules: [],
      });
      await service.setStatus('c1', CourseStatus.PUBLISHED);
      expect(prisma.course.update.mock.calls[0]![0].data).toEqual({
        status: 'PUBLISHED',
        publishedAt: expect.any(Date),
      });

      prisma.course.findUnique.mockResolvedValue({
        status: 'PUBLISHED',
        publishedAt: new Date(),
        modules: [],
      });
      await service.setStatus('c1', CourseStatus.HIDDEN);
      expect(prisma.course.update.mock.calls[1]![0].data).toEqual({ status: 'HIDDEN' });
    });

    it('create always starts as DRAFT and records the creator', async () => {
      prisma.course.create.mockResolvedValue({
        ...courseRow(),
        status: 'DRAFT',
        _count: { modules: 0, enrollments: 0 },
        teachers: [],
        modules: [],
      });
      await service.create(
        {
          slug: 'yangi',
          title: 'Yangi kurs',
          shortDescription: '',
          description: '',
          goals: [],
          level: 'BEGINNER',
          visibility: 'PUBLIC',
          language: 'RU',
          sequentialUnlock: true,
          teacherIds: ['t1'],
        },
        { id: 'admin1', role: 'ADMIN', sessionId: 's' },
      );
      const data = prisma.course.create.mock.calls[0]![0].data;
      expect(data).toMatchObject({
        status: 'DRAFT',
        createdBy: { connect: { id: 'admin1' } },
        teachers: { connect: [{ id: 't1' }] },
      });
    });

    describe('delete', () => {
      const client = { ip: null, userAgent: null };
      const admin = { id: 'admin1', role: Role.ADMIN, sessionId: 's' };
      const manager = { id: 'cm1', role: Role.CONTENT_MANAGER, sessionId: 's' };
      const found = (enrollments: number, certificates: number) =>
        prisma.course.findUnique.mockResolvedValue({
          title: 'Python',
          slug: 'python',
          status: 'PUBLISHED',
          certificateTemplateId: 't1',
          modules: [{ lessons: [{ durationMinutes: 90 }, { durationMinutes: 90 }] }],
          _count: { enrollments, certificates },
        });

      it('an unused course is deleted, also by a content manager, and audited', async () => {
        found(0, 0);
        await service.remove('c1', { withStudents: false }, manager, client);
        expect(prisma.course.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
        expect(prisma.certificate.updateMany).not.toHaveBeenCalled();
        expect(audit.log.mock.calls[0]![0]).toMatchObject({
          actorId: 'cm1',
          action: 'COURSE_DELETED',
          entityId: 'c1',
        });
      });

      it.each([
        [1, 0],
        [0, 1],
      ])('a course in use (%i students, %i certificates) needs the confirmation', async (e, c) => {
        found(e, c);
        const err = await errorOf(() =>
          service.remove('c1', { withStudents: false }, admin, client),
        );
        expect(err.code).toBe(ErrorCode.COURSE_NOT_DELETABLE);
        expect(prisma.course.delete).not.toHaveBeenCalled();
      });

      it('a course in use can be deleted by an ADMIN only', async () => {
        found(1, 1);
        const err = await errorOf(() =>
          service.remove('c1', { withStudents: true }, manager, client),
        );
        expect(err.code).toBe(ErrorCode.FORBIDDEN);
        expect(prisma.course.delete).not.toHaveBeenCalled();
      });

      it('the certificates get what their PDF needs before the course goes', async () => {
        found(2, 1);
        await service.remove('c1', { withStudents: true }, admin, client);
        expect(prisma.certificate.updateMany.mock.calls.map((x) => x[0])).toEqual([
          { where: { courseId: 'c1' }, data: { courseHours: '3' } },
          { where: { courseId: 'c1', templateId: null }, data: { templateId: 't1' } },
        ]);
        expect(prisma.$executeRaw).toHaveBeenCalledOnce();
        expect(prisma.course.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
      });
    });
  });
});
