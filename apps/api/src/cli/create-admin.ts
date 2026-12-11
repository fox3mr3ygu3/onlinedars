/**
 * Creates the first ADMIN account on a fresh server (there is no sign-up), or resets an existing
 * account's password and makes it an active ADMIN. Run once after the first deploy:
 *
 *   docker compose -f docker-compose.prod.yml run --rm \
 *     -e ADMIN_USERNAME=admin -e ADMIN_PASSWORD='…' -e ADMIN_FULLNAME='Ism Familiya' \
 *     api node dist/cli/create-admin.js
 *
 * Values come from the environment, not arguments, so the password is not in `ps` output.
 */
import { passwordSchema, Role, usernameSchema, emailSchema } from '@onlinedars/shared';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { PasswordService } from '../modules/auth/password.service';

export const adminInputSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(120).default('Administrator'),
  email: emailSchema.optional(),
});
export type AdminInput = z.infer<typeof adminInputSchema>;

export function readAdminInput(env: NodeJS.ProcessEnv): AdminInput {
  const blank = (v?: string) => (v && v.trim() !== '' ? v : undefined);
  const parsed = adminInputSchema.safeParse({
    username: env.ADMIN_USERNAME,
    password: env.ADMIN_PASSWORD,
    fullName: blank(env.ADMIN_FULLNAME),
    email: blank(env.ADMIN_EMAIL),
  });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `ADMIN_${String(i.path[0]).toUpperCase()}`);
    throw new Error(
      `Invalid or missing ${[...new Set(fields)].join(', ')}. Needed: ADMIN_USERNAME ` +
        '(3–32 chars: a-z, 0-9, . _ -; starts with a letter) and ADMIN_PASSWORD (8+ chars).',
    );
  }
  return parsed.data;
}

type AdminPrisma = Pick<PrismaClient, 'user' | 'session'>;

/** Upserts by username. A reset also signs the account out everywhere. */
export async function createOrResetAdmin(
  prisma: AdminPrisma,
  input: AdminInput,
  hash: (password: string) => Promise<string>,
): Promise<'created' | 'updated'> {
  const passwordHash = await hash(input.password);
  const existing = await prisma.user.findUnique({
    where: { username: input.username },
    select: { id: true },
  });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, role: Role.ADMIN, isActive: true, fullName: input.fullName },
    });
    await prisma.session.deleteMany({ where: { userId: existing.id } });
    return 'updated';
  }
  await prisma.user.create({
    data: {
      username: input.username,
      email: input.email ?? null,
      fullName: input.fullName,
      role: Role.ADMIN,
      passwordHash,
      emailVerifiedAt: input.email ? new Date() : null,
    },
  });
  return 'created';
}

async function main(): Promise<void> {
  const input = readAdminInput(process.env);
  const prisma = new PrismaClient();
  try {
    const passwords = new PasswordService();
    const result = await createOrResetAdmin(prisma, input, (p) => passwords.hash(p));
    console.warn(`Admin "${input.username}" ${result}. Sign in at /login with this login.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
