import { ErrorCode, Role } from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../common/errors/app.exception';
import type { PasswordService } from '../auth/password.service';
import type { CertificatesService } from '../certificates/certificates.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { CourseStateService } from '../progress/course-state.service';
import { createMockPrisma, type MockPrisma } from '../progress/testing/mock-prisma';
import { StudentsService, studentSearchWhere } from './students.service';

async function expectCode(p: Promise<unknown>, code: string, status?: number) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppException);
  expect((err as AppException).code).toBe(code);
  if (status) expect((err as AppException).getStatus()).toBe(status);
}

const student = {
  id: 's1',
  fullName: 'Ali',
  email: 'ali@x.uz',
  phone: null,
  isActive: true,
  createdAt: new Date(),
  lastLoginAt: null,
  _count: { enrollments: 1, certificates: 0 },
};
const meta = { actorId: 'admin1', ip: '1.2.3.4', userAgent: 'vitest' };

let mock: MockPrisma;
let svc: StudentsService;
let notifications: { create: ReturnType<typeof vi.fn>; deliver: ReturnType<typeof vi.fn> };

beforeEach(() => {
  const m = createMockPrisma();
  mock = m.mock;
  const state = {
    load: vi.fn(async () => ({
      progress: {
        completedLessons: 1,
        totalLessons: 2,
        completedRequired: 1,
        totalRequired: 2,
        percent: 50,
      },
    })),
  } as unknown as CourseStateService;
  notifications = {
    create: vi.fn(async () => ({ id: 'n1' })),
    deliver: vi.fn(async () => undefined),
  };
  svc = new StudentsService(
    m.prisma,
    state,
    { toItem: vi.fn() } as unknown as CertificatesService,
    notifications as unknown as NotificationsService,
    { hash: vi.fn(async (p: string) => `hashed:${p}`) } as unknown as PasswordService,
  );
  mock.user.findFirst.mockResolvedValue(student);
  mock.course.findUnique.mockResolvedValue({ id: 'c1', title: 'Kurs', slug: 'kurs' });
});

describe('search', () => {
  it('only students; name/login/email/phone', () => {
    expect(studentSearchWhere(undefined)).toEqual({ role: Role.STUDENT });
    const w = studentSearchWhere(' +998 90 ');
    expect(w.role).toBe(Role.STUDENT);
    expect(w.OR).toHaveLength(4);
    expect(studentSearchWhere('Ali').OR).toHaveLength(3);
    expect(studentSearchWhere('Ali').OR).toContainEqual({ username: { contains: 'ali' } });
  });
});

describe('profile', () => {
  it('404 for a non-student id', async () => {
    mock.user.findFirst.mockResolvedValue(null);
    await expectCode(svc.get('admin1'), ErrorCode.NOT_FOUND, 404);
  });
  it('includes enrollments with progress', async () => {
    mock.enrollment.findMany.mockResolvedValue([
      {
        courseId: 'c1',
        source: 'ADMIN',
        enrolledAt: new Date(),
        revokedAt: null,
        completedAt: null,
        course: { title: 'Kurs' },
      },
    ]);
    const p = await svc.get('s1');
    expect(p.enrollments[0]).toMatchObject({ courseTitle: 'Kurs', progress: { percent: 50 } });
    expect(p.practiceStats).toEqual({ attempts: 0, passed: 0, avgPercent: null });
  });
});

