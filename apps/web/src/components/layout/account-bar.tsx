'use client';

import { ChevronDown, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TeacherAvatar } from '@/features/course/teacher-avatar';
import { logout } from '@/lib/auth';
import { cn } from '@/lib/utils';

export interface AccountBarUser {
  fullName: string;
  avatarUrl?: string | null;
}

const ITEM =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 pointer-coarse:py-2.5 text-left text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:bg-accent disabled:opacity-60';

function useSignOut() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    setLeaving(true);
    await logout();
    router.push('/');
    router.refresh();
  }
  return { leaving, signOut };
}

/** The account controls as plain full-width rows, for the public site's phone menu. */
export function AccountRows({
  panel,
  profileHref,
}: {
  panel: { href: string; label: string };
  profileHref: string;
}) {
  const t = useTranslations('publicLayout');
  const { leaving, signOut } = useSignOut();
  const row = cn(ITEM, 'min-h-11 text-base');
  return (
    <div className="grid grid-cols-1 gap-1" data-testid="account-rows">
      <Link href={panel.href} className={row}>
        <LayoutDashboard className="text-muted-foreground size-5" aria-hidden />
        {panel.label}
      </Link>
      <Link href={profileHref} className={row}>
        <UserRound className="text-muted-foreground size-5" aria-hidden />
        {t('myProfile')}
      </Link>
      <button
        type="button"
        onClick={signOut}
        disabled={leaving}
        className={cn(row, 'text-destructive hover:bg-destructive/10')}
      >
        <LogOut className="size-5" aria-hidden />
        {t('logout')}
      </button>
    </div>
  );
}

/**
 * Signed-in account controls, the same in every panel and always in this order:
 * profile menu (holds "Profile" and "Sign out") → optional extras (e.g. notifications) → panel link.
 * With `panelPosition="menu"` (admin top bar) the panel link moves into the profile menu.
 */
export function AccountBar({
  user,
  profileHref,
  subtitle,
  panel,
  children,
  compact = false,
  panelPosition = 'end',
  className,
}: {
  user: AccountBarUser;
  profileHref: string;
  /** Second line under the name, e.g. the staff role. */
  subtitle?: string;
  /** "Kabinet" / "Boshqaruv paneli" link. */
  panel?: { href: string; label: string };
  /** Rendered between the profile and the panel link. */
  children?: ReactNode;
  /** Narrow screens: hide texts, keep icons. */
  compact?: boolean;
  /** Where the panel link sits: after the profile menu (default) or inside it (admin top bar). */
  panelPosition?: 'end' | 'menu';
  className?: string;
}) {
  const t = useTranslations('publicLayout');
  const pathname = usePathname();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { leaving, signOut } = useSignOut();

  // Close after navigation.
  useEffect(() => setOpen(false), [pathname]);

  // Close on outside click; focus the first item when opened.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? i + 1 : i - 1;
      items[(next + items.length) % items.length]?.focus();
    }
  }

  async function onLogout() {
    await signOut();
    setOpen(false);
  }

  const panelLink = panel && (
    <Button asChild variant="outline" size="sm" className={cn(compact && 'hidden sm:inline-flex')}>
      <Link href={panel.href} data-testid="header-panel">
        <LayoutDashboard aria-hidden />
        {panel.label}
      </Link>
    </Button>
  );

  return (
    <div className={cn('flex items-center gap-1.5 sm:gap-2', className)} data-testid="account-bar">
      <div ref={rootRef} className="relative">
        <button
          ref={triggerRef}
          type="button"
          title={user.fullName}
          aria-label={t('profile', { name: user.fullName })}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
            }
          }}
          data-testid="header-profile"
          className={cn(
            'hover:bg-accent focus-visible:ring-ring flex items-center gap-2.5 rounded-full p-1 pr-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2',
            compact && 'max-sm:pr-1',
            open && 'bg-accent',
          )}
        >
          <TeacherAvatar
            name={user.fullName}
            photoUrl={user.avatarUrl ?? null}
            className="size-9 text-xs"
          />
          <span className={cn('min-w-0 text-left leading-tight', compact && 'hidden sm:block')}>
            <span className="block max-w-36 truncate">{user.fullName.split(/\s+/)[0]}</span>
            {subtitle && (
              <span className="text-muted-foreground block text-xs font-medium">{subtitle}</span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              'text-muted-foreground size-4 shrink-0 transition-transform',
              compact && 'max-sm:hidden',
              open && 'rotate-180',
            )}
          />
        </button>

        {open && (
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={user.fullName}
            onKeyDown={onMenuKeyDown}
            data-testid="account-menu"
            className="bg-popover text-popover-foreground shadow-soft absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border p-1.5"
          >
            <div className="border-b px-3 pb-2.5 pt-1.5">
              <p className="truncate text-sm font-semibold">{user.fullName}</p>
              {subtitle && <p className="text-muted-foreground text-xs">{subtitle}</p>}
            </div>
            <div className="pt-1.5">
              {panel && panelPosition === 'menu' && (
                <Link
                  href={panel.href}
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setOpen(false)}
                  data-testid="account-menu-panel"
                  className={ITEM}
                >
                  <LayoutDashboard className="text-muted-foreground size-4" aria-hidden />
                  {panel.label}
                </Link>
              )}
              <Link
                href={profileHref}
                role="menuitem"
                tabIndex={-1}
                onClick={() => setOpen(false)}
                data-testid="account-menu-profile"
                className={ITEM}
              >
                <UserRound className="text-muted-foreground size-4" aria-hidden />
                {t('myProfile')}
              </Link>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={onLogout}
                disabled={leaving}
                data-testid="header-logout"
                className={cn(ITEM, 'text-destructive hover:bg-destructive/10')}
              >
                <LogOut className="size-4" aria-hidden />
                {t('logout')}
              </button>
            </div>
          </div>
        )}
      </div>
      {children}
      {panelPosition === 'end' && panelLink}
    </div>
  );
}
