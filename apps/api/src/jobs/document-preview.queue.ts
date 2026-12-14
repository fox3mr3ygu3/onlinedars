import type { Queue } from 'bullmq';
import { BullmqFileJobQueue, type FileJobData, FileJobQueue } from './file-job.queue';

export const DOCUMENT_PREVIEW_QUEUE = 'document-preview';

/** Converts Office uploads to PDF in the background. */
export abstract class DocumentPreviewQueue extends FileJobQueue {}

export class BullmqDocumentPreviewQueue extends BullmqFileJobQueue {
  constructor(redisUrl: string, queue?: Queue<FileJobData>) {
    super(
      redisUrl,
      {
        queueName: DOCUMENT_PREVIEW_QUEUE,
        jobName: 'convert',
        idPrefix: 'preview',
        job: {
          attempts: 2,
          backoff: { type: 'fixed', delay: 5_000 },
          // A failed file is tried again when someone opens it an hour later.
          removeOnFail: { age: 3600 },
        },
      },
      queue,
    );
  }
}
