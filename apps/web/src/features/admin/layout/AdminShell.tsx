'use client';

import { Globe, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { AccountBar } from '@/components/layout/account-bar';
import { LanguageRow, LanguageSwitcher } from '@/components/layout/language-switcher';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/client';
import { useScrollLock } from '@/lib/use-scroll-lock';
import { cn } from '@/lib/utils';
import { ErrorState, LoadingState } from '../common/ui';
import { useAdminMe } from '../useAdminMe';
import { AdminNav } from './AdminNav';
import { activeNavKey, canAccessAdmin } from './nav';
import { Brand } from '@/components/layout/brand';

/**
 * Admin panel chrome: fixed sidebar on lg+, slide-over drawer on smaller screens.
 * Role checks here are UX only; the API rejects non-staff users on every admin route.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('admin');
  const tp = useTranslations('publicLayout');
  const pathname = usePathname() ?? '/admin';
  const me = useAdminMe();
  const [open, setOpen] = useState(false);

  // Close after any navigation, also by the logo.
  useEffect(() => setOpen(false), [pathname]);
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const role = me.data?.role;
  const activeKey = activeNavKey(pathname);

  let body: ReactNode = children;
  if (me.isPending) body = <LoadingState label={t('shell.loadingUser')} />;
  else if (me.error) {
    const unauth = me.error instanceof ApiError && me.error.status === 401;
    body = unauth ? (
      <div className="grid max-w-md grid-cols-1 gap-4 py-10">
        <p>{t('shell.notSignedIn')}</p>
        <Button asChild className="w-fit">
          <Link href={`/login?next=${encodeURIComponent(pathname)}`}>{t('shell.signIn')}</Link>
        </Button>
      </div>
    ) : (
      <ErrorState error={me.error} onRetry={() => me.refetch()} />
    );
  } else if (!canAccessAdmin(role)) {
    body = <ErrorState error={new ApiError(403, 'FORBIDDEN', 'forbidden')} />;
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/admin" className="text-primary mr-8 rounded-xl lg:mr-0">
        <Brand size="sm" />
      </Link>
      {canAccessAdmin(role) && (
        <AdminNav role={role} activeKey={activeKey} onNavigate={() => setOpen(false)} />
      )}
      <div className="mt-auto border-t pt-4 text-sm">
        <Link
          href="/"
          className="text-muted-foreground hover:bg-accent hover:text-foreground flex items-center gap-2 rounded-xl px-3 py-2 font-medium"
        >
          <Globe className="size-4" aria-hidden />
          {t('shell.toSite')}
        </Link>
        <LanguageRow className="mt-3 sm:hidden" />
      </div>
    </div>
  );

  return (
    <div className="bg-tint min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#admin-main"
        className="bg-background sr-only z-50 rounded p-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        {t('shell.skipToContent')}
      </a>
      <aside className="bg-background sticky top-0 hidden h-dvh overflow-y-auto border-r lg:block">
        {sidebar}
      </aside>

      {/* mobile / tablet drawer */}
      <div
        className={cn(
          'fixed inset-0 z-40 lg:hidden',
          open ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        aria-hidden={!open}
      >
        <div
          className={cn(
            'absolute inset-0 bg-black/40 transition-opacity',
            open ? 'opacity-100' : 'opacity-0',
          )}
          onClick={() => setOpen(false)}
        />
        <aside
          id="admin-drawer"
          className={cn(
            'bg-background absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto overscroll-contain shadow-xl transition-transform',
            open ? 'translate-x-0' : '-translate-x-full',
          )}
          inert={!open}
        >
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-3 top-3"
            aria-label={t('shell.closeMenu')}
            onClick={() => setOpen(false)}
          >
            <X aria-hidden />
          </Button>
          {sidebar}
        </aside>
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="bg-background/90 sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label={t('shell.openMenu')}
            aria-expanded={open}
            aria-controls="admin-drawer"
            onClick={() => setOpen(true)}
          >
            <Menu aria-hidden />
          </Button>
          {/* Below lg the sidebar with the brand is a closed drawer. */}
          <Link href="/admin" className="text-primary min-w-0 rounded-xl lg:hidden">
            <Brand size="sm" nameClassName="max-w-36" restClassName="max-sm:sr-only" />
          </Link>
          <span className="hidden min-w-0 truncate font-bold lg:inline">{t('title')}</span>
          {/* Phones: no room next to the brand, so the languages are in the menu. */}
          <LanguageSwitcher className="ml-auto shrink-0 max-sm:hidden" />
          {me.data && (
            <AccountBar
              compact
              className="shrink-0 max-sm:ml-auto"
              user={me.data}
              profileHref="/admin/profile"
              subtitle={t(`shell.roles.${me.data.role}`)}
              panel={{ href: '/admin', label: tp('admin') }}
              panelPosition="menu"
            />
          )}
        </header>
        <main
          id="admin-main"
          className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8"
        >
          {body}
        </main>
      </div>
    </div>
  );
}

/** Wraps ADMIN-only pages (settings, access requests, students, reports, audit). UX only. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const t = useTranslations('admin.shell');
  const me = useAdminMe();
  if (me.isPending) return <LoadingState />;
  if (me.data?.role !== 'ADMIN') {
    return (
      <p role="alert" className="text-muted-foreground py-10">
        {t('adminOnly')}
      </p>
    );
  }
  return <>{children}</>;
}
