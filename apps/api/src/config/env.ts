import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Loads the repo-root `.env` (if present) into process.env. Real env vars win. */
export function loadDotEnv(): void {
  for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  /** Unset/empty: no BullMQ — certificate PDFs render inline in the API. */
  REDIS_URL: optionalString,
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_BUCKET: z.string().default('onlinedars'),
  S3_PUBLIC_URL: optionalString,
  /**
   * Public base of local-disk file links (`STORAGE_DRIVER=local`), e.g.
   * https://example.uz/api/v1/files. Default `${API_URL}/files`, which is only right when
   * API_URL is the browser-facing address (dev); in Docker API_URL is the internal one.
   */
  FILES_PUBLIC_URL: optionalString,
  ESKIZ_EMAIL: optionalString,
  ESKIZ_PASSWORD: optionalString,
  ESKIZ_FROM: z.string().default('4546'),
  SENTRY_DSN: optionalString,
  /** Sentry environment name, e.g. staging or production. Default: NODE_ENV. */
  SENTRY_ENVIRONMENT: optionalString,
  WEB_URL: z.string().default('http://localhost:3000'),
  API_URL: z.string().default('http://localhost:4000/api/v1'),
  /** Comma-separated extra CORS origins. WEB_URL is always allowed. */
  CORS_ORIGINS: optionalString,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /**
   * Production only: also write logs to daily-rotated files in this folder (`app.*.log`,
   * `error.*.log`, about 30 files of each kept). Unset: stdout only. The Docker images set
   * /app/logs, which the prod compose bind-mounts to /opt/onlinedars/logs/<service>.
   */
  LOG_DIR: optionalString,
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}
