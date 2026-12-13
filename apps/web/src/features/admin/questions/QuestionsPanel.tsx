'use client';

import type { QuestionInput } from '@onlinedars/shared';
import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { AdminQuestion } from '@/lib/api/admin/types';
import { DeleteIconButton } from '../common/controls';
import { Badge, EmptyState, Section } from '../common/ui';
import { QuestionEditor } from './QuestionEditor';
import { fromQuestion } from './questionModel';

/** Question list with add/edit/delete. `showCount` adds the number of questions to the header. */
export function QuestionsPanel({
  title,
  questions,
  showCount = false,
  onCreate,
  onUpdate,
  onDelete,
  headerExtra,
}: {
  title: ReactNode;
  questions: AdminQuestion[];
  showCount?: boolean;
  onCreate: (input: QuestionInput) => Promise<unknown>;
  onUpdate: (id: string, input: QuestionInput) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  headerExtra?: ReactNode;
}) {
  const t = useTranslations('admin');
  const [editing, setEditing] = useState<AdminQuestion | 'new' | null>(null);

  return (
    <Section
      title={title}
      actions={
        <>
          {headerExtra}
          {showCount && (
            <Badge data-testid="questions-counter" className="text-sm">
              {t('practices.questionCount', { count: questions.length })}
            </Badge>
          )}
          <Button type="button" size="sm" onClick={() => setEditing('new')}>
            <Plus aria-hidden />
            {t('questions.add')}
          </Button>
        </>
      }
    >
      {questions.length === 0 ? (
        <EmptyState>{t('questions.empty')}</EmptyState>
      ) : (
        <ol className="grid gap-2">
          {questions.map((q, i) => (
            <li
              key={q.id}
              data-testid="question-row"
              className="bg-card flex items-start gap-3 rounded-xl border p-3 sm:p-4"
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
