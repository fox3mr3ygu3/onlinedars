'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { isStaff, useSession } from '@/lib/auth';
import { AccountBar } from './account-bar';
import { LanguageSwitcher } from './language-switcher';
import { cn } from '@/lib/utils';
import { BrandLogo } from '@/components/layout/brand-logo';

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
  const accountLinks = user ? (
    <AccountBar
      compact
      user={user}
      profileHref={isStaff(user.role) ? '/admin/profile' : '/cabinet/profile'}
      panel={panel ?? undefined}
    />
  ) : (
    <>
      <Button asChild size="sm">
        <Link href="/login">{t('login')}</Link>
      </Button>
    </>
  );

  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:absolute focus:left-4 focus:top-2"
      >
        {t('skipToContent')}
      </a>
      <div className="mx-auto flex h-[72px] w-full max-w-6xl items-center gap-2 px-4 md:gap-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-xl font-extrabold tracking-tight"
        >
          <BrandLogo size={36} />
          {/* Tablet widths: the nav needs the room, so only the emblem shows there. */}
          <span className="max-[25rem]:sr-only md:max-xl:sr-only">{t('brand')}</span>
        </Link>

        <nav aria-label={t('mainNav')} className="hidden flex-1 md:block">
          <ul className="flex items-center gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition-colors lg:px-4',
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
            'ml-auto flex items-center gap-2',
            isLoading && 'pointer-events-none opacity-0',
          )}
        >
          <LanguageSwitcher className="hidden md:block" />
          {accountLinks}
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 md:hidden"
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
          className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t md:hidden"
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
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
              <LanguageSwitcher align="start" />
              {panel && (
                <Button asChild variant="outline" className="sm:hidden">
                  <Link href={panel.href}>{panel.label}</Link>
                </Button>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
