import { Injectable, Logger } from '@nestjs/common';
import {
  type AdminSupportTicket,
  type AdminSupportTicketList,
  type AdminSupportTicketSummary,
  type AdminSupportTicketsQuery,
  type AuthPrincipal,
  type CreateSupportTicketData,
  ErrorCode,
  loginIdentifierWhere,
  type MySupportTicket,
  NotificationType,
  parseLoginIdentifier,
  type PasswordResetRequestInput,
  passwordResetRequestSchema,
  Role,
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_IMAGE_MIME_TYPES,
  SUPPORT_LIMITS,
  type SupportAssignee,
  type SupportAttachmentView,
  SupportCategory,
  type SupportContext,
  type SupportMessageView,
  type SupportReplyInput,
  supportReplySchema,
  SupportStatus,
  type SupportSummary,
  type SupportTicketSummary,
  type UpdateSupportTicketInput,
} from '@onlinedars/shared';
import type { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  cleanFileName,
  contentMatchesMime,
  EXTENSION_BY_MIME,
  type IncomingFile,
  newStorageKey,
} from '../files/files.service';
import { StorageService } from '../files/storage/storage.service';
import { type NewNotification, NotificationsService } from '../notifications/notifications.service';

export interface RequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AdminMeta extends RequestMeta {
  actorId: string;
}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const person = {
  select: { id: true, fullName: true, username: true, email: true, phone: true },
} as const;

const summaryInclude = {
  user: person,
  assignee: { select: { id: true, fullName: true } },
} satisfies Prisma.SupportTicketInclude;

const detailInclude = {
  ...summaryInclude,
  attachments: { orderBy: { createdAt: 'asc' } },
  messages: {
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { fullName: true } }, attachments: true },
  },
} satisfies Prisma.SupportTicketInclude;

type AttachmentRow = {
  id: string;
  messageId: string | null;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  createdAt: Date;
};
type PersonRow = {
  id: string;
  fullName: string;
  username: string | null;
  email: string | null;
  phone: string | null;
};
type TicketRow = {
  id: string;
  number: number;
  userId: string | null;
  category: SupportCategory;
  status: SupportStatus;
  priority: AdminSupportTicketSummary['priority'];
  subject: string;
  description: string | null;
  steps: string | null;
  expected: string | null;
  actual: string | null;
  requesterLogin: string | null;
  contact: string | null;
  context: unknown;
  ip: string | null;
  userAgent: string | null;
  assigneeId: string | null;
  lastMessageAt: Date;
  awaitingStudent: boolean;
  messageCount: number;
  resolvedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user?: PersonRow | null;
  assignee?: { id: string; fullName: string } | null;
  attachments?: AttachmentRow[];
  messages?: {
    id: string;
    body: string;
    fromStaff: boolean;
    createdAt: Date;
    author?: { fullName: string } | null;
    attachments?: AttachmentRow[];
  }[];
};

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function toAttachmentView(a: AttachmentRow): SupportAttachmentView {
  return {
    id: a.id,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    originalName: a.originalName,
    createdAt: a.createdAt.toISOString(),
  };
}

