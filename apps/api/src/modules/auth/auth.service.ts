import { Injectable } from '@nestjs/common';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  type AuthResponse,
  type AuthUser,
  ErrorCode,
  type LoginInput,
  loginIdentifierWhere,
  parseLoginIdentifier,
} from '@onlinedars/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { publicUserSelect, toAuthUser } from '../users/user.mapper';
import { PasswordService } from './password.service';
import { type SessionMeta, TokenService } from './token.service';

/** Result of a sign-in: the body for the client + the refresh token for the httpOnly cookie. */
export interface AuthResult {
  body: AuthResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async login(input: LoginInput, meta: SessionMeta): Promise<AuthResult> {
    const id = parseLoginIdentifier(input.login);
    const user = id
      ? await this.prisma.user.findUnique({
          where: loginIdentifierWhere(id),
          select: { ...publicUserSelect, passwordHash: true, isActive: true },
        })
      : null;

    if (!user) {
      await this.passwords.verifyDummy(input.password);
      throw AppException.unauthorized(ErrorCode.INVALID_CREDENTIALS);
    }
    if (!(await this.passwords.verify(user.passwordHash, input.password))) {
      throw AppException.unauthorized(ErrorCode.INVALID_CREDENTIALS);
    }
    if (!user.isActive) throw AppException.forbidden(ErrorCode.ACCOUNT_DISABLED);

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.startSession(toAuthUser(user), meta);
  }

  async refresh(refreshToken: string | undefined, meta: SessionMeta): Promise<AuthResult> {
    const rotated = await this.tokens.rotate(refreshToken, meta);
    const user = await this.prisma.user.findUnique({
      where: { id: rotated.userId },
      select: { ...publicUserSelect, isActive: true },
    });
    if (!user || !user.isActive) {
      await this.tokens.revokeSession(rotated.sessionId, 'user_inactive');
      throw AppException.unauthorized(ErrorCode.REFRESH_TOKEN_INVALID);
    }
    const accessToken = await this.tokens.signAccessToken(user.id, user.role, rotated.sessionId);
    return {
      body: { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user: toAuthUser(user) },
      refreshToken: rotated.refreshToken,
      refreshExpiresAt: rotated.expiresAt,
    };
  }

  async logout(refreshToken: string | undefined, sessionId?: string): Promise<void> {
    await this.tokens.revokeByRefreshToken(refreshToken);
    if (sessionId) await this.tokens.revokeSession(sessionId, 'logout');
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (!user) throw AppException.unauthorized();
    return toAuthUser(user);
  }

  private async startSession(user: AuthUser, meta: SessionMeta): Promise<AuthResult> {
    const session = await this.tokens.createSession(user.id, meta);
    const accessToken = await this.tokens.signAccessToken(user.id, user.role, session.sessionId);
    return {
      body: { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user },
      refreshToken: session.refreshToken,
      refreshExpiresAt: session.expiresAt,
    };
  }
}
