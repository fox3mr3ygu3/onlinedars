'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AuthUser,
  changePasswordSchema,
  emailSchema,
  fullNameSchema,
  phoneSchema,
} from '@onlinedars/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useErrorMessage } from '@/lib/api/error-message';
import { meApi } from '@/lib/api/me';
import { qk } from '../cabinet/routes';

/*
 * Own-profile forms for every role: the student cabinet (ProfileScreen) and the staff profile in
 * the admin panel use the same forms and endpoints. Kept apart from the cabinet UI so the admin
 * panel only needs the `profile` texts.
 */
/**
 * Form schema: an empty email or phone means "remove it" (null), as in `updateProfileSchema`.
 * The phone is normalised to +998XXXXXXXXX by `phoneSchema`.
 */
export const profileFormSchema = z.object({
  fullName: fullNameSchema,
  email: z.union([z.literal(''), emailSchema]),
  phone: z.union([z.literal(''), phoneSchema]),
});
type ProfileFormInput = z.input<typeof profileFormSchema>;
type ProfileFormValues = z.output<typeof profileFormSchema>;
type PasswordForm = z.infer<typeof changePasswordSchema>;

/**
 * Only send changed fields; `''` email/phone → null. An incomplete profile always sends the name,
 * even if it equals the placeholder (the login), so the profile becomes complete.
 */
export function profilePatch(user: AuthUser, v: ProfileFormValues) {
  const patch: { fullName?: string; email?: string | null; phone?: string | null } = {};
  const fullName = v.fullName.trim();
  if (fullName !== user.fullName || !user.profileComplete) patch.fullName = fullName;
  const email = v.email ? v.email : null;
  if (email !== user.email) patch.email = email;
  const phone = v.phone ? v.phone : null;
  if (phone !== user.phone) patch.phone = phone;
  return patch;
}

/**
 * `FormMessage`'s `translate` prop intersects with the HTML `translate` attribute ("yes" | "no"),
 * so a function needs a cast. Requested a rename in docs/TASKS.md (architect).
 */
type MessageTranslate = ComponentProps<typeof FormMessage>['translate'];

function useTranslateValidation() {
  const t = useTranslations();
  return (key: string) =>
    key.startsWith('validation.') ? t(key as 'validation.required') : t('validation.required');
}

function formValues(user: AuthUser): ProfileFormInput {
  return {
    // Until the profile is complete the stored name is only the login: start with an empty field.
    fullName: user.profileComplete ? user.fullName : '',
    email: user.email ?? '',
    phone: user.phone ?? '',
  };
}

/**
 * Name, email and phone of the signed-in user (any role). `onSaved` runs after a successful save,
 * e.g. to refresh another panel's copy of the current user.
 */
export function ProfileForm({
  user,
  onSaved,
}: {
  user: AuthUser;
  onSaved?: (updated: AuthUser) => void;
}) {
  const t = useTranslations('profile');
  const tv = useTranslateValidation();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const form = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: formValues(user),
  });

  const save = useMutation({
    mutationFn: meApi.updateProfile,
    onSuccess: (updated) => {
      queryClient.setQueryData(qk.me, updated);
      form.reset(formValues(updated));
      onSaved?.(updated);
      toast.success(t('saved'));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section className="bg-card shadow-soft rounded-2xl border p-5">
      <h2 className="mb-4 font-semibold">{t('edit')}</h2>
      <Form {...form}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((v) => {
            const patch = profilePatch(user, v);
            if (Object.keys(patch).length === 0) return;
            save.mutate(patch);
          })}
        >
          <FormField
            control={form.control}
            name="fullName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('fullName')}</FormLabel>
                <FormControl>
                  <Input autoComplete="name" {...field} />
                </FormControl>
                <FormMessage translate={tv as MessageTranslate} />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('email')}</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" {...field} />
                </FormControl>
                <FormMessage translate={tv as MessageTranslate} />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('phone')}</FormLabel>
                <FormControl>
                  <Input type="tel" autoComplete="tel" placeholder="+998 90 123 45 67" {...field} />
                </FormControl>
                <FormDescription>{t('phoneHint')}</FormDescription>
                <FormMessage translate={tv as MessageTranslate} />
              </FormItem>
            )}
          />
          <Button
            type="submit"
            disabled={save.isPending || (user.profileComplete && !form.formState.isDirty)}
          >
            {save.isPending ? t('saving') : t('save')}
          </Button>
        </form>
      </Form>
    </section>
  );
}

/** Change own password with the current one (any role). */
export function PasswordFormCard() {
  const t = useTranslations('profile');
  const tv = useTranslateValidation();
  const errorMessage = useErrorMessage();
  const form = useForm<PasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const change = useMutation({
    mutationFn: meApi.changePassword,
    onSuccess: () => {
      form.reset();
      toast.success(t('passwordChanged'));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section className="bg-card shadow-soft rounded-2xl border p-5">
      <h2 className="mb-4 font-semibold">{t('changePassword')}</h2>
      <Form {...form}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((v) => change.mutate(v))}
        >
          <FormField
            control={form.control}
            name="currentPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('currentPassword')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="current-password" {...field} />
                </FormControl>
                <FormMessage translate={tv as MessageTranslate} />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="newPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('newPassword')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" {...field} />
                </FormControl>
                <FormDescription>{t('passwordHint')}</FormDescription>
                <FormMessage translate={tv as MessageTranslate} />
              </FormItem>
            )}
          />
          <Button type="submit" disabled={change.isPending}>
            {change.isPending ? t('saving') : t('changePassword')}
          </Button>
        </form>
      </Form>
    </section>
  );
}
