import type {
  CertificatePdfRegenerateResult,
  CertificateTemplateInput,
  CreateStudentInput,
  DirectionInput,
  ExamConfigInput,
  FaqInput,
  AccessRequestStatus,
  AdminAccessRequest,
  AdminAccessRequestList,
  QuestionInput,
  TeacherInput,
} from '@onlinedars/shared';
import { itemsOf } from './content';
import { adminFetch, qs } from './http';
import type {
  ActivityReportDay,
  AdminAuditLog,
  AdminCertificateTemplate,
  AdminDashboardStats,
  AdminDirection,
  AdminExamConfig,
  AdminFaq,
  AdminMe,
  AdminQuestion,
  AdminSettings,
  AdminStudentDetail,
  AdminStudentListItem,
  AdminTeacher,
  CourseReportRow,
  ExamReportRow,
  Paginated,
} from './types';

export const getMe = () => adminFetch<AdminMe>('/auth/me');

// ---------- directions / teachers / faq ----------
function crud<T, I>(base: string) {
  return {
    list: async () =>
      itemsOf(await adminFetch<T[] | Paginated<T>>(`${base}${qs({ pageSize: 100 })}`)),
    create: (body: I) => adminFetch<T>(base, { method: 'POST', body }),
    update: (id: string, body: Partial<I>) =>
      adminFetch<T>(`${base}/${id}`, { method: 'PATCH', body }),
    remove: (id: string) => adminFetch<void>(`${base}/${id}`, { method: 'DELETE' }),
  };
}

export const directionsApi = crud<AdminDirection, DirectionInput>('/admin/directions');
export const teachersApi = crud<AdminTeacher, TeacherInput>('/admin/teachers');
export const faqApi = crud<AdminFaq, FaqInput>('/admin/faq');

// ---------- settings (ADMIN only) ----------
export const getSettings = () => adminFetch<AdminSettings>('/admin/settings');
export const updateSettings = (body: AdminSettings) =>
  adminFetch<AdminSettings>('/admin/settings', { method: 'PATCH', body });

// ---------- exams ----------
/** Returns null when the course has no exam yet (404). */
/** Both answer `{ courseId, exam, poolSize, … }`; `exam` is null until it is configured. */
export const getExamConfig = (courseId: string) =>
  adminFetch<AdminExamConfig>(`/admin/courses/${courseId}/exam`);
export const saveExam = async (courseId: string, body: ExamConfigInput) =>
  (await adminFetch<AdminExamConfig>(`/admin/courses/${courseId}/exam`, { method: 'PUT', body }))
    .exam;
/** Every own question of the exam (the list is paged; a big pool holds more than a page). */
export const listExamQuestions = async (courseId: string) => {
  const all: AdminQuestion[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await adminFetch<AdminQuestion[] | Paginated<AdminQuestion>>(
      `/admin/courses/${courseId}/exam/questions${qs({ page, pageSize: 100 })}`,
    );
    all.push(...itemsOf(r));
    if (Array.isArray(r) || all.length >= r.total || r.items.length === 0) break;
  }
  return all;
};
export const createExamQuestion = (courseId: string, body: QuestionInput) =>
  adminFetch<AdminQuestion>(`/admin/courses/${courseId}/exam/questions`, { method: 'POST', body });
export const updateExamQuestion = (courseId: string, id: string, body: QuestionInput) =>
  adminFetch<AdminQuestion>(`/admin/courses/${courseId}/exam/questions/${id}`, {
    method: 'PUT',
    body,
  });
export const deleteExamQuestion = (courseId: string, id: string) =>
  adminFetch<void>(`/admin/courses/${courseId}/exam/questions/${id}`, { method: 'DELETE' });

// ---------- certificate templates ----------
export const certificateTemplatesApi = {
  ...crud<AdminCertificateTemplate, CertificateTemplateInput>('/admin/certificate-templates'),
  get: (id: string) => adminFetch<AdminCertificateTemplate>(`/admin/certificate-templates/${id}`),
  /** The API replaces the whole template (PUT), unlike the other resources (PATCH). */
  update: (id: string, body: CertificateTemplateInput) =>
    adminFetch<AdminCertificateTemplate>(`/admin/certificate-templates/${id}`, {
      method: 'PUT',
      body,
    }),
  /** Renders every issued certificate's PDF again with the current template and background. */
  regenerateIssuedPdfs: () =>
    adminFetch<CertificatePdfRegenerateResult>('/admin/certificates/regenerate-pdfs', {
      method: 'POST',
    }),
};

// ---------- dashboard & reports ----------
export const getDashboard = () => adminFetch<AdminDashboardStats>('/admin/dashboard');

export interface ReportRange {
  from?: string;
  to?: string;
}
export const getCoursesReport = async (r: ReportRange = {}) =>
  itemsOf(
    await adminFetch<CourseReportRow[] | Paginated<CourseReportRow>>(
      `/admin/reports/courses${qs({ ...r })}`,
    ),
  );
export const getExamsReport = async (r: ReportRange = {}) =>
  itemsOf(
    await adminFetch<ExamReportRow[] | Paginated<ExamReportRow>>(
      `/admin/reports/exams${qs({ ...r })}`,
    ),
  );
/** GET /admin/reports/activity answers `{ from, to, days }`. */
export const getActivityReport = async (r: ReportRange = {}) =>
  (
    await adminFetch<{ from: string; to: string; days: ActivityReportDay[] }>(
      `/admin/reports/activity${qs({ ...r })}`,
    )
  ).days;

// ---------- students ----------
export const listStudents = (q: { search?: string; page?: number; pageSize?: number } = {}) =>
  adminFetch<Paginated<AdminStudentListItem>>(`/admin/students${qs({ ...q })}`);
/** ADMIN creates a student account with course access (the only way to get an account). */
export const createStudent = (body: CreateStudentInput) =>
  adminFetch<AdminStudentListItem>('/admin/students', { method: 'POST', body });
export const getStudent = (id: string) => adminFetch<AdminStudentDetail>(`/admin/students/${id}`);
export const grantEnrollment = (studentId: string, courseId: string) =>
  adminFetch<void>(`/admin/students/${studentId}/enrollments`, {
    method: 'POST',
    body: { courseId },
  });
export const revokeEnrollment = (studentId: string, courseId: string) =>
  adminFetch<void>(`/admin/students/${studentId}/enrollments/${courseId}`, { method: 'DELETE' });

/** ADMIN sets a new password for any account; it is signed out everywhere (audited). */
export const resetUserPassword = (userId: string, newPassword: string) =>
  adminFetch<void>(`/admin/users/${userId}/password`, {
    method: 'POST',
    body: { newPassword },
  });

// ---------- access requests ----------
export interface AccessRequestListQuery {
  status?: AccessRequestStatus | '';
  courseId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}
export const listAccessRequests = (q: AccessRequestListQuery = {}) =>
  adminFetch<AdminAccessRequestList>(`/admin/access-requests${qs({ ...q })}`);
export const approveAccessRequest = (id: string) =>
  adminFetch<AdminAccessRequest>(`/admin/access-requests/${id}/approve`, { method: 'POST' });
export const rejectAccessRequest = (id: string, reason: string) =>
  adminFetch<AdminAccessRequest>(`/admin/access-requests/${id}/reject`, {
    method: 'POST',
    body: { reason },
  });

// ---------- audit ----------
export interface AuditQuery {
  action?: string;
  entityType?: string;
  actorId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}
export const listAuditLogs = (q: AuditQuery = {}) =>
  adminFetch<Paginated<AdminAuditLog>>(`/admin/audit-logs${qs({ ...q })}`);
