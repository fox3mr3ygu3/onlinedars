/**
 * API e2e for POST /admin/certificates/regenerate-pdfs: only an ADMIN may run it, it answers with
 * the number of queued certificates and writes the audit log. Needs a migrated Postgres at
 * DATABASE_URL; skipped when it is not set.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { createUserAndLogin } from './users';

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `regen${Date.now()}`;
const PASSWORD = 'Parol12345!';

describe.skipIf(!hasDb)('certificate PDF regeneration e2e', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const prisma = new PrismaClient();
  const tokens = { admin: '', manager: '', student: '' };
  let adminId = '';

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
      const login = await createUserAndLogin(app, http, prisma, {
        fullName: `Regen ${who}`,
        email: `${who}.${RUN}@test.onlinedars.uz`,
        password: PASSWORD,
        role,
      });
      tokens[who] = login.accessToken;
      if (who === 'admin') adminId = login.user.id;
    }
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${RUN}@test.onlinedars.uz` } } });
    await prisma.$disconnect();
    await app?.close();
  });

  const regenerate = (who: keyof typeof tokens, status: number) =>
    http
      .post('/api/v1/admin/certificates/regenerate-pdfs')
      .set({ Authorization: `Bearer ${tokens[who]}` })
      .expect(status);

  it('is refused to everyone but an admin', async () => {
    await regenerate('manager', 403);
    await regenerate('student', 403);
  });

  it('queues every certificate that is not revoked and writes the audit log', async () => {
    const expected = await prisma.certificate.count({ where: { revokedAt: null } });
    const res = await regenerate('admin', 202);
    expect(res.body).toEqual({ queued: expected });
    const log = await prisma.auditLog.findFirst({
      where: { actorId: adminId, action: 'CERTIFICATE_PDFS_REGENERATED' },
    });
    expect(log?.after).toEqual({ queued: expected });
  });
});
