import type { Readable } from 'node:stream';
import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { parseRange } from '../media/range';
import type { ByteRange, ObjectInfo } from './storage/storage.service';

/**
 * Streams a stored object with HTTP Range support (200 / 206 / 416), so a video can be seeked and
 * is never loaded into memory. The caller sets access and caching headers first.
 */
export async function streamObject(
  req: Request,
  res: Response,
  info: ObjectInfo,
  read: (range: ByteRange) => Promise<Readable>,
): Promise<void> {
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', info.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const range = parseRange(req.headers.range, info.size);
  if (range === 'unsatisfiable') {
    res.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
    res.setHeader('Content-Range', `bytes */${info.size}`);
    res.end();
    return;
  }
  if (info.size === 0) {
    res.status(HttpStatus.OK).setHeader('Content-Length', '0');
    res.end();
    return;
  }
  const part = range ?? { start: 0, end: info.size - 1 };
  res.status(range ? HttpStatus.PARTIAL_CONTENT : HttpStatus.OK);
  res.setHeader('Content-Length', String(part.end - part.start + 1));
  if (range) res.setHeader('Content-Range', `bytes ${part.start}-${part.end}/${info.size}`);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const body = await read(part);
  // Seeking aborts the previous request: stop reading storage when the client goes away.
  res.on('close', () => body.destroy());
  body.on('error', () => res.destroy());
  body.pipe(res);
}
