import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorLogFileName, errorLogLine, pruneErrorLogs, writeErrorLog } from './error-log';

const NOW = new Date('2026-12-11T10:30:00Z');
const REQUEST = {
  path: '/cabinet/courses/1',
  method: 'GET',
  routePath: '/cabinet/courses/[id]',
  routeType: 'render',
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'web-error-log-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('errorLogLine', () => {
  it('is one JSON line with the request, digest and stack', () => {
    const err = Object.assign(new Error('db down'), { digest: '12345' });
    const line = errorLogLine(err, REQUEST, NOW);
    expect(line.endsWith('\n')).toBe(true);
    expect(line.trim()).not.toContain('\n');
    const parsed = JSON.parse(line);
    expect(parsed).toMatchObject({
      level: 50,
      time: NOW.getTime(),
      service: 'web',
      msg: 'db down',
      digest: '12345',
      req: REQUEST,
      err: { type: 'Error', message: 'db down' },
    });
    expect(parsed.err.stack).toContain('db down');
  });

  it('accepts non-Error values and never includes headers', () => {
    const parsed = JSON.parse(
      errorLogLine('plain string', { ...REQUEST, headers: { cookie: 'secret' } } as never, NOW),
    );
    expect(parsed.msg).toBe('plain string');
    expect(parsed.digest).toBeUndefined();
    expect(JSON.stringify(parsed)).not.toContain('secret');
  });
});

describe('writeErrorLog', () => {
  it("appends to today's file and creates the folder", async () => {
    const nested = join(dir, 'web');
    await writeErrorLog(nested, new Error('first'), REQUEST, NOW);
    await writeErrorLog(nested, new Error('second'), REQUEST, NOW);
    expect(errorLogFileName(NOW)).toBe('error.2026-12-11.log');
    const lines = readFileSync(join(nested, 'error.2026-12-11.log'), 'utf8').trim().split('\n');
    expect(lines.map((l) => JSON.parse(l).msg)).toEqual(['first', 'second']);
  });

  it('does not throw when the folder cannot be written', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const file = join(dir, 'not-a-folder');
    writeFileSync(file, '');
    await expect(
      writeErrorLog(join(file, 'sub'), new Error('x'), REQUEST, NOW),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
  });
});

describe('pruneErrorLogs', () => {
  it('deletes only error files older than the limit', async () => {
    for (const name of [
      'error.2026-10-01.log',
      'error.2026-11-10.log',
      'error.2026-11-11.log',
      'error.2026-12-11.log',
      'notes.txt',
    ]) {
      writeFileSync(join(dir, name), '');
    }
    const removed = await pruneErrorLogs(dir, 30, NOW);
    expect(removed.sort()).toEqual(['error.2026-10-01.log', 'error.2026-11-10.log']);
    expect(readdirSync(dir).sort()).toEqual([
      'error.2026-11-11.log',
      'error.2026-12-11.log',
      'notes.txt',
    ]);
  });

  it('ignores a missing folder', async () => {
    await expect(pruneErrorLogs(join(dir, 'missing'), 30, NOW)).resolves.toEqual([]);
  });
});
