import {
  FILE_MIME_TYPES,
  IMAGE_MIME_TYPES,
  LessonMaterialType,
  UPLOAD_MAX_BYTES,
  UPLOAD_MIME_BY_EXTENSION,
  uploadMimeType,
  VIDEO_MIME_TYPES,
  VIDEO_UPLOAD_MAX_BYTES,
} from '@onlinedars/shared';
import type { AdminLesson, AdminModule } from '@/lib/api/admin/types';

/** Drag-and-drop type of a lesson row; every module's lesson list accepts it. */
export const LESSON_DRAG_TYPE = 'application/x-od-lesson';

/**
 * Lesson title from a file name: no extension, underscores become spaces, and a leading
 * number such as "01 - " or "3." is dropped, because the list numbers lessons itself.
 */
export function titleFromFileName(name: string, fallback: string): string {
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/_+/g, ' ')
    .trim();
  const title = base
    .replace(/^\d{1,3}\s*[.)-]+\s*(?!\d)/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return title.length >= 2 ? title : base.length >= 2 ? base.slice(0, 200) : fallback;
}

/** Files in the order people expect: "2 …" before "10 …". */
export function sortByName<T extends { name: string }>(files: readonly T[]): T[] {
  return [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export type UploadKind = Exclude<LessonMaterialType, 'TEXT'>;

/** Largest file per material type (the API enforces the same limits). */
export const MAX_BYTES_BY_KIND: Record<UploadKind, number> = {
  VIDEO: VIDEO_UPLOAD_MAX_BYTES,
  IMAGE: UPLOAD_MAX_BYTES.IMAGE,
  FILE: UPLOAD_MAX_BYTES.FILE,
};

/** File picker filter: every extension that can become a lesson. */
export const LESSON_FILE_ACCEPT = Object.keys(UPLOAD_MIME_BY_EXTENSION)
  .map((ext) => `.${ext}`)
  .join(',');

/** File picker filter for replacing a material's file: it must stay the same kind. */
export function acceptOf(kind: UploadKind): string {
  return Object.keys(UPLOAD_MIME_BY_EXTENSION)
    .filter((ext) => uploadKind({ name: `x.${ext}`, type: '' }) === kind)
    .map((ext) => `.${ext}`)
    .join(',');
}

/** The material a file becomes (PDF, slides, documents and archives → FILE), or null. */
export function uploadKind(file: { name: string; type: string }): UploadKind | null {
  const mime = uploadMimeType(file);
  const isIn = (types: readonly string[]) => types.includes(mime);
  if (isIn(VIDEO_MIME_TYPES)) return LessonMaterialType.VIDEO;
  if (isIn(IMAGE_MIME_TYPES)) return LessonMaterialType.IMAGE;
  return isIn(FILE_MIME_TYPES) ? LessonMaterialType.FILE : null;
}

/**
 * Moves a lesson to 0-based `index` (default: the end) of a module, renumbering both modules.
 * Returns the same array when the lesson or module is unknown.
 */
export function moveLessonInModules(
  modules: AdminModule[],
  lessonId: string,
  moduleId: string,
  index?: number,
): AdminModule[] {
  const lesson = modules.flatMap((m) => m.lessons ?? []).find((l) => l.id === lessonId);
  if (!lesson || !modules.some((m) => m.id === moduleId)) return modules;
  return modules.map((m) => {
    const had = (m.lessons ?? []).some((l) => l.id === lessonId);
    if (!had && m.id !== moduleId) return m;
    const lessons = (m.lessons ?? []).filter((l) => l.id !== lessonId);
    if (m.id === moduleId) lessons.splice(index ?? lessons.length, 0, { ...lesson, moduleId });
    return { ...m, lessons: lessons.map((l, i) => ({ ...l, position: i + 1 })) };
  });
}

/** Changes the given lessons, wherever they are in the program. */
export function patchLessons(
  modules: AdminModule[],
  ids: readonly string[],
  patch: Partial<AdminLesson>,
): AdminModule[] {
  return modules.map((m) => ({
    ...m,
    lessons: m.lessons?.map((l) => (ids.includes(l.id) ? { ...l, ...patch } : l)),
  }));
}
