'use client';

import {
  createSupportTicketSchema,
  type CreateSupportTicketInput,
  SupportCategory,
  type SupportContext,
} from '@onlinedars/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Info, Loader2, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useErrorMessage } from '@/lib/api/error-message';
import { captureSupportContext, createSupportTicket, safeFromPath } from '@/lib/api/support';
import { cn } from '@/lib/utils';
import { cabinetRoutes, qk } from '@/features/cabinet/routes';
import { ScreenshotPicker, TextArea, useScreenshots } from './support-ui';

type FieldName = 'subject' | 'description' | 'steps' | 'expected' | 'actual' | 'contact';

export function FormField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id, describedBy, Boolean(error))}
      {hint && (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

const CATEGORIES = [
  SupportCategory.BUG,
  SupportCategory.CONTENT,
  SupportCategory.ACCESS,
  SupportCategory.PASSWORD_RESET,
  SupportCategory.OTHER,
] as const;

/** Student "Report a problem". Opened with `?from=<path>` from the page they were on. */
export function ReportProblemForm() {
  const t = useTranslations('support');
  const tRoot = useTranslations();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const from = safeFromPath(params.get('from'));
  const initial = params.get('category');

  const [category, setCategory] = useState<SupportCategory>(
    initial && initial in SupportCategory ? (initial as SupportCategory) : SupportCategory.BUG,
  );
  const [values, setValues] = useState<Record<FieldName, string>>({
    subject: '',
    description: '',
    steps: '',
    expected: '',
    actual: '',
    contact: '',
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [context, setContext] = useState<SupportContext>({});
  const [askNoShot, setAskNoShot] = useState(false);
  const [busy, setBusy] = useState(false);
  const shots = useScreenshots();
  const bug = category === SupportCategory.BUG;

  // The browser's facts are read once on the client (the page is rendered without them).
  useEffect(() => setContext(captureSupportContext(from)), [from]);

  const set = (name: FieldName) => (v: string) => {
    setValues((s) => ({ ...s, [name]: v }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const message = (key: string | undefined) =>
    key && key.startsWith('validation.') && tRoot.has(key) ? tRoot(key) : t('form.invalid');

  const submit = async (confirmedNoShot = false) => {
    const input: CreateSupportTicketInput = {
      category,
      subject: values.subject,
      description: values.description,
      steps: bug ? values.steps : undefined,
      expected: bug ? values.expected : undefined,
      actual: bug ? values.actual : undefined,
      contact: values.contact,
      context,
    };
    const parsed = createSupportTicketSchema.safeParse(input);
    if (!parsed.success) {
      const next: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as FieldName;
        if (field in values && !next[field]) next[field] = message(issue.message);
      }
      setErrors(next);
      return;
    }
    if (bug && shots.items.length === 0 && !confirmedNoShot) {
      setAskNoShot(true);
      return;
    }
    setAskNoShot(false);
    setBusy(true);
    try {
      const attachmentIds = await shots.upload();
      const ticket = await createSupportTicket({ ...input, attachmentIds });
      shots.clear();
      toast.success(t('form.sent'));
      await queryClient.invalidateQueries({ queryKey: qk.supportTickets });
      router.push(cabinetRoutes.supportTicket(ticket.id));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const text = (
    name: FieldName,
    label: string,
    opts: { placeholder?: string; hint?: ReactNode; rows?: number; input?: boolean } = {},
  ) => (
    <FormField label={label} hint={opts.hint} error={errors[name]}>
      {(id, describedBy, invalid) =>
        opts.input ? (
          <Input
            id={id}
            value={values[name]}
            placeholder={opts.placeholder}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            disabled={busy}
            onChange={(e) => set(name)(e.target.value)}
          />
        ) : (
          <TextArea
            id={id}
            rows={opts.rows ?? 4}
            value={values[name]}
            placeholder={opts.placeholder}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            disabled={busy}
            onChange={(e) => set(name)(e.target.value)}
          />
        )
      }
    </FormField>
  );

  return (
    <form
      noValidate
      className="bg-card shadow-soft grid gap-5 rounded-2xl border p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-muted-foreground text-sm">{t('form.intro')}</p>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t('form.category')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CATEGORIES.map((c) => (
            <label
              key={c}
              className={cn(
                'flex cursor-pointer gap-3 rounded-xl border-2 p-3 transition-colors',
                category === c ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
              )}
            >
              <input
                type="radio"
                name="category"
                value={c}
                checked={category === c}
                onChange={() => setCategory(c)}
                disabled={busy}
                className="accent-primary mt-1"
              />
              <span>
                <span className="block text-sm font-semibold">{t(`categories.${c}`)}</span>
                <span className="text-muted-foreground block text-xs">
                  {t(`categoryHints.${c}`)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {text('subject', t('form.subject'), {
        placeholder: t('form.subjectPlaceholder'),
        input: true,
      })}

      {bug ? (
        <>
          <p className="bg-primary/5 text-foreground flex gap-2 rounded-xl p-3 text-sm">
            <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
            {t('form.bugTips')}
          </p>
          {text('steps', t('form.steps'), { placeholder: t('form.stepsPlaceholder') })}
          <div className="grid gap-5 md:grid-cols-2">
            {text('expected', t('form.expected'), {
              placeholder: t('form.expectedPlaceholder'),
              rows: 3,
            })}
            {text('actual', t('form.actual'), {
              placeholder: t('form.actualPlaceholder'),
              rows: 3,
            })}
          </div>
        </>
      ) : null}
      {text('description', t('form.description'), {
        placeholder: t('form.descriptionPlaceholder'),
        rows: bug ? 3 : 5,
      })}

      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{t('form.screenshots')}</span>
        <ScreenshotPicker shots={shots} disabled={busy} />
      </div>

      {text('contact', t('form.contact'), { hint: t('form.contactHint'), input: true })}

      <details className="text-muted-foreground rounded-xl border p-3 text-xs">
        <summary className="cursor-pointer font-medium">{t('form.contextTitle')}</summary>
        <p className="mt-2">{t('form.contextHint')}</p>
        <ul className="mt-1 list-inside list-disc break-all">
          <li>
            {context.pageUrl
              ? t('form.contextPage', { page: context.pageUrl })
              : t('form.contextNoPage')}
          </li>
          <li>
            {t('form.contextDevice', {
              screen: [context.screen, context.language].filter(Boolean).join(', '),
            })}
          </li>
          {context.userAgent && <li>{context.userAgent}</li>}
        </ul>
      </details>

      {askNoShot && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100"
        >
          <span>{t('form.screenshotRecommended')}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void submit(true)}>
            {t('form.sendWithout')}
          </Button>
        </div>
      )}

      <div>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {busy ? t('form.sending') : t('form.submit')}
        </Button>
      </div>
    </form>
  );
}
