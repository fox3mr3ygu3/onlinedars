import { z } from 'zod';
import {
  CourseLanguage,
  CourseLevel,
  CourseStatus,
  CourseVisibility,
  LessonMaterialType,
  QuestionType,
} from '../enums';
import { MAX_QUESTIONS_PER_PRACTICE, MAX_RANDOM_QUESTIONS } from '../constants';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { certificateLayoutSchema } from '../certificate-layout';
import { VIDEO_KEY_RE } from './files';

const title = z.string().trim().min(2).max(200);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const urlOrNull = z.url().max(2048).nullable().optional();

// ---------- directions, teachers, faq ----------
export const directionInputSchema = z.object({
  slug: slugSchema,
  name: title,
  description: optionalText(2000),
  icon: optionalText(64),
  position: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});
export type DirectionInput = z.infer<typeof directionInputSchema>;

export const teacherInputSchema = z.object({
  slug: slugSchema,
  fullName: title,
  title: optionalText(200),
  bio: optionalText(5000),
  photoUrl: urlOrNull,
  position: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});
export type TeacherInput = z.infer<typeof teacherInputSchema>;

export const faqInputSchema = z.object({
  question: z.string().trim().min(3).max(500),
  answer: z.string().trim().min(1).max(10000),
  position: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});
export type FaqInput = z.infer<typeof faqInputSchema>;

// ---------- courses ----------
export const courseInputSchema = z.object({
  slug: slugSchema,
  title,
  shortDescription: z.string().trim().max(500).default(''),
  description: z.string().trim().max(50000).default(''),
  goals: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
  coverImageUrl: urlOrNull,
  /** Promo video for the public course page (YouTube / Vimeo / direct link). */
  introVideoUrl: urlOrNull,
  level: z.enum(CourseLevel).default(CourseLevel.BEGINNER),
  language: z.enum(CourseLanguage).default(CourseLanguage.UZ),
  visibility: z.enum(CourseVisibility).default(CourseVisibility.PUBLIC),
  sequentialUnlock: z.boolean().default(true),
  directionId: idSchema.nullable().optional(),
  teacherIds: z.array(idSchema).max(20).default([]),
  certificateTemplateId: idSchema.nullable().optional(),
});
export type CourseInput = z.infer<typeof courseInputSchema>;

export const courseStatusChangeSchema = z.object({ status: z.enum(CourseStatus) });
export type CourseStatusChange = z.infer<typeof courseStatusChangeSchema>;
/** DELETE /admin/courses/:id: `withStudents=true` confirms deleting a course that is in use. */
export const courseDeleteQuerySchema = z.object({
  withStudents: z.enum(['true', 'false']).optional(),
});

export const catalogQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  directionId: idSchema.optional(),
  level: z.enum(CourseLevel).optional(),
  sort: z.enum(['newest', 'popular']).default('newest'),
});
export type CatalogQuery = z.infer<typeof catalogQuerySchema>;

// ---------- modules & lessons ----------
export const moduleInputSchema = z.object({
  title,
  description: optionalText(2000),
});
export type ModuleInput = z.infer<typeof moduleInputSchema>;

export const lessonInputSchema = z.object({
  title,
  summary: optionalText(1000),
  durationMinutes: z.number().int().min(0).max(1000).nullable().optional(),
  isRequired: z.boolean().default(true),
  /** Free preview: visitors can open the materials before enrolling. */
  isPreview: z.boolean().default(false),
});
export type LessonInput = z.infer<typeof lessonInputSchema>;

/** POST /admin/lessons/:id/test and /admin/modules/:id/test: switches the test on or off. */
export const testToggleSchema = z.object({ enabled: z.boolean() });
export type TestToggleInput = z.infer<typeof testToggleSchema>;

/** PATCH /admin/lessons/:id/move: to `position` (1-based; default: the end) of a module. */
export const lessonMoveSchema = z.object({
  moduleId: idSchema,
  position: z.number().int().min(1).optional(),
});
export type LessonMoveInput = z.infer<typeof lessonMoveSchema>;

export const lessonMaterialInputSchema = z
  .object({
    type: z.enum(LessonMaterialType),
    title: optionalText(200),
    /** Rich text (sanitised HTML) for TEXT materials. */
    content: z.string().max(200000).nullable().optional(),
    fileKey: optionalText(512),
    fileUrl: urlOrNull,
    mimeType: optionalText(128),
    sizeBytes: z.number().int().min(0).nullable().optional(),
    videoUrl: urlOrNull,
    /** Uploaded video in private storage (POST /admin/files/video); used instead of `videoUrl`. */
    videoKey: z
      .string()
      .trim()
      .regex(VIDEO_KEY_RE, { message: 'validation.video' })
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
  })
  .superRefine((v, ctx) => {
    if (v.type === LessonMaterialType.TEXT && !v.content) {
      ctx.addIssue({ code: 'custom', path: ['content'], message: 'validation.required' });
    }
    if ((v.type === LessonMaterialType.IMAGE || v.type === LessonMaterialType.FILE) && !v.fileUrl) {
      ctx.addIssue({ code: 'custom', path: ['fileUrl'], message: 'validation.required' });
    }
    if (v.type === LessonMaterialType.VIDEO && !v.videoUrl && !v.videoKey) {
      ctx.addIssue({ code: 'custom', path: ['videoUrl'], message: 'validation.required' });
    }
  });
