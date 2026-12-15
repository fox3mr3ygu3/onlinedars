/**
 * Which top-level message namespaces each panel sends to the browser. Server components read
 * every message on the server; only client components need messages in the page payload, and
 * sending all of them (≈45–62 kB per page, admin alone ≈15 kB) slowed every page down.
 *
 * `client-namespaces.spec.ts` walks the import graph of each route group and fails when a client
 * component uses a namespace that is missing here, so add new namespaces to the right list.
 */

/**
 * Needed everywhere: shared words, the language switcher, API errors, form validation and the
 * crash page (app/error.tsx), which can show up on any page.
 */
const BASE = ['common', 'language', 'errors', 'validation', 'errorPage'] as const;

export const CLIENT_NAMESPACES = {
  root: [...BASE],
  public: [...BASE, 'publicLayout', 'auth', 'cabinet', 'catalog', 'course', 'lesson', 'verify'],
  auth: [...BASE, 'auth', 'support'],
  student: [
    ...BASE,
    'publicLayout',
    'auth',
    'cabinet',
    'certificates',
    'exam',
    'lesson',
    'notifications',
    'practice',
    'profile',
    'results',
    'support',
  ],
  admin: [...BASE, 'publicLayout', 'auth', 'admin', 'lesson', 'profile', 'support'],
} satisfies Record<string, readonly string[]>;

export type ClientPanel = keyof typeof CLIENT_NAMESPACES;

/** Copies only the listed top-level namespaces out of a full message catalog. */
export function pickNamespaces(
  messages: Record<string, unknown>,
  namespaces: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const ns of namespaces) if (ns in messages) out[ns] = messages[ns];
  return out;
}
