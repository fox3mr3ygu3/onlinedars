import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPreviewService } from '../modules/files/document-preview.service';
import { MemoryStorageService } from '../modules/files/storage/memory-storage.service';
import {
  BullmqDocumentPreviewQueue,
  type DocumentPreviewJobData,
  InlineDocumentPreviewQueue,
} from './document-preview.queue';

const UPLOAD = 'uploads/2026/12/0123456789abcdef0123456789abcdef.pptx';
const PREVIEW = 'previews/2026/12/0123456789abcdef0123456789abcdef.pdf';

describe('DocumentPreviewService', () => {
  it('converts once, stores the PDF and removes the temp folder', async () => {
    const storage = new MemoryStorageService();
    await storage.put(UPLOAD, Buffer.from('PK'), 'application/vnd.ms-powerpoint');
    let dir = '';
    const convert = vi.fn(async (_input: string, outDir: string) => {
      dir = outDir;
      const out = join(outDir, 'x.pdf');
      await writeFile(out, '%PDF-1.7');
      return out;
    });
    const svc = new DocumentPreviewService(storage, convert);
    expect(await svc.generate(UPLOAD)).toBe(PREVIEW);
    expect(await svc.generate(UPLOAD)).toBe(PREVIEW);
    expect(convert).toHaveBeenCalledTimes(1);
    expect(storage.objects.get(PREVIEW)).toMatchObject({ contentType: 'application/pdf' });
    await expect(access(dir)).rejects.toThrow();
  });

  it('fails when the upload is missing or the converter produced no PDF', async () => {
    const storage = new MemoryStorageService();
    const convert = vi.fn(async (_i: string, outDir: string) => join(outDir, 'none.pdf'));
    const svc = new DocumentPreviewService(storage, convert);
    await expect(svc.generate(UPLOAD)).rejects.toThrow('Missing upload');
    await storage.put(UPLOAD, Buffer.from('PK'), 'application/vnd.ms-powerpoint');
    await expect(svc.generate(UPLOAD)).rejects.toThrow('ENOENT');
    expect(storage.objects.has(PREVIEW)).toBe(false);
  });
});

describe('InlineDocumentPreviewQueue', () => {
  it('runs one conversion per file and remembers a failure', async () => {
    const generate = vi.fn(async () => {
      throw new Error('no LibreOffice');
    });
    const queue = new InlineDocumentPreviewQueue({ generate });
    expect(await queue.request(UPLOAD)).toBe('PREPARING');
    await vi.waitFor(async () => expect(await queue.request(UPLOAD)).toBe('FAILED'));
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

describe('BullmqDocumentPreviewQueue', () => {
  function setup(state?: string) {
    const remove = vi.fn(async () => undefined);
    const queue = {
      getJob: vi.fn(async () => (state ? { getState: async () => state, remove } : undefined)),
      add: vi.fn(async () => ({})),
    };
    const previews = new BullmqDocumentPreviewQueue(
      'redis://unused',
      queue as unknown as Queue<DocumentPreviewJobData>,
    );
    return { queue, remove, previews };
  }

  it('adds one job per file, and again when a finished one left no PDF', async () => {
    const fresh = setup();
    expect(await fresh.previews.request(UPLOAD)).toBe('PREPARING');
    expect(fresh.queue.add).toHaveBeenCalledWith(
      'convert',
      { uploadKey: UPLOAD },
      expect.objectContaining({ jobId: `preview-${UPLOAD}` }),
    );
    const lost = setup('completed');
    expect(await lost.previews.request(UPLOAD)).toBe('PREPARING');
    expect(lost.remove).toHaveBeenCalled();
    expect(lost.queue.add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['active', 'PREPARING'],
    ['delayed', 'PREPARING'],
    ['failed', 'FAILED'],
  ])('a %s job is reported as %s and not added again', async (state, expected) => {
    const { queue, previews } = setup(state);
    expect(await previews.request(UPLOAD)).toBe(expected);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('does not throw when Redis is down', async () => {
    const { queue, previews } = setup();
    queue.getJob.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    expect(await previews.request(UPLOAD)).toBe('PREPARING');
  });
});
