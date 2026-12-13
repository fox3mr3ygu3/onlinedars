'use client';

import { type LessonMaterialInput, LessonMaterialType, UploadPurpose } from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatBytes } from '@/features/lesson/content';
import {
  createLesson,
  createMaterial,
  deleteLesson,
  uploadFile,
  uploadVideo,
} from '@/lib/api/admin/content';
import { useApiErrorMessage } from '../../common/useApiErrorMessage';
import {
  MAX_BYTES_BY_KIND,
  sortByName,
  titleFromFileName,
  type UploadKind,
  uploadKind,
} from './programModel';

export interface LessonUpload {
  id: number;
  moduleId: string;
  file: File;
  kind: UploadKind;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  /** 0..1 while uploading. */
  progress: number;
  error?: string;
}

/** Stores the file (videos privately) and returns the lesson material that points to it. */
async function uploadMaterial(
  file: File,
  kind: UploadKind,
  onProgress: (fraction: number) => void,
): Promise<LessonMaterialInput> {
  if (kind === LessonMaterialType.VIDEO) {
    const v = await uploadVideo(file, onProgress);
    return { type: kind, videoKey: v.key, mimeType: v.mimeType, sizeBytes: v.sizeBytes };
  }
  const isImage = kind === LessonMaterialType.IMAGE;
  const f = await uploadFile(file, isImage ? UploadPurpose.IMAGE : UploadPurpose.FILE, onProgress);
  return {
    type: kind,
    // Students see a download by its file name.
    title: isImage ? null : file.name.slice(0, 200),
    fileUrl: f.url,
    fileKey: f.key,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
  };
}

const keepTabOpen = (e: BeforeUnloadEvent) => e.preventDefault();

/**
 * Turns dropped files (video, PDF, slides, images…) into lessons: one file at a time is uploaded,
 * then its lesson (with `practiceTitles`) and material are created. A file that fails leaves no
 * half-made lesson and can be retried. The queue keeps running if the admin opens another admin
 * page; closing the tab meanwhile asks for confirmation.
 */
export function useLessonUploads({
  practiceTitles,
  onLessonCreated,
}: {
  practiceTitles: string[];
  onLessonCreated: () => Promise<unknown>;
}) {
  const t = useTranslations('admin.modules.uploads');
  const errMsg = useApiErrorMessage();
  const [uploads, setUploads] = useState<LessonUpload[]>([]);
  const queue = useRef<LessonUpload[]>([]);
  const running = useRef(false);
  const nextId = useRef(1);

  const patch = (id: number, p: Partial<LessonUpload>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...p } : u)));

  const process = async ({ id, file, kind, moduleId }: LessonUpload) => {
    patch(id, { status: 'uploading', progress: 0, error: undefined });
    try {
      const material = await uploadMaterial(file, kind, (progress) => patch(id, { progress }));
      const lesson = await createLesson(moduleId, {
        title: titleFromFileName(file.name, t('fallback')),
        isRequired: true,
        isPreview: false,
        practiceTitles,
      });
      try {
        await createMaterial(lesson.id, material);
      } catch (e) {
        await deleteLesson(lesson.id).catch(() => undefined);
        throw e;
      }
      patch(id, { status: 'done', progress: 1 });
      await onLessonCreated();
    } catch (e) {
      patch(id, { status: 'failed', error: errMsg(e) });
    }
  };

  const run = async () => {
    if (running.current) return;
    running.current = true;
    window.addEventListener('beforeunload', keepTabOpen);
    try {
      for (let next = queue.current.shift(); next; next = queue.current.shift()) {
        await process(next);
      }
    } finally {
      running.current = false;
      window.removeEventListener('beforeunload', keepTabOpen);
    }
  };

  const add = (moduleId: string, files: File[]) => {
    const accepted: LessonUpload[] = [];
    for (const file of sortByName(files)) {
      const kind = uploadKind(file);
      if (!kind) {
        toast.error(t('wrongType', { name: file.name }));
        continue;
      }
      const max = MAX_BYTES_BY_KIND[kind];
      if (file.size > max) {
        toast.error(t('tooLarge', { name: file.name, max: formatBytes(max) }));
        continue;
      }
      accepted.push({ id: nextId.current++, moduleId, file, kind, status: 'waiting', progress: 0 });
    }
    if (accepted.length === 0) return;
    queue.current.push(...accepted);
    // A module's finished batch makes room for its new one.
    setUploads((list) => {
      const finished = list.every((u) => u.moduleId !== moduleId || u.status === 'done');
      return [...(finished ? list.filter((u) => u.moduleId !== moduleId) : list), ...accepted];
    });
    void run();
  };

  const retry = (upload: LessonUpload) => {
    patch(upload.id, { status: 'waiting', progress: 0, error: undefined });
    queue.current.push(upload);
    void run();
  };

  /** Hides the list of one module. */
  const clear = (moduleId: string) =>
    setUploads((list) => list.filter((u) => u.moduleId !== moduleId));

  return { uploads, add, retry, clear };
}
