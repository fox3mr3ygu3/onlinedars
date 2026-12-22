/**
 * Stable error codes returned by the API as `{ code }`. The web maps them to i18n keys
 * `errors.<CODE>` in apps/web/messages/uz.json. Never rename a code; add new ones.
 */
export const ErrorCode = {
  // generic
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  // authn / authz
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  USERNAME_TAKEN: 'USERNAME_TAKEN',
  PHONE_TAKEN: 'PHONE_TAKEN',
  REFRESH_TOKEN_INVALID: 'REFRESH_TOKEN_INVALID',
  REFRESH_TOKEN_REUSED: 'REFRESH_TOKEN_REUSED',
  WRONG_PASSWORD: 'WRONG_PASSWORD',
  NOT_ENROLLED: 'NOT_ENROLLED',
  // content (tests)
  PRACTICE_QUESTION_LIMIT: 'PRACTICE_QUESTION_LIMIT',
  /** A test can only be switched on when it has a question. */
  TEST_INCOMPLETE: 'TEST_INCOMPLETE',
  /** "Auto-create test" found nothing to add: no lesson-test questions left, or the practice is full. */
  POOL_EMPTY: 'POOL_EMPTY',
  // content management (backend-content)
  SLUG_TAKEN: 'SLUG_TAKEN',
  COURSE_INCOMPLETE: 'COURSE_INCOMPLETE',
  COURSE_NOT_DELETABLE: 'COURSE_NOT_DELETABLE',
  REORDER_MISMATCH: 'REORDER_MISMATCH',
  FILE_REQUIRED: 'FILE_REQUIRED',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED',
  // learning
  LESSON_LOCKED: 'LESSON_LOCKED',
  /** The minimum watch time of the lesson is not reached yet. */
  WATCH_TIME_NOT_REACHED: 'WATCH_TIME_NOT_REACHED',
  /** The test opens after the lesson is watched (again, when the tries ran out). */
  WATCH_LESSON_FIRST: 'WATCH_LESSON_FIRST',
  EXAM_LOCKED: 'EXAM_LOCKED',
  /** The student has not entered their full name yet (it is printed on the certificate). */
  PROFILE_INCOMPLETE: 'PROFILE_INCOMPLETE',
  EXAM_TIME_OVER: 'EXAM_TIME_OVER',
  EXAM_NOT_AVAILABLE: 'EXAM_NOT_AVAILABLE',
  EXAM_ATTEMPTS_EXHAUSTED: 'EXAM_ATTEMPTS_EXHAUSTED',
  EXAM_ALREADY_PASSED: 'EXAM_ALREADY_PASSED',
  EXAM_ATTEMPT_CLOSED: 'EXAM_ATTEMPT_CLOSED',
  CERTIFICATE_NOT_FOUND: 'CERTIFICATE_NOT_FOUND',
  CERTIFICATE_PDF_PENDING: 'CERTIFICATE_PDF_PENDING',
  // course access (admin-granted only)
  ALREADY_ENROLLED: 'ALREADY_ENROLLED',
  COURSE_NOT_AVAILABLE: 'COURSE_NOT_AVAILABLE',
  ACCESS_REQUEST_PENDING: 'ACCESS_REQUEST_PENDING',
  ACCESS_REQUEST_NOT_FOUND: 'ACCESS_REQUEST_NOT_FOUND',
  ACCESS_REQUEST_DECIDED: 'ACCESS_REQUEST_DECIDED',
  // support tickets ("report a problem")
  SUPPORT_TICKET_NOT_FOUND: 'SUPPORT_TICKET_NOT_FOUND',
  SUPPORT_TICKET_CLOSED: 'SUPPORT_TICKET_CLOSED',
  SUPPORT_TOO_MANY: 'SUPPORT_TOO_MANY',
  SUPPORT_ATTACHMENT_INVALID: 'SUPPORT_ATTACHMENT_INVALID',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Shape of every error response body from the API. */
export interface ApiErrorBody {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}
