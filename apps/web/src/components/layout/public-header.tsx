'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { isStaff, useSession } from '@/lib/auth';
import { AccountBar, AccountRows } from './account-bar';
import { LanguageRow, LanguageSwitcher } from './language-switcher';
import { cn } from '@/lib/utils';
import { Brand } from '@/components/layout/brand';

const NAV = [
  { href: '/courses', key: 'courses' },
  { href: '/directions', key: 'directions' },
  { href: '/teachers', key: 'teachers' },
  { href: '/faq', key: 'faq' },
] as const;

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicHeader() {
  const t = useTranslations('publicLayout');
  const pathname = usePathname();
  const { user, isLoading } = useSession();
  const [open, setOpen] = useState(false);

  // Close the mobile menu after navigation.
  useEffect(() => setOpen(false), [pathname]);

  const panel =
    user &&
    (isStaff(user.role)
      ? { href: '/admin', label: t('admin') }
      : { href: '/cabinet', label: t('cabinet') });
  const profileHref = user && isStaff(user.role) ? '/admin/profile' : '/cabinet/profile';
  const accountLinks = user ? (
    <AccountBar user={user} profileHref={profileHref} panel={panel ?? undefined} />
  ) : (
    <>
      <Button asChild size="sm">
        <Link href="/login">{t('login')}</Link>
      </Button>
    </>
  );

  // The account controls need the room, so signed-in users get the nav in the menu until xl.
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:absolute focus:left-4 focus:top-2"
      >
        {t('skipToContent')}
      </a>
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center gap-4 px-4 xl:gap-6">
        <Link
          href="/"
          data-testid="header-brand"
          className="text-primary focus-visible:ring-ring min-w-0 shrink-0 rounded-xl outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 max-lg:shrink"
        >
          <Brand nameClassName="max-w-40" />
        </Link>

        <nav
          aria-label={t('mainNav')}
          className={cn('hidden flex-1', user ? 'xl:block' : 'lg:block')}
        >
          <ul className="flex items-center gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-semibold transition-colors 2xl:px-4',
                    isActive(pathname, item.href)
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div
          className={cn(
            'ml-auto hidden items-center gap-2 lg:flex',
            isLoading && 'pointer-events-none opacity-0',
          )}
        >
          <LanguageSwitcher />
          {accountLinks}
        </div>

        <Button
          variant="ghost"
          size="icon"
          className={cn('shrink-0 max-lg:ml-auto', user ? 'xl:hidden' : 'lg:hidden')}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t('closeMenu') : t('openMenu')}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </Button>
      </div>

      {open && (
        <div
          id="mobile-nav"
          className={cn(
            'max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain border-t',
            user ? 'xl:hidden' : 'lg:hidden',
          )}
        >
          <nav aria-label={t('mainNav')} className="mx-auto max-w-6xl px-4 py-3">
            <ul className="grid gap-1">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                    className="hover:bg-accent block rounded-md px-3 py-2.5 text-base font-medium"
                  >
                    {t(item.key)}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-1 gap-3 border-t pt-3 lg:hidden">
              {panel ? (
                <AccountRows panel={panel} profileHref={profileHref} />
              ) : (
                <Button asChild className={cn('min-h-11 w-full', isLoading && 'invisible')}>
                  <Link href="/login">{t('login')}</Link>
                </Button>
              )}
              <LanguageRow />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
