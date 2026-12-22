'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { getLesson, getModule } from '@/lib/api/admin/content';
import { PageHeader } from '../common/ui';
import { lessonKeys } from '../lessons/LessonEditor';
import { TestSection } from './TestSection';

function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href={href}>
        <ArrowLeft aria-hidden />
        {children}
      </Link>
    </Button>
  );
}

/** /admin/lessons/:id/practices: the test after one lesson. */
export function LessonTestPage({ lessonId }: { lessonId: string }) {
  const t = useTranslations('admin');
  const lesson = useQuery({
    queryKey: lessonKeys.lesson(lessonId),
    queryFn: () => getLesson(lessonId),
  });
  return (
    <>
      <PageHeader
        title={lesson.data ? `${lesson.data.title} — ${t('tests.title')}` : t('tests.title')}
        back={<BackLink href={`/admin/lessons/${lessonId}`}>{t('lessons.openEditor')}</BackLink>}
      />
      <TestSection owner={{ kind: 'lessons', id: lessonId }} />
    </>
  );
}

/** /admin/modules/:id/test: the test at the end of a module. */
export function ModuleTestPage({ moduleId }: { moduleId: string }) {
  const t = useTranslations('admin');
  const mod = useQuery({
    queryKey: ['admin', 'module', moduleId],
    queryFn: () => getModule(moduleId),
  });
  return (
    <>
      <PageHeader
        title={mod.data ? `${mod.data.title} — ${t('tests.moduleTitle')}` : t('tests.moduleTitle')}
        back={
          <BackLink
            href={mod.data ? `/admin/courses/${mod.data.courseId}/modules` : '/admin/courses'}
          >
            {t('lessons.breadcrumbCourse')}
          </BackLink>
        }
      />
      <TestSection owner={{ kind: 'modules', id: moduleId }} />
    </>
  );
}
