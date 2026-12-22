/**
 * "Report a problem": students open tickets with screenshots and talk to admins; a signed-out
 * user can ask for a password reset. Checks ownership, roles, the audit log, notifications and
 * the signed-out limits. Every user and ticket it creates is removed afterwards.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ErrorCode, Role, SUPPORT_LIMITS } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `sup${Date.now()}`;
const email = (name: string) => `${name}.${RUN}@test.onlinedars.uz`;
const PASSWORD = 'Parol12345!';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
/** A per-run client address (the API trusts one proxy hop), so the IP limit starts at zero. */
const octet = () => Math.floor(Math.random() * 250) + 1;
const fakeIp = () => `10.${octet()}.${octet()}.${octet()}`;

describe.skipIf(!hasDb)('support tickets e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens: Record<'s1' | 's2' | 'admin' | 'manager', string> = {
    s1: '',
    s2: '',
    admin: '',
    manager: '',
  };
  const ids: Record<string, string> = {};
  const auth = (who: keyof typeof tokens) => ({ Authorization: `Bearer ${tokens[who]}` });
  let ticketId = '';
  let shotId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());

    const roles = {
      s1: Role.STUDENT,
      s2: Role.STUDENT,
      admin: Role.ADMIN,
      manager: Role.CONTENT_MANAGER,
    } as const;
    for (const who of ['s1', 's2', 'admin', 'manager'] as const) {
      const body = await createUserAndLogin(app, http, prisma, {
        fullName: `Test ${who}`,
        email: email(who),
        password: PASSWORD,
        role: roles[who],
      });
      ids[who] = body.user.id;
      tokens[who] = body.accessToken;
    }
  });

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.supportTicket.deleteMany({
      where: { OR: [{ userId: { in: userIds } }, { requesterLogin: { contains: RUN } }] },
    });
    await prisma.supportAttachment.deleteMany({ where: { uploadedById: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('needs a sign-in; staff cannot open student tickets; only ADMIN sees the inbox', async () => {
    await http.post('/api/v1/support/tickets').send({}).expect(401);
    await http.get('/api/v1/me/support/tickets').expect(401);
    await http
      .post('/api/v1/support/tickets')
      .set(auth('admin'))
      .send({ category: 'OTHER', subject: 'Hello', description: 'Staff cannot do this' })
      .expect(403);
    await http.get('/api/v1/admin/support/tickets').set(auth('s1')).expect(403);
    await http.get('/api/v1/admin/support/tickets').set(auth('manager')).expect(403);
    await http.get('/api/v1/admin/support/summary').set(auth('admin')).expect(200);
  });

  it('student uploads a screenshot and reports a bug with page context', async () => {
    const up = await http
      .post('/api/v1/support/attachments')
      .set(auth('s1'))
      .attach('file', PNG, { filename: 'xato.png', contentType: 'image/png' })
      .expect(201);
    shotId = up.body.id;
    expect(up.body).toMatchObject({ mimeType: 'image/png', originalName: 'xato.png' });

    await http
      .post('/api/v1/support/attachments')
      .set(auth('s1'))
      .attach('file', Buffer.from('%PDF-1.4'), {
        filename: 'a.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    const res = await http
      .post('/api/v1/support/tickets')
      .set(auth('s1'))
      .set('User-Agent', 'e2e-browser')
      .send({
        category: 'BUG',
        subject: 'Video does not start',
        steps: 'Open the lesson, press play',
        expected: 'It plays',
        actual: 'Black screen',
        attachmentIds: [shotId],
        context: { pageUrl: 'http://localhost:3000/cabinet', screen: '1280x800' },
      })
      .expect(201);
    ticketId = res.body.id;
    expect(res.body).toMatchObject({ status: 'OPEN', category: 'BUG', canReply: true });
    expect(res.body.attachments).toHaveLength(1);

    // A BUG without "what happened" is refused.
    await http
      .post('/api/v1/support/tickets')
      .set(auth('s1'))
      .send({ category: 'BUG', subject: 'Broken' })
      .expect(400);
  });

  it('ownership: another student gets 404 for the ticket and the screenshot', async () => {
    await http.get(`/api/v1/me/support/tickets/${ticketId}`).set(auth('s1')).expect(200);
    const res = await http
      .get(`/api/v1/me/support/tickets/${ticketId}`)
      .set(auth('s2'))
      .expect(404);
    expect(res.body.code).toBe(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
    await http
      .post(`/api/v1/me/support/tickets/${ticketId}/messages`)
      .set(auth('s2'))
      .send({ body: 'not mine' })
      .expect(404);
    const list = await http.get('/api/v1/me/support/tickets').set(auth('s2')).expect(200);
    expect(list.body).toEqual([]);

    await http.get(`/api/v1/support/attachments/${shotId}`).set(auth('s2')).expect(404);
    await http.get(`/api/v1/support/attachments/${shotId}`).set(auth('manager')).expect(403);
    const img = await http
      .get(`/api/v1/support/attachments/${shotId}`)
      .set(auth('admin'))
      .expect(200);
    expect(img.headers['content-type']).toContain('image/png');
    expect(img.headers['x-content-type-options']).toBe('nosniff');
  });

  it('admin sees context, answers (notifies, audits), resolves; student reopens by replying', async () => {
    const inbox = await http
      .get('/api/v1/admin/support/tickets?active=true&category=BUG&search=Video')
      .set(auth('admin'))
      .expect(200);
    expect(inbox.body.items.map((t: { id: string }) => t.id)).toContain(ticketId);
    expect(inbox.body.openCount).toBeGreaterThanOrEqual(1);

    const detail = await http
      .get(`/api/v1/admin/support/tickets/${ticketId}`)
      .set(auth('admin'))
      .expect(200);
    expect(detail.body).toMatchObject({
      context: { pageUrl: 'http://localhost:3000/cabinet', screen: '1280x800' },
      serverUserAgent: 'e2e-browser',
      student: { id: ids.s1 },
    });

    const replied = await http
      .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
      .set(auth('admin'))
      .send({ body: 'Which browser?' })
      .expect(201);
    expect(replied.body).toMatchObject({ status: 'IN_PROGRESS', assignee: { id: ids.admin } });

    const notes = await http.get('/api/v1/me/notifications').set(auth('s1')).expect(200);
    expect(
      notes.body.items.some(
        (n: { data: { ticketId?: string } | null }) => n.data?.ticketId === ticketId,
      ),
    ).toBe(true);

    await http
      .patch(`/api/v1/admin/support/tickets/${ticketId}`)
      .set(auth('admin'))
      .send({ status: 'RESOLVED', priority: 'HIGH' })
      .expect(200);
    const audit = await prisma.auditLog.findMany({
      where: { entityType: 'SupportTicket', entityId: ticketId },
    });
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['SUPPORT_STATUS_CHANGED']));
    expect(audit).toHaveLength(2);

    const mine = await http
      .post(`/api/v1/me/support/tickets/${ticketId}/messages`)
      .set(auth('s1'))
      .send({ body: 'Chrome. Still broken.' })
      .expect(201);
    expect(mine.body.status).toBe('OPEN');
    expect(mine.body.messages).toHaveLength(2);
    expect(mine.body.messages[0]).toMatchObject({ fromStaff: true, authorName: null });

    await http
      .patch(`/api/v1/admin/support/tickets/${ticketId}`)
      .set(auth('admin'))
      .send({ status: 'CLOSED' })
      .expect(200);
    const closed = await http
      .post(`/api/v1/me/support/tickets/${ticketId}/messages`)
      .set(auth('s1'))
      .send({ body: 'Hello?' })
      .expect(409);
    expect(closed.body.code).toBe(ErrorCode.SUPPORT_TICKET_CLOSED);
  });

  it('signed-out password reset: same answer for any login, admin sees the matching account', async () => {
    const ip = fakeIp();
    const known = await http
      .post('/api/v1/support/password-reset')
      .set('X-Forwarded-For', ip)
      .send({ login: email('s2'), contact: '+998901234567' })
      .expect(202);
    const unknown = await http
      .post('/api/v1/support/password-reset')
      .set('X-Forwarded-For', ip)
      .send({ login: `nobody.${RUN}@test.onlinedars.uz`, contact: '@nobody' })
      .expect(202);
    expect(known.body).toEqual(unknown.body);

    const row = await prisma.supportTicket.findFirstOrThrow({
      where: { requesterLogin: email('s2') },
    });
    expect(row.userId).toBeNull();
    const detail = await http
      .get(`/api/v1/admin/support/tickets/${row.id}`)
      .set(auth('admin'))
      .expect(200);
    expect(detail.body.matchedUser).toMatchObject({ id: ids.s2 });

    // The requester is not linked to the account: the student does not see it in "My reports".
    const list = await http.get('/api/v1/me/support/tickets').set(auth('s2')).expect(200);
    expect(list.body).toEqual([]);
  });

  it('signed-out password reset is limited per login (silently) and per IP (429)', async () => {
    const ip = fakeIp();
    const login = `limit.${RUN}@test.onlinedars.uz`;
    for (let i = 0; i < SUPPORT_LIMITS.passwordResetPerLoginPerDay + 2; i++) {
      await http
        .post('/api/v1/support/password-reset')
        .set('X-Forwarded-For', fakeIp())
        .send({ login, contact: '@me' })
        .expect(202);
    }
    expect(await prisma.supportTicket.count({ where: { requesterLogin: login } })).toBe(
      SUPPORT_LIMITS.passwordResetPerLoginPerDay,
    );

    for (let i = 0; i < SUPPORT_LIMITS.passwordResetPerIpPerHour; i++) {
      await http
        .post('/api/v1/support/password-reset')
        .set('X-Forwarded-For', ip)
        .send({ login: `ip${i}.${RUN}@test.onlinedars.uz`, contact: '@me' })
        .expect(202);
    }
    const res = await http
      .post('/api/v1/support/password-reset')
      .set('X-Forwarded-For', ip)
      .send({ login: `last.${RUN}@test.onlinedars.uz`, contact: '@me' })
      .expect(429);
    expect(res.body.code).toBe(ErrorCode.TOO_MANY_REQUESTS);
  });
});
