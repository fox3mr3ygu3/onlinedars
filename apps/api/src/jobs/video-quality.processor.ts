import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { VideoQualityService } from '../modules/files/video-quality.service';
import { redisConnectionFromUrl, redisUrlFromEnv } from './certificate-pdf.queue';
import type { FileJobData } from './file-job.queue';
import { VIDEO_QUALITY_QUEUE } from './video-quality.queue';

/** BullMQ consumer, started by the worker process only. */
@Injectable()
export class VideoQualityProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoQualityProcessor.name);
  private worker: Worker<FileJobData> | null = null;

  constructor(private readonly videos: VideoQualityService) {}

  onModuleInit(): void {
    const url = redisUrlFromEnv();
    if (!url) return; // the API encodes inline
    this.worker = new Worker<FileJobData>(
      VIDEO_QUALITY_QUEUE,
      (job) => this.videos.generate(job.data.uploadKey),
      {
        connection: redisConnectionFromUrl(url),
        // One at a time: encoding uses all the CPU it gets.
        concurrency: 1,
        lockDuration: 60_000,
        // A long video can outlive several deploys; each restart continues with the next quality.
        maxStalledCount: 10,
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`video-quality ${job?.data.uploadKey ?? '?'} failed: ${err.message}`),
    );
    this.logger.log('video-quality worker started');
  }

  async onModuleDestroy(): Promise<void> {
    // Don't wait for a running encode (it can take an hour); the next worker picks it up again.
    await this.worker?.close(true);
  }
}
