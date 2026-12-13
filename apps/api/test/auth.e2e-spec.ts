/**
 * API e2e: admin-created accounts only (no public sign-up) → login → me → refresh → logout,
 * plus 401/403 and the DB-level 4×6 rule.
 * Needs a migrated Postgres at DATABASE_URL; the whole file is skipped when it is not set.
 */
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ErrorCode, OtpPurpose, REFRESH_COOKIE_NAME, Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { Roles } from '../src/common/decorators';
import { ConsoleSmsProvider } from '../src/modules/auth/sms/console-sms.provider';
import { SmsProvider } from '../src/modules/auth/sms/sms-provider';
import { createUserAndLogin } from './users';

/** Test-only routes to prove role checks on the real guard stack. */
@Controller('e2e-probe')
class ProbeController {
  @Roles(Role.ADMIN)
  @Get('admin')
  admin() {
    return { ok: true };
  }

  @Roles(Role.ADMIN, Role.CONTENT_MANAGER)
  @Get('content')
  content() {
    return { ok: true };
  }
}

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `e2e${Date.now()}`;
const email = (name: string) => `${name}.${RUN}@test.onlinedars.uz`;
const PASSWORD = 'Parol12345!';

function refreshCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((v) => v.startsWith(`${REFRESH_COOKIE_NAME}=`));
  return c?.split(';')[0];
}

