/**
 * Admin content API (backend-content): PATCH bodies, list queries and response shapes for
 * /admin/courses, /admin/modules, /admin/lessons, /admin/materials, /admin/practices,
 * /admin/questions, /admin/directions, /admin/teachers, /admin/faq.
 * Create bodies are the `*InputSchema`s in ./content.ts.
 * Admin responses DO contain correct answers (isCorrect, matchText, blank answers).
 */
import { z } from 'zod';
import {
  CourseLanguage,
  CourseLevel,
  CourseStatus,
  CourseVisibility,
  type LessonMaterialType,
  type QuestionType,
} from '../enums';
import { idSchema, paginationQuerySchema } from './common';
import {
  courseInputSchema,
  directionInputSchema,
  faqInputSchema,
  lessonInputSchema,
  lessonMaterialInputSchema,
  moduleInputSchema,
  practiceInputSchema,
  questionInputSchema,
  teacherInputSchema,
} from './content';

type Unwrapped<T> = T extends z.ZodDefault<infer I> ? I : T;
type PatchShape<S extends z.ZodRawShape> = { [K in keyof S]: z.ZodOptional<Unwrapped<S[K]>> };

/**
 * Builds a PATCH schema from a create schema's shape: every field optional and **defaults
 * removed**, so omitted fields stay untouched instead of being reset to their default.
 * Cross-field refinements of the create schema are not copied (services re-check merged values).
 */
export function toPatchSchema<S extends z.ZodRawShape>(shape: S): z.ZodObject<PatchShape<S>> {
  const out: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(shape)) {
    const inner = field instanceof z.ZodDefault ? (field.unwrap() as z.ZodType) : field;
    out[key] = (inner as z.ZodType).optional();
  }
  return z.object(out) as unknown as z.ZodObject<PatchShape<S>>;
}

// ---------- list queries ----------
export const adminCourseListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(CourseStatus).optional(),
  visibility: z.enum(CourseVisibility).optional(),
  language: z.enum(CourseLanguage).optional(),
  directionId: idSchema.optional(),
  level: z.enum(CourseLevel).optional(),
});
export type AdminCourseListQuery = z.infer<typeof adminCourseListQuerySchema>;

export const adminListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});
export type AdminListQuery = z.infer<typeof adminListQuerySchema>;

// ---------- PATCH bodies ----------
export const courseUpdateSchema = toPatchSchema(courseInputSchema.shape);
export type CourseUpdateInput = z.infer<typeof courseUpdateSchema>;

export const moduleUpdateSchema = toPatchSchema(moduleInputSchema.shape);
export type ModuleUpdateInput = z.infer<typeof moduleUpdateSchema>;

export const lessonUpdateSchema = toPatchSchema(lessonInputSchema.shape);
export type LessonUpdateInput = z.infer<typeof lessonUpdateSchema>;

/** The merged material is re-validated against lessonMaterialInputSchema by the API. */
export const lessonMaterialUpdateSchema = toPatchSchema(lessonMaterialInputSchema.shape);
export type LessonMaterialUpdateInput = z.infer<typeof lessonMaterialUpdateSchema>;

export const practiceUpdateSchema = toPatchSchema(practiceInputSchema.shape);
export type PracticeUpdateInput = z.infer<typeof practiceUpdateSchema>;

/**
 * PATCH /admin/questions/:id. When `options` is sent it **replaces** all options.
 * The merged question is re-validated with validateQuestionShape by the API.
 */
export const questionUpdateSchema = toPatchSchema(questionInputSchema.shape);
export type QuestionUpdateInput = z.infer<typeof questionUpdateSchema>;

export const directionUpdateSchema = toPatchSchema(directionInputSchema.shape);
export type DirectionUpdateInput = z.infer<typeof directionUpdateSchema>;

export const teacherUpdateSchema = toPatchSchema(teacherInputSchema.shape);
export type TeacherUpdateInput = z.infer<typeof teacherUpdateSchema>;

export const faqUpdateSchema = toPatchSchema(faqInputSchema.shape);
export type FaqUpdateInput = z.infer<typeof faqUpdateSchema>;

// ---------- test counters ----------
export const practiceCompletenessSchema = z.object({
  practiceId: z.string(),
  title: z.string(),
  position: z.number().int(),
  /** Own questions. */
  questions: z.number().int(),
  /** Module tests: lesson-test questions put into this practice (of published lessons). */
  linkedQuestions: z.number().int(),
});
export type PracticeCompleteness = z.infer<typeof practiceCompletenessSchema>;

/**
 * GET /admin/lessons/:id/completeness and /admin/modules/:id/completeness — the size of
 * the test. `ready` = it has at least one question (the test may be switched on). Exactly one of `lessonId` / `moduleId` is set.
 */
