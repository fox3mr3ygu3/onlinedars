import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { BackLink } from '@/features/cabinet/ui';
import { cabinetRoutes } from '@/features/cabinet/routes';
import { ReportProblemForm } from '@/features/support/ReportProblemForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('support.form.title') };
}

export default async function Page() {
  const t = await getTranslations('support');
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={cabinetRoutes.support}>{t('detail.back')}</BackLink>
      <h1 className="mb-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('form.title')}</h1>
      <Suspense>
        <ReportProblemForm />
      </Suspense>
    </div>
  );
}
