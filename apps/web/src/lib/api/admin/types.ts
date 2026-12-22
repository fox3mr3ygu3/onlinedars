import type {
  AdminStudentProfile,
  CertificateTemplateItem,
  CourseLanguage,
  CourseLevel,
  CourseStatus,
  CourseVisibility,
  LessonMaterialType,
  QuestionType,
  Role,
  TestCompletenessResponse,
} from '@onlinedars/shared';

/**
 * Response types of the admin API, written against the agreed contract while the backend is
 * built in parallel. TODO: replace with shared zod response schemas once packages/shared has them.
 */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminMe {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  avatarUrl: string | null;
}

export interface Ref {
  id: string;
  name: string;
}

export interface AdminCourse {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  goals: string[];
  coverImageUrl: string | null;
  introVideoUrl?: string | null;
  level: CourseLevel;
  language: CourseLanguage;
  status: CourseStatus;
  visibility: CourseVisibility;
  sequentialUnlock: boolean;
  directionId: string | null;
  direction?: { id: string; name: string } | null;
  teacherIds?: string[];
  teachers?: { id: string; fullName: string }[];
  certificateTemplateId: string | null;
  /** Counts are sent on GET /admin/courses list items. */
  moduleCount?: number;
  lessonCount?: number;
  enrollmentCount?: number;
  certificateCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminModule {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  position: number;
  /** GET /admin/courses/:id/modules includes each module's lessons. */
  lessons?: AdminLesson[];
  /** Counters of the test at the end of the module, sent with GET responses. */
  practiceCount?: number;
  questionCount?: number;
  /** The test has all its questions, so it can be switched on. */
  ready?: boolean;
  /** Students see the test and must finish it. */
  testEnabled?: boolean;
}

export interface AdminLesson {
  id: string;
  moduleId: string;
  courseId?: string;
  title: string;
  summary: string | null;
  durationMinutes: number | null;
  position: number;
  isRequired: boolean;
  /** Free preview: visitors can open the materials before enrolling. */
  isPreview?: boolean;
  isPublished: boolean;
  /** Test counters, sent with lesson lists. */
  practiceCount?: number;
  questionCount?: number;
  ready?: boolean;
  testEnabled?: boolean;
  /** One entry per material, in order. */
  materialTypes?: LessonMaterialType[];
  /** Students whose progress in this lesson would be deleted with it. */
  progressCount?: number;
}

export interface AdminMaterial {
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
  videoKey: string | null;
  videoStreamUrl: string | null;
  documentUrl: string | null;
  position: number;
}

/** A practice set belongs to the test of a lesson or of a module. */
export interface AdminPractice {
  id: string;
  lessonId: string | null;
  moduleId: string | null;
  title: string;
  description: string | null;
  position: number;
  isRequired: boolean;
  passScore: number;
  questionsCount?: number;
  /** Own questions. */
  questionCount?: number;
  /** Module tests: lesson-test questions put in by "auto-create test"; 0 on lessons. */
  linkedQuestionCount?: number;
  /** Module tests: lesson-test questions auto-create can still pick from; null on lessons. */
  poolAvailable?: number | null;
}

/** A module-test practice's lesson-test question (linked, not copied). */
export type { AdminLinkedQuestion } from '@onlinedars/shared';

export interface AdminQuestionOption {
  id?: string;
  text: string;
  imageUrl: string | null;
  isCorrect: boolean;
  matchText: string | null;
  blankIndex: number | null;
  position?: number;
}

export interface AdminQuestion {
  id: string;
  practiceId?: string;
  examId?: string;
  type: QuestionType;
  prompt: string;
  imageUrl: string | null;
  explanation: string | null;
  isMultiple: boolean;
  points: number;
  position: number;
  options: AdminQuestionOption[];
}

/** Size of a test and whether it is switched on. */
export type Completeness = TestCompletenessResponse;

/** DELETE of a practice or question: `testDisabled` = the test was on and had to be switched off. */
export interface ContentDeleteResult {
  deleted: true;
  testDisabled: boolean;
}

export interface UploadedFile {
  url: string;
  key: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AdminDirection {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  position: number;
  isActive: boolean;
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
}

export interface AdminFaq {
  id: string;
  question: string;
  answer: string;
  position: number;
  isActive: boolean;
}

export interface AdminExam {
  id: string;
  title: string;
  questionCount: number;
  timeLimitMinutes: number;
  passScore: number;
  maxAttempts: number | null;
  /** The pool also holds the course's lesson-test questions (used where they are). */
  includeLessonQuestions: boolean;
  /** Pick at random from the pool; off: the first ones by position. */
  randomPick: boolean;
  /** Shuffle the order of the picked questions and their options. */
  shuffleQuestions: boolean;
  isActive: boolean;
  updatedAt: string;
}

/** GET and PUT /admin/courses/:id/exam. */
export interface AdminExamConfig {
  courseId: string;
  /** Null until the exam is configured. */
  exam: AdminExam | null;
  poolSize: number;
  /** The exam's own questions. */
  ownQuestions: number;
  /** Lesson-test questions of the course's published lessons (included or not). */
  lessonQuestions: number;
  poolTooSmall: boolean;
  attempts: number;
}

export type AdminCertificateTemplate = CertificateTemplateItem;

// Response shapes owned by the API: use the shared types so the admin UI cannot drift from them.
export type {
  ActivityReportDay,
  AdminDashboardStats,
  AdminStudentListItem,
  CourseReportRow,
  ExamReportRow,
} from '@onlinedars/shared';
/** GET /admin/students/:id */
export type AdminStudentDetail = AdminStudentProfile;
export type AdminStudentEnrollment = AdminStudentProfile['enrollments'][number];
export type AdminStudentResult = AdminStudentProfile['results'][number];

export interface AdminAuditLog {
  id: string;
  actor: { id: string; fullName: string } | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  createdAt: string;
}

export type AdminSettings = Record<string, unknown>;
