import { z } from 'zod';

/** Schémas de formulaires (messages = clés i18n). */
export const USERNAME_REGEX = /^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$/;

export const emailSchema = z.string().trim().min(1, 'validation.required').email('validation.email');
export const passwordSchema = z.string().min(8, 'validation.passwordMin').max(72, 'validation.passwordMin');
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_REGEX, 'validation.usernameFormat');
export const displayNameSchema = z.string().trim().min(1, 'validation.displayNameLength').max(50, 'validation.displayNameLength');

export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, 'validation.required') });

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  displayName: displayNameSchema,
  acceptTerms: z.literal(true, { error: 'validation.mustAccept' }),
  acceptPrivacy: z.literal(true, { error: 'validation.mustAccept' }),
  ageConfirmed: z.literal(true, { error: 'validation.mustAccept' }),
});

export const forgotSchema = z.object({ email: emailSchema });

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'validation.passwordMatch', path: ['confirm'] });

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.input<typeof signUpSchema>;
export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
