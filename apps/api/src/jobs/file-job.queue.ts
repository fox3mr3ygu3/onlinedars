import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { DocumentState } from '@onlinedars/shared';
import { type JobsOptions, Queue } from 'bullmq';
import { redisConnectionFromUrl } from './certificate-pdf.queue';

/**
 * Background work on one uploaded file (Office file → PDF, video → smaller copies). Started on
 * upload, and again when someone opens a file whose result is missing.
 */
export interface FileJobData {
  uploadKey: string;
}

type Pending = typeof DocumentState.PREPARING | typeof DocumentState.FAILED;

export abstract class FileJobQueue {
  /** Starts the work unless it is already running or failed lately. Never throws. */
  abstract request(uploadKey: string): Promise<Pending>;
}

/** Without Redis (local dev, tests): works in the API process, one state per file. */
export class InlineFileJobQueue extends FileJobQueue {
  private readonly logger = new Logger(InlineFileJobQueue.name);
  private readonly states = new Map<string, Pending>();

  constructor(private readonly worker: { generate(uploadKey: string): Promise<unknown> }) {
    super();
  }

  async request(uploadKey: string): Promise<Pending> {
    const known = this.states.get(uploadKey);
    if (known) return known;
    this.states.set(uploadKey, DocumentState.PREPARING);
    this.worker.generate(uploadKey).then(
      () => this.states.delete(uploadKey),
      (err: unknown) => {
        this.states.set(uploadKey, DocumentState.FAILED);
        this.logger.warn(`Could not convert ${uploadKey}: ${String(err)}`);
      },
    );
    return DocumentState.PREPARING;
  }
}

export interface FileJobOptions {
  queueName: string;
  jobName: string;
  /** Job id = `<prefix>-<uploadKey>`, so a file has at most one job. */
  idPrefix: string;
  job: Pick<JobsOptions, 'attempts' | 'backoff' | 'removeOnFail'>;
}

/** Pushes to BullMQ; the worker process does the work. */
export class BullmqFileJobQueue extends FileJobQueue implements OnModuleDestroy {
  private readonly logger = new Logger(BullmqFileJobQueue.name);
  private readonly queue: Queue<FileJobData>;

  constructor(
    redisUrl: string,
    private readonly options: FileJobOptions,
    queue?: Queue<FileJobData>,
  ) {
    super();
    this.queue =
      queue ??
      new Queue<FileJobData>(options.queueName, { connection: redisConnectionFromUrl(redisUrl) });
  }

  async request(uploadKey: string): Promise<Pending> {
    // BullMQ job ids may not contain ":"; storage keys never do.
    const jobId = `${this.options.idPrefix}-${uploadKey}`;
    try {
      const existing = await this.queue.getJob(jobId);
      const state = await existing?.getState();
      if (state === 'failed') return DocumentState.FAILED;
      if (existing && state !== 'completed') return DocumentState.PREPARING;
      // Completed but the caller found no result: the file was lost, make it again.
      await existing?.remove();
      await this.queue.add(
        this.options.jobName,
        { uploadKey },
        { jobId, removeOnComplete: true, ...this.options.job },
      );
    } catch (err) {
      this.logger.error(
        `Could not enqueue ${this.options.jobName} of ${uploadKey}: ${String(err)}`,
      );
    }
    return DocumentState.PREPARING;
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
