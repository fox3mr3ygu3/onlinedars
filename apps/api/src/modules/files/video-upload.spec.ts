import { createHash } from 'node:crypto';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { DocumentState, ErrorCode, VIDEO_KEY_RE, VIDEO_UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VideoQualityQueue } from '../../jobs/video-quality.queue';
import type { DocumentPreviewQueue } from '../../jobs/document-preview.queue';
import { errorOf } from '../courses/testing/prisma-mock';
import { FilesService, newStorageKey, videoMatchesMime } from './files.service';
import { LocalDiskStorageService } from './storage/local-disk-storage.service';
import { MemoryStorageService } from './storage/memory-storage.service';
import { S3StorageService } from './storage/s3-storage.service';
import { assertValidKey, STORAGE_KEY_RE } from './storage/storage.service';

/** Minimal mp4 head: box size, then `ftyp`. */
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.alloc(64, 7),
]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32, 1)]);

async function readAll(s: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}
const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'od-video-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function tempFile(name: string, body: Buffer) {
  const path = join(dir, name);
  await writeFile(path, body);
  return path;
}

describe('video keys', () => {
  it('videos live under a private prefix that the public file route never matches', () => {
    const key = newStorageKey('mp4', new Date('2026-12-10T00:00:00Z'), 'videos');
    expect(key).toMatch(VIDEO_KEY_RE);
    expect(key.startsWith('videos/2026/12/')).toBe(true);
    expect(STORAGE_KEY_RE.test(key)).toBe(false);
    expect(() => assertValidKey(key)).not.toThrow();
    expect(() => assertValidKey('videos/../etc/passwd.mp4')).toThrow();
    expect(() => assertValidKey('videos/2026/12/abc.exe')).toThrow();
  });

  it('checks magic bytes', () => {
    expect(videoMatchesMime(MP4, 'video/mp4')).toBe(true);
    expect(videoMatchesMime(WEBM, 'video/webm')).toBe(true);
    expect(videoMatchesMime(WEBM, 'video/mp4')).toBe(false);
    expect(videoMatchesMime(Buffer.from('<html>'), 'video/mp4')).toBe(false);
    expect(videoMatchesMime(MP4, 'video/x-msvideo')).toBe(false);
  });
});

describe('FilesService.uploadVideo', () => {
  let storage: MemoryStorageService;
  let service: FilesService;
  const request = vi.fn(async () => DocumentState.PREPARING);
  beforeEach(() => {
    storage = new MemoryStorageService();
    request.mockClear();
    service = new FilesService(
      storage,
      {} as DocumentPreviewQueue,
      { request } as VideoQualityQueue,
    );
  });

  it('stores an mp4 under videos/ and removes the temp file', async () => {
    const path = await tempFile('a.upload', MP4);
    const res = await service.uploadVideo({
      path,
      mimetype: 'video/mp4',
      size: MP4.length,
      originalname: 'Dars 1.mp4',
    });
    expect(res).toMatchObject({
      mimeType: 'video/mp4',
      sizeBytes: MP4.length,
      originalName: 'Dars 1.mp4',
    });
    expect(res.key).toMatch(VIDEO_KEY_RE);
    expect(request).toHaveBeenCalledWith(res.key);
    expect(res).not.toHaveProperty('url');
    expect(storage.objects.get(res.key)?.body.equals(MP4)).toBe(true);
    expect(await exists(path)).toBe(false);
  });

  it('stores a public intro video under uploads/ with a URL', async () => {
    const path = await tempFile('intro.upload', MP4);
    const res = await service.uploadPublicVideo({
      path,
      mimetype: 'video/mp4',
      size: MP4.length,
      originalname: 'intro.mp4',
    });
    expect(res.key).toMatch(STORAGE_KEY_RE);
    expect(request).not.toHaveBeenCalled();
    expect(res.url).toBe(storage.publicUrl(res.key));
    expect(res).toMatchObject({ mimeType: 'video/mp4', originalName: 'intro.mp4' });
    expect(await exists(path)).toBe(false);
  });

  it('checks public intro videos the same way', async () => {
    const path = await tempFile('bad.upload', Buffer.from('<html></html>'));
    const e = await errorOf(() =>
      service.uploadPublicVideo({ path, mimetype: 'video/mp4', size: 13, originalname: 'x.mp4' }),
    );
    expect(e.code).toBe(ErrorCode.FILE_TYPE_NOT_ALLOWED);
    expect(storage.objects.size).toBe(0);
  });

  it('accepts webm', async () => {
    const path = await tempFile('b.upload', WEBM);
    const res = await service.uploadVideo({
      path,
      mimetype: 'video/webm',
      size: WEBM.length,
      originalname: 'x.webm',
    });
    expect(res.key.endsWith('.webm')).toBe(true);
  });

  it('rejects a renamed non-video and other types (temp file still removed)', async () => {
    const path = await tempFile('c.upload', Buffer.from('<html><script>x</script>'));
    const e = await errorOf(() =>
      service.uploadVideo({ path, mimetype: 'video/mp4', size: 24, originalname: 'x.mp4' }),
    );
    expect(e.code).toBe(ErrorCode.FILE_TYPE_NOT_ALLOWED);
    expect(await exists(path)).toBe(false);

    const avi = await tempFile('d.upload', MP4);
    const e2 = await errorOf(() =>
      service.uploadVideo({
        path: avi,
        mimetype: 'video/x-msvideo',
        size: 10,
        originalname: 'x.avi',
      }),
    );
    expect(e2.code).toBe(ErrorCode.FILE_TYPE_NOT_ALLOWED);
    expect(storage.objects.size).toBe(0);
  });

  it('FILE_REQUIRED without a file; 413 above the limit', async () => {
    expect((await errorOf(() => service.uploadVideo(undefined))).code).toBe(
      ErrorCode.FILE_REQUIRED,
    );
    const path = await tempFile('e.upload', MP4);
    const e = await errorOf(() =>
      service.uploadVideo({
        path,
        mimetype: 'video/mp4',
        size: VIDEO_UPLOAD_MAX_BYTES + 1,
        originalname: 'big.mp4',
      }),
    );
    expect(e.code).toBe(ErrorCode.FILE_TOO_LARGE);
    expect(e.getStatus?.()).toBe(413);
  });
});

