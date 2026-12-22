import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { constants, setPriority, tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Logger } from '@nestjs/common';
import { VIDEO_QUALITIES, type VideoQuality, videoQualityOf } from '@onlinedars/shared';
import type { PrismaService } from '../../prisma/prisma.service';
import { renditionKeyFor, type StorageService } from './storage/storage.service';

/** Picture size as shown (a phone video stored sideways is already turned). */
export interface VideoSize {
  width: number;
  height: number;
}

/** The ffmpeg calls. Replaced in tests. */
export interface VideoEncoder {
  probe(input: string): Promise<VideoSize>;
  encode(input: string, output: string, size: VideoSize, quality: VideoQuality): Promise<void>;
}

/** Upper limits in kbit/s; slides and talking heads need much less (the size follows `-crf`). */
const BITRATES: Record<VideoQuality, { video: number; audio: number }> = {
  360: { video: 600, audio: 64 },
  480: { video: 1000, audio: 96 },
  720: { video: 2200, audio: 128 },
  1080: { video: 4000, audio: 128 },
};

/** A 2 GB lecture takes a few hours on a small server; anything longer is stuck. */
const ENCODE_TIMEOUT_MS = 12 * 3600_000;
const PROBE_TIMEOUT_MS = 60_000;
/** Leaves CPU for the site on a 4-core server. */
const THREADS = 2;

/** Only the uploaded file itself may be opened, never a link inside it. */
const INPUT = ['-protocol_whitelist', 'file'];

function run(bin: string, args: string[], timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      bin,
      args,
      { timeout, killSignal: 'SIGKILL', windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (!err) return resolve(stdout);
        // execFile's own message repeats the whole command line; the reason ends stderr.
        reject(new Error(`${basename(bin)}: ${stderr.trim().slice(-500) || err.message}`));
      },
    );
    try {
      // Pages, tests and certificates go first.
      if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW);
    } catch {
      // Already finished, or not allowed: then it runs at normal priority.
    }
  });
}

interface ProbeStream {
  width?: number;
  height?: number;
  side_data_list?: { rotation?: number }[];
}

/** Reads `ffprobe -of json`. */
export function parseProbe(json: string): VideoSize {
  const stream = (JSON.parse(json) as { streams?: ProbeStream[] }).streams?.[0];
  if (!stream?.width || !stream.height) throw new Error('No video picture in the file');
  const rotation = stream.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
  const isSideways = Math.abs(rotation) % 180 === 90;
  return isSideways
    ? { width: stream.height, height: stream.width }
    : { width: stream.width, height: stream.height };
}

/** The size of a copy: same shape, even numbers (H.264 needs them). */
export function renditionSize(size: VideoSize, quality: VideoQuality): VideoSize {
  const factor = quality / videoQualityOf(size.width, size.height);
  const even = (n: number) => Math.max(2, Math.round((n * factor) / 2) * 2);
  return { width: even(size.width), height: even(size.height) };
}

/** Qualities worth making: clearly smaller than the original. */
export const qualitiesBelow = (source: number): VideoQuality[] =>
  VIDEO_QUALITIES.filter((q) => q < source * 0.9);

/** ffmpeg and ffprobe. `FFMPEG_PATH` / `FFPROBE_PATH` are set in the worker image. */
export const ffmpegEncoder: VideoEncoder = {
  async probe(input) {
    const args = [
      ...['-v', 'error', ...INPUT, '-select_streams', 'v:0'],
      ...['-show_entries', 'stream=width,height:stream_side_data=rotation'],
      ...['-of', 'json', '-i', input],
    ];
    return parseProbe(
      await run(process.env.FFPROBE_PATH?.trim() || 'ffprobe', args, PROBE_TIMEOUT_MS),
    );
  },
  async encode(input, output, { width, height }, quality) {
    const rate = BITRATES[quality];
    const args = [
      ...['-nostdin', '-v', 'error', '-y', ...INPUT, '-i', input],
      // The first picture and sound track; the sound may be missing.
      ...['-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1'],
      ...['-vf', `scale=${width}:${height},setsar=1`, '-pix_fmt', 'yuv420p'],
      ...['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-threads', String(THREADS)],
      ...['-maxrate', `${rate.video}k`, '-bufsize', `${rate.video * 2}k`],
      ...['-c:a', 'aac', '-b:a', `${rate.audio}k`, '-ac', '2'],
      // The index goes first, so playback and seeking start before the file is loaded.
      ...['-movflags', '+faststart', output],
    ];
    await run(process.env.FFMPEG_PATH?.trim() || 'ffmpeg', args, ENCODE_TIMEOUT_MS);
  },
};

/**
 * Makes the smaller copies of an uploaded lesson video. Lowest first, and each one can be played
 * as soon as it is ready. After a restart it continues with the first copy that is missing.
 */
export class VideoQualityService {
  private readonly logger = new Logger(VideoQualityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly encoder: VideoEncoder = ffmpegEncoder,
  ) {}

  async generate(videoKey: string): Promise<void> {
    const where = { videoKey };
    const asset = await this.prisma.videoAsset.upsert({ where, create: where, update: {} });
    if (asset.processedAt) return;
    const info = await this.storage.stat(videoKey);
    if (!info) {
      await this.prisma.videoAsset.deleteMany({ where });
      throw new Error(`Missing video: ${videoKey}`);
    }

    const dir = await mkdtemp(join(tmpdir(), 'onlinedars-video-'));
    try {
      const input = join(dir, `source${extname(videoKey)}`);
      const source = await this.storage.readRange(videoKey, { start: 0, end: info.size - 1 });
      await pipeline(source, createWriteStream(input));

      const size = await this.encoder.probe(input);
      const sourceQuality = videoQualityOf(size.width, size.height);
      await this.prisma.videoAsset.updateMany({ where, data: { sourceQuality } });

      const ready = [...asset.qualities];
      for (const quality of qualitiesBelow(sourceQuality)) {
        if (ready.includes(quality)) continue;
        const output = join(dir, `${quality}.mp4`);
        await this.encoder.encode(input, output, renditionSize(size, quality), quality);
        const key = renditionKeyFor(videoKey, quality);
        await this.storage.putFile(key, output, 'video/mp4');
        await rm(output, { force: true });
        ready.push(quality);
        const { count } = await this.prisma.videoAsset.updateMany({
          where,
          data: { qualities: [...ready].sort((a, b) => a - b) },
        });
        if (count === 0) {
          // The video was deleted meanwhile (MaterialFilesService).
          await this.storage.delete(key);
          return;
        }
        this.logger.log(`Video ${videoKey}: ${quality}p ready`);
      }
      await this.prisma.videoAsset.updateMany({ where, data: { processedAt: new Date() } });
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
