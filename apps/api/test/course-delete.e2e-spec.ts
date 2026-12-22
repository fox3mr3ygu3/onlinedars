/**
 * DELETE /admin/courses/:id for a course with students and certificates: needs the confirmation and
 * an ADMIN; the students' access goes, the issued certificates stay valid, listed and printable.
 * Needs a migrated Postgres at DATABASE_URL; skipped when it is not set.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EnrollmentSource, ErrorCode, Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { CertificatePdfService } from '../src/modules/certificates/certificate-pdf.service';
import { generateCertificatePublicId } from '../src/modules/certificates/certificate-id';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `del${Date.now()}`;

describe.skipIf(!hasDb)('course delete e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const publicId = generateCertificatePublicId();
  let courseId = '';
  let certificateId = '';
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const remove = (who: string, query = '') =>
    http.delete(`/api/v1/admin/courses/${courseId}${query}`).set(auth(who));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    for (const [who, role] of [
      ['admin', Role.ADMIN],
      ['manager', Role.CONTENT_MANAGER],
      ['student', Role.STUDENT],
    ] as const) {
      const body = await createUserAndLogin(app, http, prisma, {
        fullName: `Delete ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: 'Parol12345!',
        role,
      });
      ids[who] = body.user.id;
      tokens[who] = body.accessToken;
    }
    const course = await prisma.course.create({
      data: {
        title: `Kurs ${RUN}`,
        slug: RUN,
        modules: {
          create: {
            title: 'Modul',
            position: 1,
            lessons: { create: { title: 'Dars', position: 1, durationMinutes: 300 } },
          },
        },
        enrollments: {
          create: {
            userId: ids.student!,
            source: EnrollmentSource.ADMIN,
            enrolledAt: new Date('2026-01-10T07:00:00Z'),
          },
        },
      },
    });
    courseId = course.id;
    certificateId = (
      await prisma.certificate.create({
        data: {
          publicId,
          userId: ids.student!,
          courseId,
          fullName: 'Delete student',
          courseTitle: course.title,
          issuedAt: new Date('2026-02-20T07:00:00Z'),
        },
      })
    ).id;
  });

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.certificate.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.course.deleteMany({ where: { slug: RUN } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('is refused without the confirmation, and for a content manager', async () => {
    const res = await remove('admin').expect(409);
    expect(res.body.code).toBe(ErrorCode.COURSE_NOT_DELETABLE);
    await remove('manager', '?withStudents=true').expect(403);
    const course = await http
      .get(`/api/v1/admin/courses/${courseId}`)
      .set(auth('admin'))
      .expect(200);
    expect(course.body).toMatchObject({ enrollmentCount: 1, certificateCount: 1 });
  });

  it('an admin deletes it; the certificate stays valid and printable', async () => {
    await remove('admin', '?withStudents=true').expect(204);
    expect(await prisma.course.count({ where: { id: courseId } })).toBe(0);
    expect(await prisma.enrollment.count({ where: { userId: ids.student } })).toBe(0);
    expect(
      await prisma.auditLog.count({ where: { action: 'COURSE_DELETED', entityId: courseId } }),
    ).toBe(1);

    const verify = await http.get(`/api/v1/certificates/verify/${publicId}`).expect(200);
    expect(verify.body).toMatchObject({ isValid: true, courseTitle: `Kurs ${RUN}` });
    const mine = await http.get('/api/v1/me/certificates').set(auth('student')).expect(200);
    expect(mine.body.items).toEqual([expect.objectContaining({ publicId, courseId: null })]);
    await http.get(`/api/v1/admin/students/${ids.student}`).set(auth('admin')).expect(200);
    await http.get('/api/v1/me/dashboard').set(auth('student')).expect(200);

    const row = await prisma.certificate.findUniqueOrThrow({ where: { id: certificateId } });
    expect(row).toMatchObject({
      courseId: null,
      courseHours: '5',
      trainingStartedAt: new Date('2026-01-10T07:00:00Z'),
    });
    const html = await app.get(CertificatePdfService).buildHtml(certificateId);
    expect(html).toContain('Delete student');
  });
});