describe.skipIf(!hasDb)('auth e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let sms: ConsoleSmsProvider;
  const prisma = new PrismaClient();

  beforeAll(async () => {
    sms = new ConsoleSmsProvider();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(SmsProvider)
      .useValue(sms)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await prisma.course.deleteMany({ where: { slug: { endsWith: RUN } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.otpCode.deleteMany({ where: { phone: { startsWith: '+99899' } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('GET /api/v1/health → {status:"ok"}', async () => {
    const res = await http.get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('serves the OpenAPI document', async () => {
    const res = await http.get('/api/docs/openapi.json').expect(200);
    expect(res.body.paths).toHaveProperty('/api/v1/auth/login');
  });

  describe('no public sign-up', () => {
    it('POST /auth/register does not exist', async () => {
      await http
        .post('/api/v1/auth/register')
        .send({ fullName: 'Begona Odam', email: email('stranger'), password: PASSWORD })
        .expect(404);
      expect(await prisma.user.count({ where: { email: email('stranger') } })).toBe(0);
    });

    it('sign-up OTPs cannot be requested', async () => {
      const res = await http
        .post('/api/v1/auth/otp/request')
        .send({ phone: '+998991234567', purpose: OtpPurpose.REGISTER })
        .expect(400);
      expect(res.body.code).toBe(ErrorCode.VALIDATION_FAILED);
    });

    it('an unknown login cannot sign in', async () => {
      const res = await http
        .post('/api/v1/auth/login')
        .send({ login: email('stranger'), password: PASSWORD })
        .expect(401);
      expect(res.body.code).toBe(ErrorCode.INVALID_CREDENTIALS);
    });
  });

  describe('login → me → refresh → logout', () => {
    const user = { fullName: 'E2E Talaba', email: email('student'), password: PASSWORD };
    let access = '';
    let cookie = '';

    beforeAll(async () => {
      await createUserAndLogin(app, http, prisma, user);
    });

    it('rejects an invalid body with 400 VALIDATION_FAILED', async () => {
      const res = await http.post('/api/v1/auth/login').send({ login: 'x' }).expect(400);
      expect(res.body.code).toBe(ErrorCode.VALIDATION_FAILED);
    });

    it('logs in and sets an httpOnly refresh cookie scoped to /api/v1/auth', async () => {
      const res = await http
        .post('/api/v1/auth/login')
        .send({ login: user.email.toUpperCase(), password: PASSWORD })
        .expect(200);
      expect(res.body.user).toMatchObject({ email: user.email, role: 'STUDENT' });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      const raw = (res.headers['set-cookie'] as unknown as string[]).join(';');
      expect(raw).toMatch(/HttpOnly/i);
      expect(raw).toMatch(/Path=\/api\/v1\/auth/);
      expect(raw).toMatch(/SameSite=Lax/i);
      access = res.body.accessToken;
      cookie = refreshCookie(res) ?? '';
      expect(cookie).toContain(`${REFRESH_COOKIE_NAME}=`);
    });

    it('rejects a wrong password with 401 INVALID_CREDENTIALS', async () => {
      const res = await http
        .post('/api/v1/auth/login')
        .send({ login: user.email, password: 'wrong-password' })
        .expect(401);
      expect(res.body.code).toBe(ErrorCode.INVALID_CREDENTIALS);
    });

    it('GET /auth/me returns the caller', async () => {
      const res = await http
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(res.body.email).toBe(user.email);
    });

    it('GET /auth/me without or with a bad token → 401', async () => {
      expect((await http.get('/api/v1/auth/me').expect(401)).body.code).toBe(
        ErrorCode.UNAUTHORIZED,
      );
      await http.get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
    });

    it('refresh rotates the cookie; replaying the old cookie revokes the session', async () => {
      const r1 = await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(200);
      const next = refreshCookie(r1)!;
      expect(next).toBeTruthy();
      expect(next).not.toBe(cookie);

      const replay = await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
      expect(replay.body.code).toBe(ErrorCode.REFRESH_TOKEN_REUSED);
      // Session is revoked: the newest cookie and the access token die too.
      await http.post('/api/v1/auth/refresh').set('Cookie', next).expect(401);
      await http
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${r1.body.accessToken}`)
        .expect(401);
    });

    it('logout revokes the session (refresh and access token stop working)', async () => {
      const login = await http
        .post('/api/v1/auth/login')
        .send({ login: user.email, password: PASSWORD })
        .expect(200);
      const c = refreshCookie(login)!;
      await http.post('/api/v1/auth/logout').set('Cookie', c).expect(204);
      await http.post('/api/v1/auth/refresh').set('Cookie', c).expect(401);
      await http
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(401);
    });

    it('refresh without a cookie → 401 REFRESH_TOKEN_INVALID', async () => {
      const res = await http.post('/api/v1/auth/refresh').expect(401);
      expect(res.body.code).toBe(ErrorCode.REFRESH_TOKEN_INVALID);
    });
  });

  describe('roles and own profile', () => {
    let studentToken = '';
    let managerToken = '';
    let adminToken = '';

    beforeAll(async () => {
      const as = (name: string, role: Role) =>
        createUserAndLogin(app, http, prisma, {
          fullName: `Rol ${name}`,
          email: email(name),
          password: PASSWORD,
          role,
        }).then((b) => b.accessToken);
      studentToken = await as('rolestudent', Role.STUDENT);
      managerToken = await as('manager', Role.CONTENT_MANAGER);
      adminToken = await as('admin', Role.ADMIN);
    });

    it('STUDENT on an ADMIN route → 403 FORBIDDEN', async () => {
      const res = await http
        .get('/api/v1/e2e-probe/admin')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
      expect(res.body.code).toBe(ErrorCode.FORBIDDEN);
    });

    it('CONTENT_MANAGER: content route OK, ADMIN-only route 403', async () => {
      await http
        .get('/api/v1/e2e-probe/content')
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);
      await http
        .get('/api/v1/e2e-probe/admin')
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(403);
    });

    it('ADMIN passes', async () => {
      await http
        .get('/api/v1/e2e-probe/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });

    it('anonymous on a role route → 401', async () => {
      await http.get('/api/v1/e2e-probe/admin').expect(401);
    });

    it('a student updates their own profile; the response never leaks the hash', async () => {
      const res = await http
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ fullName: 'Yangi Ism' })
        .expect(200);
      expect(res.body.fullName).toBe('Yangi Ism');
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('change password requires the current password', async () => {
      const res = await http
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ currentPassword: 'wrong', newPassword: 'YangiParol123' })
        .expect(400);
      expect(res.body.code).toBe(ErrorCode.WRONG_PASSWORD);
    });

    describe('admin creates accounts with course access', () => {
      const phone = `+99899${String(Date.now()).slice(-7)}`;
      const username = `talaba.${String(Date.now()).slice(-7)}`;
      const body = (courseIds: string[]) => ({
        fullName: 'Yangi Talaba',
        username,
        email: email('created'),
        phone,
        password: PASSWORD,
        courseIds,
      });
      let courseId = '';

      beforeAll(async () => {
        const c = await prisma.course.create({
          data: { slug: `access-${RUN}`, title: 'Access test' },
        });
        courseId = c.id;
      });

      it('only an ADMIN may create accounts', async () => {
        await http
          .post('/api/v1/admin/students')
          .send(body([courseId]))
          .expect(401);
        for (const token of [studentToken, managerToken]) {
          await http
            .post('/api/v1/admin/students')
            .set('Authorization', `Bearer ${token}`)
            .send(body([courseId]))
            .expect(403);
        }
      });

      it('rejects an unknown course id (and creates nothing)', async () => {
        await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(body([courseId, 'no-such-course']))
          .expect(404);
        expect(await prisma.user.count({ where: { email: email('created') } })).toBe(0);
      });

      it('creates the student with access; they sign in by login or phone', async () => {
        const res = await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(body([courseId]))
          .expect(201);
        expect(res.body).toMatchObject({
          username,
          email: email('created'),
          phone,
          enrollments: 1,
        });
        expect(res.body).not.toHaveProperty('passwordHash');

        const user = await prisma.user.findUniqueOrThrow({
          where: { email: email('created') },
          include: { enrollments: true },
        });
        expect(user.role).toBe(Role.STUDENT);
        expect(user.enrollments.map((e) => [e.courseId, e.source])).toEqual([[courseId, 'ADMIN']]);
        expect(
          await prisma.auditLog.count({
            where: { entityId: user.id, action: 'USER_CREATED' },
          }),
        ).toBe(1);

        await http
          .post('/api/v1/auth/login')
          .send({ login: username.toUpperCase(), password: PASSWORD })
          .expect(200);
        await http
          .post('/api/v1/auth/login')
          .send({ login: phone, password: PASSWORD })
          .expect(200);
      });

      it('409 for a taken login', async () => {
        const res = await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ ...body([]), email: undefined, phone: undefined })
          .expect(409);
        expect(res.body.code).toBe(ErrorCode.USERNAME_TAKEN);
      });

      it('409 for a taken email', async () => {
        const res = await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ ...body([]), username: `${username}.2`, phone: undefined })
          .expect(409);
        expect(res.body.code).toBe(ErrorCode.EMAIL_TAKEN);
      });

      it('400 for an invalid login', async () => {
        await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ ...body([]), username: '1 bad' })
          .expect(400);
      });
    });

    describe('login + password only; the student completes the profile', () => {
      const username = `bare.${String(Date.now()).slice(-7)}`;
      const phone = `+99897${String(Date.now()).slice(-7)}`;
      let token = '';

      it('creates the account without a name; the login stands in and the profile is incomplete', async () => {
        const res = await http
          .post('/api/v1/admin/students')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ username, password: PASSWORD })
          .expect(201);
        expect(res.body).toMatchObject({ username, fullName: username });

        const login = await http
          .post('/api/v1/auth/login')
          .send({ login: username, password: PASSWORD })
          .expect(200);
        token = login.body.accessToken as string;
        expect(login.body.user).toMatchObject({ fullName: username, profileComplete: false });
      });

      it('the student sets their name and phone; the profile is then complete', async () => {
        const res = await http
          .patch('/api/v1/users/me')
          .set('Authorization', `Bearer ${token}`)
          .send({ fullName: 'Bare Talaba', phone })
          .expect(200);
        expect(res.body).toMatchObject({
          fullName: 'Bare Talaba',
          phone,
          phoneVerified: false,
          profileComplete: true,
        });
        // The phone works as a login right away.
        await http
          .post('/api/v1/auth/login')
          .send({ login: phone, password: PASSWORD })
          .expect(200);
      });

      it('409 PHONE_TAKEN for a number another account uses', async () => {
        const other = await createUserAndLogin(app, http, prisma, {
          fullName: 'Phone Owner',
          email: email('phoneowner'),
          password: PASSWORD,
        });
        const res = await http
          .patch('/api/v1/users/me')
          .set('Authorization', `Bearer ${other.accessToken}`)
          .send({ phone })
          .expect(409);
        expect(res.body.code).toBe(ErrorCode.PHONE_TAKEN);
      });
    });

    describe('admin resets any password', () => {
      let target: { id: string; token: string };
      const newPassword = 'Yangi-Parol-2026';

      beforeAll(async () => {
        const b = await createUserAndLogin(app, http, prisma, {
          fullName: 'Forgetful Student',
          email: email('forgetful'),
          password: PASSWORD,
        });
        target = { id: b.user.id, token: b.accessToken };
      });

      it('only an ADMIN may reset, and not their own password', async () => {
        const url = `/api/v1/admin/users/${target.id}/password`;
        await http.post(url).send({ newPassword }).expect(401);
        for (const t of [studentToken, managerToken]) {
          await http
            .post(url)
            .set('Authorization', `Bearer ${t}`)
            .send({ newPassword })
            .expect(403);
        }
        const me = await http
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
        await http
          .post(`/api/v1/admin/users/${me.body.id as string}/password`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ newPassword })
          .expect(403);
      });

      it('400 for a too-short password, 404 for an unknown user', async () => {
        await http
          .post(`/api/v1/admin/users/${target.id}/password`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ newPassword: 'short' })
          .expect(400);
        await http
          .post('/api/v1/admin/users/no-such-user/password')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ newPassword })
          .expect(404);
      });

      it('sets the new password, signs the user out and audits it', async () => {
        await http
          .post(`/api/v1/admin/users/${target.id}/password`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ newPassword })
          .expect(204);
        await http
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${target.token}`)
          .expect(401);
        await http
          .post('/api/v1/auth/login')
          .send({ login: email('forgetful'), password: PASSWORD })
          .expect(401);
        await http
          .post('/api/v1/auth/login')
          .send({ login: email('forgetful'), password: newPassword })
          .expect(200);
        expect(
          await prisma.auditLog.count({
            where: { entityId: target.id, action: 'PASSWORD_RESET_BY_ADMIN' },
          }),
        ).toBe(1);
      });
    });
  });

  describe('DB-level 4×6 rule (triggers in migrations 0001_init, 0010_optional_tests)', () => {
    it('rejects a 5th practice, a 7th question, and switching on an incomplete test', async () => {
      const course = await prisma.course.create({
        data: { slug: `rule-${RUN}`, title: 'Rule test' },
      });
      try {
        const mod = await prisma.module.create({
          data: { courseId: course.id, title: 'M', position: 1 },
        });
        const lesson = await prisma.lesson.create({
          data: { moduleId: mod.id, title: 'L', position: 1 },
        });

        await expect(
          prisma.lesson.update({ where: { id: lesson.id }, data: { testEnabled: true } }),
        ).rejects.toThrow(/TEST_INCOMPLETE/);

        const practices = [];
        for (let p = 1; p <= 4; p++) {
          practices.push(
            await prisma.practice.create({
              data: { lessonId: lesson.id, title: `P${p}`, position: p },
            }),
          );
        }
        await expect(
          prisma.practice.create({ data: { lessonId: lesson.id, title: 'P5', position: 5 } }),
        ).rejects.toThrow(/LESSON_PRACTICE_LIMIT/);

        for (const pr of practices) {
          for (let q = 1; q <= 6; q++) {
            await prisma.question.create({
              data: {
                practiceId: pr.id,
                type: 'TRUE_FALSE',
                prompt: `Q${q}`,
                position: q,
                options: {
                  create: [
                    { text: "To'g'ri", isCorrect: true, position: 1 },
                    { text: "Noto'g'ri", position: 2 },
                  ],
                },
              },
            });
          }
        }
        await expect(
          prisma.question.create({
            data: { practiceId: practices[0]!.id, type: 'TRUE_FALSE', prompt: 'Q7', position: 7 },
          }),
        ).rejects.toThrow(/PRACTICE_QUESTION_LIMIT/);

        const complete = await prisma.lesson.update({
          where: { id: lesson.id },
          data: { testEnabled: true },
        });
        expect(complete.testEnabled).toBe(true);
      } finally {
        await prisma.course.delete({ where: { id: course.id } });
      }
    });
  });
});
