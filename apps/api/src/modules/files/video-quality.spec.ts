import { access, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { VideoQuality } from '@onlinedars/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma, type MockPrisma } from '../progress/testing/mock-prisma';
import { MemoryStorageService } from './storage/memory-storage.service';
import { assertValidKey, renditionKeyFor } from './storage/storage.service';
import {
  parseProbe,
  qualitiesBelow,
  renditionSize,
  type VideoEncoder,
  VideoQualityService,
} from './video-quality.service';

const KEY = 'videos/2026/12/0123456789abcdef0123456789abcdef.webm';
const copy = (q: VideoQuality) => renditionKeyFor(KEY, q);

describe('video sizes', () => {
  it('only makes copies clearly smaller than the original', () => {
    expect(qualitiesBelow(1080)).toEqual([360, 480, 720]);
    expect(qualitiesBelow(2160)).toEqual([360, 480, 720, 1080]);
    expect(qualitiesBelow(720)).toEqual([360, 480]);
    expect(qualitiesBelow(360)).toEqual([]);
  });

  it('keeps the shape of the picture, with even sides', () => {
    expect(renditionSize({ width: 1920, height: 1080 }, 720)).toEqual({ width: 1280, height: 720 });
    expect(renditionSize({ width: 1080, height: 1920 }, 480)).toEqual({ width: 480, height: 854 });
    expect(renditionSize({ width: 1920, height: 800 }, 720)).toEqual({ width: 1280, height: 534 });
  });

  it('reads ffprobe and turns sideways phone videos', () => {
    const json = (extra = {}) =>
      JSON.stringify({ streams: [{ width: 1920, height: 1080, ...extra }] });
    expect(parseProbe(json())).toEqual({ width: 1920, height: 1080 });
    expect(parseProbe(json({ side_data_list: [{ rotation: -90 }] }))).toEqual({
      width: 1080,
      height: 1920,
    });
    expect(() => parseProbe('{"streams":[]}')).toThrow('No video picture');
  });

  it('copies have their own private keys', () => {
    expect(copy(720)).toBe('renditions/2026/12/0123456789abcdef0123456789abcdef-720.mp4');
    expect(() => assertValidKey(copy(720))).not.toThrow();
    expect(() => assertValidKey(copy(720).replace('720', '999'))).toThrow();
  });
});

describe('VideoQualityService', () => {
  let mock: MockPrisma;
  let storage: MemoryStorageService;
  let encode: ReturnType<typeof vi.fn<VideoEncoder['encode']>>;
  let dir = '';
  let service: VideoQualityService;
  const row = (change = {}) => ({ videoKey: KEY, qualities: [], processedAt: null, ...change });
  const updates = () => mock.videoAsset.updateMany.mock.calls.map(([arg]) => arg.data);

  beforeEach(async () => {
    const m = createMockPrisma();
    mock = m.mock;
    mock.videoAsset.upsert.mockResolvedValue(row());
    storage = new MemoryStorageService();
    await storage.put(KEY, Buffer.from('source'), 'video/webm');
    encode = vi.fn<VideoEncoder['encode']>(async (input, output, _size, quality) => {
      dir = dirname(input);
      expect(await readFile(input, 'utf8')).toBe('source');
      await writeFile(output, `copy ${quality}`);
    });
    service = new VideoQualityService(m.prisma, storage, {
      probe: async () => ({ width: 1280, height: 720 }),
      encode,
    });
  });

  it('makes the copies lowest first and offers each one as soon as it is ready', async () => {
    await service.generate(KEY);
    expect(updates()).toEqual([
      { sourceQuality: 720 },
      { qualities: [360] },
      { qualities: [360, 480] },
      { processedAt: expect.any(Date) },
    ]);
    expect(storage.objects.get(copy(480))).toMatchObject({
      body: Buffer.from('copy 480'),
      contentType: 'video/mp4',
    });
    await expect(access(dir)).rejects.toThrow();
  });

  it('does nothing for a finished video and continues a half-finished one', async () => {
    mock.videoAsset.upsert.mockResolvedValueOnce(row({ processedAt: new Date() }));
    await service.generate(KEY);
    expect(encode).not.toHaveBeenCalled();
    mock.videoAsset.upsert.mockResolvedValueOnce(row({ qualities: [360] }));
    await service.generate(KEY);
    expect(encode.mock.calls.map((c) => c[3])).toEqual([480]);
    expect(updates()).toContainEqual({ qualities: [360, 480] });
  });

  it('throws a copy away when the video was deleted meanwhile', async () => {
    mock.videoAsset.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await service.generate(KEY);
    expect(storage.objects.has(copy(360))).toBe(false);
    expect(encode).toHaveBeenCalledTimes(1);
  });

  it('a failed encode keeps what is ready, stays unfinished and cleans up', async () => {
    encode.mockImplementationOnce(async (_i, output) => writeFile(output, 'x'));
    encode.mockRejectedValueOnce(new Error('ffmpeg: broken'));
    await expect(service.generate(KEY)).rejects.toThrow('broken');
    expect(updates()).toEqual([{ sourceQuality: 720 }, { qualities: [360] }]);
  });

  it('fails without leaving a row when the file is gone', async () => {
    await storage.delete(KEY);
    await expect(service.generate(KEY)).rejects.toThrow('Missing video');
    expect(mock.videoAsset.deleteMany).toHaveBeenCalledWith({ where: { videoKey: KEY } });
  });
});
