'use client';

import { SupportCategory, SupportPriority, SupportStatus } from '@onlinedars/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { type AdminSupportQuery, listAdminSupportTickets } from '@/lib/api/support';
import { SupportStatusBadge } from '@/features/support/support-ui';
import { Pagination } from '../common/controls';
import { formatDateTime } from '../common/format';
import {
  Badge,
  type BadgeTone,
  EmptyState,
  ErrorState,
  LoadingState,
  NativeSelect,
  PageHeader,
  TableWrap,
} from '../common/ui';

const PAGE_SIZE = 20;
/** The status filter: one status, the default "active" view, or everything. */
type StatusFilter = SupportStatus | 'ACTIVE' | '';

export const PRIORITY_TONES: Record<SupportPriority, BadgeTone> = {
  LOW: 'neutral',
  NORMAL: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
};

export function PriorityBadge({ priority }: { priority: SupportPriority }) {
  const t = useTranslations('support.priorities');
  return <Badge tone={PRIORITY_TONES[priority]}>{t(priority)}</Badge>;
}

const pick = <T extends string>(v: string | null, values: Record<string, T>): T | '' =>
  v && v in values ? (v as T) : '';

/** ADMIN inbox of support tickets (newest activity first; active ones by default). */
export function SupportInbox() {
  const t = useTranslations('support');
  const ta = useTranslations('support.admin');
  const params = useSearchParams();
  const [status, setStatus] = useState<StatusFilter>(
    () => pick(params.get('status'), SupportStatus) || 'ACTIVE',
  );
  const [category, setCategory] = useState(() => pick(params.get('category'), SupportCategory));
  const [priority, setPriority] = useState<SupportPriority | ''>('');
  const [assignee, setAssignee] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const query: AdminSupportQuery = {
    status: status === 'ACTIVE' ? undefined : status,
    active: status === 'ACTIVE',
    category,
    priority,
    assignee,
    search: search.trim() || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const q = useQuery({
    queryKey: ['admin', 'support', 'list', query],
    queryFn: () => listAdminSupportTickets(query),
    placeholderData: keepPreviousData,
  });

  const reset = (fn: () => void) => {
    fn();
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title={ta('title')}
        description={
          <>
            {ta('subtitle')}
            {q.data && q.data.openCount > 0 && (
              <span className="ml-2 font-medium" data-testid="support-open">
                {ta('openCount', { count: q.data.openCount })}
              </span>
            )}
          </>
        }
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          type="search"
          aria-label={ta('searchPlaceholder')}
          placeholder={ta('searchPlaceholder')}
          value={search}
          onChange={(e) => reset(() => setSearch(e.target.value))}
          className="lg:col-span-2"
        />
        <NativeSelect
          aria-label={ta('filters.status')}
          value={status}
          onChange={(e) => reset(() => setStatus(e.target.value as StatusFilter))}
        >
          <option value="ACTIVE">{ta('filters.active')}</option>
          <option value="">
            {ta('filters.status')}: {ta('filters.all')}
          </option>
          {Object.values(SupportStatus).map((s) => (
            <option key={s} value={s}>
              {t(`statuses.${s}`)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={ta('filters.category')}
          value={category}
          onChange={(e) => reset(() => setCategory(e.target.value as SupportCategory | ''))}
        >
          <option value="">
            {ta('filters.category')}: {ta('filters.all')}
          </option>
          {Object.values(SupportCategory).map((c) => (
            <option key={c} value={c}>
              {t(`categories.${c}`)}
            </option>
          ))}
        </NativeSelect>
        <div className="grid grid-cols-2 gap-2">
          <NativeSelect
            aria-label={ta('filters.priority')}
            value={priority}
            onChange={(e) => reset(() => setPriority(e.target.value as SupportPriority | ''))}
          >
            <option value="">{ta('filters.priority')}</option>
            {Object.values(SupportPriority).map((p) => (
              <option key={p} value={p}>
                {t(`priorities.${p}`)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={ta('filters.assignee')}
            value={assignee}
            onChange={(e) => reset(() => setAssignee(e.target.value))}
          >
            <option value="">{ta('filters.assignee')}</option>
            <option value="me">{ta('filters.mine')}</option>
            <option value="none">{ta('filters.unassigned')}</option>
          </NativeSelect>
        </div>
      </div>

      {q.isPending ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState>{ta('empty')}</EmptyState>
      ) : (
        <>
          <TableWrap>
            <thead>
              <tr>
                <th>{ta('columns.ticket')}</th>
                <th>{ta('columns.from')}</th>
                <th>{ta('columns.status')}</th>
                <th>{ta('columns.priority')}</th>
                <th>{ta('columns.assignee')}</th>
                <th>{ta('columns.updated')}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((r) => (
                <tr key={r.id} data-testid={`support-row-${r.id}`}>
                  <td>
                    <Link href={`/admin/support/${r.id}`} className="font-medium hover:underline">
                      {t('number', { number: r.number })} {r.subject}
                    </Link>
                    <div className="text-muted-foreground flex items-center gap-1 text-xs">
                      {t(`categories.${r.category}`)}
                      {r.messageCount > 0 && (
                        <>
                          {' · '}
                          <MessageCircle className="size-3" aria-hidden />
                          {r.messageCount}
                        </>
                      )}
                    </div>
                  </td>
                  <td>
                    {r.student ? (
                      <>
                        <div>{r.student.fullName || r.student.username}</div>
                        <div className="text-muted-foreground text-xs">
                          {[r.student.username, r.student.phone].filter(Boolean).join(' · ')}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="italic">{ta('signedOut')}</div>
                        {r.requesterLogin && (
                          <div className="text-muted-foreground text-xs">
                            {ta('requester', { login: r.requesterLogin })}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    <SupportStatusBadge status={r.status} />
                  </td>
                  <td>
                    <PriorityBadge priority={r.priority} />
                  </td>
                  <td className="text-sm">{r.assignee?.fullName ?? '—'}</td>
                  <td className="whitespace-nowrap">{formatDateTime(r.lastMessageAt)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}
