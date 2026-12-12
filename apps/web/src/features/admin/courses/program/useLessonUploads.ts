'use client';

import { LessonMaterialType, VIDEO_UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatBytes } from '@/features/lesson/content';
import { createLesson, createMaterial, deleteLesson, uploadVideo } from '@/lib/api/admin/content';
import { useApiErrorMessage } from '../../common/useApiErrorMessage';
import { sortByName, titleFromFileName, videoProblem } from './programModel';

export interface LessonUpload {
  id: number;
  moduleId: string;
  file: File;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  /** 0..1 while uploading. */
  progress: number;
  error?: string;
}

const keepTabOpen = (e: BeforeUnloadEvent) => e.preventDefault();

/**
 * Turns dropped videos into lessons: one file at a time is uploaded to private storage, then its
 * lesson (with `practiceTitles`) and video material are created. A file that fails leaves no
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

  const process = async ({ id, file, moduleId }: LessonUpload) => {
    patch(id, { status: 'uploading', progress: 0, error: undefined });
    try {
      const video = await uploadVideo(file, (progress) => patch(id, { progress }));
      const lesson = await createLesson(moduleId, {
        title: titleFromFileName(file.name, t('fallback')),
        isRequired: true,
        isPreview: false,
        practiceTitles,
      });
      try {
        await createMaterial(lesson.id, {
          type: LessonMaterialType.VIDEO,
          videoKey: video.key,
          mimeType: video.mimeType,
          sizeBytes: video.sizeBytes,
        });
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
      const problem = videoProblem(file);
      if (problem) {
        toast.error(t(problem, { name: file.name, max: formatBytes(VIDEO_UPLOAD_MAX_BYTES) }));
        continue;
      }
      accepted.push({ id: nextId.current++, moduleId, file, status: 'waiting', progress: 0 });
    }
    if (accepted.length === 0) return;
    queue.current.push(...accepted);
    // A finished batch makes room for the new one.
    setUploads((list) => [...(list.every((u) => u.status === 'done') ? [] : list), ...accepted]);
    void run();
  };

  const retry = (upload: LessonUpload) => {
    patch(upload.id, { status: 'waiting', progress: 0, error: undefined });
    queue.current.push(upload);
    void run();
  };

  const clear = useCallback(() => setUploads([]), []);
  const active = uploads.some((u) => u.status === 'waiting' || u.status === 'uploading');

  return { uploads, active, add, retry, clear };
}