export const testCompletenessResponseSchema = z.object({
  lessonId: z.string().nullable(),
  moduleId: z.string().nullable(),
  /** The test is on: students see it and must finish it. */
  testEnabled: z.boolean(),
  practices: z.number().int(),
  questionsPerPractice: z.array(practiceCompletenessSchema),
  /** Own questions plus linked lesson-test questions. */
  totalQuestions: z.number().int(),
  ready: z.boolean(),
});
export type TestCompletenessResponse = z.infer<typeof testCompletenessResponseSchema>;

// ---------- admin response shapes ----------
export interface AdminDirection {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  position: number;
  isActive: boolean;
  courseCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTeacher {
  id: string;
  slug: string;
  fullName: string;
  title: string | null;
  bio: string | null;
  photoUrl: string | null;
  position: number;
  isActive: boolean;
  courseCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFaq {
  id: string;
  question: string;
  answer: string;
  position: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCourseListItem {
  id: string;
  slug: string;
  title: string;
  status: CourseStatus;
  visibility: CourseVisibility;
  level: CourseLevel;
  language: CourseLanguage;
  sequentialUnlock: boolean;
  coverImageUrl: string | null;
  direction: { id: string; slug: string; name: string } | null;
  moduleCount: number;
  lessonCount: number;
  publishedLessonCount: number;
  /** Everyone who ever had access, revoked included. */
  enrollmentCount: number;
  certificateCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLessonSummary {
  id: string;
  moduleId: string;
  title: string;
  summary: string | null;
  durationMinutes: number | null;
  position: number;
  isRequired: boolean;
  isPreview: boolean;
  isPublished: boolean;
  publishedAt: string | null;
  practiceCount: number;
  questionCount: number;
  /** Kinds of the lesson's materials in order (one entry per material). */
  materialTypes: LessonMaterialType[];
  /** Students with saved progress in the lesson; deleting the lesson deletes it. */
  progressCount: number;
  /** The test has a question, so it can be switched on. */
  ready: boolean;
  /** The test is on. Tests are optional; publishing the lesson doesn't need one. */
  testEnabled: boolean;
}

export interface AdminModule {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  position: number;
  lessons: AdminLessonSummary[];
  /** The test at the end of the module (same counters as a lesson's test). */
  practiceCount: number;
  questionCount: number;
  ready: boolean;
  testEnabled: boolean;
}

export interface AdminCourseDetail extends AdminCourseListItem {
  introVideoUrl: string | null;
  shortDescription: string;
  description: string;
  goals: string[];
  directionId: string | null;
  certificateTemplateId: string | null;
  teachers: { id: string; slug: string; fullName: string }[];
  modules: AdminModule[];
}

export interface AdminLessonMaterial {
  id: string;
  lessonId: string;
  type: LessonMaterialType;
  title: string | null;
  content: string | null;
  fileKey: string | null;
  fileUrl: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  videoUrl: string | null;
  /** Uploaded private video (`videos/...`); `videoStreamUrl` plays it for staff. */
  videoKey: string | null;
  videoStreamUrl: string | null;
  /** Opens an uploaded file inside the platform; null when it can only be downloaded. */
  documentUrl: string | null;
  position: number;
}

export interface AdminQuestionOption {
  id: string;
  text: string;
  imageUrl: string | null;
  isCorrect: boolean;
  matchText: string | null;
  blankIndex: number | null;
  position: number;
}

export interface AdminQuestion {
  id: string;
  practiceId: string;
  type: QuestionType;
  prompt: string;
  imageUrl: string | null;
  explanation: string | null;
  isMultiple: boolean;
  points: number;
  position: number;
  options: AdminQuestionOption[];
}

export interface AdminPractice {
  id: string;
  /** Exactly one of the two: part of a lesson's test or of a module's test. */
  lessonId: string | null;
  moduleId: string | null;
  title: string;
  description: string | null;
  position: number;
  isRequired: boolean;
  passScore: number;
  /** Own questions. */
  questionCount: number;
  /** Module tests: lesson-test questions put into it by "auto-create test"; 0 on lessons. */
  linkedQuestionCount: number;
  /**
   * Module tests: lesson-test questions of the module's published lessons that are not in this
   * practice yet, i.e. what "auto-create test" can still pick from; null on lessons.
   */
  poolAvailable: number | null;
}

export interface AdminPracticeDetail extends AdminPractice {
  questions: AdminQuestion[];
}

/** A lesson-test question used in a module test (linked, not copied). */
export interface AdminLinkedQuestion {
  questionId: string;
  position: number;
  type: QuestionType;
  prompt: string;
  points: number;
  lessonId: string;
  lessonTitle: string;
  /** The lesson practice that owns the question: edit it there. */
  lessonPracticeId: string;
}

/** POST /admin/practices/:id/auto-questions */
export interface AutoQuestionsResult {
  /** How many were added: fewer than asked when the pool or the practice limit runs out. */
  added: number;
  practice: AdminPractice;
}

export interface AdminLessonDetail extends AdminLessonSummary {
  courseId: string;
  materials: AdminLessonMaterial[];
  practices: AdminPractice[];
  completeness: TestCompletenessResponse;
}
