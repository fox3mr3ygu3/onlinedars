import type { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { BullmqCertificatePdfQueue, type CertificatePdfJobData } from './certificate-pdf.queue';

/** Minimal stand-in for a BullMQ queue that remembers job ids like Redis does. */
function fakeQueue(existingState?: string) {
  const remove = vi.fn(async () => undefined);
  const job = existingState ? { getState: vi.fn(async () => existingState), remove } : undefined;
  const queue = {
    getJob: vi.fn(async () => job),
    add: vi.fn(async () => ({})),
    close: vi.fn(async () => undefined),
  };
  return {
    queue,
    remove,
    pdfQueue: new BullmqCertificatePdfQueue(
      'redis://unused',
      queue as unknown as Queue<CertificatePdfJobData>,
    ),
  };
}

describe('BullmqCertificatePdfQueue.enqueue', () => {
  it('adds a job with a stable id when none exists', async () => {
    const { queue, pdfQueue } = fakeQueue();
    await pdfQueue.enqueue('c1');
    expect(queue.add).toHaveBeenCalledWith(
      'render',
      { certificateId: 'c1' },
      expect.objectContaining({ jobId: 'certificate-c1' }),
    );
  });

  it.each(['completed', 'failed'])(
    're-runs a %s job instead of ignoring the request',
    async (state) => {
      const { queue, remove, pdfQueue } = fakeQueue(state);
      await pdfQueue.enqueue('c1');
      expect(remove).toHaveBeenCalled();
      expect(queue.add).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['waiting', 'active', 'delayed'])('leaves a %s job alone', async (state) => {
    const { queue, remove, pdfQueue } = fakeQueue(state);
    await pdfQueue.enqueue('c1');
    expect(remove).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('does not throw when Redis is down', async () => {
    const { queue, pdfQueue } = fakeQueue();
    queue.getJob.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(pdfQueue.enqueue('c1')).resolves.toBeUndefined();
  });
});