export function toSummary(t: TicketRow): SupportTicketSummary {
  return {
    id: t.id,
    number: t.number,
    category: t.category,
    status: t.status,
    priority: t.priority,
    subject: t.subject,
    messageCount: t.messageCount,
    awaitingStudent: t.awaitingStudent,
    lastMessageAt: t.lastMessageAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

function toMessages(t: TicketRow, staffNames: boolean): SupportMessageView[] {
  return (t.messages ?? []).map((m) => ({
    id: m.id,
    body: m.body,
    fromStaff: m.fromStaff,
    // Students see "Support" rather than the name of the admin who answered.
    authorName: m.fromStaff && !staffNames ? null : (m.author?.fullName ?? null),
    attachments: (m.attachments ?? []).map(toAttachmentView),
    createdAt: m.createdAt.toISOString(),
  }));
}

/** Screenshots sent with the ticket itself (replies carry their own). */
const ticketAttachments = (t: TicketRow) =>
  (t.attachments ?? []).filter((a) => !a.messageId).map(toAttachmentView);

export function toMyTicket(t: TicketRow): MySupportTicket {
  return {
    ...toSummary(t),
    description: t.description,
    steps: t.steps,
    expected: t.expected,
    actual: t.actual,
    contact: t.contact,
    attachments: ticketAttachments(t),
    messages: toMessages(t, false),
    canReply: t.status !== SupportStatus.CLOSED,
    resolvedAt: iso(t.resolvedAt),
    closedAt: iso(t.closedAt),
  };
}

const toPerson = (u: PersonRow | null | undefined) =>
  u
    ? {
        id: u.id,
        fullName: u.fullName,
        username: u.username ?? null,
        email: u.email ?? null,
        phone: u.phone ?? null,
      }
    : null;

export function toAdminSummary(t: TicketRow): AdminSupportTicketSummary {
  return {
    ...toSummary(t),
    student: toPerson(t.user),
    requesterLogin: t.requesterLogin,
    assignee: t.assignee ? { id: t.assignee.id, fullName: t.assignee.fullName } : null,
  };
}

/** Admin inbox filters. `assignee`: `me`, `none` or a user id. */
export function supportTicketWhere(
  q: AdminSupportTicketsQuery,
  adminId: string,
): Prisma.SupportTicketWhereInput {
  const where: Prisma.SupportTicketWhereInput = {
    ...(q.status
      ? { status: q.status }
      : q.active
        ? { status: { in: [SupportStatus.OPEN, SupportStatus.IN_PROGRESS] } }
        : {}),
    ...(q.category ? { category: q.category } : {}),
    ...(q.priority ? { priority: q.priority } : {}),
  };
  if (q.assignee === 'me') where.assigneeId = adminId;
  else if (q.assignee === 'none') where.assigneeId = null;
  else if (q.assignee) where.assigneeId = q.assignee;
  const s = q.search?.trim();
  if (s) {
    const n = /^#?\d{1,9}$/.test(s) ? Number(s.replace('#', '')) : null;
    where.OR = [
      ...(n !== null ? [{ number: n }] : []),
      { subject: { contains: s, mode: 'insensitive' } },
      { requesterLogin: { contains: s.toLowerCase() } },
      { contact: { contains: s, mode: 'insensitive' } },
      { user: { fullName: { contains: s, mode: 'insensitive' } } },
      { user: { username: { contains: s.toLowerCase() } } },
      { user: { email: { contains: s.toLowerCase() } } },
      { user: { phone: { contains: s.replace(/[^\d+]/g, '') || s } } },
    ];
  }
  return where;
}

/** Server-side Uzbek fallback texts; the web links the notification to the ticket. */
export function supportReplyNotification(t: {
  userId: string;
  id: string;
  number: number;
  subject: string;
}): NewNotification {
  return {
    userId: t.userId,
    type: NotificationType.SYSTEM,
    title: `Murojaatingizga javob keldi (#${t.number})`,
    body: `"${t.subject}" murojaatingizga administrator javob berdi.`,
    data: { kind: 'SUPPORT_REPLY', ticketId: t.id, number: t.number },
  };
}

export function supportStatusNotification(t: {
  userId: string;
  id: string;
  number: number;
  subject: string;
  status: SupportStatus;
}): NewNotification {
  const word = t.status === SupportStatus.RESOLVED ? 'hal qilindi' : 'yopildi';
  return {
    userId: t.userId,
    type: NotificationType.SYSTEM,
    title: `Murojaat #${t.number} ${word}`,
    body: `"${t.subject}" murojaatingiz ${word}.`,
    data: { kind: 'SUPPORT_STATUS', ticketId: t.id, number: t.number, status: t.status },
  };
}

const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;

/** Drops empty fields so the stored context stays small. */
function cleanContext(c: SupportContext | undefined): Prisma.InputJsonValue | undefined {
  if (!c) return undefined;
  const out = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== ''));
  return Object.keys(out).length ? (out as Prisma.InputJsonValue) : undefined;
}

