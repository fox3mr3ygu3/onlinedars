import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthPrincipal, DocumentStatus, MediaSession, VideoStatus } from '@onlinedars/shared';
import type { CookieOptions, Request, Response } from 'express';
import { CurrentUser, Public } from '../../common/decorators';
import { AppConfig } from '../../config/app-config';
import { StorageService } from '../files/storage/storage.service';
import { streamObject } from '../files/stream-object';
import {
  MEDIA_COOKIE_NAME,
  MEDIA_COOKIE_TTL_SECONDS,
  MEDIA_PATH,
  MEDIA_RENEW_AFTER_SECONDS,
} from './media-url';
import { MediaService, type StoredMedia } from './media.service';

const mediaToken = (req: Request): string | undefined =>
  (req.cookies as Record<string, string | undefined> | undefined)?.[MEDIA_COOKIE_NAME];

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly storage: StorageService,
    private readonly config: AppConfig,
  ) {}

  @Post('session')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Sets the httpOnly media cookie (15 min, path /api/v1/media) that lets <video> load private ' +
      'lesson videos. The lesson page calls it on open and every 10 minutes.',
  })
  @ApiOkResponse({ description: 'MediaSession' })
  async session(
    @CurrentUser() user: AuthPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MediaSession> {
    const { token, expiresAt } = await this.media.issue(user);
    res.cookie(MEDIA_COOKIE_NAME, token, {
      ...this.cookieOptions(),
      maxAge: MEDIA_COOKIE_TTL_SECONDS * 1000,
    });
    return { expiresAt: expiresAt.toISOString(), renewAfterSeconds: MEDIA_RENEW_AFTER_SECONDS };
  }

  @Public()
  @Delete('session')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Clears the media cookie (on logout)' })
  clear(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(MEDIA_COOKIE_NAME, this.cookieOptions());
  }

  @Public()
  @Get('materials/:id')
  @ApiCookieAuth(MEDIA_COOKIE_NAME)
  @ApiOperation({
    summary:
      'Streams an uploaded lesson video (Range supported). Every request is checked: valid media ' +
      'cookie + active session + access to the lesson now (staff: any; free-preview lessons: anyone). ' +
      '401 without a valid cookie, 403 NOT_ENROLLED / LESSON_LOCKED / ACCOUNT_DISABLED, 404, 416. ' +
      '`?q=360|480|720|1080` streams the copy of that size (404 when there is none).',
  })
  @ApiQuery({ name: 'q', required: false })
  async stream(
    @Param('id') id: string,
    @Query('q') quality: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.send(req, res, await this.media.authorize(mediaToken(req), id, quality));
  }

  @Public()
  @Get('materials/:id/video')
  @ApiCookieAuth(MEDIA_COOKIE_NAME)
  @ApiOperation({
    summary:
      'The sizes an uploaded lesson video can be played in (`VideoStatus`). `PREPARING`: more ' +
      'are being made, ask again. Same access checks as the video.',
  })
  async videoStatus(
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<VideoStatus> {
    res.setHeader('Cache-Control', 'private, no-store');
    return this.media.videoStatus(mediaToken(req), id);
  }

  @Public()
  @Get('materials/:id/document/status')
  @ApiCookieAuth(MEDIA_COOKIE_NAME)
  @ApiOperation({
    summary:
      'Whether a lesson file can be shown inside the platform: `READY`, `PREPARING` (an Office ' +
      'file is being converted to PDF, ask again) or `FAILED`. Same access checks as the video.',
  })
  async documentStatus(
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DocumentStatus> {
    res.setHeader('Cache-Control', 'private, no-store');
    return this.media.documentStatus(mediaToken(req), id);
  }

  @Public()
  @Get('materials/:id/document')
  @ApiCookieAuth(MEDIA_COOKIE_NAME)
  @ApiOperation({
    summary:
      'A lesson file for the built-in viewer: the PDF, image or text itself, or the PDF made from ' +
      'an Office file. Range supported; same access checks as the video. 404 until READY.',
  })
  async document(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.send(req, res, await this.media.authorizeDocument(mediaToken(req), id));
  }

  private async send(req: Request, res: Response, { key, info }: StoredMedia): Promise<void> {
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    await streamObject(req, res, info, (range) => this.storage.readRange(key, range));
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.isProduction,
      sameSite: 'strict',
      path: MEDIA_PATH,
    };
  }
}
