'use client';

import {
  type AdminSupportTicket,
  Role,
  SupportCategory,
  SupportPriority,
  SupportStatus,
  type UpdateSupportTicketInput,
} from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, KeyRound, Loader2, Send, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  getAdminSupportTicket,
  listSupportAssignees,
  replyAdminSupportTicket,
  updateAdminSupportTicket,
} from '@/lib/api/support';
import {
  AttachmentGallery,
  Conversation,
  SupportStatusBadge,
  TextArea,
} from '@/features/support/support-ui';
import { formatDateTime } from '../common/format';
import { useApiErrorMessage } from '../common/useApiErrorMessage';
import { ErrorState, LoadingState, NativeSelect, PageHeader, Section } from '../common/ui';
import { ResetPasswordDialog } from '../students/Students';
import { useAdminMe } from '../useAdminMe';
import { PriorityBadge } from './SupportInbox';

const key = (id: string) => ['admin', 'support', 'ticket', id] as const;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

function TextBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-muted-foreground mb-1 text-xs font-bold uppercase tracking-wider">
        {title}
      </h3>
      <div className="whitespace-pre-wrap break-words text-sm">{children}</div>
    </div>
  );
}

/** A ticket for an ADMIN: what was sent, context, conversation, status / priority / assignee. */
export function SupportTicketDetail({ id }: { id: string }) {
  const t = useTranslations('support');
  const ta = useTranslations('support.admin');
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const me = useAdminMe();
  const q = useQuery({ queryKey: key(id), queryFn: () => getAdminSupportTicket(id) });
  const assignees = useQuery({
    queryKey: ['admin', 'support', 'assignees'],
    queryFn: listSupportAssignees,
    staleTime: 5 * 60_000,
  });
  const [body, setBody] = useState('');
  const [resetFor, setResetFor] = useState<{ id: string; login: string } | null>(null);

  const refreshLists = () => qc.invalidateQueries({ queryKey: ['admin', 'support'] });
  const onSaved = (ticket: AdminSupportTicket) => {
    qc.setQueryData(key(id), ticket);
    void refreshLists();
  };

  const update = useMutation({
    mutationFn: (input: UpdateSupportTicketInput) => updateAdminSupportTicket(id, input),
    onSuccess: (ticket) => {
      onSaved(ticket);
      toast.success(ta('updated'));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const reply = useMutation({
    mutationFn: () => replyAdminSupportTicket(id, { body }),
    onSuccess: (ticket) => {
      setBody('');
      onSaved(ticket);
      toast.success(ta('sent'));
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const back = (
    <Link
      href="/admin/support"
      className="text-muted-foreground hover:text-primary inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {ta('back')}
    </Link>
  );

  if (q.isPending) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const ctx = r.context;
  const person = r.student ?? r.matchedUser;
  const login = person ? (person.username ?? person.email ?? person.phone ?? person.fullName) : '';
  const myId = me.data?.id;

  return (
    <>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t('number', { number: r.number })}</span>
            {r.subject}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SupportStatusBadge status={r.status} />
            <PriorityBadge priority={r.priority} />
            <span>{t(`categories.${r.category}`)}</span>
            <span>· {formatDateTime(r.createdAt)}</span>
          </span>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-6">
          <Section>
            <div className="grid gap-4">
              {r.steps && <TextBlock title={t('detail.steps')}>{r.steps}</TextBlock>}
              {r.expected && <TextBlock title={t('detail.expected')}>{r.expected}</TextBlock>}
              {r.actual && <TextBlock title={t('detail.actual')}>{r.actual}</TextBlock>}
              {r.description && (
                <TextBlock title={t('detail.description')}>{r.description}</TextBlock>
              )}
              {r.attachments.length > 0 && (
                <TextBlock title={t('detail.screenshots')}>
                  <AttachmentGallery items={r.attachments} />
                </TextBlock>
              )}
            </div>
          </Section>

          <Section title={t('detail.conversation')}>
            <Conversation
              messages={r.messages}
              staffLabel={t('detail.support')}
              studentLabel={r.student?.fullName ?? ta('signedOut')}
              empty={ta('noConversation')}
            />
          </Section>

          <Section title={ta('reply')}>
            {r.student ? (
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (body.trim()) reply.mutate();
                }}
              >
                <TextArea
                  aria-label={ta('reply')}
                  rows={4}
                  maxLength={5000}
                  value={body}
                  placeholder={ta('replyPlaceholder')}
                  disabled={reply.isPending}
                  onChange={(e) => setBody(e.target.value)}
                />
                <p className="text-muted-foreground text-xs">{ta('replyHint')}</p>
                <div>
                  <Button type="submit" disabled={reply.isPending || !body.trim()}>
                    {reply.isPending ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Send aria-hidden />
                    )}
                    {ta('send')}
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-muted-foreground text-sm">{ta('signedOutNoReply')}</p>
            )}
          </Section>

          <Section title={ta('context.title')}>
            <dl className="grid gap-2">
              {ctx?.pageUrl && (
                <Fact label={ta('context.page')}>
                  <a
                    href={ctx.pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {ctx.pageUrl}
                  </a>
                </Fact>
              )}
              {r.course && <Fact label={ta('context.course')}>{r.course.title}</Fact>}
              {r.lesson && <Fact label={ta('context.lesson')}>{r.lesson.title}</Fact>}
              {ctx?.userAgent && <Fact label={ta('context.browser')}>{ctx.userAgent}</Fact>}
              {r.serverUserAgent && r.serverUserAgent !== ctx?.userAgent && (
                <Fact label={ta('context.serverBrowser')}>{r.serverUserAgent}</Fact>
              )}
              {ctx?.screen && <Fact label={ta('context.screen')}>{ctx.screen}</Fact>}
              {ctx?.viewport && <Fact label={ta('context.viewport')}>{ctx.viewport}</Fact>}
              {ctx?.language && <Fact label={ta('context.language')}>{ctx.language}</Fact>}
              {ctx?.timezone && <Fact label={ta('context.timezone')}>{ctx.timezone}</Fact>}
              {ctx?.appVersion && <Fact label={ta('context.appVersion')}>{ctx.appVersion}</Fact>}
              {r.ip && <Fact label={ta('context.ip')}>{r.ip}</Fact>}
            </dl>
          </Section>
        </div>

        <aside className="grid content-start gap-6">
          <Section title={ta('from')}>
            <div className="grid gap-2 text-sm">
              {r.student ? (
                <>
                  <p className="font-medium">{r.student.fullName || r.student.username}</p>
                  <p className="text-muted-foreground">
                    {[r.student.username, r.student.email, r.student.phone]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <Button asChild size="sm" variant="outline" className="w-fit">
                    <Link href={`/admin/students/${r.student.id}`}>
                      <UserRound aria-hidden />
                      {ta('openStudent')}
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <p className="italic">{ta('signedOut')}</p>
                  {r.requesterLogin && <p>{ta('requester', { login: r.requesterLogin })}</p>}
                  {r.matchedUser ? (
                    <p data-testid="support-matched-user">
                      {ta('matched', {
                        name: r.matchedUser.fullName || (r.matchedUser.username ?? ''),
                      })}
                      {!r.matchedUser.isActive && ` (${ta('matchedInactive')})`}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">{ta('noMatch')}</p>
                  )}
                  {r.matchedUser && r.matchedUser.role !== Role.STUDENT && (
                    <p className="text-amber-700 dark:text-amber-300">{ta('notStudent')}</p>
                  )}
                </>
              )}
              {r.contact && (
                <p>
                  <span className="text-muted-foreground">{ta('contact')}: </span>
                  <span className="font-medium">{r.contact}</span>
                </p>
              )}
              {r.category === SupportCategory.PASSWORD_RESET && person && person.id !== myId && (
                <Button
                  size="sm"
                  className="w-fit"
                  onClick={() => setResetFor({ id: person.id, login })}
                  data-testid="support-reset-password"
                >
                  <KeyRound aria-hidden />
                  {ta('resetPassword')}
                </Button>
              )}
            </div>
          </Section>

          <Section title={ta('manage')}>
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="font-medium">{ta('status')}</span>
                <NativeSelect
                  value={r.status}
                  disabled={update.isPending}
                  onChange={(e) => update.mutate({ status: e.target.value as SupportStatus })}
                >
                  {Object.values(SupportStatus).map((s) => (
                    <option key={s} value={s}>
                      {t(`statuses.${s}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">{ta('priority')}</span>
                <NativeSelect
                  value={r.priority}
                  disabled={update.isPending}
                  onChange={(e) => update.mutate({ priority: e.target.value as SupportPriority })}
                >
                  {Object.values(SupportPriority).map((p) => (
                    <option key={p} value={p}>
                      {t(`priorities.${p}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">{ta('assignee')}</span>
                <NativeSelect
                  value={r.assignee?.id ?? ''}
                  disabled={update.isPending}
                  onChange={(e) => update.mutate({ assigneeId: e.target.value || null })}
                >
                  <option value="">{ta('nobody')}</option>
                  {r.assignee && !assignees.data?.some((a) => a.id === r.assignee?.id) && (
                    <option value={r.assignee.id}>{r.assignee.fullName}</option>
                  )}
                  {assignees.data?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              {myId && r.assignee?.id !== myId && (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-fit"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ assigneeId: myId })}
                >
                  {ta('assignMe')}
                </Button>
              )}
            </div>
          </Section>
        </aside>
      </div>

      {resetFor && (
        <ResetPasswordDialog
          open
          onOpenChange={(o) => !o && setResetFor(null)}
          userId={resetFor.id}
          login={resetFor.login}
        />
      )}
    </>
  );
}
