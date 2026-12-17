import { ErrorCode } from '@onlinedars/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  asPrisma,
  createPrismaMock,
  errorOf,
  noFiles,
  type PrismaMock,
} from '../courses/testing/prisma-mock';
import { MemoryStorageService } from '../files/storage/memory-storage.service';
import { MaterialFilesService } from '../files/material-files.service';
import { renditionKeyFor } from '../files/storage/storage.service';
import { LessonsService, materialData } from './lessons.service';
import { sanitizeRichText } from './sanitize';

const lessonRow = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  moduleId: 'm1',
  title: 'Dars',
  isPublished: false,
  publishedAt: null,
  testEnabled: false,
  practices: [],
  materials: [],
  _count: { progress: 0 },
  ...over,
});

describe('LessonsService publish rules', () => {
  let prisma: PrismaMock;
  let service: LessonsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new LessonsService(asPrisma(prisma), noFiles());
    prisma.lesson.updateMany.mockResolvedValue({ count: 1 });
    prisma.question.count.mockResolvedValue(1);
    prisma.module.updateMany.mockResolvedValue({ count: 0 });
  });

  it('publishes a lesson without any test', async () => {
    const publishedAt = new Date();
    prisma.lesson.findUnique.mockResolvedValue(lessonRow({ isPublished: true, publishedAt }));
    const l = await service.publish('l1');
    expect(l).toMatchObject({ isPublished: true, practiceCount: 0, testEnabled: false });
    // Only an unpublished lesson is touched, so publishing twice keeps the first date.
    expect(prisma.lesson.updateMany).toHaveBeenCalledWith({
      where: { id: 'l1', isPublished: false },
      data: { isPublished: true, publishedAt: expect.any(Date) },
    });
  });

  it('unpublish clears isPublished/publishedAt', async () => {
    prisma.lesson.findUnique.mockResolvedValue(lessonRow());
    expect((await service.unpublish('l1')).isPublished).toBe(false);
    expect(prisma.lesson.updateMany).toHaveBeenCalledWith({
      where: { id: 'l1', isPublished: true },
      data: { isPublished: false, publishedAt: null },
    });
  });

  it('404 for an unknown lesson', async () => {
    prisma.lesson.findUnique.mockResolvedValue(null);
    expect((await errorOf(() => service.publish('x'))).code).toBe(ErrorCode.NOT_FOUND);
  });

  it('create always starts unpublished at the end of the module', async () => {
    prisma.module.findUnique.mockResolvedValue({ id: 'm1' });
    prisma.lesson.aggregate.mockResolvedValue({ _max: { position: 2 } });
    prisma.lesson.create.mockResolvedValue({
      id: 'l3',
      moduleId: 'm1',
      title: 'Dars',
      summary: null,
      durationMinutes: null,
      position: 3,
      isRequired: true,
      isPublished: false,
      publishedAt: null,
      practices: [],
      materials: [],
      _count: { progress: 0 },
    });
    const l = await service.create('m1', { title: 'Dars', isRequired: true, isPreview: false });
    expect(prisma.lesson.create.mock.calls[0]![0].data).toMatchObject({
      position: 3,
      isPublished: false,
    });
    expect(l).toMatchObject({ practiceCount: 0, questionCount: 0, ready: false });
  });
});

describe('LessonsService.move', () => {
  let prisma: PrismaMock;
  let service: LessonsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new LessonsService(asPrisma(prisma), noFiles());
  });

  it('move refuses a module of another course', async () => {
    prisma.lesson.findUnique.mockResolvedValue({ moduleId: 'm1', module: { courseId: 'c1' } });
    prisma.module.findUnique.mockResolvedValue({ courseId: 'c2' });
    const e = await errorOf(() => service.move('l1', { moduleId: 'm9' }));
    expect(e.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(prisma.lesson.update).not.toHaveBeenCalled();
  });

  it('move answers 404 for an unknown lesson or module', async () => {
    prisma.lesson.findUnique.mockResolvedValue({ moduleId: 'm1', module: { courseId: 'c1' } });
    prisma.module.findUnique.mockResolvedValue(null);
    expect((await errorOf(() => service.move('l1', { moduleId: 'x' }))).code).toBe(
      ErrorCode.NOT_FOUND,
    );
  });
});

