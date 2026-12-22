import { authResponseSchema, authUserSchema, loginSchema } from '@onlinedars/shared';
import { createZodDto } from 'nestjs-zod';

export class LoginDto extends createZodDto(loginSchema) {}
export class AuthResponseDto extends createZodDto(authResponseSchema) {}
export class AuthUserDto extends createZodDto(authUserSchema) {}
