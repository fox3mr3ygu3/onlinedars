'use client';

import { lessonInputSchema } from '@onlinedars/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  deleteLesson,
  getLesson,
  publishLesson,
  unpublishLesson,
  updateLesson,
} from '@/lib/api/admin/content';
import type { AdminLesson } from '@/lib/api/admin/types';
import { ConfirmButton } from '../common/controls';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import { Badge, ErrorState, LoadingState, PageHeader, Section } from '../common/ui';
import { mappedZodResolver } from '../common/zodResolver';
import { type LessonForm, LessonFields, toLessonInput } from '../courses/ProgramEditor';
import { deleteMessage } from '../courses/program/BulkBar';
import { TestSection } from '../practices/TestSection';
import { MaterialsEditor } from './MaterialsEditor';

export const lessonKeys = {
  lesson: (id: string) => ['admin', 'lesson', id] as const,
};

function BackToCourse({ lesson }: { lesson: AdminLesson | undefined }) {
  const t = useTranslations('admin.lessons');
  const href = lesson?.courseId ? `/admin/courses/${lesson.courseId}/modules` : '/admin/courses';
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href={href}>
        <ArrowLeft aria-hidden />
        {t('breadcrumbCourse')}
      </Link>
    </Button>
  );
}

function LessonInfoForm({ lesson }: { lesson: AdminLesson }) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const f = useForm<LessonForm>({
    defaultValues: {
      title: lesson.title,
      summary: lesson.summary ?? '',
      durationMinutes: lesson.durationMinutes == null ? '' : String(lesson.durationMinutes),
      isRequired: lesson.isRequired,
      isPreview: lesson.isPreview ?? false,
    },
    resolver: mappedZodResolver(lessonInputSchema, toLessonInput),
  });
  return (
    <Section title={t('lessons.editTitle')}>
      <form
        noValidate
        className="grid grid-cols-1 gap-4"
        onSubmit={f.handleSubmit(async (v) => {
          try {
            const updated = await updateLesson(lesson.id, toLessonInput(v));
            qc.setQueryData(lessonKeys.lesson(lesson.id), updated);
            toast.success(t('common.saved'));
          } catch (e) {
            toast.error(errMsg(e));
          }
        })}
      >
        <LessonFields f={f} vmsg={vmsg} />
        <div className="flex justify-end">
          <Button type="submit" disabled={f.formState.isSubmitting}>
            {f.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Section>
  );
}

export function LessonEditor({ lessonId }: { lessonId: string }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const lesson = useQuery({
    queryKey: lessonKeys.lesson(lessonId),
    queryFn: () => getLesson(lessonId),
  });
  if (lesson.isPending) return <LoadingState />;
  if (lesson.error) return <ErrorState error={lesson.error} onRetry={() => lesson.refetch()} />;
  return (
    <>
      <PageHeader
        title={lesson.data.title}
        back={<BackToCourse lesson={lesson.data} />}
        actions={
          <ConfirmButton
            message={deleteMessage(t, [lesson.data])}
            onConfirm={async () => {
              await deleteLesson(lessonId);
              toast.success(t('common.deleted'));
              router.push(
                lesson.data.courseId
                  ? `/admin/courses/${lesson.data.courseId}/modules`
                  : '/admin/courses',
              );
            }}
          >
            {t('common.delete')}
          </ConfirmButton>
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <LessonInfoForm key={lesson.data.id} lesson={lesson.data} />
          <MaterialsEditor lessonId={lessonId} />
          <TestSection owner={{ kind: 'lessons', id: lessonId }} />
        </div>
        <div className="lg:sticky lg:top-6">
          <LessonPublishCard lesson={lesson.data} />
        </div>
      </div>
    </>
  );
}

/** A lesson can be published with or without a test. */
export function LessonPublishCard({ lesson }: { lesson: AdminLesson }) {
  const t = useTranslations('admin');
  const errMsg = useApiErrorMessage();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (on: boolean) => (on ? publishLesson(lesson.id) : unpublishLesson(lesson.id)),
    onSuccess: (_d, on) => {
      toast.success(on ? t('lessons.publishedToast') : t('lessons.unpublishedToast'));
      void qc.invalidateQueries({ queryKey: lessonKeys.lesson(lesson.id) });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const { isPublished } = lesson;
  return (
    <Section
      title={t('lessons.publish')}
      actions={
        <Badge tone={isPublished ? 'success' : 'neutral'}>
          {isPublished ? t('lessons.published') : t('lessons.draft')}
        </Badge>
      }
    >
      <div className="grid gap-3">
        <Button
          type="button"
          variant={isPublished ? 'outline' : 'default'}
          disabled={m.isPending}
          onClick={() => m.mutate(!isPublished)}
        >
          {isPublished ? t('lessons.unpublish') : t('lessons.publish')}
        </Button>
        <p className="text-muted-foreground text-xs">{t('lessons.publishHint')}</p>
      </div>
    </Section>
  );
}
