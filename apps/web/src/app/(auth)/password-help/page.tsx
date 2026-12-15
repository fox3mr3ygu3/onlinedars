import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@/features/auth/auth-card';
import { PasswordHelpForm } from '@/features/support/PasswordHelpForm';

export async function generateMetadata() {
  const t = await getTranslations('support.password');
  return { title: t('title') };
}

/** Signed out "I can't sign in": asks an admin for a new password (no public sign-up). */
export default async function PasswordHelpPage() {
  const t = await getTranslations('support.password');
  return (
    <AuthCard title={t('title')} subtitle={t('subtitle')}>
      <PasswordHelpForm />
    </AuthCard>
  );
}
