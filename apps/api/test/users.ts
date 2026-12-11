/**
 * E2E helper: there is no public sign-up, so tests seed accounts the way an admin would get
 * them (a row with an argon2 hash) and then sign in through the real `POST /auth/login`.
 */
import type { INestApplication } from '@nestjs/common';
import { type AuthResponse, Role } from '@onlinedars/shared';
import type { PrismaClient } from '@prisma/client';
import type request from 'supertest';
import { PasswordService } from '../src/modules/auth/password.service';

export interface TestUser {
  fullName: string;
  email: string;
  password: string;
  role?: Role;
}

/** Creates the user and returns the login body (`accessToken`, `user`). */
export async function createUserAndLogin(
  app: INestApplication,
  http: ReturnType<typeof request>,
  prisma: PrismaClient,
  u: TestUser,
): Promise<AuthResponse> {
  await prisma.user.create({
    data: {
      fullName: u.fullName,
      email: u.email,
      role: u.role ?? Role.STUDENT,
      passwordHash: await app.get(PasswordService).hash(u.password),
    },
  });
  const res = await http
    .post('/api/v1/auth/login')
    .send({ login: u.email, password: u.password })
    .expect(200);
  return res.body as AuthResponse;
}
