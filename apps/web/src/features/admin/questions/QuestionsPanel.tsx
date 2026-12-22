'use client';

import type { QuestionInput } from '@onlinedars/shared';
import { Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { AdminLinkedQuestion, AdminQuestion } from '@/lib/api/admin/types';
import { DeleteIconButton } from '../common/controls';
import { Badge, EmptyState, Section } from '../common/ui';
import { QuestionEditor } from './QuestionEditor';
import { fromQuestion } from './questionModel';

/**
 * Question list with add/edit/delete. `showCount` adds the number of questions to the header.
 * `linked` (module tests): lesson-test questions put in by "auto-create test", listed after the
 * own ones; they are edited in their lesson and can only be taken out of the test here.
 */
export function QuestionsPanel({
  title,
  questions,
  linked = [],
  showCount = false,
  onCreate,
  onUpdate,
  onDelete,
  onUnlink,
  headerExtra,
}: {
  title: ReactNode;
  questions: AdminQuestion[];
  linked?: AdminLinkedQuestion[];
  showCount?: boolean;
  onCreate: (input: QuestionInput) => Promise<unknown>;
  onUpdate: (id: string, input: QuestionInput) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  onUnlink?: (questionId: string) => Promise<unknown>;
  headerExtra?: ReactNode;
}) {
  const t = useTranslations('admin');
  const [editing, setEditing] = useState<AdminQuestion | 'new' | null>(null);
  const total = questions.length + linked.length;

  return (
    <Section
      title={title}
      actions={
        <>
          {headerExtra}
          {showCount && (
            <Badge data-testid="questions-counter" className="text-sm">
              {t('practices.questionCount', { count: total })}
            </Badge>
          )}
          <Button type="button" size="sm" onClick={() => setEditing('new')}>
            <Plus aria-hidden />
            {t('questions.add')}
          </Button>
        </>
      }
    >
      {total === 0 ? (
        <EmptyState>{t('questions.empty')}</EmptyState>
      ) : (
        <ol className="grid grid-cols-1 gap-2">
          {questions.map((q, i) => (
            <li
              key={q.id}
              data-testid="question-row"
              className="bg-card flex items-start gap-1 rounded-xl border p-3 sm:gap-3 sm:p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="bg-primary/10 text-primary rounded-lg px-2 py-0.5 text-xs font-bold">
                    {t('questions.number', { n: i + 1 })}
                  </span>
                  <Badge tone="info">{t(`questions.types.${q.type}`)}</Badge>
                  <Badge>{t('questions.points', { points: q.points })}</Badge>
                </div>
                <p className="line-clamp-2 text-sm font-medium">{q.prompt}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('common.edit')}
                onClick={() => setEditing(q)}
              >
                <Pencil aria-hidden />
              </Button>
              <DeleteIconButton label={t('common.delete')} onConfirm={() => onDelete(q.id)} />
            </li>
          ))}
          {linked.map((q, i) => (
            <li
              key={q.questionId}
              data-testid="linked-question-row"
              className="bg-card flex items-start gap-3 rounded-xl border border-dashed p-3 sm:p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="bg-primary/10 text-primary rounded-lg px-2 py-0.5 text-xs font-bold">
                    {t('questions.number', { n: questions.length + i + 1 })}
                  </span>
                  <Badge tone="info">{t(`questions.types.${q.type}`)}</Badge>
                  <Badge>{t('questions.points', { points: q.points })}</Badge>
                  <Badge tone="success">
                    {t('questions.fromLesson', { title: q.lessonTitle })}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-sm font-medium">{q.prompt}</p>
              </div>
              <Button asChild size="icon" variant="ghost">
                <Link
                  href={`/admin/practices/${q.lessonPracticeId}`}
                  aria-label={t('questions.editInLesson')}
                  title={t('questions.editInLesson')}
                >
                  <Pencil aria-hidden />
                </Link>
              </Button>
              {onUnlink && (
                <DeleteIconButton
                  label={t('questions.unlink')}
                  message={t('questions.unlinkConfirm')}
                  onConfirm={() => onUnlink(q.questionId)}
                />
              )}
            </li>
          ))}
        </ol>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent
            closeLabel={t('common.close')}
            className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
          >
            <DialogHeader>
              <DialogTitle>
                {editing === 'new' ? t('questionEditor.newTitle') : t('questionEditor.editTitle')}
              </DialogTitle>
            </DialogHeader>
            <QuestionEditor
              key={editing === 'new' ? 'new' : editing.id}
              initial={editing === 'new' ? undefined : fromQuestion(editing)}
              isEdit={editing !== 'new'}
              onCancel={() => setEditing(null)}
              onSubmit={async (input) => {
                if (editing === 'new') await onCreate(input);
                else await onUpdate(editing.id, input);
                setEditing(null);
              }}
            />
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}
