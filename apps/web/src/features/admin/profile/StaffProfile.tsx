'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { PasswordFormCard, ProfileForm } from '@/features/profile/profile-forms';
import { useMe } from '@/features/profile/useMe';
import { ErrorState, LoadingState, PageHeader } from '../common/ui';
import { ADMIN_ME_KEY } from '../useAdminMe';

/**
 * Own profile for staff (ADMIN, CONTENT_MANAGER): name, email, phone and password. Uses the same
 * forms and endpoints as the student profile (`/users/me`, `/users/me/password`).
 */
export function StaffProfile() {
  const t = useTranslations('profile');
  const qc = useQueryClient();
  const me = useMe();

  return (
    <div className="max-w-2xl">
      <PageHeader title={t('title')} />
      {me.isPending ? (
        <LoadingState />
      ) : me.error ? (
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      ) : (
        <div className="space-y-6">
          <ProfileForm
            user={me.data}
            onSaved={() => qc.invalidateQueries({ queryKey: ADMIN_ME_KEY })}
          />
          <PasswordFormCard />
        </div>
      )}
    </div>
  );
}
