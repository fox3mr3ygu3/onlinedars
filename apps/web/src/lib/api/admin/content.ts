import {
  type AdminLinkedQuestion,
  type AutoQuestionsResult,
  type CourseInput,
  type CourseLanguage,
  type CourseStatus,
  type CourseVisibility,
  type LessonInput,
  type LessonMaterialInput,
  type ModuleInput,
  type PracticeInput,
  type QuestionInput,
  type UploadedFile as UploadedPublicVideo,
  type UploadedVideo,
  uploadMimeType,
  type UploadPurpose,
} from '@onlinedars/shared';
import { adminFetch, adminUploadWithProgress, qs } from './http';
import type {
  AdminCourse,
  AdminLesson,
  AdminMaterial,
  AdminModule,
  AdminPractice,
  AdminQuestion,
  Completeness,
  ContentDeleteResult,
  Paginated,
  UploadedFile,
} from './types';

/** Some list endpoints may return a bare array; accept both. */
export function itemsOf<T>(r: T[] | Paginated<T>): T[] {
  return Array.isArray(r) ? r : r.items;
}

// ---------- courses ----------
export interface CourseListQuery {
  search?: string;
  status?: CourseStatus | '';
  visibility?: CourseVisibility | '';
  language?: CourseLanguage | '';
  page?: number;
  pageSize?: number;
}

export const listCourses = (q: CourseListQuery = {}) =>
  adminFetch<Paginated<AdminCourse>>(`/admin/courses${qs({ ...q })}`);
export const getCourse = (id: string) => adminFetch<AdminCourse>(`/admin/courses/${id}`);
export const createCourse = (body: CourseInput) =>
  adminFetch<AdminCourse>('/admin/courses', { method: 'POST', body });
export const updateCourse = (id: string, body: Partial<CourseInput>) =>
  adminFetch<AdminCourse>(`/admin/courses/${id}`, { method: 'PATCH', body });
/** `withStudents` confirms deleting a course that has students or certificates (ADMIN only). */
export const deleteCourse = (id: string, withStudents = false) =>
  adminFetch<void>(`/admin/courses/${id}${withStudents ? '?withStudents=true' : ''}`, {
    method: 'DELETE',
  });
export const setCourseStatus = (id: string, status: CourseStatus) =>
  adminFetch<AdminCourse>(`/admin/courses/${id}/status`, { method: 'POST', body: { status } });

// ---------- modules ----------
export const listModules = async (courseId: string) =>
  itemsOf(
    await adminFetch<AdminModule[] | Paginated<AdminModule>>(`/admin/courses/${courseId}/modules`),
  );
export const getModule = (id: string) => adminFetch<AdminModule>(`/admin/modules/${id}`);
export const createModule = (courseId: string, body: ModuleInput) =>
  adminFetch<AdminModule>(`/admin/courses/${courseId}/modules`, { method: 'POST', body });
export const reorderModules = (courseId: string, ids: string[]) =>
  adminFetch<void>(`/admin/courses/${courseId}/modules/reorder`, {
    method: 'PATCH',
    body: { ids },
  });
export const updateModule = (id: string, body: Partial<ModuleInput>) =>
  adminFetch<AdminModule>(`/admin/modules/${id}`, { method: 'PATCH', body });
export const deleteModule = (id: string) =>
  adminFetch<void>(`/admin/modules/${id}`, { method: 'DELETE' });

// ---------- lessons ----------
export const listLessons = async (moduleId: string) =>
  itemsOf(
    await adminFetch<AdminLesson[] | Paginated<AdminLesson>>(`/admin/modules/${moduleId}/lessons`),
  );
export const createLesson = (moduleId: string, body: LessonInput) =>
  adminFetch<AdminLesson>(`/admin/modules/${moduleId}/lessons`, { method: 'POST', body });
export const reorderLessons = (moduleId: string, ids: string[]) =>
  adminFetch<void>(`/admin/modules/${moduleId}/lessons/reorder`, {
    method: 'PATCH',
    body: { ids },
  });
/** Moves a lesson to a 1-based position (default: the end) of a module of the same course. */
export const moveLesson = (id: string, moduleId: string, position?: number) =>
  adminFetch<AdminLesson>(`/admin/lessons/${id}/move`, {
    method: 'PATCH',
    body: { moduleId, position },
  });
export const getLesson = (id: string) => adminFetch<AdminLesson>(`/admin/lessons/${id}`);
export const updateLesson = (id: string, body: Partial<LessonInput>) =>
  adminFetch<AdminLesson>(`/admin/lessons/${id}`, { method: 'PATCH', body });
export const deleteLesson = (id: string) =>
  adminFetch<void>(`/admin/lessons/${id}`, { method: 'DELETE' });
export const publishLesson = (id: string) =>
  adminFetch<AdminLesson>(`/admin/lessons/${id}/publish`, { method: 'POST' });
export const unpublishLesson = (id: string) =>
  adminFetch<AdminLesson>(`/admin/lessons/${id}/unpublish`, { method: 'POST' });