export type LessonMaterialInput = z.infer<typeof lessonMaterialInputSchema>;

// ---------- practices & questions ----------
export const practiceInputSchema = z.object({
  title,
  description: optionalText(2000),
  isRequired: z.boolean().default(true),
  /** Minimum percent to count the practice as passed; 0 = any submission counts. */
  passScore: z.number().int().min(0).max(100).default(0),
});
export type PracticeInput = z.infer<typeof practiceInputSchema>;

/**
 * POST /admin/practices/:id/auto-questions — "auto-create test" (module tests only): picks `count`
 * questions at random from the module's lesson tests and puts them into the practice, the same for
 * every student (CLAUDE.md rule 2). They are linked, not copied.
 */
export const autoQuestionsInputSchema = z.object({
  count: z.number().int().min(1).max(MAX_RANDOM_QUESTIONS),
});
export type AutoQuestionsInput = z.infer<typeof autoQuestionsInputSchema>;

export const questionOptionInputSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  imageUrl: urlOrNull,
  isCorrect: z.boolean().default(false),
  /** MATCHING: the right-hand side paired with `text`. */
  matchText: optionalText(1000),
  /** FILL_BLANK: which blank (`{{0}}`, `{{1}}` …) this accepted answer belongs to. */
  blankIndex: z.number().int().min(0).max(20).nullable().optional(),
});
export type QuestionOptionInput = z.infer<typeof questionOptionInputSchema>;

/** Placeholders for FILL_BLANK prompts: `{{0}}`, `{{1}}`, … */
export const BLANK_PLACEHOLDER_RE = /\{\{(\d+)\}\}/g;

/** Distinct blank indexes referenced in a FILL_BLANK prompt, ascending. */
export function blankIndexesIn(prompt: string): number[] {
  const found = [...prompt.matchAll(BLANK_PLACEHOLDER_RE)].map((m) => Number(m[1]));
  return [...new Set(found)].sort((a, b) => a - b);
}

export interface QuestionShape {
  type: QuestionType;
  prompt: string;
  imageUrl?: string | null;
  isMultiple: boolean;
  options: {
    isCorrect: boolean;
    matchText?: string | null;
    blankIndex?: number | null;
  }[];
}

export interface ShapeProblem {
  path: (string | number)[];
  message: string;
}

/** Per-type structural rules for a question (used by zod schemas and by the seed). */
export function validateQuestionShape(q: QuestionShape): ShapeProblem[] {
  const problems: ShapeProblem[] = [];
  const correct = q.options.filter((o) => o.isCorrect).length;
  switch (q.type) {
    case QuestionType.MULTIPLE_CHOICE:
    case QuestionType.IMAGE_BASED:
      if (q.type === QuestionType.IMAGE_BASED && !q.imageUrl) {
        problems.push({ path: ['imageUrl'], message: 'validation.imageRequired' });
      }
      if (q.options.length < 2) {
        problems.push({ path: ['options'], message: 'validation.minOptions' });
      }
      if (correct < 1) {
        problems.push({ path: ['options'], message: 'validation.noCorrectOption' });
      }
      if (!q.isMultiple && correct > 1) {
        problems.push({ path: ['options'], message: 'validation.singleCorrectOnly' });
      }
      break;
    case QuestionType.TRUE_FALSE:
      if (q.options.length !== 2 || correct !== 1) {
        problems.push({ path: ['options'], message: 'validation.trueFalseOptions' });
      }
      break;
    case QuestionType.MATCHING:
      if (q.options.length < 2) {
        problems.push({ path: ['options'], message: 'validation.minOptions' });
      }
      q.options.forEach((o, i) => {
        if (!o.matchText) {
          problems.push({ path: ['options', i, 'matchText'], message: 'validation.required' });
        }
      });
      break;
    case QuestionType.FILL_BLANK: {
      const blanks = blankIndexesIn(q.prompt);
      if (blanks.length === 0) {
        problems.push({ path: ['prompt'], message: 'validation.noBlanks' });
      }
      for (const b of blanks) {
        if (!q.options.some((o) => o.blankIndex === b)) {
          problems.push({ path: ['options'], message: 'validation.blankWithoutAnswer' });
        }
      }
      q.options.forEach((o, i) => {
        if (o.blankIndex == null || !blanks.includes(o.blankIndex)) {
          problems.push({ path: ['options', i, 'blankIndex'], message: 'validation.blankIndex' });
        }
      });
      break;
    }
  }
  return problems;
}

