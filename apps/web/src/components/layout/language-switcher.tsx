'use client';

import { Check, ChevronDown, Languages } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import {
  isLocale,
  type Locale,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALES,
} from '@/i18n/config';
import { cn } from '@/lib/utils';

export function setLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

/**
 * UI language picker (uz / ru / en). A rounded pop-up list (not the native select,
 * whose OS-drawn list can't be styled). Stores the choice in a cookie and re-renders.
 */
export function LanguageSwitcher({
  className,
  align = 'end',
}: {
  className?: string;
  /** Which side of the button the list lines up with (`start` when the button is at the left). */
  align?: 'start' | 'end';
}) {
  const t = useTranslations('language');
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function openMenu() {
    setActive(Math.max(0, LOCALES.indexOf(locale as Locale)));
    setOpen(true);
  }

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function choose(value: string) {
    close();
    if (!isLocale(value) || value === locale) return;
    setLocaleCookie(value);
    document.documentElement.lang = value;
    startTransition(() => router.refresh());
  }

  function onListKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') setActive((i) => (i + 1) % LOCALES.length);
    else if (e.key === 'ArrowUp') setActive((i) => (i - 1 + LOCALES.length) % LOCALES.length);
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(LOCALES.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') choose(LOCALES[active]!);
    else if (e.key === 'Escape' || e.key === 'Tab') close();
    else return;
    e.preventDefault();
  }

  return (
    <div ref={rootRef} className={cn('relative shrink-0', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('label')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={pending}
        data-testid="language-switcher"
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openMenu();
          }
        }}
        className={cn(
          'hover:bg-accent text-muted-foreground focus-visible:ring-ring pointer-coarse:h-10 flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2',
          open && 'bg-accent',
          pending && 'opacity-60',
        )}
      >
        <Languages className="size-4 shrink-0" aria-hidden />
        <span className="text-foreground uppercase">{locale}</span>
        <ChevronDown
          className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={t('label')}
          aria-activedescendant={`${listId}-${LOCALES[active]}`}
          onKeyDown={onListKeyDown}
          className={cn(
            'bg-popover text-popover-foreground shadow-lift absolute top-full z-50 mt-2 min-w-40 rounded-2xl border p-1.5 outline-none',
            align === 'start' ? 'left-0' : 'right-0',
          )}
        >
          {LOCALES.map((code, i) => {
            const selected = code === locale;
            return (
              <li
                key={code}
                id={`${listId}-${code}`}
                role="option"
                lang={code}
                aria-selected={selected}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(code)}
                className={cn(
                  'pointer-coarse:py-2.5 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm',
                  i === active && 'bg-accent',
                  selected && 'text-primary font-semibold',
                )}
              >
                {t(code)}
                {selected && <Check className="size-4 shrink-0" aria-hidden />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
