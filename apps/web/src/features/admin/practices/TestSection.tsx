'use client';

import {
  DEFAULT_PASS_SCORE,
  MAX_RANDOM_QUESTIONS,
  MAX_TEST_TRIES,
  practiceInputSchema,
} from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  createPractice,
  deletePractice,
  getCompleteness,
  listPractices,
  setTestEnabled,
  type TestOwner,
} from '@/lib/api/admin/content';
import type { Completeness } from '@/lib/api/admin/types';
import { FormDialog } from '../common/FormDialog';
import { byPosition } from '../common/reorder';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import {
  Badge,
  CheckboxField,
  ErrorState,
  Field,
  LoadingState,
  Section,
  Textarea,
} from '../common/ui';
import { PracticesBoard } from './PracticesBoard';
import { testKeys } from './testOwner';

interface PracticeForm {
  title: string;
  description: string;
  isRequired: boolean;
  passScore: string;
  /** Module tests only; a lesson practice always sends 0. */
  randomQuestionCount: string;
}
const toPracticeInput = (v: PracticeForm) => ({
  title: v.title.trim(),
  description: v.description.trim() || null,
  isRequired: v.isRequired,
  passScore: v.passScore === '' ? 0 : Number(v.passScore),
  randomQuestionCount: v.randomQuestionCount === '' ? 0 : Number(v.randomQuestionCount),
});

/** The optional test of a lesson or a module: create it, add questions, switch it on. */
export function TestSection({ owner }: { owner: TestOwner }) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const completeness = useQuery({
    queryKey: testKeys.completeness(owner),
    queryFn: () => getCompleteness(owner),
  });
  const practices = useQuery({
    queryKey: testKeys.practices(owner),
    queryFn: async () => byPosition(await listPractices(owner)),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: testKeys.all(owner) });

  const create = useMutation({
    mutationFn: () =>
      createPractice(owner, {
        title: t('practices.autoTitle', { n: 1 }),
        isRequired: true,
        passScore: DEFAULT_PASS_SCORE,
        randomQuestionCount: 0,
      }),
    onError: (e) => toast.error(errMsg(e)),
    onSettled: refresh,
  });
  const toggle = useMutation({
    mutationFn: (on: boolean) => setTestEnabled(owner, on),
    onSuccess: (_d, on) => {
      toast.success(on ? t('tests.enabledToast') : t('tests.disabledToast'));
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: refresh,
  });

  if (practices.isPending || completeness.isPending) return <LoadingState />;
  if (practices.error)
    return <ErrorState error={practices.error} onRetry={() => practices.refetch()} />;
  if (completeness.error)
    return <ErrorState error={completeness.error} onRetry={() => completeness.refetch()} />;

  if (practices.data.length === 0) {
    return (
      <Section title={t('tests.title')}>
        <div className="grid justify-items-start gap-4">
          <p className="text-muted-foreground text-sm">{t(`tests.empty.${owner.kind}`)}</p>
          <Button type="button" disabled={create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Plus aria-hidden />
            )}
            {t('tests.create')}
          </Button>
        </div>
      </Section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <TestSwitch
        owner={owner}
        completeness={completeness.data}
        pending={toggle.isPending}
        onToggle={(on) => toggle.mutate(on)}
      />
      <PracticesBoard
        practices={practices.data}
        completeness={completeness.data}
        onAdd={() => setAdding(true)}
        onDelete={async (id) => {
          const { testDisabled } = await deletePractice(id);
          await refresh();
          if (testDisabled) toast.warning(t('tests.autoDisabled'));
        }}
      />
      <FormDialog<PracticeForm, ReturnType<typeof toPracticeInput>>
        open={adding}
        onOpenChange={setAdding}
        title={t('practices.newTitle')}
        schema={practiceInputSchema}
        defaultValues={{
          title: t('practices.autoTitle', { n: practices.data.length + 1 }),
          description: '',
          isRequired: true,
          passScore: String(DEFAULT_PASS_SCORE),
          randomQuestionCount: '0',
        }}
        toInput={toPracticeInput}
        onSubmit={async (input) => {
          await createPractice(owner, input);
          await refresh();
          toast.success(t('common.saved'));
        }}
      >
        {(f) => (
          <>
            <Field
              label={t('practices.fields.title')}
              error={vmsg(f.formState.errors.title?.message)}
            >
              {(id) => <Input id={id} autoFocus {...f.register('title')} />}
            </Field>
            <Field label={t('practices.fields.description')}>
              {(id) => <Textarea id={id} {...f.register('description')} />}
            </Field>
            <Field
              label={t('practices.fields.passScore')}
              hint={t('practices.fields.passScoreHint')}
              error={vmsg(f.formState.errors.passScore?.message)}
            >
              {(id) => (
                <Input id={id} type="number" min={0} max={100} {...f.register('passScore')} />
              )}
            </Field>
            {owner.kind === 'modules' && (
              <Field
                label={t('practices.fields.randomQuestionCount')}
                hint={t('practices.fields.randomQuestionCountHint', {
                  available: completeness.data.poolSize,
                })}
                error={vmsg(f.formState.errors.randomQuestionCount?.message)}
              >
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={0}
                    max={MAX_RANDOM_QUESTIONS}
                    {...f.register('randomQuestionCount')}
                  />
                )}
              </Field>
            )}
            <CheckboxField label={t('practices.fields.isRequired')} {...f.register('isRequired')} />
          </>
        )}
      </FormDialog>
    </div>
  );
}

/** On/off for students; it can be on once the test has a question. */
export function TestSwitch({
  owner,
  completeness,
  pending = false,
  onToggle,
}: {
  owner: TestOwner;
  completeness: Completeness;
  pending?: boolean;
  onToggle: (on: boolean) => void;
}) {
  const t = useTranslations('admin');
  const { testEnabled, ready } = completeness;
  return (
    <Section
      title={t('tests.title')}
      actions={
        <Badge tone={ready ? 'success' : 'warning'} data-testid="test-total">
          {t('practices.questionCount', { count: completeness.totalQuestions })}
        </Badge>
      }
    >
      <CheckboxField
        label={<span className="font-semibold">{t('tests.enable')}</span>}
        hint={
          ready
            ? t(`tests.hint.${owner.kind}`, { tries: MAX_TEST_TRIES })
            : t(owner.kind === 'modules' ? 'tests.notReadyModule' : 'tests.notReady')
        }
        checked={testEnabled}
        disabled={pending || (!ready && !testEnabled)}
        onChange={(e) => onToggle(e.target.checked)}
      />
    </Section>
  );
}
