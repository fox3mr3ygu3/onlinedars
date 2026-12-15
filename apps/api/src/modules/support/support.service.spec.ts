import {
  ErrorCode,
  Role,
  SUPPORT_LIMITS,
  SupportCategory,
  SupportStatus,
  createSupportTicketSchema,
  type CreateSupportTicketInput,
} from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { createMemoryDb, type MemoryDb } from '../../testing/memory-db';
import { AuditService } from '../audit/audit.service';
import { MemoryStorageService } from '../files/storage/memory-storage.service';
import type { EmailSender, NotificationSmsSender } from '../notifications/channels';
import { NotificationsService } from '../notifications/notifications.service';
import { SupportService, supportTicketWhere } from './support.service';

async function expectCode(p: Promise<unknown>, code: string, status: number) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppException);
  expect((err as AppException).code).toBe(code);
  expect((err as AppException).getStatus()).toBe(status);
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const png = (name = 'shot.png') => ({
  originalname: name,
  mimetype: 'image/png',
  size: PNG.length,
  buffer: PNG,
});

const meta = { ip: '10.0.0.1', userAgent: 'vitest' };

let db: MemoryDb;
let storage: MemoryStorageService;
let svc: SupportService;
let student: { id: string; role: typeof Role.STUDENT; sessionId: string };
let other: { id: string; role: typeof Role.STUDENT; sessionId: string };
let admin: { id: string; role: typeof Role.ADMIN; sessionId: string };
const adminMeta = () => ({ actorId: admin.id, ...meta });

const create = (input: CreateSupportTicketInput, who = student) =>
  svc.create(who, createSupportTicketSchema.parse(input), meta);

const bug = (extra: Partial<CreateSupportTicketInput> = {}): CreateSupportTicketInput => ({
  category: SupportCategory.BUG,
  subject: 'Video does not play',
  steps: 'Open lesson 2, press play',
  expected: 'The video plays',
  actual: 'Black screen, spinner forever',
  context: { pageUrl: 'https://x.uz/cabinet/courses/c1/lessons/l1', screen: '1920x1080' },
  ...extra,
});

beforeEach(async () => {
  db = createMemoryDb();
  storage = new MemoryStorageService();
  const notifications = new NotificationsService(
    db as unknown as PrismaService,
    { send: vi.fn(async () => undefined) } as unknown as EmailSender,
    { send: vi.fn(async () => undefined) } as unknown as NotificationSmsSender,
  );
  svc = new SupportService(
    db as unknown as PrismaService,
    storage,
    notifications,
    new AuditService(db as unknown as PrismaService),
  );
  const s = (await db.user.create({ data: { fullName: 'Ali', username: 'ali' } })) as {
    id: string;
  };
  const o = (await db.user.create({ data: { fullName: 'Vali', username: 'vali' } })) as {
    id: string;
  };
  const a = (await db.user.create({
    data: { fullName: 'Admin', username: 'admin', role: 'ADMIN' },
  })) as { id: string };
  student = { id: s.id, role: Role.STUDENT, sessionId: 's' };
  other = { id: o.id, role: Role.STUDENT, sessionId: 'o' };
  admin = { id: a.id, role: Role.ADMIN, sessionId: 'a' };
});

describe('create ticket schema', () => {
  it('a BUG needs "what happened"; other categories need a description', () => {
    expect(createSupportTicketSchema.safeParse(bug({ actual: '' })).success).toBe(false);
    expect(createSupportTicketSchema.safeParse(bug()).success).toBe(true);
    const other = { category: SupportCategory.OTHER, subject: 'Question' };
    expect(createSupportTicketSchema.safeParse(other).success).toBe(false);
    expect(
      createSupportTicketSchema.safeParse({ ...other, description: 'How do I get a diploma?' })
        .success,
    ).toBe(true);
  });

  it('allows at most 3 screenshots', () => {
    const r = createSupportTicketSchema.safeParse(bug({ attachmentIds: ['a', 'b', 'c', 'd'] }));
    expect(r.success).toBe(false);
  });
});