describe('lesson materials', () => {
  let prisma: PrismaMock;
  let service: LessonsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new LessonsService(asPrisma(prisma), noFiles());
  });

  it('materialData keeps only the fields of the type and sanitises TEXT', () => {
    expect(
      materialData({
        type: 'TEXT',
        content: '<p onclick="x()">Salom</p><script>alert(1)</script>',
        videoUrl: 'https://youtu.be/x',
      }),
    ).toMatchObject({ content: '<p>Salom</p>', videoUrl: null, fileUrl: null });
    expect(
      materialData({ type: 'VIDEO', videoUrl: 'https://youtu.be/x', content: 'ignored' }),
    ).toMatchObject({ content: null, videoUrl: 'https://youtu.be/x', videoKey: null });
  });

  it('materialData: an uploaded private video replaces the link; other types drop the key', () => {
    const videoKey = 'videos/2026/12/0123456789abcdef0123456789abcdef.mp4';
    expect(
      materialData({ type: 'VIDEO', videoKey, videoUrl: 'https://youtu.be/x', sizeBytes: 9 }),
    ).toMatchObject({ videoKey, videoUrl: null, sizeBytes: 9 });
    expect(materialData({ type: 'TEXT', content: '<p>x</p>', videoKey })).toMatchObject({
      videoKey: null,
    });
  });

  it('updateMaterial re-validates the merged material (VIDEO without url fails)', async () => {
    prisma.lessonMaterial.findUnique.mockResolvedValue({
      id: 'm1',
      lessonId: 'l1',
      type: 'TEXT',
      title: null,
      content: '<p>x</p>',
      fileKey: null,
      fileUrl: null,
      mimeType: null,
      sizeBytes: null,
      videoUrl: null,
      position: 1,
    });
    const e = await errorOf(() => service.updateMaterial('m1', { type: 'VIDEO' }));
    expect(e.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(prisma.lessonMaterial.update).not.toHaveBeenCalled();
  });

  it('createMaterial appends at the end', async () => {
    prisma.lesson.findUnique.mockResolvedValue({ id: 'l1' });
    prisma.lessonMaterial.aggregate.mockResolvedValue({ _max: { position: 1 } });
    prisma.lessonMaterial.create.mockImplementation(async ({ data }) => ({ id: 'm2', ...data }));
    const m = await service.createMaterial('l1', {
      type: 'FILE',
      fileUrl: 'http://localhost:4000/api/v1/files/2026/11/abc.pdf',
      fileKey: 'uploads/2026/11/abc.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10,
    });
    expect(m).toMatchObject({ position: 2, type: 'FILE', content: null });
  });
});

