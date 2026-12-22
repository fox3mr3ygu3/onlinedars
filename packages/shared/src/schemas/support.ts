/**
 * Support tickets ("report a problem"). A signed-in student reports a bug (with steps and a
 * screenshot), a content mistake, an access or account problem; a signed-out user can only ask
 * for a password reset from the sign-in page. Admins answer, change the status and assign.
 */
import { z } from 'zod';
import { SupportCategory, SupportPriority, SupportStatus } from '../enums';
import { MB } from './files';
import { idSchema, paginated, paginationQuerySchema } from './common';
import { loginIdentifierSchema } from './identity';

/** Screenshots: images only, at most this many per ticket or reply, each up to the size limit. */
export const SUPPORT_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const SUPPORT_ATTACHMENT_MAX_BYTES = 5 * MB;
export const SUPPORT_MAX_ATTACHMENTS = 3;

/** Abuse limits (checked on the server; the web shows SUPPORT_TOO_MANY). */
export const SUPPORT_LIMITS = {
  /** New tickets per student per 24 h. */
  ticketsPerDay: 10,
  /** Screenshots a student may upload per 24 h. */
  uploadsPerDay: 30,
  /** Signed-out password-reset requests kept per login per 24 h (more are accepted, not stored). */
  passwordResetPerLoginPerDay: 3,
  /** Signed-out password-reset requests per IP per hour (more → 429). */
  passwordResetPerIpPerHour: 10,
} as const;

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
/** Optional text; an empty string becomes `undefined`. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

/**
 * Captured by the browser when the form opens: where the student was and on what device.
 * Everything is optional and capped, since the client controls it.
 */
export const supportContextSchema = z.object({
  pageUrl: optionalText(2000),
  userAgent: optionalText(500),
  /** `1920x1080` (screen) */
  screen: optionalText(40),
  /** `1280x720` (browser window) */
  viewport: optionalText(40),
  language: optionalText(20),
  timezone: optionalText(64),
  appVersion: optionalText(40),
  courseId: idSchema.optional(),
  lessonId: idSchema.optional(),
});
export type SupportContext = z.infer<typeof supportContextSchema>;

const attachmentIdsSchema = z.array(idSchema).max(SUPPORT_MAX_ATTACHMENTS).default([]);

/**
 * POST /support/tickets (students). A BUG needs "what happened"; other categories need a
 * description. The screenshot is asked for in the form but is not required.
 */
export const createSupportTicketSchema = z
  .object({
    category: z.enum(SupportCategory),
    subject: text(3, 150),
    description: optionalText(5000),
    steps: optionalText(3000),
    expected: optionalText(2000),
    actual: optionalText(2000),
    contact: optionalText(120),
    attachmentIds: attachmentIdsSchema,
    context: supportContextSchema.prefault({}),
  })
  .superRefine((v, ctx) => {
    if (v.category === SupportCategory.BUG) {
      if (!v.actual || v.actual.length < 5) {
        ctx.addIssue({ code: 'custom', path: ['actual'], message: 'validation.supportActual' });
      }
    } else if (!v.description || v.description.length < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['description'],
        message: 'validation.supportDescription',
      });
    }
  });
export type CreateSupportTicketInput = z.input<typeof createSupportTicketSchema>;
export type CreateSupportTicketData = z.output<typeof createSupportTicketSchema>;

/**
 * POST /support/password-reset (signed out, rate-limited). The answer is the same whether the
 * login exists or not, so it can't be used to find accounts.
 */
export const passwordResetRequestSchema = z.object({
  login: loginIdentifierSchema,
  /** Phone number or Telegram username the admin can reach the person at. */
  contact: text(3, 120),
  message: optionalText(1000),
  context: supportContextSchema.prefault({}),
});
export type PasswordResetRequestInput = z.input<typeof passwordResetRequestSchema>;

/** POST …/messages: a reply in the ticket's conversation. */
export const supportReplySchema = z.object({
  body: text(1, 5000),
  attachmentIds: attachmentIdsSchema,
});
export type SupportReplyInput = z.input<typeof supportReplySchema>;

/** PATCH /admin/support/tickets/:id: any of status, priority, assignee (null = nobody). */
export const updateSupportTicketSchema = z
  .object({
    status: z.enum(SupportStatus).optional(),
    priority: z.enum(SupportPriority).optional(),
    assigneeId: idSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'validation.empty',
  });
