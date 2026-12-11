/**
 * Rate-limit keys. Students in one classroom or office usually share a single public IP, so a
 * per-IP limit alone would lock a whole class out when it signs in together. Instead:
 * - `default` (strict): client IP + the account being tried (`login`/`phone` in the body), so
 *   guessing one account's password is slowed down without blocking the person at the next desk;
 * - `ip` (generous): client IP only, a ceiling against spraying many accounts from one address.
 */
export const RATE_LIMITS = {
  /** Sign-in attempts, OTP and password-reset requests per IP + account per minute. */
  perAccount: { ttl: 60_000, limit: 20 },
  /** All throttled requests from one IP per minute (a large classroom stays well under). */
  perIp: { ttl: 60_000, limit: 600 },
} as const;

interface TrackedRequest {
  ip?: string;
  body?: unknown;
}

/**
 * Express's `req.ip`: with `trust proxy` = 1 (bootstrap.ts) it is the address Caddy saw, so a
 * client cannot pick its own key with a forged X-Forwarded-For.
 */
export function clientIp(req: TrackedRequest): string {
  return req.ip ?? 'unknown';
}

/** The account a sign-in style request is about (lower-cased), or '' when there is none. */
export function accountOf(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const b = body as Record<string, unknown>;
  const v = typeof b.login === 'string' ? b.login : typeof b.phone === 'string' ? b.phone : '';
  return v.trim().toLowerCase().slice(0, 254);
}

export function perAccountTracker(req: TrackedRequest): string {
  return `${clientIp(req)}|${accountOf(req.body)}`;
}

export function perIpTracker(req: TrackedRequest): string {
  return clientIp(req);
}
