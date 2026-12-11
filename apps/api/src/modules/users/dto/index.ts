import {
  adminResetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
} from '@onlinedars/shared';
import { createZodDto } from 'nestjs-zod';

export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
export class AdminResetPasswordDto extends createZodDto(adminResetPasswordSchema) {}