// ---------- materials ----------
export const listMaterials = async (lessonId: string) =>
  itemsOf(
    await adminFetch<AdminMaterial[] | Paginated<AdminMaterial>>(
      `/admin/lessons/${lessonId}/materials`,
    ),
  );
export const createMaterial = (lessonId: string, body: LessonMaterialInput) =>
  adminFetch<AdminMaterial>(`/admin/lessons/${lessonId}/materials`, { method: 'POST', body });
export const updateMaterial = (id: string, body: Partial<LessonMaterialInput>) =>
  adminFetch<AdminMaterial>(`/admin/materials/${id}`, { method: 'PATCH', body });
export const deleteMaterial = (id: string) =>
  adminFetch<void>(`/admin/materials/${id}`, { method: 'DELETE' });

// ---------- tests (4 practices × 6 questions) ----------
/** What a test belongs to: it comes after a lesson or at the end of a module. */
export interface TestOwner {
  kind: 'lessons' | 'modules';
  id: string;
}
const ownerPath = (o: TestOwner) => `/admin/${o.kind}/${o.id}`;

export const getCompleteness = (owner: TestOwner) =>
  adminFetch<Completeness>(`${ownerPath(owner)}/completeness`);
/** Switches the test on or off for students; on needs all its questions. */
export const setTestEnabled = (owner: TestOwner, enabled: boolean) =>
  adminFetch<Completeness>(`${ownerPath(owner)}/test`, { method: 'POST', body: { enabled } });

// ---------- practices & questions ----------
export const listPractices = async (owner: TestOwner) =>
  itemsOf(
    await adminFetch<AdminPractice[] | Paginated<AdminPractice>>(`${ownerPath(owner)}/practices`),
  );
export const createPractice = (owner: TestOwner, body: PracticeInput) =>
  adminFetch<AdminPractice>(`${ownerPath(owner)}/practices`, { method: 'POST', body });
export const getPractice = (id: string) => adminFetch<AdminPractice>(`/admin/practices/${id}`);
export const updatePractice = (id: string, body: Partial<PracticeInput>) =>
  adminFetch<AdminPractice>(`/admin/practices/${id}`, { method: 'PATCH', body });
export const deletePractice = (id: string) =>
  adminFetch<ContentDeleteResult>(`/admin/practices/${id}`, { method: 'DELETE' });

export const listQuestions = async (practiceId: string) =>
  itemsOf(
    await adminFetch<AdminQuestion[] | Paginated<AdminQuestion>>(
      `/admin/practices/${practiceId}/questions`,
    ),
  );
export const createQuestion = (practiceId: string, body: QuestionInput) =>
  adminFetch<AdminQuestion>(`/admin/practices/${practiceId}/questions`, { method: 'POST', body });
export const updateQuestion = (id: string, body: QuestionInput) =>
  adminFetch<AdminQuestion>(`/admin/questions/${id}`, { method: 'PATCH', body });
export const deleteQuestion = (id: string) =>
  adminFetch<ContentDeleteResult>(`/admin/questions/${id}`, { method: 'DELETE' });

// ---------- auto-create test (module tests) ----------
export const listLinkedQuestions = async (practiceId: string) =>
  itemsOf(
    await adminFetch<AdminLinkedQuestion[] | Paginated<AdminLinkedQuestion>>(
      `/admin/practices/${practiceId}/linked-questions`,
    ),
  );
/** Links `count` random lesson-test questions of the module into the practice, once. */
export const autoCreateQuestions = (practiceId: string, count: number) =>
  adminFetch<AutoQuestionsResult>(`/admin/practices/${practiceId}/auto-questions`, {
    method: 'POST',
    body: { count },
  });
/** Takes a linked question out of the module test; it stays in its lesson. */
export const unlinkQuestion = (practiceId: string, questionId: string) =>
  adminFetch<ContentDeleteResult>(`/admin/practices/${practiceId}/linked-questions/${questionId}`, {
    method: 'DELETE',
  });

// ---------- files ----------
/** Form with the file typed by its extension: the API checks the declared type. */
function fileForm(file: File): FormData {
  const type = uploadMimeType(file);
  const form = new FormData();
  form.append('file', type === file.type ? file : new File([file], file.name, { type }));
  return form;
}

/** Uploads a lesson video to private storage; `onProgress` gets 0..1. */
export function uploadVideo(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedVideo> {
  const form = fileForm(file);
  return adminUploadWithProgress<UploadedVideo>('/admin/files/video', form, onProgress);
}

/** Uploads a course intro video (public, anyone can watch it); `onProgress` gets 0..1. */
export function uploadIntroVideo(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedPublicVideo> {
  const form = new FormData();
  form.append('file', file);
  return adminUploadWithProgress<UploadedPublicVideo>(
    '/admin/files/video?visibility=public',
    form,
    onProgress,
  );
}

/** Uploads an image or a downloadable file; `onProgress` gets 0..1. */
export function uploadFile(
  file: File,
  purpose: UploadPurpose,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const form = fileForm(file);
  form.append('purpose', purpose);
  return adminUploadWithProgress<UploadedFile>('/admin/files', form, onProgress);
}