describe('student reports a problem', () => {
  it('creates an OPEN ticket with the bug fields, context and server-seen ip / user agent', async () => {
    const t = await create(bug());
    expect(t).toMatchObject({
      category: 'BUG',
      status: 'OPEN',
      priority: 'NORMAL',
      subject: 'Video does not play',
      steps: 'Open lesson 2, press play',
      actual: 'Black screen, spinner forever',
      messages: [],
      canReply: true,
    });
    const row = db.supportTicket.rows[0]!;
    expect(row.userId).toBe(student.id);
    expect(row.ip).toBe('10.0.0.1');
    expect(row.context).toEqual({
      pageUrl: 'https://x.uz/cabinet/courses/c1/lessons/l1',
      screen: '1920x1080',
    });
  });

  it('drops the bug-only fields for other categories', async () => {
    await create({
      category: SupportCategory.CONTENT,
      subject: 'Wrong answer',
      description: 'Question 3 marks the wrong option as correct',
      steps: 'ignored',
    });
    expect(db.supportTicket.rows[0]!.steps).toBeNull();
  });

  it('links own screenshots; someone else’s or a used one is refused', async () => {
    const shot = await svc.uploadAttachment(student, png());
    const t = await create(bug({ attachmentIds: [shot.id] }));
    expect(t.attachments.map((a) => a.id)).toEqual([shot.id]);

    // Already linked → can't be reused.
    await expectCode(
      create(bug({ attachmentIds: [shot.id] })),
      ErrorCode.SUPPORT_ATTACHMENT_INVALID,
      400,
    );
    // Another student's upload → refused, and nothing was created.
    const foreign = await svc.uploadAttachment(other, png());
    const before = db.supportTicket.rows.length;
    await expectCode(
      create(bug({ attachmentIds: [foreign.id] })),
      ErrorCode.SUPPORT_ATTACHMENT_INVALID,
      400,
    );
    expect(db.supportTicket.rows.length).toBe(before);
  });

  it(`refuses more than ${SUPPORT_LIMITS.ticketsPerDay} tickets a day`, async () => {
    for (let i = 0; i < SUPPORT_LIMITS.ticketsPerDay; i++) await create(bug());
    await expectCode(create(bug()), ErrorCode.SUPPORT_TOO_MANY, 429);
  });
});

describe('screenshots', () => {
  it('stores images privately under support/', async () => {
    const a = await svc.uploadAttachment(student, png('My shot.png'));
    expect(a).toMatchObject({ mimeType: 'image/png', originalName: 'My shot.png' });
    const key = db.supportAttachment.rows[0]!.key as string;
    expect(key).toMatch(/^support\/\d{4}\/\d{2}\/[a-f0-9]{32}\.png$/);
    expect(storage.objects.has(key)).toBe(true);
  });

  it('refuses non-images, fake images and big files', async () => {
    await expectCode(
      svc.uploadAttachment(student, { ...png(), mimetype: 'application/pdf' }),
      ErrorCode.FILE_TYPE_NOT_ALLOWED,
      400,
    );
    await expectCode(
      svc.uploadAttachment(student, { ...png(), buffer: Buffer.from('<html>') }),
      ErrorCode.FILE_TYPE_NOT_ALLOWED,
      400,
    );
    await expectCode(
      svc.uploadAttachment(student, { ...png(), size: 6 * 1024 * 1024 }),
      ErrorCode.FILE_TOO_LARGE,
      413,
    );
    await expectCode(svc.uploadAttachment(student, undefined), ErrorCode.FILE_REQUIRED, 400);
  });

  it('only the ticket’s student and admins can read one', async () => {
    const shot = await svc.uploadAttachment(student, png());
    await create(bug({ attachmentIds: [shot.id] }));
    await expect(svc.readAttachment(student, shot.id)).resolves.toMatchObject({
      contentType: 'image/png',
    });
    await expect(svc.readAttachment(admin, shot.id)).resolves.toBeTruthy();
    await expectCode(svc.readAttachment(other, shot.id), ErrorCode.NOT_FOUND, 404);
  });
});

describe('ownership', () => {
  it('a student sees only their own tickets; another’s answers 404', async () => {
    const mine = await create(bug());
    await create(bug({ subject: 'Other student bug' }), other);
    expect((await svc.listOwn(student)).map((t) => t.id)).toEqual([mine.id]);
    await expectCode(svc.getOwn(other, mine.id), ErrorCode.SUPPORT_TICKET_NOT_FOUND, 404);
    await expectCode(
      svc.replyOwn(other, mine.id, { body: 'hi' }),
      ErrorCode.SUPPORT_TICKET_NOT_FOUND,
      404,
    );
  });
});

