import { z } from 'zod';

/**
 * Normalises an Uzbek phone number to E.164 (`+998XXXXXXXXX`).
 * Accepts `+998 90 123 45 67`, `998901234567`, `90 123-45-67`. Returns null if invalid.
 */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (/^\d{9}$/.test(digits)) return `+998${digits}`;
  if (/^998\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Admin-chosen sign-in name: 3–32 chars, starts with a letter, then letters, digits, `.`, `_`
 * or `-`. Starting with a letter keeps it apart from phone numbers. Compared lower-cased.
 */
export const USERNAME_RE = /^[a-z][a-z0-9._-]{2,31}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export type LoginIdentifier =
  | { kind: 'username'; username: string }
  | { kind: 'email'; email: string }
  | { kind: 'phone'; phone: string };

/**
 * Decides whether a login string is a username, an email or a phone, and normalises it.
 * Accounts are signed into with the login the admin gave; older accounts that have no login
 * still sign in with their email or phone.
 */
export function parseLoginIdentifier(login: string): LoginIdentifier | null {
  const value = login.trim();
  if (value.includes('@')) {
    const email = normalizeEmail(value);
    return EMAIL_RE.test(email) ? { kind: 'email', email } : null;
  }
  const username = normalizeUsername(value);
  if (USERNAME_RE.test(username)) return { kind: 'username', username };
  const phone = normalizeUzPhone(value);
  return phone ? { kind: 'phone', phone } : null;
}

/** Prisma-style `where` for a parsed login (`username`, `email` and `phone` are all unique). */
export function loginIdentifierWhere(
  id: LoginIdentifier,
): { username: string } | { email: string } | { phone: string } {
  if (id.kind === 'username') return { username: id.username };
  if (id.kind === 'email') return { email: id.email };
  return { phone: id.phone };
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(EMAIL_RE, { message: 'validation.email' });

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_RE, { message: 'validation.username' });

export const phoneSchema = z
  .string()
  .trim()
  .max(32)
  .refine((v) => normalizeUzPhone(v) !== null, { message: 'validation.phone' })
  .transform((v) => normalizeUzPhone(v) as string);

export const loginIdentifierSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .refine((v) => parseLoginIdentifier(v) !== null, { message: 'validation.login' });
