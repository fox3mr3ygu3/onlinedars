'use client';

import { MAX_RANDOM_QUESTIONS, practiceInputSchema } from '@onlinedars/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Shuffle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  autoCreateQuestions,
  createQuestion,
  deleteQuestion,
  getPractice,
  listLinkedQuestions,
  listQuestions,
  unlinkQuestion,
  updatePractice,
  updateQuestion,
} from '@/lib/api/admin/content';
import type { AdminPractice } from '@/lib/api/admin/types';
import { byPosition } from '../common/reorder';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import {
  CheckboxField,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  Section,
  Textarea,
} from '../common/ui';
import { mappedZodResolver } from '../common/zodResolver';
import { QuestionsPanel } from '../questions/QuestionsPanel';
import { ownerOf, testHref, testKeys } from './testOwner';

interface PracticeForm {
  title: string;
  description: string;
  isRequired: boolean;
  passScore: string;
}
const toInput = (v: PracticeForm) => ({
  title: v.title.trim(),
  description: v.description.trim() || null,
  isRequired: v.isRequired,
  passScore: v.passScore === '' ? 0 : Number(v.passScore),
});

function PracticeSettings({ practice }: { practice: AdminPractice }) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const f = useForm<PracticeForm>({
    defaultValues: {
      title: practice.title,
      description: practice.description ?? '',
      isRequired: practice.isRequired,
      passScore: String(practice.passScore),
    },
    resolver: mappedZodResolver(practiceInputSchema, toInput),
  });
  return (
    <Section title={t('practices.editTitle')}>
      <form
        noValidate
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
        onSubmit={f.handleSubmit(async (v) => {
          try {
            const p = await updatePractice(practice.id, toInput(v));
            qc.setQueryData(['admin', 'practice', practice.id], p);
            await qc.invalidateQueries({ queryKey: testKeys.all(ownerOf(practice)) });
            toast.success(t('common.saved'));
          } catch (e) {
            toast.error(errMsg(e));
          }
        })}
      >
        <Field label={t('practices.fields.title')} error={vmsg(f.formState.errors.title?.message)}>
          {(id) => <Input id={id} {...f.register('title')} />}
        </Field>
        <Field
          label={t('practices.fields.passScore')}
          hint={t('practices.fields.passScoreHint')}
          error={vmsg(f.formState.errors.passScore?.message)}
        >
          {(id) => <Input id={id} type="number" min={0} max={100} {...f.register('passScore')} />}
        </Field>
        <Field label={t('practices.fields.description')} className="md:col-span-2">
          {(id) => <Textarea id={id} {...f.register('description')} />}
        </Field>
        <CheckboxField label={t('practices.fields.isRequired')} {...f.register('isRequired')} />
        <div className="flex justify-end md:col-span-2">
          <Button type="submit" disabled={f.formState.isSubmitting}>
            {f.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Section>
  );
}

/**
 * "Auto-create test" (module tests): picks N questions at random from the module's lesson tests,
 * once, and puts them into this test. They are the same for every student and are listed with
 * the other questions.
 */
function AutoCreateBox({
  practice,
  onAdded,
}: {
  practice: AdminPractice;
  onAdded: () => Promise<unknown>;
}) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const id = useId();
  const available = practice.poolAvailable ?? 0;
  const max = Math.min(available, MAX_RANDOM_QUESTIONS);
  const [count, setCount] = useState(String(Math.min(5, max) || 1));
  const [busy, setBusy] = useState(false);
  const n = Number(count);
  const valid = Number.isInteger(n) && n >= 1 && n <= max;
  return (
    <Section title={t('practices.auto.title')}>
      <form
        noValidate
        className="grid gap-3"
        data-testid="auto-create"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          setBusy(true);
          try {
            const res = await autoCreateQuestions(practice.id, n);
            qc.setQueryData(['admin', 'practice', practice.id], res.practice);
            await onAdded();
            toast.success(t('practices.auto.added', { count: res.added }));
          } catch (err) {
            toast.error(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-muted-foreground text-sm">
          {available > 0 ? t('practices.auto.hint', { available }) : t('practices.auto.empty')}
        </p>
        {available > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <label htmlFor={id} className="text-sm font-medium">
                {t('practices.auto.count')}
              </label>
              <Input
                id={id}
                type="number"
                min={1}
                max={max}
                className="w-32"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={!valid || busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Shuffle aria-hidden />}
              {t('practices.auto.submit')}
            </Button>
          </div>
        )}
      </form>
    </Section>
  );
}

export function PracticeEditor({ practiceId }: { practiceId: string }) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const practice = useQuery({
    queryKey: ['admin', 'practice', practiceId],
    queryFn: () => getPractice(practiceId),
  });
  const qKey = ['admin', 'questions', practiceId] as const;
  const questions = useQuery({
    queryKey: qKey,
    queryFn: async () => byPosition(await listQuestions(practiceId)),
  });
  const isModule = Boolean(practice.data?.moduleId);
  const linkedKey = ['admin', 'linked-questions', practiceId] as const;
  const linked = useQuery({
    queryKey: linkedKey,
    queryFn: () => listLinkedQuestions(practiceId),
    enabled: isModule,
  });

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: qKey });
    await qc.invalidateQueries({ queryKey: linkedKey });
    await qc.invalidateQueries({ queryKey: ['admin', 'practice', practiceId] });
    if (practice.data)
      await qc.invalidateQueries({ queryKey: testKeys.all(ownerOf(practice.data)) });
  };

  if (practice.isPending) return <LoadingState />;
  if (practice.error)
    return <ErrorState error={practice.error} onRetry={() => practice.refetch()} />;

  return (
    <>
      <PageHeader
        title={practice.data.title}
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={testHref(ownerOf(practice.data))}>
              <ArrowLeft aria-hidden />
              {t('questions.backToTest')}
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-6">
        <PracticeSettings key={practice.data.id} practice={practice.data} />
        {isModule && <AutoCreateBox practice={practice.data} onAdded={refresh} />}
        {questions.isPending || (isModule && linked.isPending) ? (
          <LoadingState />
        ) : questions.error ? (
          <ErrorState error={questions.error} onRetry={() => questions.refetch()} />
        ) : linked.error ? (
          <ErrorState error={linked.error} onRetry={() => linked.refetch()} />
        ) : (
          <QuestionsPanel
            title={t('questions.title')}
            questions={questions.data}
            linked={linked.data ?? []}
            showCount
            onUnlink={async (questionId) => {
              try {
                const { testDisabled } = await unlinkQuestion(practiceId, questionId);
                await refresh();
                if (testDisabled) toast.warning(t('tests.autoDisabled'));
              } catch (e) {
                toast.error(errMsg(e));
                throw e;
              }
            }}
            onCreate={async (input) => {
              await createQuestion(practiceId, input);
              await refresh();
              toast.success(t('questions.created'));
            }}
            onUpdate={async (id, input) => {
              await updateQuestion(id, input);
              await refresh();
              toast.success(t('questions.updated'));
            }}
            onDelete={async (id) => {
              try {
                const { testDisabled } = await deleteQuestion(id);
                await refresh();
                if (testDisabled) toast.warning(t('tests.autoDisabled'));
              } catch (e) {
                toast.error(errMsg(e));
                throw e;
              }
            }}
          />
        )}
      </div>
    </>
  );
}
