import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { LoggerModule, type Params } from 'nestjs-pino';
import type { TransportTargetOptions } from 'pino';
import { AppConfig } from './app-config';

/** Each log file is split when it passes this size, even within one day. */
const LOG_FILE_MAX_SIZE = '100m';

/**
 * How many rotated files of each kind (`app`, `error`) are kept, besides the current one.
 * With daily rotation that is about a month of history.
 */
const LOG_FILE_KEEP = 30;

function rollingFile(dir: string, name: string, level: string): TransportTargetOptions {
  return {
    target: 'pino-roll',
    level,
    options: {
      // pino-roll adds the date and a counter: app.2026-12-11.1.log
      file: join(dir, name),
      dateFormat: 'yyyy-MM-dd',
      extension: '.log',
      frequency: 'daily',
      size: LOG_FILE_MAX_SIZE,
      mkdir: true,
      limit: { count: LOG_FILE_KEEP, removeOtherLogFiles: true },
    },
  };
}

/**
 * Where logs go:
 * - tests: nowhere (silent);
 * - development: pretty, one line, to the console;
 * - production: JSON to stdout (`docker logs`) and, when LOG_DIR is set, also to daily files in
 *   LOG_DIR: `app.*.log` with everything at LOG_LEVEL and `error.*.log` with errors only.
 *   The files survive container restarts and deploys (the prod compose bind-mounts LOG_DIR).
 */
export function buildLoggerParams(config: AppConfig): Params {
  const { LOG_LEVEL, LOG_DIR } = config.env;

  let transport:
    { targets: TransportTargetOptions[] } | { target: string; options: object } | undefined;
  if (config.isTest) {
    transport = undefined;
  } else if (!config.isProduction) {
    transport = { target: 'pino-pretty', options: { singleLine: true, colorize: true } };
  } else if (LOG_DIR) {
    transport = {
      targets: [
        { target: 'pino/file', level: LOG_LEVEL, options: { destination: 1 } },
        rollingFile(LOG_DIR, 'app', LOG_LEVEL),
        rollingFile(LOG_DIR, 'error', 'error'),
      ],
    };
  }

  return {
    pinoHttp: {
      level: config.isTest ? 'silent' : LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.newPassword',
          '*.otpCode',
          '*.code',
        ],
        censor: '[redacted]',
      },
      // 5xx and thrown errors are errors (they land in error.*.log), 4xx are warnings.
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: {
        ignore: (req) => (req.url ?? '').startsWith('/api/v1/health'),
      },
      transport,
    },
  };
}

/** pino logging. JSON in production (stdout + optional files), pretty in development, silent in tests. Secrets redacted. */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: buildLoggerParams,
    }),
  ],
})
export class AppLoggerModule {}
