import type { Queue } from 'bullmq';
import { BullmqFileJobQueue, type FileJobData, FileJobQueue } from './file-job.queue';

export const VIDEO_QUALITY_QUEUE = 'video-quality';

/** Makes the smaller copies (360p, 480p, …) of uploaded lesson videos in the background. */
export abstract class VideoQualityQueue extends FileJobQueue {}

export class BullmqVideoQualityQueue extends BullmqFileJobQueue {
  constructor(redisUrl: string, queue?: Queue<FileJobData>) {
    super(
      redisUrl,
      {
        queueName: VIDEO_QUALITY_QUEUE,
        jobName: 'encode',
        idPrefix: 'video',
        job: {
          attempts: 2,
          backoff: { type: 'fixed', delay: 60_000 },
          // A video that can't be encoded is tried again when someone opens it a day later.
          removeOnFail: { age: 24 * 3600 },
        },
      },
      queue,
    );
  }
}
