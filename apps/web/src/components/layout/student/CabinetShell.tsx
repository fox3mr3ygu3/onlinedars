'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Bell,
  BookOpen,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Menu,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { cabinetRoutes, qk } from '@/features/cabinet/routes';
import { useMe } from '@/features/profile/useMe';
import { AccountBar } from '@/components/layout/account-bar';
import { LanguageRow, LanguageSwitcher } from '@/components/layout/language-switcher';
import { meApi } from '@/lib/api/me';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { cn } from '@/lib/utils';
import { Brand } from '@/components/layout/brand';

type NavKey =
  | 'dashboard'
  | 'courses'
  | 'results'
  | 'certificates'
  | 'requests'
  | 'support'
  | 'notifications'
  | 'profile';

const NAV: { key: NavKey; href: string; icon: LucideIcon }[] = [
  { key: 'dashboard', href: cabinetRoutes.dashboard, icon: LayoutDashboard },
  { key: 'courses', href: cabinetRoutes.courses, icon: BookOpen },
  { key: 'results', href: cabinetRoutes.results, icon: GraduationCap },
  { key: 'certificates', href: cabinetRoutes.certificates, icon: Award },
  { key: 'requests', href: cabinetRoutes.requests, icon: KeyRound },
  { key: 'support', href: cabinetRoutes.support, icon: LifeBuoy },
  { key: 'notifications', href: cabinetRoutes.notifications, icon: Bell },
  { key: 'profile', href: cabinetRoutes.profile, icon: UserRound },
];

export function isNavActive(pathname: string, href: string): boolean {
  if (href === cabinetRoutes.dashboard) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function useUnreadCount() {
  const q = useQuery({
    queryKey: qk.notifications(true),
    queryFn: () => meApi.notifications({ unreadOnly: true, pageSize: 1 }),
    refetchInterval: 60_000,
    retry: false,
  });
  return q.data?.unreadCount ?? 0;
}

function NavLinks({
  pathname,
  unread,
  onNavigate,
}: {
  pathname: string;
  unread: number;
  onNavigate?: () => void;
}) {
  const t = useTranslations('cabinet.nav');
  return (
    <ul className="space-y-1">
      {NAV.map(({ key, href, icon: Icon }) => {
        const active = isNavActive(pathname, href);
        return (
          <li key={key}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors',
                active
                  ? 'bg-primary text-primary-foreground shadow-soft'
                  : 'text-muted-foreground hover:bg-background hover:text-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              <span className="flex-1">{t(key)}</span>
              {key === 'notifications' && unread > 0 ? (
                <span
                  className={cn(
                    'rounded-full px-2 text-xs',
                    active
                      ? 'bg-primary-foreground text-primary'
                      : 'bg-primary text-primary-foreground',
                  )}
                >
                  {unread}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * An account an admin created with only a login has no real name yet. Until the student enters it
 * (the certificate prints it), every cabinet page sends them to the profile. The API enforces the
 * same rule where it matters (the exam answers 403 PROFILE_INCOMPLETE).
 */
export function mustCompleteProfile(
  user: { profileComplete: boolean } | undefined,
  pathname: string,
): boolean {
  return user !== undefined && !user.profileComplete && pathname !== cabinetRoutes.profile;
}

/** Student cabinet layout: sidebar on ≥ lg, top bar + slide-over menu on mobile. */
export function CabinetShell({ children }: { children: ReactNode }) {
  const t = useTranslations('cabinet');
  const tn = useTranslations('notifications');
  const ts = useTranslations('support');
  const pathname = usePathname() ?? cabinetRoutes.dashboard;
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount();
  const me = useMe();
  const router = useRouter();
  const redirectToProfile = mustCompleteProfile(me.data, pathname);

  useEffect(() => {
    if (redirectToProfile) router.replace(cabinetRoutes.profile);
  }, [redirectToProfile, router]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="bg-tint min-h-dvh">
      <header className="bg-background/90 sticky top-0 z-30 flex h-[72px] items-center gap-2 border-b px-4 backdrop-blur">
        <button
          type="button"
          className="hover:bg-accent -ml-2 rounded-md p-2.5 lg:hidden"
          aria-label={t('nav.menu')}
          aria-expanded={open}
          aria-controls="cabinet-mobile-nav"
          onClick={() => setOpen(true)}
        >
          <Menu className="size-5" />
        </button>
        <Link href="/" className="text-primary min-w-0 rounded-xl">
          <Brand size="sm" nameClassName="max-w-36" restClassName="max-sm:sr-only" />
        </Link>
        <span className="text-muted-foreground hidden border-l pl-3 text-sm font-medium md:inline">
          {t('title')}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {/* Phones: no room next to the brand, so the languages are in the menu. */}
          <LanguageSwitcher className="max-sm:hidden" />
          <AccountBar
            compact
            user={{
              fullName: me.data?.fullName ?? t('nav.profile'),
              avatarUrl: me.data?.avatarUrl ?? null,
            }}
            profileHref={cabinetRoutes.profile}
            panel={{ href: cabinetRoutes.dashboard, label: t('title') }}
            panelPosition="menu"
          >
            <Link
              href={cabinetRoutes.supportNew(pathname)}
              className="hover:bg-accent rounded-full p-2"
              aria-label={ts('reportProblem')}
              title={ts('reportProblem')}
              data-testid="report-problem"
            >
              <LifeBuoy className="size-5" aria-hidden="true" />
            </Link>
            <Link
              href={cabinetRoutes.notifications}
              className="hover:bg-accent pointer-coarse:p-2.5 relative rounded-full p-2"
              aria-label={tn('bell', { count: unread })}
            >
              <Bell className="size-5" aria-hidden="true" />
              {unread > 0 ? (
                <span
                  className="bg-destructive ring-background absolute right-1.5 top-1.5 size-2 rounded-full ring-2"
                  aria-hidden="true"
                />
              ) : null}
            </Link>
          </AccountBar>
        </div>
      </header>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <nav
            id="cabinet-mobile-nav"
            aria-label={t('nav.mainNav')}
            className="bg-background absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto overscroll-contain p-4 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="font-semibold">{t('title')}</span>
              <button
                type="button"
                className="hover:bg-accent rounded-md p-2.5"
                aria-label={t('nav.closeMenu')}
                onClick={() => setOpen(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            <NavLinks pathname={pathname} unread={unread} onNavigate={() => setOpen(false)} />
            <LanguageRow className="mt-4 sm:hidden" />
          </nav>
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav aria-label={t('nav.mainNav')} className="sticky top-24">
            <NavLinks pathname={pathname} unread={unread} />
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{redirectToProfile ? null : children}</main>
      </div>
    </div>
  );
}
