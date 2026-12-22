import type { MyNotification } from '@/lib/api/me';

/** `t` scoped to the `notifications` namespace. */
type Translate = (key: string, values?: Record<string, string>) => string;

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

/**
 * Title and body of a notification in the UI language, built from its `type` and `data`.
 * The API stores an Uzbek text (older certificate rows even a bare key), so that is used only
 * for types the web does not know or rows without the data a translation needs.
 */
export function notificationText(
  n: Pick<MyNotification, 'type' | 'title' | 'body' | 'data'>,
  t: Translate,
): { title: string; body: string } {
  const d = n.data ?? {};
  const course = str(d.courseTitle);
  switch (n.type) {
    case 'ACCESS_GRANTED':
      if (!course) break;
      return {
        title: t('types.ACCESS_GRANTED.title'),
        body: t('types.ACCESS_GRANTED.body', { course }),
      };
    case 'ACCESS_REJECTED': {
      const reason = str(d.reason);
      if (!course || !reason) break;
      return {
        title: t('types.ACCESS_REJECTED.title'),
        body: t('types.ACCESS_REJECTED.body', { course, reason }),
      };
    }
    case 'CERTIFICATE_ISSUED': {
      const id = str(d.publicId) ?? n.body;
      return {
        title: t('types.CERTIFICATE_ISSUED.title'),
        body: course
          ? t('types.CERTIFICATE_ISSUED.body', { course, id })
          : t('types.CERTIFICATE_ISSUED.bodyNoCourse', { id }),
      };
    }
    default:
      break;
  }
  return { title: n.title, body: n.body };
}
