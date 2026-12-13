import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { DocumentState } from '@onlinedars/shared';
import { Queue } from 'bullmq';
import type { DocumentPreviewService } from '../modules/files/document-preview.service';
import { redisConnectionFromUrl } from './certificate-pdf.queue';

export const DOCUMENT_PREVIEW_QUEUE = 'document-preview';

export interface DocumentPreviewJobData {
  uploadKey: string;
}

type Pending = typeof DocumentState.PREPARING | typeof DocumentState.FAILED;

/** Converts Office uploads to PDF in the background. */
export abstract class DocumentPreviewQueue {
  /** Starts the conversion unless it is already running or failed lately. Never throws. */
  abstract request(uploadKey: string): Promise<Pending>;
}

/** Without Redis (local dev, tests): converts in the API process, one state per file. */
export class InlineDocumentPreviewQueue extends DocumentPreviewQueue {
  private readonly logger = new Logger(InlineDocumentPreviewQueue.name);
  private readonly states = new Map<string, Pending>();

  constructor(private readonly previews: Pick<DocumentPreviewService, 'generate'>) {
    super();
  }

  async request(uploadKey: string): Promise<Pending> {
    const known = this.states.get(uploadKey);
    if (known) return known;
    this.states.set(uploadKey, DocumentState.PREPARING);
    this.previews.generate(uploadKey).then(
      () => this.states.delete(uploadKey),
      (err: unknown) => {
        this.states.set(uploadKey, DocumentState.FAILED);
        this.logger.warn(`Could not convert ${uploadKey}: ${String(err)}`);
      },
    );
    return DocumentState.PREPARING;
  }
}

/** Pushes to BullMQ; the worker process converts the file. */
export class BullmqDocumentPreviewQueue extends DocumentPreviewQueue implements OnModuleDestroy {
  private readonly logger = new Logger(BullmqDocumentPreviewQueue.name);
  private readonly queue: Queue<DocumentPreviewJobData>;

  constructor(redisUrl: string, queue?: Queue<DocumentPreviewJobData>) {
    super();
    this.queue =
      queue ??
      new Queue<DocumentPreviewJobData>(DOCUMENT_PREVIEW_QUEUE, {
        connection: redisConnectionFromUrl(redisUrl),
      });
  }

  async request(uploadKey: string): Promise<Pending> {
    // BullMQ job ids may not contain ":"; storage keys never do.
    const jobId = `preview-${uploadKey}`;
    try {
      const existing = await this.queue.getJob(jobId);
      const state = await existing?.getState();
      if (state === 'failed') return DocumentState.FAILED;
      if (existing && state !== 'completed') return DocumentState.PREPARING;
      // Completed but the caller found no PDF: the file was lost, make it again.
      await existing?.remove();
      await this.queue.add(
        'convert',
        { uploadKey },
        {
          jobId,
          attempts: 2,
          backoff: { type: 'fixed', delay: 5_000 },
          removeOnComplete: true,
          // A failed file is tried again when someone opens it an hour later.
          removeOnFail: { age: 3600 },
        },
      );
    } catch (err) {
      this.logger.error(`Could not enqueue a preview of ${uploadKey}: ${String(err)}`);
    }
    return DocumentState.PREPARING;
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