describe('grant / revoke access (audited)', () => {
  it('grants a new enrollment with source ADMIN and writes an audit log', async () => {
    mock.enrollment.create.mockResolvedValue({
      id: 'e1',
      userId: 's1',
      courseId: 'c1',
      source: 'ADMIN',
      enrolledAt: new Date(),
      revokedAt: null,
    });
    await svc.grant('s1', { courseId: 'c1', reason: 'gift' }, meta);
    expect(mock.enrollment.create.mock.calls[0]![0].data).toMatchObject({ source: 'ADMIN' });
    expect(mock.auditLog.create.mock.calls[0]![0].data).toMatchObject({
      actorId: 'admin1',
      action: 'ENROLLMENT_GRANTED',
      entityType: 'Enrollment',
      entityId: 'e1',
      reason: 'gift',
      ip: '1.2.3.4',
    });
  });

  it('closes an open access request and notifies the student', async () => {
    mock.enrollment.create.mockResolvedValue({
      id: 'e1',
      courseId: 'c1',
      source: 'ADMIN',
      enrolledAt: new Date(),
      revokedAt: null,
    });
    await svc.grant('s1', { courseId: 'c1' }, meta);
    expect(mock.accessRequest.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { userId: 's1', courseId: 'c1', status: 'PENDING' },
      data: { status: 'APPROVED', decidedById: 'admin1' },
    });
    expect(notifications.create.mock.calls[0]![0]).toMatchObject({
      userId: 's1',
      type: 'ACCESS_GRANTED',
      data: { courseId: 'c1', courseSlug: 'kurs' },
    });
    expect(notifications.deliver).toHaveBeenCalledWith('n1');
  });

  it('restores a revoked enrollment', async () => {
    mock.enrollment.findUnique.mockResolvedValue({ id: 'e1', revokedAt: new Date() });
    mock.enrollment.update.mockResolvedValue({
      id: 'e1',
      courseId: 'c1',
      source: 'ADMIN',
      enrolledAt: new Date(),
      revokedAt: null,
    });
    await svc.grant('s1', { courseId: 'c1' }, meta);
    expect(mock.enrollment.update.mock.calls[0]![0].data).toEqual({
      revokedAt: null,
      source: 'ADMIN',
    });
  });

  it('409 ALREADY_ENROLLED for an active enrollment', async () => {
    mock.enrollment.findUnique.mockResolvedValue({ id: 'e1', revokedAt: null });
    await expectCode(svc.grant('s1', { courseId: 'c1' }, meta), ErrorCode.ALREADY_ENROLLED, 409);
    expect(mock.auditLog.create).not.toHaveBeenCalled();
  });

  it('revokes and audits; 404 if not enrolled', async () => {
    mock.enrollment.findUnique.mockResolvedValueOnce({ id: 'e1', revokedAt: null });
    mock.enrollment.update.mockResolvedValue({ id: 'e1', revokedAt: new Date() });
    await svc.revoke('s1', 'c1', meta);
    expect(mock.auditLog.create.mock.calls[0]![0].data.action).toBe('ENROLLMENT_REVOKED');
    mock.enrollment.findUnique.mockResolvedValueOnce(null);
    await expectCode(svc.revoke('s1', 'c1', meta), ErrorCode.NOT_ENROLLED, 404);
  });
});

