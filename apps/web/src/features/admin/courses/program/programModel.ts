import { VIDEO_MIME_TYPES, VIDEO_UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import type { AdminModule } from '@/lib/api/admin/types';

/** Drag-and-drop type of a lesson row; every module's lesson list accepts it. */
export const LESSON_DRAG_TYPE = 'application/x-od-lesson';

/**
 * Lesson title from a video file name: no extension, underscores become spaces, and a leading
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

export function videoProblem(file: {
  type: string;
  size: number;
}): 'wrongType' | 'tooLarge' | null {
  if (!(VIDEO_MIME_TYPES as readonly string[]).includes(file.type)) return 'wrongType';
  return file.size > VIDEO_UPLOAD_MAX_BYTES ? 'tooLarge' : null;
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