describe('storage: files and byte ranges', () => {
  const key = 'videos/2026/12/0123456789abcdef0123456789abcdef.mp4';
  const body = Buffer.from('0123456789abcdefghij');

  it('local disk: putFile, stat, readRange', async () => {
    const storage = new LocalDiskStorageService(join(dir, 'store'), 'http://api/files');
    const src = await tempFile('src.mp4', body);
    await storage.putFile(key, src, 'video/mp4');
    expect(await storage.stat(key)).toEqual({ size: 20, contentType: 'video/mp4' });
    expect((await readAll(await storage.readRange(key, { start: 5, end: 9 }))).toString()).toBe(
      '56789',
    );
    expect(await storage.stat('videos/2026/12/ffffffffffffffffffffffffffffffff.mp4')).toBeNull();
  });

  it('memory: stat and readRange', async () => {
    const storage = new MemoryStorageService();
    await storage.put(key, body, 'video/mp4');
    expect(await storage.stat(key)).toEqual({ size: 20, contentType: 'video/mp4' });
    expect((await readAll(await storage.readRange(key, { start: 0, end: 2 }))).toString()).toBe(
      '012',
    );
  });

  const s3 = (fetchFn: ReturnType<typeof vi.fn>) =>
    new S3StorageService(
      {
        endpoint: 'http://m:9000',
        region: 'us-east-1',
        bucket: 'b',
        accessKey: 'a',
        secretKey: 's',
      },
      fetchFn as unknown as typeof fetch,
    );

  it('S3: putFile streams the file with a signed payload hash', async () => {
    const fetchFn = vi.fn(async (_url: string, init: RequestInit) => {
      const sent = Buffer.from(await new Response(init.body).arrayBuffer());
      expect(sent.equals(body)).toBe(true);
      return new Response('', { status: 200 });
    });
    const src = await tempFile('s3.mp4', body);
    await s3(fetchFn).putFile(key, src, 'video/mp4');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit & { duplex?: string },
    ];
    expect(url).toBe(`http://m:9000/b/${key}`);
    const headers = init.headers as Record<string, string>;
    expect(headers['x-amz-content-sha256']).toBe(createHash('sha256').update(body).digest('hex'));
    expect(headers['content-length']).toBe('20');
    expect(init.duplex).toBe('half');
  });

  it('S3: stat via HEAD (null on 404) and readRange with a signed Range header', async () => {
    const fetchFn = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: { 'content-length': '20', 'content-type': 'video/mp4' },
        });
      }
      return new Response('56789', { status: 206 });
    });
    const store = s3(fetchFn);
    expect(await store.stat(key)).toEqual({ size: 20, contentType: 'video/mp4' });
    expect((await readAll(await store.readRange(key, { start: 5, end: 9 }))).toString()).toBe(
      '56789',
    );
    const headers = (fetchFn.mock.calls[1] as unknown as [string, RequestInit])[1]
      .headers as Record<string, string>;
    expect(headers.range).toBe('bytes=5-9');
    expect(headers.authorization).toContain('range');

    const missing = s3(vi.fn(async () => new Response(null, { status: 404 })));
    expect(await missing.stat(key)).toBeNull();
  });
});