describe('create student (admin-only accounts)', () => {
  const input = {
    fullName: 'Vali Valiyev',
    username: 'vali',
    email: 'vali@x.uz',
    password: 'Parol12345',
    courseIds: ['c1', 'c2', 'c1'],
  };
  const created = {
    id: 'u9',
    fullName: 'Vali Valiyev',
    username: 'vali',
    email: 'vali@x.uz',
    phone: null,
    isActive: true,
    createdAt: new Date(),
    lastLoginAt: null,
    _count: { enrollments: 0, certificates: 0 },
  };

  beforeEach(() => {
    mock.course.findMany.mockResolvedValue([
      { id: 'c1', title: 'Kurs 1', slug: 'kurs-1' },
      { id: 'c2', title: 'Kurs 2', slug: 'kurs-2' },
    ]);
    mock.user.create.mockResolvedValue(created);
    mock.enrollment.create.mockImplementation(async ({ data }: { data: { courseId: string } }) => ({
      id: `e-${data.courseId}`,
      ...data,
    }));
  });

  it('creates a STUDENT with a hashed password and grants each chosen course once', async () => {
    const item = await svc.create(input, meta);
    const data = mock.user.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      role: Role.STUDENT,
      username: 'vali',
      email: 'vali@x.uz',
      phone: null,
    });
    expect(data.passwordHash).toBe('hashed:Parol12345');
    expect(mock.course.findMany.mock.calls[0]![0].where).toEqual({ id: { in: ['c1', 'c2'] } });
    expect(mock.enrollment.create.mock.calls.map((c) => c[0].data)).toEqual([
      { userId: 'u9', courseId: 'c1', source: 'ADMIN' },
      { userId: 'u9', courseId: 'c2', source: 'ADMIN' },
    ]);
    expect(item).toMatchObject({ id: 'u9', username: 'vali', enrollments: 2, certificates: 0 });
    expect(item).not.toHaveProperty('passwordHash');
  });

  it('audits the account (without the password) and every grant, and notifies', async () => {
    await svc.create(input, meta);
    const audits = mock.auditLog.create.mock.calls.map((c) => c[0].data);
    expect(audits.map((a) => a.action)).toEqual([
      'USER_CREATED',
      'ENROLLMENT_GRANTED',
      'ENROLLMENT_GRANTED',
    ]);
    expect(audits[0]).toMatchObject({ actorId: 'admin1', entityType: 'User', entityId: 'u9' });
    expect(JSON.stringify(audits[0])).not.toContain('Parol12345');
    expect(JSON.stringify(audits[0])).not.toContain('hashed:');
    expect(notifications.create).toHaveBeenCalledTimes(2);
    expect(notifications.deliver).toHaveBeenCalledTimes(2);
  });

  it('a name given by the admin completes the profile', async () => {
    await svc.create(input, meta);
    const data = mock.user.create.mock.calls[0]![0].data;
    expect(data.fullName).toBe('Vali Valiyev');
    expect(data.profileCompletedAt).toBeInstanceOf(Date);
  });

  it('only login + password: the login stands in for the name until the student sets it', async () => {
    await svc.create({ username: 'vali', password: 'Parol12345', courseIds: [] }, meta);
    const data = mock.user.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      fullName: 'vali',
      profileCompletedAt: null,
      email: null,
      phone: null,
    });
    const audit = mock.auditLog.create.mock.calls[0]![0].data;
    expect(audit.after).toMatchObject({ fullName: null, username: 'vali' });
  });

  it('works without courses', async () => {
    const item = await svc.create({ ...input, courseIds: [] }, meta);
    expect(mock.course.findMany).not.toHaveBeenCalled();
    expect(mock.enrollment.create).not.toHaveBeenCalled();
    expect(item.enrollments).toBe(0);
  });

  it('409 USERNAME_TAKEN when the login is taken', async () => {
    mock.user.findUnique.mockResolvedValueOnce({ id: 'other' });
    await expectCode(svc.create(input, meta), ErrorCode.USERNAME_TAKEN, 409);
    expect(mock.user.findUnique.mock.calls[0]![0].where).toEqual({ username: 'vali' });
    expect(mock.user.create).not.toHaveBeenCalled();
  });

  it('409 when the email or phone is taken', async () => {
    mock.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'other' });
    await expectCode(svc.create(input, meta), ErrorCode.EMAIL_TAKEN, 409);
    mock.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'other' });
    await expectCode(
      svc.create({ ...input, email: undefined, phone: '+998901234567' }, meta),
      ErrorCode.PHONE_TAKEN,
      409,
    );
    expect(mock.user.create).not.toHaveBeenCalled();
  });

  it('404 when a course id does not exist (nothing is created)', async () => {
    mock.course.findMany.mockResolvedValue([{ id: 'c1', title: 'Kurs 1', slug: 'kurs-1' }]);
    await expectCode(svc.create(input, meta), ErrorCode.NOT_FOUND, 404);
    expect(mock.user.create).not.toHaveBeenCalled();
  });
});
