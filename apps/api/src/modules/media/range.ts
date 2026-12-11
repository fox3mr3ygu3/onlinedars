import type { ByteRange } from '../files/storage/storage.service';

/**
 * Parses a single-range `Range: bytes=…` header against the object size.
 * - `null`: no (usable) Range header → send the whole object with 200;
 * - `'unsatisfiable'`: answer 416;
 * - otherwise the inclusive range to send with 206.
 * Multi-range requests are answered with the whole object (browsers never send them for video).
 */
export function parseRange(
  header: string | undefined,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, rawStart, rawEnd] = m;
  if (rawStart === '' && rawEnd === '') return null;
  if (size === 0) return 'unsatisfiable';
  let start: number;
  let end: number;
  if (rawStart === '') {
    // Suffix range: the last N bytes.
    const n = Number(rawEnd);
    if (n === 0) return 'unsatisfiable';
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return 'unsatisfiable';
  if (start >= size || start > end) return 'unsatisfiable';
  return { start, end };
}