export type UpdateSupportTicketInput = z.infer<typeof updateSupportTicketSchema>;

export const adminSupportTicketsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(SupportStatus).optional(),
  /** OPEN + IN_PROGRESS (the default view of the inbox). */
  active: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  category: z.enum(SupportCategory).optional(),
  priority: z.enum(SupportPriority).optional(),
  /** `me` = assigned to the admin asking, `none` = nobody, or a user id. */
  assignee: z.string().trim().min(1).max(64).optional(),
  search: z.string().trim().min(1).max(120).optional(),
});
export type AdminSupportTicketsQuery = z.infer<typeof adminSupportTicketsQuerySchema>;

// ── responses ──

export const supportAttachmentSchema = z.object({
  id: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  originalName: z.string(),
  createdAt: z.string(),
});
export type SupportAttachmentView = z.infer<typeof supportAttachmentSchema>;

export const supportMessageSchema = z.object({
  id: z.string(),
  body: z.string(),
  /** True for an admin's answer. */
  fromStaff: z.boolean(),
  authorName: z.string().nullable(),
  attachments: z.array(supportAttachmentSchema),
  createdAt: z.string(),
});
export type SupportMessageView = z.infer<typeof supportMessageSchema>;

/** A row of "My reports" / the admin inbox. */
export const supportTicketSummarySchema = z.object({
  id: z.string(),
  /** Short number shown to people (#12). */
  number: z.number().int(),
  category: z.enum(SupportCategory),
  status: z.enum(SupportStatus),
  priority: z.enum(SupportPriority),
  subject: z.string(),
  messageCount: z.number().int(),
  /** The last message is the admin's: the student has an answer to read. */
  awaitingStudent: z.boolean(),
  lastMessageAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SupportTicketSummary = z.infer<typeof supportTicketSummarySchema>;

export const mySupportTicketSchema = supportTicketSummarySchema.extend({
  description: z.string().nullable(),
  steps: z.string().nullable(),
  expected: z.string().nullable(),
  actual: z.string().nullable(),
  contact: z.string().nullable(),
  attachments: z.array(supportAttachmentSchema),
  messages: z.array(supportMessageSchema),
  /** The student may still reply (not CLOSED). */
  canReply: z.boolean(),
  resolvedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
});
export type MySupportTicket = z.infer<typeof mySupportTicketSchema>;

const personSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  username: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
});

export const adminSupportTicketSummarySchema = supportTicketSummarySchema.extend({
  /** The signed-in student who sent it; null for a signed-out password-reset request. */
  student: personSchema.nullable(),
  /** Login typed on the sign-in page (signed-out requests only). */
  requesterLogin: z.string().nullable(),
  assignee: z.object({ id: z.string(), fullName: z.string() }).nullable(),
});
export type AdminSupportTicketSummary = z.infer<typeof adminSupportTicketSummarySchema>;

export const adminSupportTicketListSchema = paginated(adminSupportTicketSummarySchema).extend({
  /** OPEN tickets in the whole inbox (the sidebar badge). */
  openCount: z.number().int(),
});
export type AdminSupportTicketList = z.infer<typeof adminSupportTicketListSchema>;

export const adminSupportTicketSchema = adminSupportTicketSummarySchema.extend(
  mySupportTicketSchema
    .pick({
      description: true,
      steps: true,
      expected: true,
      actual: true,
      contact: true,
      attachments: true,
      messages: true,
      resolvedAt: true,
      closedAt: true,
    })
    .extend({
      context: supportContextSchema.nullable(),
      /** Browser and address the API saw (not the client's own claim). */
      ip: z.string().nullable(),
      serverUserAgent: z.string().nullable(),
      /**
       * The account a signed-out password-reset request names, if there is one: the admin's
       * shortcut to "set a new password". Admins only, so it leaks nothing.
       */
      matchedUser: personSchema.extend({ role: z.string(), isActive: z.boolean() }).nullable(),
      course: z.object({ id: z.string(), title: z.string() }).nullable(),
      lesson: z.object({ id: z.string(), title: z.string() }).nullable(),
    }).shape,
);
export type AdminSupportTicket = z.infer<typeof adminSupportTicketSchema>;

export const supportSummarySchema = z.object({ openCount: z.number().int() });
export type SupportSummary = z.infer<typeof supportSummarySchema>;

export const supportAssigneeSchema = z.object({ id: z.string(), fullName: z.string() });
export type SupportAssignee = z.infer<typeof supportAssigneeSchema>;
