import { appendFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';

/** Daily error files older than this many days are deleted when the server starts. */
export const ERROR_LOG_KEEP_DAYS = 30;

const FILE_PATTERN = /^error\.(\d{4}-\d{2}-\d{2})\.log$/;

/** What Next passes to `onRequestError` that is worth keeping. Headers are left out (cookies). */
export interface RequestErrorInfo {
  path: string;
  method: string;
  routePath?: string;
  routeType?: string;
}

function day(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** `error.2026-12-11.log` (UTC day), the same naming as the API's files. */
export function errorLogFileName(now: Date): string {
  return `error.${day(now)}.log`;
}

/**
 * One JSON line, shaped like the API's pino lines (`level` 50 = error) so the same `jq`
 * commands work on both. `digest` is the code Next shows on the error page.
 */
export function errorLogLine(error: unknown, request: RequestErrorInfo, now: Date): string {
  const err = error instanceof Error ? error : new Error(String(error));
  const digest = (error as { digest?: unknown } | null)?.digest;
  return `${JSON.stringify({
    level: 50,
    time: now.getTime(),
    service: 'web',
    msg: err.message,
    ...(typeof digest === 'string' ? { digest } : {}),
    req: {
      method: request.method,
      path: request.path,
      routePath: request.routePath,
      routeType: request.routeType,
    },
    err: { type: err.name, message: err.message, stack: err.stack },
  })}\n`;
}

/** Appends the error to today's file in `dir`. Never throws: logging must not break a page. */
export async function writeErrorLog(
  dir: string,
  error: unknown,
  request: RequestErrorInfo,
  now = new Date(),
): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, errorLogFileName(now)), errorLogLine(error, request, now));
  } catch (e) {
    console.error('[error-log] could not write log file', e);
  }
}

/** Deletes `error.<date>.log` files older than `keepDays`. Other files are left alone. */
export async function pruneErrorLogs(
  dir: string,
  keepDays = ERROR_LOG_KEEP_DAYS,
  now = new Date(),
): Promise<string[]> {
  const cutoff = day(new Date(now.getTime() - keepDays * 24 * 60 * 60 * 1000));
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const old = names.filter((name) => {
    const match = FILE_PATTERN.exec(name);
    return match !== null && match[1]! < cutoff;
  });
  await Promise.allSettled(old.map((name) => unlink(join(dir, name))));
  return old;
}
