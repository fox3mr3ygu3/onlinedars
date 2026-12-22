import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { BrandLogo } from './brand-logo';

const SIZES = {
  /** Admin and cabinet bars. */
  sm: { logo: 48, short: 'text-lg', rest: 'text-[0.625rem]' },
  /** Public header and footer. */
  md: { logo: 60, short: 'text-xl', rest: 'text-[0.6875rem]' },
  /** Sign-in pages. */
  lg: { logo: 112, short: 'text-3xl', rest: 'text-base' },
} as const;

/**
 * The academy's emblem and full name: "SINO" large, the rest of the name below it. The text inside
 * the emblem is too small to read at these sizes, so the name is always written out next to it.
 */
export function Brand({
  size = 'md',
  stacked = false,
  className,
  nameClassName,
  restClassName,
}: {
  size?: keyof typeof SIZES;
  /** Emblem above a centred name instead of beside it. */
  stacked?: boolean;
  className?: string;
  nameClassName?: string;
  /** For the part of the name below "SINO" (e.g. hidden on phones). */
  restClassName?: string;
}) {
  const t = useTranslations('common');
  const s = SIZES[size];
  return (
    <span
      className={cn(
        'flex items-center',
        stacked ? 'flex-col gap-4 text-center' : 'gap-2.5 text-left',
        className,
      )}
    >
      <BrandLogo size={s.logo} className="shadow-soft" />
      <span className={cn('grid min-w-0', nameClassName)}>
        <span className={cn('font-extrabold leading-none tracking-wide', s.short)}>
          {t('brandShort')}
        </span>{' '}
        <span
          className={cn(
            'mt-1 text-balance font-bold leading-[1.2] tracking-wide',
            s.rest,
            restClassName,
          )}
        >
          {t('brandRest')}
        </span>
      </span>
    </span>
  );
}