describe('stored files of deleted materials', () => {
  const pptx = 'uploads/2026/12/0123456789abcdef0123456789abcdef.pptx';
  const preview = 'previews/2026/12/0123456789abcdef0123456789abcdef.pdf';
  const video = 'videos/2026/12/fedcba9876543210fedcba9876543210.mp4';
  const certificate = 'certificates/OD-AAAA-BBBB-CCCC.pdf';
  let prisma: PrismaMock;
  let storage: MemoryStorageService;
  let service: LessonsService;

  beforeEach(async () => {
    prisma = createPrismaMock();
    storage = new MemoryStorageService();
    for (const key of [pptx, preview, video, certificate]) {
      await storage.put(key, Buffer.from('x'), 'application/octet-stream');
    }
    for (const m of [
      'lessonMaterial',
      'course',
      'question',
      'examQuestion',
      'questionOption',
      'teacher',
      'certificateTemplate',
    ] as const) {
      prisma[m].count.mockResolvedValue(0);
    }
    service = new LessonsService(
      asPrisma(prisma),
      new MaterialFilesService(asPrisma(prisma), storage),
    );
  });

  it('deleting a lesson removes its files and what was made from them (PDF, video sizes)', async () => {
    await storage.put(renditionKeyFor(video, 720), Buffer.from('x'), 'video/mp4');
    prisma.lessonMaterial.findMany.mockResolvedValue([
      { fileKey: pptx, videoKey: null },
      { fileKey: null, videoKey: video },
      { fileKey: null, videoKey: null },
    ]);
    prisma.lesson.delete.mockResolvedValue({ moduleId: 'm1' });
    prisma.module.updateMany.mockResolvedValue({ count: 0 });
    await service.remove('l1');
    expect(prisma.lesson.delete).toHaveBeenCalledWith({
      where: { id: 'l1' },
      select: { moduleId: true },
    });
    expect([...storage.objects.keys()]).toEqual([certificate]);
    expect(prisma.videoAsset.deleteMany).toHaveBeenCalledWith({ where: { videoKey: video } });
  });

  it('keeps a file something else still uses', async () => {
    prisma.lessonMaterial.findMany.mockResolvedValue([{ fileKey: pptx, videoKey: null }]);
    prisma.course.count.mockResolvedValue(1);
    await service.removeMaterial('m1');
    expect(storage.objects.has(pptx)).toBe(true);
  });

  it('never removes a key that is not a lesson upload', async () => {
    prisma.lessonMaterial.findMany.mockResolvedValue([{ fileKey: certificate, videoKey: null }]);
    await service.removeMaterial('m1');
    expect(storage.objects.has(certificate)).toBe(true);
  });

  it('keeps the files when the delete itself fails', async () => {
    prisma.lessonMaterial.findMany.mockResolvedValue([{ fileKey: null, videoKey: video }]);
    prisma.lesson.delete.mockRejectedValue(new Error('db'));
    await errorOf(() => service.remove('l1'));
    expect(storage.objects.has(video)).toBe(true);
  });

  it('a storage error does not fail the delete', async () => {
    prisma.lessonMaterial.findMany.mockResolvedValue([{ fileKey: null, videoKey: video }]);
    storage.delete = async () => {
      throw new Error('disk');
    };
    await expect(service.removeMaterial('m1')).resolves.toBeUndefined();
  });

  it('replacing the file of a material removes the old one; a new title does not', async () => {
    const current = {
      id: 'm1',
      lessonId: 'l1',
      type: 'VIDEO',
      title: null,
      content: null,
      fileKey: null,
      fileUrl: null,
      mimeType: 'video/mp4',
      sizeBytes: 1,
      videoUrl: null,
      videoKey: video,
      position: 1,
    };
    prisma.lessonMaterial.findUnique.mockResolvedValue(current);
    prisma.lessonMaterial.update.mockImplementation(async ({ data }) => ({ ...current, ...data }));
    await service.updateMaterial('m1', { title: 'Yangi nom' });
    expect(storage.objects.has(video)).toBe(true);
    await service.updateMaterial('m1', {
      videoKey: 'videos/2026/12/00000000000000000000000000000000.mp4',
    });
    expect(storage.objects.has(video)).toBe(false);
  });
});

describe('sanitizeRichText', () => {
  it.each([
    ['<p>ok</p><script>bad()</script>', '<p>ok</p>'],
    ['<img src="x.png" onerror="bad()">', '<img src="x.png">'],
    ['<a href="javascript:bad()">x</a>', '<a>x</a>'],
    ["<a href='JaVaScRiPt:bad()'>x</a>", '<a>x</a>'],
    ['<iframe src="https://evil"></iframe><b>b</b>', '<b>b</b>'],
    ['<style>body{}</style><i>i</i>', '<i>i</i>'],
    ['<img src="data:text/html;base64,xx">', '<img>'],
    ['<p>Oddiy <strong>matn</strong></p>', '<p>Oddiy <strong>matn</strong></p>'],
  ])('%s → %s', (input, out) => {
    expect(sanitizeRichText(input)).toBe(out);
  });
});
