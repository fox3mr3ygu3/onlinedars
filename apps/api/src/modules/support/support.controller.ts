import {
  type ArgumentsHost,
  Body,
  Catch,
  Controller,
  type ExceptionFilter,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AdminSupportTicket,
  type AdminSupportTicketList,
  adminSupportTicketsQuerySchema,
  type AuthPrincipal,
  createSupportTicketSchema,
  ErrorCode,
  type MySupportTicket,
  passwordResetRequestSchema,
  Role,
  SUPPORT_ATTACHMENT_MAX_BYTES,
  type SupportAssignee,
  type SupportAttachmentView,
  supportReplySchema,
  type SupportSummary,
  type SupportTicketSummary,
  updateSupportTicketSchema,
} from '@onlinedars/shared';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { type AuthedRequest, CurrentUser, Public, Roles } from '../../common/decorators';
import { AppException } from '../../common/errors/app.exception';
import { toErrorBody } from '../../common/filters/all-exceptions.filter';
import type { IncomingFile } from '../files/files.service';
import { SupportService } from './support.service';

export class CreateSupportTicketDto extends createZodDto(createSupportTicketSchema) {}
export class PasswordResetRequestDto extends createZodDto(passwordResetRequestSchema) {}
export class SupportReplyDto extends createZodDto(supportReplySchema) {}
export class UpdateSupportTicketDto extends createZodDto(updateSupportTicketSchema) {}
export class AdminSupportTicketsQueryDto extends createZodDto(adminSupportTicketsQuerySchema) {}

const metaOf = (req: AuthedRequest) => ({
  ip: req.ip ?? null,
  userAgent: req.get('user-agent') ?? null,
});

/** Multer's "file too large" → 413 FILE_TOO_LARGE with the stable error shape. */
@Catch(PayloadTooLargeException)
export class ScreenshotTooLargeFilter implements ExceptionFilter {
  catch(_e: PayloadTooLargeException, host: ArgumentsHost): void {
    const body = toErrorBody(
      new AppException(ErrorCode.FILE_TOO_LARGE, 413, 'Screenshot too large', {
        maxBytes: SUPPORT_ATTACHMENT_MAX_BYTES,
      }),
    );
    host.switchToHttp().getResponse<Response>().status(413).json(body);
  }
}

@ApiTags('support')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('attachments')
  @Roles(Role.STUDENT, Role.ADMIN)
  @UseFilters(ScreenshotTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: SUPPORT_ATTACHMENT_MAX_BYTES, files: 1 } }),
  )
  @ApiOperation({
    summary:
      'Upload a screenshot (jpeg/png/webp, ≤5 MB) before sending a ticket or reply; pass the ' +
      'returned id in `attachmentIds`. Stored privately.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  upload(
    @CurrentUser() user: AuthPrincipal,
    @UploadedFile() file: IncomingFile | undefined,
  ): Promise<SupportAttachmentView> {
    return this.support.uploadAttachment(user, file);
  }

  @Get('attachments/:id')
  @Roles(Role.STUDENT, Role.ADMIN)
  @ApiProduces('image/png', 'image/jpeg', 'image/webp')
  @ApiOperation({ summary: "A screenshot: the ticket's student or an admin only (else 404)" })
  async attachment(
    @CurrentUser() user: AuthPrincipal,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.support.readAttachment(user, id);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Disposition', 'inline');
    res.send(file.body);
  }

  @Post('tickets')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Report a problem (students). 429 SUPPORT_TOO_MANY' })
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: CreateSupportTicketDto,
    @Req() req: AuthedRequest,
  ): Promise<MySupportTicket> {
    return this.support.create(user, dto, metaOf(req));
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Post('password-reset')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      'Signed out: ask an admin to reset the password (login + contact). Always 202, whether ' +
      'or not the login exists; rate-limited per IP + login and per IP.',
  })
  async passwordReset(
    @Body() dto: PasswordResetRequestDto,
    @Req() req: AuthedRequest,
  ): Promise<{ sent: true }> {
    await this.support.requestPasswordReset(dto, metaOf(req));
    return { sent: true };
  }
}

/** A student's own tickets. Someone else's ticket answers 404. */
@ApiTags('me: support')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('me/support/tickets')
export class MeSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'My reports, latest activity first' })
  list(@CurrentUser() user: AuthPrincipal): Promise<SupportTicketSummary[]> {
    return this.support.listOwn(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One of my reports with the conversation' })
  get(@CurrentUser() user: AuthPrincipal, @Param('id') id: string): Promise<MySupportTicket> {
    return this.support.getOwn(user, id);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Reply (not on a CLOSED ticket: 409 SUPPORT_TICKET_CLOSED)' })
  reply(
    @CurrentUser() user: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: SupportReplyDto,
  ): Promise<MySupportTicket> {
    return this.support.replyOwn(user, id, dto);
  }
}

/** The admin support inbox. Status changes are audited; replies notify the student. */
@ApiTags('admin: support')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get('tickets')
  @ApiOperation({ summary: 'Tickets (filter by status, category, priority, assignee, search)' })
  list(
    @Query() q: AdminSupportTicketsQueryDto,
    @CurrentUser() user: AuthPrincipal,
  ): Promise<AdminSupportTicketList> {
    return this.support.list(q, user.id);
  }

  @Get('summary')
  @ApiOperation({ summary: 'OPEN ticket count for the sidebar badge' })
  summary(): Promise<SupportSummary> {
    return this.support.summary();
  }

  @Get('assignees')
  @ApiOperation({ summary: 'Admins a ticket can be assigned to' })
  assignees(): Promise<SupportAssignee[]> {
    return this.support.assignees();
  }

  @Get('tickets/:id')
  get(@Param('id') id: string): Promise<AdminSupportTicket> {
    return this.support.get(id);
  }

  @Post('tickets/:id/messages')
  @ApiOperation({ summary: 'Answer the student (notifies them; OPEN → IN_PROGRESS)' })
  reply(
    @Param('id') id: string,
    @Body() dto: SupportReplyDto,
    @CurrentUser() user: AuthPrincipal,
    @Req() req: AuthedRequest,
  ): Promise<AdminSupportTicket> {
    return this.support.reply(id, dto, { actorId: user.id, ...metaOf(req) });
  }

  @Patch('tickets/:id')
  @ApiOperation({ summary: 'Change status, priority or assignee (audited)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSupportTicketDto,
    @CurrentUser() user: AuthPrincipal,
    @Req() req: AuthedRequest,
  ): Promise<AdminSupportTicket> {
    return this.support.update(id, dto, { actorId: user.id, ...metaOf(req) });
  }
}
