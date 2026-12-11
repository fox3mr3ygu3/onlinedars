import { Injectable } from '@nestjs/common';
import {
  type AdminResetPasswordInput,
  type AuthPrincipal,
  type AuthUser,
  type ChangePasswordInput,
  ErrorCode,
  type UpdateProfileInput,
} from '@onlinedars/shared';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { TokenService } from '../auth/token.service';
import { publicUserSelect, toAuthUser } from './user.mapper';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  /** Always scoped to the caller: there is no userId parameter to tamper with. */
  async getOwnProfile(principal: AuthPrincipal): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.id },
      select: publicUserSelect,
    });
    if (!user) throw AppException.notFound();
    return toAuthUser(user);
  }

  /**
   * Name, email, phone and avatar of the caller. Saving a name completes the profile (needed for
   * the exam: the certificate prints it). A changed email or phone is unverified again.
   */
  async updateOwnProfile(principal: AuthPrincipal, input: UpdateProfileInput): Promise<AuthUser> {
    const current = await this.prisma.user.findUnique({
      where: { id: principal.id },
      select: { email: true, phone: true, profileCompletedAt: true },
    });
    if (!current) throw AppException.notFound();
    if (input.email) {
      const other = await this.prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (other && other.id !== principal.id) throw AppException.conflict(ErrorCode.EMAIL_TAKEN);
    }
    if (input.phone) {
      const other = await this.prisma.user.findUnique({
        where: { phone: input.phone },
        select: { id: true },
      });
      if (other && other.id !== principal.id) throw AppException.conflict(ErrorCode.PHONE_TAKEN);
    }
    const emailChanged = input.email !== undefined && input.email !== current.email;
    const phoneChanged = input.phone !== undefined && input.phone !== current.phone;
    try {
      const user = await this.prisma.user.update({
        where: { id: principal.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.fullName !== undefined && current.profileCompletedAt === null
            ? { profileCompletedAt: new Date() }
            : {}),
          ...(emailChanged ? { email: input.email, emailVerifiedAt: null } : {}),
          ...(phoneChanged ? { phone: input.phone, phoneVerifiedAt: null } : {}),
          ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        },
        select: publicUserSelect,
      });
      return toAuthUser(user);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const target = String((e.meta as { target?: unknown } | undefined)?.target ?? '');
        throw AppException.conflict(
          target.includes('phone') ? ErrorCode.PHONE_TAKEN : ErrorCode.EMAIL_TAKEN,
        );
      }
      throw e;
    }
  }

  /** Changes the password and signs out every other device. */
  async changeOwnPassword(principal: AuthPrincipal, input: ChangePasswordInput): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.id },
      select: { passwordHash: true },
    });
    if (!user) throw AppException.notFound();
    if (!(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw AppException.badRequest(ErrorCode.WRONG_PASSWORD);
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.user.update({ where: { id: principal.id }, data: { passwordHash } });
    await this.tokens.revokeAllForUser(principal.id, 'password_change', principal.sessionId);
  }

  /**
   * ADMIN sets a new password for any account (a student who forgot theirs, a staff member).
   * Signs that account out everywhere and writes an audit row (never the password or its hash).
   * Admins change their own password with the current one (`changeOwnPassword`) instead.
   */
  async resetPasswordByAdmin(
    userId: string,
    input: AdminResetPasswordInput,
    meta: { actorId: string; ip: string | null; userAgent: string | null },
  ): Promise<void> {
    if (userId === meta.actorId) throw AppException.forbidden();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, role: true },
    });
    if (!user) throw AppException.notFound();
    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.auditLog.create({
        data: {
          actorId: meta.actorId,
          action: 'PASSWORD_RESET_BY_ADMIN',
          entityType: 'User',
          entityId: userId,
          after: { username: user.username, role: user.role },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      }),
    ]);
    await this.tokens.revokeAllForUser(userId, 'admin_password_reset');
  }
}
