'use client';

import { SupportStatus } from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LifeBuoy, Loader2, MessageCircle, Plus, Send } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cabinetRoutes, qk } from '@/features/cabinet/routes';
import { BackLink, EmptyState, PageHeader, QueryBoundary } from '@/features/cabinet/ui';
import { useErrorMessage } from '@/lib/api/error-message';
import { getMySupportTicket, listMySupportTickets, replyMySupportTicket } from '@/lib/api/support';
import {
  AttachmentGallery,
  Conversation,
  ScreenshotPicker,
  SupportStatusBadge,
  supportDate,
  TextArea,
  useScreenshots,
} from './support-ui';

/** "My reports": the student's own tickets, latest activity first. */
export function MySupportTickets() {
  const t = useTranslations('support');
  const query = useQuery({ queryKey: qk.supportTickets, queryFn: listMySupportTickets });
  return (
    <div>
      <PageHeader title={t('title')}>
        <Button asChild>
          <Link href={cabinetRoutes.supportNew()}>
            <Plus aria-hidden />
            {t('newReport')}
          </Link>
        </Button>
      </PageHeader>
      <p className="text-muted-foreground -mt-4 mb-6 text-sm">{t('subtitle')}</p>
      <QueryBoundary query={query}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState>
              <LifeBuoy className="mx-auto mb-2 size-6" aria-hidden />
              <p>{t('empty')}</p>
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {items.map((r) => (
                <li key={r.id} data-testid={`support-ticket-${r.id}`}>
                  <Link
                    href={cabinetRoutes.supportTicket(r.id)}
                    className="bg-card shadow-soft hover:border-primary/40 flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground text-sm">
                          {t('number', { number: r.number })}
                        </span>
                        <span className="font-medium">{r.subject}</span>
                        <SupportStatusBadge status={r.status} />
                        {r.awaitingStudent && r.status !== SupportStatus.CLOSED && (
                          <span className="bg-primary text-primary-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold">
                            <MessageCircle className="size-3" aria-hidden />
                            {t('answered')}
                          </span>
                        )}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {t(`categories.${r.category}`)} ·{' '}
                        {t('updatedAt', { date: supportDate(r.lastMessageAt) })}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </QueryBoundary>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-muted-foreground mb-1 text-xs font-bold uppercase tracking-wider">
        {title}
      </h3>
      <div className="whitespace-pre-wrap break-words text-sm">{children}</div>
    </div>
  );
}

/** One of the student's reports: details, the conversation and a reply box. */
export function MySupportTicket({ id }: { id: string }) {
  const t = useTranslations('support');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: qk.supportTicket(id), queryFn: () => getMySupportTicket(id) });
  const [body, setBody] = useState('');
  const shots = useScreenshots();

  const reply = useMutation({
    mutationFn: async () => {
      const attachmentIds = await shots.upload();
      return replyMySupportTicket(id, { body, attachmentIds });
    },
    onSuccess: (ticket) => {
      setBody('');
      shots.clear();
      queryClient.setQueryData(qk.supportTicket(id), ticket);
      void queryClient.invalidateQueries({ queryKey: qk.supportTickets, exact: true });
      toast.success(t('detail.sent'));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <BackLink href={cabinetRoutes.support}>{t('detail.back')}</BackLink>
      <QueryBoundary query={query}>
        {(r) => (
          <div className="grid gap-6">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground">{t('number', { number: r.number })}</span>
                <SupportStatusBadge status={r.status} />
                <span className="text-muted-foreground text-sm">
                  {t(`categories.${r.category}`)}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">{r.subject}</h1>
              <p className="text-muted-foreground mt-1 text-xs">
                {t('detail.sentAt', { date: supportDate(r.createdAt) })}
              </p>
            </div>

            <section className="bg-card shadow-soft grid gap-4 rounded-2xl border p-4 sm:p-6">
              {r.steps && <Block title={t('detail.steps')}>{r.steps}</Block>}
              {r.expected && <Block title={t('detail.expected')}>{r.expected}</Block>}
              {r.actual && <Block title={t('detail.actual')}>{r.actual}</Block>}
              {r.description && <Block title={t('detail.description')}>{r.description}</Block>}
              {r.contact && <Block title={t('detail.contact')}>{r.contact}</Block>}
              {r.attachments.length > 0 && (
                <Block title={t('detail.screenshots')}>
                  <AttachmentGallery items={r.attachments} />
                </Block>
              )}
            </section>

            <section className="grid gap-3">
              <h2 className="text-lg font-bold">{t('detail.conversation')}</h2>
              <Conversation
                messages={r.messages}
                staffLabel={t('detail.support')}
                studentLabel={t('detail.you')}
                empty={t('detail.noMessages')}
              />
            </section>

            {r.status === SupportStatus.RESOLVED && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100">
                {t('detail.resolvedNote')}
              </p>
            )}
            {r.canReply ? (
              <form
                className="bg-card shadow-soft grid gap-3 rounded-2xl border p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (body.trim()) reply.mutate();
                }}
              >
                <label htmlFor="support-reply" className="text-sm font-medium">
                  {t('detail.reply')}
                </label>
                <TextArea
                  id="support-reply"
                  rows={3}
                  value={body}
                  maxLength={5000}
                  placeholder={t('detail.replyPlaceholder')}
                  disabled={reply.isPending}
                  onChange={(e) => setBody(e.target.value)}
                />
                <ScreenshotPicker shots={shots} disabled={reply.isPending} />
                <div>
                  <Button type="submit" disabled={reply.isPending || !body.trim()}>
                    {reply.isPending ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Send aria-hidden />
                    )}
                    {t('detail.send')}
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-muted-foreground rounded-xl border border-dashed p-3 text-sm">
                {t('detail.closedNote')}
              </p>
            )}
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
