import type { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import {
  BullmqCertificatePdfQueue,
  type CertificatePdfJobData,
  InlineCertificatePdfQueue,
} from './certificate-pdf.queue';
import { processCertificatePdfJob } from './certificate-pdf.processor';
import type { CertificatePdfService } from '../modules/certificates/certificate-pdf.service';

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

describe('forced re-render (new background)', () => {
  it('uses its own job id, so a finished normal job does not swallow it', async () => {
    const { queue, pdfQueue } = fakeQueue();
    await pdfQueue.enqueue('c1', { force: true });
    expect(queue.getJob).toHaveBeenCalledWith('certificate-c1-force');
    expect(queue.add).toHaveBeenCalledWith(
      'render',
      { certificateId: 'c1', force: true },
      expect.objectContaining({ jobId: 'certificate-c1-force' }),
    );
  });

  it('the worker and the inline queue pass force on to generate()', async () => {
    const generate = vi.fn(async () => 'key');
    const pdf = { generate } as unknown as CertificatePdfService;
    await processCertificatePdfJob(pdf, { data: { certificateId: 'c1', force: true } });
    expect(generate).toHaveBeenLastCalledWith('c1', true);
    await processCertificatePdfJob(pdf, { data: { certificateId: 'c2' } });
    expect(generate).toHaveBeenLastCalledWith('c2', false);
    await new InlineCertificatePdfQueue(pdf).enqueue('c3', { force: true });
    expect(generate).toHaveBeenLastCalledWith('c3', true);
  });
});
