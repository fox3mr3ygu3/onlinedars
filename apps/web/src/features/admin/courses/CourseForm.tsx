'use client';

import {
  CourseLanguage,
  CourseLevel,
  CourseVisibility,
  courseInputSchema,
} from '@onlinedars/shared';
import { useQuery } from '@tanstack/react-query';
import { Globe, Loader2, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCourseLanguageName } from '@/features/catalog/course-language';
import { certificateTemplatesApi, directionsApi, teachersApi } from '@/lib/api/admin/management';
import type { AdminCourse } from '@/lib/api/admin/types';
import { FileUploadField } from '../common/controls';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import { CheckboxField, Field, NativeSelect, Section, Textarea } from '../common/ui';
import { mappedZodResolver } from '../common/zodResolver';
import { RichTextEditor } from '../lessons/RichTextEditor';
import {
  type CourseFormValues,
  courseFieldFor,
  emptyCourseForm,
  fromCourse,
  slugify,
  toCourseInput,
} from './courseFormModel';
import { IntroVideoField } from './IntroVideoField';

export function CourseForm({
  course,
  onSubmit,
}: {
  course?: AdminCourse;
  onSubmit: (input: ReturnType<typeof toCourseInput>) => Promise<unknown>;
}) {
  const t = useTranslations('admin');
  const languageName = useCourseLanguageName();
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const directions = useQuery({ queryKey: ['admin', 'directions'], queryFn: directionsApi.list });
  const teachers = useQuery({ queryKey: ['admin', 'teachers'], queryFn: teachersApi.list });
  const templates = useQuery({
    queryKey: ['admin', 'certificate-templates'],
    queryFn: certificateTemplatesApi.list,
  });

  const form = useForm<CourseFormValues>({
    defaultValues: course ? fromCourse(course) : emptyCourseForm,
    resolver: mappedZodResolver(courseInputSchema, toCourseInput, courseFieldFor),
  });
  const { register, control, setValue, formState } = form;
  const [videoUploading, setVideoUploading] = useState(false);
  const err = (k: keyof CourseFormValues) =>
    vmsg(formState.errors[k]?.message as string | undefined);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(toCourseInput(values));
    } catch (e) {
      toast.error(errMsg(e));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6">
      <Section title={t('courses.tabs.general')}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t('courses.fields.title')} error={err('title')}>
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                aria-invalid={!!formState.errors.title}
                {...register('title', {
                  onBlur: (e) => {
                    if (!form.getValues('slug')) setValue('slug', slugify(e.target.value));
                  },
                })}
              />
            )}
          </Field>
          <Field
            label={t('courses.fields.slug')}
            hint={t('courses.fields.slugHint')}
            error={err('slug')}
          >
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                aria-invalid={!!formState.errors.slug}
                {...register('slug')}
              />
            )}
          </Field>
          <Field
            label={t('courses.fields.shortDescription')}
            error={err('shortDescription')}
            className="md:col-span-2"
          >
            {(id, d) => (
              <Textarea id={id} aria-describedby={d} rows={2} {...register('shortDescription')} />
            )}
          </Field>
          <div className="grid gap-1.5 md:col-span-2">
            <span className="text-sm font-medium">{t('courses.fields.description')}</span>
            <Controller
              control={control}
              name="description"
              render={({ field }) => (
                <RichTextEditor
                  value={field.value}
                  onChange={field.onChange}
                  label={t('courses.fields.description')}
                />
              )}
            />
          </div>
          <Field
            label={t('courses.fields.goals')}
            hint={t('courses.fields.goalsHint')}
            error={err('goalsText')}
            className="md:col-span-2"
          >
            {(id, d) => (
              <Textarea id={id} aria-describedby={d} rows={4} {...register('goalsText')} />
            )}
          </Field>
          <Controller
            control={control}
            name="coverImageUrl"
            render={({ field }) => (
              <FileUploadField
                label={t('courses.fields.coverImage')}
                image
                value={field.value}
                onChange={(u) => field.onChange(u ?? '')}
              />
            )}
          />
          <Controller
            control={control}
            name="introVideoUrl"
            render={({ field }) => (
              <IntroVideoField
                value={field.value}
                onChange={field.onChange}
                onBusyChange={setVideoUploading}
                error={err('introVideoUrl')}
              />
            )}
          />
          <Field
            label={t('courses.fields.language')}
            hint={t('courses.fields.languageHint')}
            error={err('language')}
          >
            {(id, d) => (
              <NativeSelect id={id} aria-describedby={d} {...register('language')}>
                {Object.values(CourseLanguage).map((l) => (
                  <option key={l} value={l}>
                    {languageName(l)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label={t('courses.fields.level')}>
            {(id) => (
              <NativeSelect id={id} {...register('level')}>
                {Object.values(CourseLevel).map((l) => (
                  <option key={l} value={l}>
                    {t(`courses.levels.${l}`)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        </div>
      </Section>

      <Section title={t('courses.visibility.title')}>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">{t('courses.visibility.title')}</legend>
          {Object.values(CourseVisibility).map((v) => {
            const Icon = v === CourseVisibility.PUBLIC ? Globe : Lock;
            return (
              <label
                key={v}
                className="hover:bg-accent has-checked:border-primary has-checked:bg-primary/5 flex cursor-pointer items-start gap-3 rounded-xl border p-4"
              >
                <input
                  type="radio"
                  value={v}
                  className="accent-primary mt-1 size-4 shrink-0"
                  aria-describedby={`visibility-${v}`}
                  {...register('visibility')}
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    <Icon className="text-primary size-4" aria-hidden />
                    {t(`courses.visibility.${v}`)}
                  </span>
                  <span
                    id={`visibility-${v}`}
                    className="text-muted-foreground mt-0.5 block text-sm"
                  >
                    {t(`courses.visibility.${v}_hint`)}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      </Section>

      <Section>
        <CheckboxField
          label={t('courses.fields.sequentialUnlock')}
          hint={t('courses.fields.sequentialUnlockHint')}
          {...register('sequentialUnlock')}
        />
      </Section>

      <Section>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t('courses.fields.direction')}>
            {(id) => (
              <NativeSelect id={id} {...register('directionId')}>
                <option value="">{t('common.none')}</option>
                {(directions.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label={t('courses.fields.certificateTemplate')}>
            {(id) => (
              <NativeSelect id={id} {...register('certificateTemplateId')}>
                <option value="">{t('courses.fields.defaultTemplate')}</option>
                {(templates.data ?? []).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <fieldset className="grid gap-2 md:col-span-2">
            <legend className="mb-1 text-sm font-medium">{t('courses.fields.teachers')}</legend>
            <Controller
              control={control}
              name="teacherIds"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(teachers.data ?? []).map((tch) => (
                    <CheckboxField
                      key={tch.id}
                      label={tch.fullName}
                      checked={field.value.includes(tch.id)}
                      onChange={(e) =>
                        field.onChange(
                          e.target.checked
                            ? [...field.value, tch.id]
                            : field.value.filter((x) => x !== tch.id),
                        )
                      }
                    />
                  ))}
                  {teachers.data?.length === 0 && (
                    <p className="text-muted-foreground text-sm">{t('common.empty')}</p>
                  )}
                </div>
              )}
            />
          </fieldset>
        </div>
      </Section>

      <div className="flex justify-end">
        <Button type="submit" disabled={formState.isSubmitting || videoUploading}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {course ? t('common.save') : t('common.create')}
        </Button>
      </div>
    </form>
  );
}
