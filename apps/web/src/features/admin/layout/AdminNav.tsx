'use client';

import { Role } from '@onlinedars/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  FileClock,
  Compass,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  BarChart3,
  Settings,
  UserSquare2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getSupportSummary } from '@/lib/api/support';
import { cn } from '@/lib/utils';
import { type NavGroup, type NavKey, visibleNavItems } from './nav';

const ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  exams: ClipboardCheck,
  certificates: Award,
  directions: Compass,
  teachers: UserSquare2,
  faq: HelpCircle,
  students: Users,
  accessRequests: KeyRound,
  support: LifeBuoy,
  reports: BarChart3,
  settings: Settings,
  audit: FileClock,
};

const GROUPS: NavGroup[] = ['content', 'management'];

/** Sidebar navigation filtered by role. */
export function AdminNav({
  role,
  activeKey,
  onNavigate,
}: {
  role: Role | null | undefined;
  activeKey: NavKey | null;
  onNavigate?: () => void;
}) {
  const t = useTranslations('admin');
  const items = visibleNavItems(role);
  // OPEN support tickets: a badge on "Support" (ADMIN only, like the inbox itself).
  const support = useQuery({
    queryKey: ['admin', 'support', 'summary'],
    queryFn: getSupportSummary,
    enabled: role === Role.ADMIN,
    refetchInterval: 60_000,
    retry: false,
  });
  const openTickets = support.data?.openCount ?? 0;
  return (
    <nav aria-label={t('title')} className="grid grid-cols-1 gap-4">
      {GROUPS.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group} className="grid gap-1">
            <p className="text-muted-foreground px-3 text-xs font-bold uppercase tracking-wider">
              {t(`shell.groups.${group}`)}
            </p>
            <ul className="grid gap-0.5">
              {groupItems.map((item) => {
                const Icon = ICONS[item.key];
                const active = item.key === activeKey;
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground shadow-soft font-semibold'
                          : 'text-foreground/80 hover:bg-accent hover:text-foreground',
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className="flex-1">{t(`nav.${item.key}`)}</span>
                      {item.key === 'support' && openTickets > 0 && (
                        <span
                          data-testid="support-open-count"
                          className={cn(
                            'rounded-full px-2 text-xs font-semibold',
                            active
                              ? 'bg-primary-foreground text-primary'
                              : 'bg-primary text-primary-foreground',
                          )}
                        >
                          {openTickets}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
