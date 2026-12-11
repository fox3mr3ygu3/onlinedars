import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthPrincipal, Role } from '@onlinedars/shared';
import { type AuthedRequest, CurrentUser, Roles } from '../../common/decorators';
import { AdminResetPasswordDto } from './dto';
import { UsersService } from './users.service';

@ApiTags('admin: users')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  @Post(':id/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({
    summary:
      'Set a new password for any account (audited; signs it out everywhere). ' +
      '403 for your own account: use POST /users/me/password',
  })
  resetPassword(
    @Param('id') id: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() user: AuthPrincipal,
    @Req() req: AuthedRequest,
  ): Promise<void> {
    return this.users.resetPasswordByAdmin(id, dto, {
      actorId: user.id,
      ip: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
  }
}
