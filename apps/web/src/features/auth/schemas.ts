import { loginIdentifierSchema, otpCodeSchema, passwordSchema } from '@onlinedars/shared';
import { z } from 'zod';

/* Form-step schemas built from the shared field schemas. There is no sign-up form: an admin
 * creates accounts. */

export const otpFormSchema = z.object({ code: otpCodeSchema });

export const forgotFormSchema = z.object({ login: loginIdentifierSchema });

export const resetFormSchema = z.object({ code: otpCodeSchema, newPassword: passwordSchema });