describe('conversation and statuses', () => {
  it('admin reply: OPEN → IN_PROGRESS (audited), assigns, notifies the student', async () => {
    const t = await create(bug());
    const r = await svc.reply(t.id, { body: 'Which browser do you use?' }, adminMeta());
    expect(r.status).toBe('IN_PROGRESS');
    expect(r.assignee?.id).toBe(admin.id);
    expect(r.awaitingStudent).toBe(true);
    expect(r.messages).toMatchObject([
      { body: 'Which browser do you use?', fromStaff: true, authorName: 'Admin' },
    ]);
    const audit = db.auditLog.rows.find((a) => a.action === 'SUPPORT_STATUS_CHANGED');
    expect(audit).toMatchObject({ entityType: 'SupportTicket', entityId: t.id });
    const n = db.notification.rows.find((x) => x.userId === student.id);
    expect(n).toMatchObject({ type: 'SYSTEM' });
    expect(n?.data).toMatchObject({ kind: 'SUPPORT_REPLY', ticketId: t.id });

    // The student does not see which admin answered.
    const mine = await svc.getOwn(student, t.id);
    expect(mine.messages[0]?.authorName).toBeNull();
  });

  it('student reply reopens a RESOLVED ticket; a CLOSED one cannot be answered', async () => {
    const t = await create(bug());
    await svc.update(t.id, { status: SupportStatus.RESOLVED }, adminMeta());
    const reopened = await svc.replyOwn(student, t.id, { body: 'Still broken' });
    expect(reopened.status).toBe('OPEN');
    expect(reopened.resolvedAt).toBeNull();
    expect(reopened.awaitingStudent).toBe(false);

    await svc.update(t.id, { status: SupportStatus.CLOSED }, adminMeta());
    await expectCode(
      svc.replyOwn(student, t.id, { body: 'Again' }),
      ErrorCode.SUPPORT_TICKET_CLOSED,
      409,
    );
    expect((await svc.getOwn(student, t.id)).canReply).toBe(false);
  });

  it('status change is audited and RESOLVED notifies; priority change is audited', async () => {
    const t = await create(bug());
    const r = await svc.update(t.id, { status: SupportStatus.RESOLVED }, adminMeta());
    expect(r.status).toBe('RESOLVED');
    expect(r.resolvedAt).not.toBeNull();
    expect(db.auditLog.rows.map((a) => a.action)).toEqual(['SUPPORT_STATUS_CHANGED']);
    expect(db.notification.rows[0]?.data).toMatchObject({
      kind: 'SUPPORT_STATUS',
      status: 'RESOLVED',
    });

    await svc.update(t.id, { priority: 'HIGH' }, adminMeta());
    expect(db.auditLog.rows.map((a) => a.action)).toContain('SUPPORT_TICKET_UPDATED');
  });

  it('assigns only to an active admin', async () => {
    const t = await create(bug());
    await expectCode(
      svc.update(t.id, { assigneeId: other.id }, adminMeta()),
      ErrorCode.VALIDATION_FAILED,
      400,
    );
    const r = await svc.update(t.id, { assigneeId: admin.id }, adminMeta());
    expect(r.assignee?.id).toBe(admin.id);
    const u = await svc.update(t.id, { assigneeId: null }, adminMeta());
    expect(u.assignee).toBeNull();
  });

  it('missing ticket → 404', async () => {
    await expectCode(
      svc.update('nope', { status: SupportStatus.CLOSED }, adminMeta()),
      ErrorCode.SUPPORT_TICKET_NOT_FOUND,
      404,
    );
  });
});

describe('signed-out password reset', () => {
  const req = (login: string) => ({ login, contact: '@ali_tg', context: {} });

  it('stores a ticket without linking it to the account; the admin sees the match', async () => {
    await svc.requestPasswordReset(req('Ali'), meta);
    const row = db.supportTicket.rows[0]!;
    expect(row).toMatchObject({
      category: 'PASSWORD_RESET',
      userId: null,
      requesterLogin: 'ali',
      contact: '@ali_tg',
    });
    const t = await svc.get(row.id as string);
    expect(t.matchedUser?.id).toBe(student.id);
    expect(t.student).toBeNull();
  });

  it('answers the same for an unknown login (no enumeration)', async () => {
    await expect(svc.requestPasswordReset(req('nobody'), meta)).resolves.toBeUndefined();
    const t = await svc.get(db.supportTicket.rows[0]!.id as string);
    expect(t.matchedUser).toBeNull();
  });

  it('keeps at most 3 per login a day, silently', async () => {
    for (let i = 0; i < 5; i++) {
      await svc.requestPasswordReset(req('ali'), { ...meta, ip: `10.0.1.${i}` });
    }
    expect(db.supportTicket.rows.length).toBe(SUPPORT_LIMITS.passwordResetPerLoginPerDay);
  });

  it('refuses too many from one IP with 429', async () => {
    for (let i = 0; i < SUPPORT_LIMITS.passwordResetPerIpPerHour; i++) {
      await svc.requestPasswordReset(req(`user${i}`), meta);
    }
    await expectCode(
      svc.requestPasswordReset(req('another'), meta),
      ErrorCode.TOO_MANY_REQUESTS,
      429,
    );
  });
});

describe('admin inbox', () => {
  it('lists with filters and counts OPEN tickets', async () => {
    const a = await create(bug());
    await create({
      category: SupportCategory.ACCESS,
      subject: 'No access',
      description: 'Please open the Python course',
    });
    await svc.update(a.id, { status: SupportStatus.RESOLVED }, adminMeta());
    const all = await svc.list({ page: 1, pageSize: 20, active: false }, admin.id);
    expect(all.total).toBe(2);
    expect(all.openCount).toBe(1);
    expect(all.items[0]?.student?.fullName).toBe('Ali');
    const open = await svc.list({ page: 1, pageSize: 20, active: true }, admin.id);
    expect(open.items.map((t) => t.category)).toEqual(['ACCESS']);
    expect((await svc.summary()).openCount).toBe(1);
  });

  it('builds filters: status beats active, assignee me / none, #number search', () => {
    const base = { page: 1, pageSize: 20, active: true };
    expect(supportTicketWhere({ ...base, status: 'CLOSED' }, 'a1').status).toBe('CLOSED');
    expect(supportTicketWhere({ ...base, assignee: 'me' }, 'a1').assigneeId).toBe('a1');
    expect(supportTicketWhere({ ...base, assignee: 'none' }, 'a1').assigneeId).toBeNull();
    const w = supportTicketWhere({ ...base, search: '#12' }, 'a1');
    expect(w.OR?.[0]).toEqual({ number: 12 });
  });
});
