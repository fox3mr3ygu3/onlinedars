'use client';

import { ErrorCode } from '@onlinedars/shared';
import { useTranslations } from 'next-intl';
import { ApiError } from './client';

const KNOWN = new Set<string>(Object.values(ErrorCode));

/** i18n key `errors.<CODE>` for any thrown value. */
export function errorKey(e: unknown): string {
  if (e instanceof ApiError && KNOWN.has(e.code)) return `errors.${e.code}`;
  return `errors.${ErrorCode.INTERNAL_ERROR}`;
}

/** Translated message for an API error (`errors` namespace, sent to every panel). */
export function useErrorMessage() {
  const t = useTranslations();
  return (e: unknown) => t(errorKey(e) as 'errors.INTERNAL_ERROR');
}
