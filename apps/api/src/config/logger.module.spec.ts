import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pino from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { AppConfig } from './app-config';
import { parseEnv } from './env';
import { buildLoggerParams } from './logger.module';

/** The parts of the pino-http options these tests read. */
type PinoHttpOptions = {
  level?: string;
  transport?: { target?: string; targets?: { target: string; level: string; options: unknown }[] };
  customLogLevel: (req: IncomingMessage, res: ServerResponse, err?: Error) => string;
};

function configFor(env: Record<string, string>): AppConfig {
  return new AppConfig(
    parseEnv({
      DATABASE_URL: 'postgresql://unused',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      ...env,
    }),
  );
}

function optionsFor(env: Record<string, string>): PinoHttpOptions {
  return buildLoggerParams(configFor(env)).pinoHttp as unknown as PinoHttpOptions;
}

describe('buildLoggerParams', () => {
  it('is silent in tests', () => {
    const opts = optionsFor({ NODE_ENV: 'test', LOG_DIR: '/tmp/x' });
    expect(opts.level).toBe('silent');
    expect(opts.transport).toBeUndefined();
  });

  it('pretty-prints in development and never writes files', () => {
    const opts = optionsFor({ NODE_ENV: 'development', LOG_DIR: '/tmp/x' });
    expect(opts.transport?.target).toBe('pino-pretty');
    expect(opts.transport?.targets).toBeUndefined();
  });

  it('logs plain JSON to stdout in production without LOG_DIR', () => {
    const opts = optionsFor({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
    expect(opts.level).toBe('warn');
    expect(opts.transport).toBeUndefined();
  });

  it('adds stdout, app and error files in production with LOG_DIR', () => {
    const opts = optionsFor({ NODE_ENV: 'production', LOG_DIR: '/app/logs' });
    const targets = opts.transport?.targets ?? [];
    expect(targets.map((t) => [t.target, t.level])).toEqual([
      ['pino/file', 'info'],
      ['pino-roll', 'info'],
      ['pino-roll', 'error'],
    ]);
    expect(targets[1]?.options).toMatchObject({
      file: join('/app/logs', 'app'),
      frequency: 'daily',
      limit: { count: 30, removeOtherLogFiles: true },
    });
    expect(targets[2]?.options).toMatchObject({ file: join('/app/logs', 'error') });
  });

  it('logs 5xx and errors as error, 4xx as warn, the rest as info', () => {
    const level = optionsFor({ NODE_ENV: 'production' }).customLogLevel;
    const req = {} as IncomingMessage;
    const res = (statusCode: number) => ({ statusCode }) as ServerResponse;
    expect(level(req, res(200))).toBe('info');
    expect(level(req, res(302))).toBe('info');
    expect(level(req, res(404))).toBe('warn');
    expect(level(req, res(503))).toBe('error');
    expect(level(req, res(200), new Error('boom'))).toBe('error');
  });
});

describe('log files (real pino-roll transport)', () => {
  let dir: string | undefined;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('writes everything to app.*.log and only errors to error.*.log', async () => {
    dir = mkdtempSync(join(tmpdir(), 'onlinedars-logs-'));
    const opts = optionsFor({ NODE_ENV: 'production', LOG_DIR: dir });
    // Same file targets as production, minus stdout to keep test output clean.
    const targets = (opts.transport?.targets ?? []).filter((t) => t.target === 'pino-roll');
    const transport = pino.transport({ targets });
    const logger = pino({ level: 'info' }, transport);

    logger.info({ marker: 'info-line' }, 'all good');
    logger.error({ marker: 'error-line' }, 'something broke');
    await new Promise<void>((resolve) => {
      transport.on('close', () => resolve());
      logger.flush();
      transport.end();
    });

    const files = readdirSync(dir);
    const appFile = files.find((f) => /^app\.\d{4}-\d{2}-\d{2}\.\d+\.log$/.test(f));
    const errorFile = files.find((f) => /^error\.\d{4}-\d{2}-\d{2}\.\d+\.log$/.test(f));
    expect(appFile).toBeDefined();
    expect(errorFile).toBeDefined();

    const app = readFileSync(join(dir, appFile!), 'utf8');
    const errors = readFileSync(join(dir, errorFile!), 'utf8');
    expect(app).toContain('info-line');
    expect(app).toContain('error-line');
    expect(errors).toContain('error-line');
    expect(errors).not.toContain('info-line');
    // JSON lines, so they can be read with jq.
    expect(JSON.parse(errors.trim().split('\n')[0]!)).toMatchObject({
      level: 50,
      msg: 'something broke',
    });
  }, 15_000);
});
