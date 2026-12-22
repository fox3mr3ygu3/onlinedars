'use client';

import { useTranslations } from 'next-intl';
import { Section } from '../common/ui';
import { MaterialsPanel } from './MaterialsPanel';

export function MaterialsEditor({ lessonId }: { lessonId: string }) {
  const t = useTranslations('admin.lessons.materials');
  return (
    <Section title={t('title')}>
      <MaterialsPanel lessonId={lessonId} />
    </Section>
  );
}
