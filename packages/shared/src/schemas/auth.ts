import { z } from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../constants';
import { Role } from '../enums';
import { loginIdentifierSchema } from './identity';

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { message: 'validation.passwordMin' })
  .max(PASSWORD_MAX_LENGTH, { message: 'validation.passwordMax' });

export const fullNameSchema = z.string().trim().min(2).max(120);

/**
 * There is no public sign-up: only an ADMIN creates accounts (`POST /admin/students`,
 * `createStudentSchema`). Visitors without an account cannot sign in. There is no SMS reset
 * either: a student who forgot the password asks an admin (`/password-help`), who sets a new one.
 */

export const loginSchema = z.object({
  login: loginIdentifierSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  fullName: z.string(),
  role: z.enum(Role),
  avatarUrl: z.string().nullable(),
  phoneVerified: z.boolean(),
  /**
   * False until the user has entered their own full name. An admin may create an account with
   * only a login and password; the student then completes the profile in the cabinet.
   */
  profileComplete: z.boolean(),
  createdAt: z.string(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

/** Body of login / refresh responses. The refresh token is only in the httpOnly cookie. */
export const authResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number().int(),
  user: authUserSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;
