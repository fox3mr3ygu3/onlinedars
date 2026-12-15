/**
 * Domain enums shared by web and api. Values MUST match the Prisma enums in
 * apps/api/prisma/schema.prisma (a unit test in apps/api checks this).
 */

export const Role = {
  ADMIN: 'ADMIN',
  CONTENT_MANAGER: 'CONTENT_MANAGER',
  STUDENT: 'STUDENT',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Roles that may manage course content (courses, modules, lessons, practices, questions). */
export const CONTENT_ROLES = [Role.ADMIN, Role.CONTENT_MANAGER] as const;
/** Roles that may access the admin panel at all. */
export const STAFF_ROLES = [Role.ADMIN, Role.CONTENT_MANAGER] as const;

export const CourseStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  HIDDEN: 'HIDDEN',
  ARCHIVED: 'ARCHIVED',
} as const;
export type CourseStatus = (typeof CourseStatus)[keyof typeof CourseStatus];

/**
 * Who can find a published course. PUBLIC: everyone sees it in the catalog and students may
 * request access. PRIVATE: only students an admin gave access to; it can't be requested.
 */
export const CourseVisibility = {
  PUBLIC: 'PUBLIC',
  PRIVATE: 'PRIVATE',
} as const;
export type CourseVisibility = (typeof CourseVisibility)[keyof typeof CourseVisibility];

/** The language a course is taught in (course content itself is not translated). */
export const CourseLanguage = {
  UZ: 'UZ',
  RU: 'RU',
  EN: 'EN',
} as const;
export type CourseLanguage = (typeof CourseLanguage)[keyof typeof CourseLanguage];

export const CourseLevel = {
  BEGINNER: 'BEGINNER',
  INTERMEDIATE: 'INTERMEDIATE',
  ADVANCED: 'ADVANCED',
} as const;
export type CourseLevel = (typeof CourseLevel)[keyof typeof CourseLevel];

export const QuestionType = {
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  TRUE_FALSE: 'TRUE_FALSE',
  MATCHING: 'MATCHING',
  FILL_BLANK: 'FILL_BLANK',
  IMAGE_BASED: 'IMAGE_BASED',
} as const;
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType];

export const LessonMaterialType = {
  TEXT: 'TEXT',
  IMAGE: 'IMAGE',
  FILE: 'FILE',
  VIDEO: 'VIDEO',
} as const;
export type LessonMaterialType = (typeof LessonMaterialType)[keyof typeof LessonMaterialType];

export const EnrollmentSource = {
  /** Granted directly by an admin (Talabalar -> Kursga kirish berish). */
  ADMIN: 'ADMIN',
  /** An admin approved the student's access request. */
  ACCESS_REQUEST: 'ACCESS_REQUEST',
} as const;
export type EnrollmentSource = (typeof EnrollmentSource)[keyof typeof EnrollmentSource];

export const AccessRequestStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type AccessRequestStatus = (typeof AccessRequestStatus)[keyof typeof AccessRequestStatus];

export const ExamAttemptStatus = {
  IN_PROGRESS: 'IN_PROGRESS',
  SUBMITTED: 'SUBMITTED',
  EXPIRED: 'EXPIRED',
} as const;
export type ExamAttemptStatus = (typeof ExamAttemptStatus)[keyof typeof ExamAttemptStatus];

export const OtpPurpose = {
  REGISTER: 'REGISTER',
  RESET_PASSWORD: 'RESET_PASSWORD',
  VERIFY_PHONE: 'VERIFY_PHONE',
} as const;
export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

export const NotificationType = {
  ACCESS_GRANTED: 'ACCESS_GRANTED',
  ACCESS_REJECTED: 'ACCESS_REJECTED',
  CERTIFICATE_ISSUED: 'CERTIFICATE_ISSUED',
  SYSTEM: 'SYSTEM',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

/** What a support ticket ("report a problem") is about. */
export const SupportCategory = {
  /** Something in the platform is broken (steps, expected, actual, screenshot). */
  BUG: 'BUG',
  /** Forgot the password / can't sign in (also sent signed out from the sign-in page). */
  PASSWORD_RESET: 'PASSWORD_RESET',
  /** A mistake in a lesson, question or answer. */
  CONTENT: 'CONTENT',
  /** Course access. */
  ACCESS: 'ACCESS',
  OTHER: 'OTHER',
} as const;
export type SupportCategory = (typeof SupportCategory)[keyof typeof SupportCategory];

/** OPEN → IN_PROGRESS → RESOLVED | CLOSED. A student's reply reopens a RESOLVED ticket. */
export const SupportStatus = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;
export type SupportStatus = (typeof SupportStatus)[keyof typeof SupportStatus];

export const SupportPriority = {
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
} as const;
export type SupportPriority = (typeof SupportPriority)[keyof typeof SupportPriority];
