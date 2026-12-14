import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { DocumentPreviewService } from '../modules/files/document-preview.service';
import { redisConnectionFromUrl, redisUrlFromEnv } from './certificate-pdf.queue';
import { DOCUMENT_PREVIEW_QUEUE } from './document-preview.queue';
import type { FileJobData } from './file-job.queue';

/** BullMQ consumer, started by the worker process only. */
@Injectable()
export class DocumentPreviewProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentPreviewProcessor.name);
  private worker: Worker<FileJobData> | null = null;

  constructor(private readonly previews: DocumentPreviewService) {}

  onModuleInit(): void {
    const url = redisUrlFromEnv();
    if (!url) return; // the API converts inline
    this.worker = new Worker<FileJobData>(
      DOCUMENT_PREVIEW_QUEUE,
      (job) => this.previews.generate(job.data.uploadKey),
      // One at a time: a conversion can take several hundred MB of memory.
      { connection: redisConnectionFromUrl(url), concurrency: 1, lockDuration: 60_000 },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`document-preview ${job?.data.uploadKey ?? '?'} failed: ${err.message}`),
    );
    this.logger.log('document-preview worker started');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
