'use client';

import { passwordResetRequestSchema } from '@onlinedars/shared';
import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert, useApiErrorMessage, useFieldMessage } from '@/features/auth/form-bits';
import { captureSupportContext, requestPasswordHelp } from '@/lib/api/support';
import { TextArea } from './support-ui';

type Name = 'login' | 'contact' | 'message';

/**
 * Signed out "I can't sign in": login + how to reach the person. The API answers the same
 * whether or not the login exists, so the page always says "received".
 */
export function PasswordHelpForm() {
  const t = useTranslations('support.password');
  const fieldMessage = useFieldMessage();
  const apiMessage = useApiErrorMessage();
  const [values, setValues] = useState<Record<Name, string>>({
    login: '',
    contact: '',
    message: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Name, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const set = (name: Name) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    setErrors((x) => ({ ...x, [name]: undefined }));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const input = { ...values, context: captureSupportContext('/login') };
    const parsed = passwordResetRequestSchema.safeParse(input);
    if (!parsed.success) {
      const next: Partial<Record<Name, string>> = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as Name;
        if (k in values && !next[k]) next[k] = fieldMessage(issue.message);
      }
      setErrors(next);
      return;
    }
    setBusy(true);
    try {
      await requestPasswordHelp(input);
      setDone(true);
    } catch (err) {
      setError(apiMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="grid gap-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
        <p className="font-semibold">{t('done')}</p>
        <p className="text-muted-foreground text-sm">{t('doneText')}</p>
        <Button asChild>
          <Link href="/login">{t('backToLogin')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-4">
      <FormAlert>{error}</FormAlert>
      <Field
        id="help-login"
        label={t('login')}
        autoComplete="username"
        value={values.login}
        onChange={set('login')}
        error={errors.login}
      />
      <Field
        id="help-contact"
        label={t('contact')}
        autoComplete="tel"
        hint={t('contactHint')}
        value={values.contact}
        onChange={set('contact')}
        error={errors.contact}
      />
      <div className="grid gap-1.5">
        <label htmlFor="help-message" className="text-sm font-medium">
          {t('message')}
        </label>
        <TextArea
          id="help-message"
          rows={3}
          maxLength={1000}
          value={values.message}
          onChange={set('message')}
        />
      </div>
      <Button type="submit" disabled={busy}>
        {t('submit')}
      </Button>
      <p className="text-center text-sm">
        <Link href="/login" className="text-primary hover:underline">
          {t('backToLogin')}
        </Link>
      </p>
    </form>
  );
}