/**
 * "Report a problem". Students open tickets (with screenshots and the page they were on), read
 * and answer their own; a signed-out user can only ask for a password reset. Admins answer,
 * change the status / priority / assignee (audited) and the student is notified.
 * Every student read checks ownership on the server: someone else's ticket is a 404.
 */
@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ── screenshots ──

  /** Stores a screenshot privately (images only, ≤ 5 MB, magic bytes checked). */
  async uploadAttachment(
    principal: AuthPrincipal,
    file: IncomingFile | undefined,
  ): Promise<SupportAttachmentView> {
    if (!file || !file.buffer || file.size === 0) {
      throw AppException.badRequest(ErrorCode.FILE_REQUIRED);
    }
    const mime = file.mimetype.toLowerCase();
    if (
      !(SUPPORT_IMAGE_MIME_TYPES as readonly string[]).includes(mime) ||
      !contentMatchesMime(file.buffer, mime)
    ) {
      throw AppException.badRequest(ErrorCode.FILE_TYPE_NOT_ALLOWED, `Not allowed: ${mime}`, {
        allowed: SUPPORT_IMAGE_MIME_TYPES,
      });
    }
    if (
      file.size > SUPPORT_ATTACHMENT_MAX_BYTES ||
      file.buffer.length > SUPPORT_ATTACHMENT_MAX_BYTES
    ) {
      throw new AppException(ErrorCode.FILE_TOO_LARGE, 413, 'Screenshot too large', {
        maxBytes: SUPPORT_ATTACHMENT_MAX_BYTES,
      });
    }
    const recent = await this.prisma.supportAttachment.count({
      where: { uploadedById: principal.id, createdAt: { gte: new Date(Date.now() - DAY) } },
    });
    if (recent >= SUPPORT_LIMITS.uploadsPerDay)
      throw AppException.tooMany(ErrorCode.SUPPORT_TOO_MANY);

    const key = newStorageKey(EXTENSION_BY_MIME[mime] ?? 'png', new Date(), 'support');
    await this.storage.put(key, file.buffer, mime);
    const row = await this.prisma.supportAttachment.create({
      data: {
        key,
        mimeType: mime,
        sizeBytes: file.buffer.length,
        originalName: cleanFileName(file.originalname),
        uploadedById: principal.id,
      },
    });
    return toAttachmentView(row);
  }

  /**
   * The screenshot's bytes. Admins read any; a student only their own uploads or those of
   * their own tickets. Anything else answers 404 (no hint that it exists).
   */
  async readAttachment(
    principal: AuthPrincipal,
    id: string,
  ): Promise<{ body: Buffer; contentType: string; name: string }> {
    const row = await this.prisma.supportAttachment.findUnique({
      where: { id },
      include: { ticket: { select: { userId: true } } },
    });
    const allowed =
      row &&
      (principal.role === Role.ADMIN ||
        row.uploadedById === principal.id ||
        (row.ticket?.userId != null && row.ticket.userId === principal.id));
    if (!row || !allowed) throw AppException.notFound();
    const obj = await this.storage.get(row.key);
    if (!obj) throw AppException.notFound();
    return { body: obj.body, contentType: row.mimeType, name: row.originalName };
  }

  // ── student ──

  async create(
    principal: AuthPrincipal,
    input: CreateSupportTicketData,
    meta: RequestMeta,
  ): Promise<MySupportTicket> {
    const recent = await this.prisma.supportTicket.count({
      where: { userId: principal.id, createdAt: { gte: new Date(Date.now() - DAY) } },
    });
    if (recent >= SUPPORT_LIMITS.ticketsPerDay)
      throw AppException.tooMany(ErrorCode.SUPPORT_TOO_MANY);

    const bug = input.category === SupportCategory.BUG;
    const id = await this.prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: {
          userId: principal.id,
          category: input.category,
          subject: input.subject,
          description: input.description ?? null,
          steps: bug ? (input.steps ?? null) : null,
          expected: bug ? (input.expected ?? null) : null,
          actual: bug ? (input.actual ?? null) : null,
          contact: input.contact ?? null,
          context: cleanContext(input.context),
          ip: meta.ip ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
        },
        select: { id: true },
      });
      await this.claimAttachments(tx, principal.id, input.attachmentIds, { ticketId: ticket.id });
      return ticket.id;
    });
    return toMyTicket(await this.load(id));
  }

  /**
   * Signed-out "I can't sign in". Never says whether the login exists. Past the per-login limit
   * the request is accepted but not stored; past the per-IP limit it answers 429.
   */
  async requestPasswordReset(input: PasswordResetRequestInput, meta: RequestMeta): Promise<void> {
    const data = passwordResetRequestSchema.parse(input);
    const ip = meta.ip ?? null;
    if (ip) {
      const fromIp = await this.prisma.supportTicket.count({
        where: { ip, userId: null, createdAt: { gte: new Date(Date.now() - HOUR) } },
      });
      if (fromIp >= SUPPORT_LIMITS.passwordResetPerIpPerHour) throw AppException.tooMany();
    }
    const login = data.login.trim().toLowerCase();
    const sameLogin = await this.prisma.supportTicket.count({
      where: {
        requesterLogin: login,
        userId: null,
        createdAt: { gte: new Date(Date.now() - DAY) },
      },
    });
    if (sameLogin >= SUPPORT_LIMITS.passwordResetPerLoginPerDay) {
      this.logger.warn('password-reset request over the per-login limit: not stored');
      return;
    }
    await this.prisma.supportTicket.create({
      data: {
        category: SupportCategory.PASSWORD_RESET,
        subject: login,
        description: data.message ?? null,
        requesterLogin: login,
        contact: data.contact,
        context: cleanContext(data.context),
        ip,
        userAgent: meta.userAgent?.slice(0, 500) ?? null,
      },
    });
  }

  async listOwn(principal: AuthPrincipal): Promise<SupportTicketSummary[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId: principal.id },
      orderBy: { lastMessageAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => toSummary(r as TicketRow));
  }

  async getOwn(principal: AuthPrincipal, id: string): Promise<MySupportTicket> {
    return toMyTicket(await this.loadOwn(principal, id));
  }

  /** The student answers. A RESOLVED ticket goes back to OPEN; a CLOSED one can't be answered. */
  async replyOwn(
    principal: AuthPrincipal,
    id: string,
    input: SupportReplyInput,
  ): Promise<MySupportTicket> {
    const data = supportReplySchema.parse(input);
    const ticket = await this.loadOwn(principal, id);
    if (ticket.status === SupportStatus.CLOSED) {
      throw AppException.conflict(ErrorCode.SUPPORT_TICKET_CLOSED);
    }
    await this.prisma.$transaction(async (tx) => {
      const msg = await tx.supportMessage.create({
        data: { ticketId: id, authorId: principal.id, fromStaff: false, body: data.body },
        select: { id: true },
      });
      await this.claimAttachments(tx, principal.id, data.attachmentIds, {
        ticketId: id,
        messageId: msg.id,
      });
      await tx.supportTicket.update({
        where: { id },
        data: {
          lastMessageAt: new Date(),
          awaitingStudent: false,
          messageCount: ticket.messageCount + 1,
          ...(ticket.status === SupportStatus.RESOLVED
            ? { status: SupportStatus.OPEN, resolvedAt: null }
            : {}),
        },
      });
    });
    return toMyTicket(await this.load(id));
  }

  // ── admin ──

  async list(q: AdminSupportTicketsQuery, adminId: string): Promise<AdminSupportTicketList> {
    const where = supportTicketWhere(q, adminId);
    const [rows, total, openCount] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        orderBy: { lastMessageAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: summaryInclude,
      }),
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.count({ where: { status: SupportStatus.OPEN } }),
    ]);
    return {
      items: rows.map((r) => toAdminSummary(r as TicketRow)),
      total,
      page: q.page,
      pageSize: q.pageSize,
      openCount,
    };
  }

  async summary(): Promise<SupportSummary> {
    return {
      openCount: await this.prisma.supportTicket.count({ where: { status: SupportStatus.OPEN } }),
    };
  }

  /** Active admins a ticket can be assigned to. */
  async assignees(): Promise<SupportAssignee[]> {
    return this.prisma.user.findMany({
      where: { role: Role.ADMIN, isActive: true },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }

  async get(id: string): Promise<AdminSupportTicket> {
    const t = await this.load(id);
    const ctx = (t.context ?? null) as SupportContext | null;
    const [matchedUser, course, lesson] = await Promise.all([
      this.matchLogin(t.requesterLogin),
      ctx?.courseId
        ? this.prisma.course.findUnique({
            where: { id: ctx.courseId },
            select: { id: true, title: true },
          })
        : null,
      ctx?.lessonId
        ? this.prisma.lesson.findUnique({
            where: { id: ctx.lessonId },
            select: { id: true, title: true },
          })
        : null,
    ]);
    return {
      ...toAdminSummary(t),
      description: t.description,
      steps: t.steps,
      expected: t.expected,
      actual: t.actual,
      contact: t.contact,
      attachments: ticketAttachments(t),
      messages: toMessages(t, true),
      resolvedAt: iso(t.resolvedAt),
      closedAt: iso(t.closedAt),
      context: ctx,
      ip: t.ip,
      serverUserAgent: t.userAgent,
      matchedUser,
      course: course ?? null,
      lesson: lesson ?? null,
    };
  }

  /**
   * An admin answers. An OPEN ticket moves to IN_PROGRESS (audited); the student is notified.
   * Answering a RESOLVED or CLOSED ticket keeps its status.
   */
  async reply(id: string, input: SupportReplyInput, meta: AdminMeta): Promise<AdminSupportTicket> {
    const data = supportReplySchema.parse(input);
    const notificationId = await this.prisma.$transaction(async (tx) => {
      const before = await tx.supportTicket.findUnique({ where: { id } });
      if (!before) throw AppException.notFound(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
      const msg = await tx.supportMessage.create({
        data: { ticketId: id, authorId: meta.actorId, fromStaff: true, body: data.body },
        select: { id: true },
      });
      await this.claimAttachments(tx, meta.actorId, data.attachmentIds, {
        ticketId: id,
        messageId: msg.id,
      });
      const start = before.status === SupportStatus.OPEN;
      const after = await tx.supportTicket.update({
        where: { id },
        data: {
          lastMessageAt: new Date(),
          awaitingStudent: true,
          messageCount: before.messageCount + 1,
          ...(start ? { status: SupportStatus.IN_PROGRESS } : {}),
          ...(start && !before.assigneeId ? { assigneeId: meta.actorId } : {}),
        },
      });
      if (start) {
        await this.audit.log(
          {
            actorId: meta.actorId,
            action: 'SUPPORT_STATUS_CHANGED',
            entityType: 'SupportTicket',
            entityId: id,
            before: { status: before.status, assigneeId: before.assigneeId },
            after: { status: after.status, assigneeId: after.assigneeId },
            reason: 'reply',
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          tx,
        );
      }
      if (!before.userId) return null;
      const n = await this.notifications.create(
        supportReplyNotification({
          userId: before.userId,
          id,
          number: before.number,
          subject: before.subject,
        }),
        tx,
      );
      return n.id;
    });
    if (notificationId) await this.notifications.deliver(notificationId);
    return this.get(id);
  }

  /** Status, priority or assignee. Audited; RESOLVED / CLOSED notify the student. */
  async update(
    id: string,
    input: UpdateSupportTicketInput,
    meta: AdminMeta,
  ): Promise<AdminSupportTicket> {
    if (input.assigneeId) {
      const admin = await this.prisma.user.findUnique({
        where: { id: input.assigneeId },
        select: { role: true, isActive: true },
      });
      if (!admin || admin.role !== Role.ADMIN || !admin.isActive) {
        throw AppException.badRequest(ErrorCode.VALIDATION_FAILED, 'Assignee must be an admin');
      }
    }
    const notificationId = await this.prisma.$transaction(async (tx) => {
      const before = await tx.supportTicket.findUnique({ where: { id } });
      if (!before) throw AppException.notFound(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
      const data: Prisma.SupportTicketUncheckedUpdateInput = {};
      const statusChanged = input.status !== undefined && input.status !== before.status;
      if (statusChanged) {
        data.status = input.status;
        const now = new Date();
        data.resolvedAt = input.status === SupportStatus.RESOLVED ? now : null;
        data.closedAt = input.status === SupportStatus.CLOSED ? now : null;
      }
      if (input.priority !== undefined && input.priority !== before.priority) {
        data.priority = input.priority;
      }
      if (input.assigneeId !== undefined && input.assigneeId !== before.assigneeId) {
        data.assigneeId = input.assigneeId;
      }
      if (Object.keys(data).length === 0) return null;
      const after = await tx.supportTicket.update({ where: { id }, data });
      const pick = (r: typeof before) => ({
        status: r.status,
        priority: r.priority,
        assigneeId: r.assigneeId,
      });
      await this.audit.log(
        {
          actorId: meta.actorId,
          action: statusChanged ? 'SUPPORT_STATUS_CHANGED' : 'SUPPORT_TICKET_UPDATED',
          entityType: 'SupportTicket',
          entityId: id,
          before: json(pick(before)),
          after: json(pick(after)),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        tx,
      );
      const notify =
        statusChanged &&
        before.userId &&
        (after.status === SupportStatus.RESOLVED || after.status === SupportStatus.CLOSED);
      if (!notify || !before.userId) return null;
      const n = await this.notifications.create(
        supportStatusNotification({
          userId: before.userId,
          id,
          number: before.number,
          subject: before.subject,
          status: after.status,
        }),
        tx,
      );
      return n.id;
    });
    if (notificationId) await this.notifications.deliver(notificationId);
    return this.get(id);
  }

  // ── helpers ──

  /**
   * Links freshly uploaded screenshots to a ticket or reply. Only the uploader's own, still
   * unlinked attachments are accepted; anything else fails the whole request.
   */
  private async claimAttachments(
    tx: Prisma.TransactionClient,
    uploaderId: string,
    ids: string[] | undefined,
    link: { ticketId: string; messageId?: string },
  ): Promise<void> {
    const unique = [...new Set(ids ?? [])];
    if (unique.length === 0) return;
    const rows = await tx.supportAttachment.findMany({
      where: { id: { in: unique }, uploadedById: uploaderId, ticketId: null, messageId: null },
      select: { id: true },
    });
    if (rows.length !== unique.length) {
      throw AppException.badRequest(ErrorCode.SUPPORT_ATTACHMENT_INVALID);
    }
    await tx.supportAttachment.updateMany({
      where: { id: { in: unique } },
      data: { ticketId: link.ticketId, messageId: link.messageId ?? null },
    });
  }

  private async matchLogin(login: string | null): Promise<AdminSupportTicket['matchedUser']> {
    if (!login) return null;
    const parsed = parseLoginIdentifier(login);
    if (!parsed) return null;
    const u = await this.prisma.user.findUnique({
      where: loginIdentifierWhere(parsed),
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
      },
    });
    return u ? { ...toPerson(u)!, role: u.role, isActive: u.isActive } : null;
  }

  private async load(id: string): Promise<TicketRow> {
    const row = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!row) throw AppException.notFound(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
    return row as TicketRow;
  }

  /** The student's own ticket; anyone else's answers 404, like one that does not exist. */
  private async loadOwn(principal: AuthPrincipal, id: string): Promise<TicketRow> {
    const row = await this.load(id);
    if (row.userId !== principal.id)
      throw AppException.notFound(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
    return row;
  }
}