export const questionInputSchema = z
  .object({
    type: z.enum(QuestionType),
    prompt: z.string().trim().min(1).max(5000),
    imageUrl: urlOrNull,
    explanation: optionalText(5000),
    /** MULTIPLE_CHOICE / IMAGE_BASED: allow several correct options. */
    isMultiple: z.boolean().default(false),
    points: z.number().int().min(1).max(100).default(1),
    options: z.array(questionOptionInputSchema).min(1).max(12),
  })
  .superRefine((q, ctx) => {
    for (const p of validateQuestionShape(q)) {
      ctx.addIssue({ code: 'custom', path: p.path, message: p.message });
    }
  });
export type QuestionInput = z.infer<typeof questionInputSchema>;

// ---------- student-facing (no correct answers!) ----------
export const publicQuestionOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
  imageUrl: z.string().nullable(),
});

/** What the student sees before submitting: never contains isCorrect, pairs or blank answers. */
export const publicQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(QuestionType),
  prompt: z.string(),
  imageUrl: z.string().nullable(),
  isMultiple: z.boolean(),
  points: z.number().int(),
  options: z.array(publicQuestionOptionSchema),
  /** MATCHING only: shuffled right-hand values. */
  matchTargets: z.array(z.string()).optional(),
  /** FILL_BLANK only: number of blanks in the prompt. */
  blankCount: z.number().int().optional(),
});
export type PublicQuestion = z.infer<typeof publicQuestionSchema>;

export const questionAnswerSchema = z.object({
  questionId: idSchema,
  /** MULTIPLE_CHOICE / TRUE_FALSE / IMAGE_BASED */
  selectedOptionIds: z.array(idSchema).max(12).optional(),
  /** MATCHING: left option id → chosen right-hand text */
  matches: z
    .array(z.object({ optionId: idSchema, matchText: z.string().max(1000) }))
    .max(12)
    .optional(),
  /** FILL_BLANK: answers by blank index */
  blanks: z.array(z.string().max(500)).max(20).optional(),
});
export type QuestionAnswer = z.infer<typeof questionAnswerSchema>;

export const practiceSubmitSchema = z.object({
  answers: z.array(questionAnswerSchema).max(MAX_QUESTIONS_PER_PRACTICE),
});
export type PracticeSubmitInput = z.infer<typeof practiceSubmitSchema>;

// ---------- exams & certificates ----------
export const examConfigSchema = z.object({
  title,
  questionCount: z.number().int().min(1).max(200),
  timeLimitMinutes: z.number().int().min(1).max(600),
  passScore: z.number().int().min(1).max(100),
  maxAttempts: z.number().int().min(1).max(100).nullable().optional(),
  /** The pool also holds the lesson-test questions of the course's published lessons. */
  includeLessonQuestions: z.boolean().default(false),
  /** Pick `questionCount` at random from the pool; off: the first ones by position. */
  randomPick: z.boolean().default(true),
  /** Shuffle the order of the picked questions and their options; off: position order. */
  shuffleQuestions: z.boolean().default(true),
  isActive: z.boolean().default(true),
});
export type ExamConfigInput = z.infer<typeof examConfigSchema>;

export const examSubmitSchema = z.object({
  answers: z.array(questionAnswerSchema).max(200),
});
export type ExamSubmitInput = z.infer<typeof examSubmitSchema>;

/**
 * A template is either designed on top of an uploaded PDF (`layout` + the PDF's page as
 * `backgroundImageUrl`; the server builds the HTML) or written by hand (`html`).
 */
export const certificateTemplateInputSchema = z
  .object({
    name: title,
    html: z.string().min(1).max(500000).optional(),
    layout: certificateLayoutSchema.nullable().optional(),
    backgroundImageUrl: urlOrNull,
    isDefault: z.boolean().default(false),
    /** The courses that use this template. Left out: the courses stay as they are. */
    courseIds: z.array(idSchema).max(1000).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.layout && !v.html) {
      ctx.addIssue({ code: 'custom', path: ['html'], message: 'validation.required' });
    }
    if (v.layout && !v.backgroundImageUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['backgroundImageUrl'],
        message: 'validation.certificateFile',
      });
    }
  });
export type CertificateTemplateInput = z.infer<typeof certificateTemplateInputSchema>;

export const certificateVerifySchema = z.object({
  certificateId: z.string(),
  fullName: z.string(),
  courseTitle: z.string(),
  issuedAt: z.string(),
  isValid: z.boolean(),
});
export type CertificateVerify = z.infer<typeof certificateVerifySchema>;

// ---------- settings ----------
export const settingUpdateSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.json(),
});
export type SettingUpdateInput = z.infer<typeof settingUpdateSchema>;
