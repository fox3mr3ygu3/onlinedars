'use client';

import type { AuthUser } from '@onlinedars/shared';
import Image from 'next/image';
import { UserRoundPen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { isOptimizableImage } from '@/lib/image-hosts';
import { formatDate, PageHeader, QueryBoundary } from '../cabinet/ui';
import { PasswordFormCard, ProfileForm } from './profile-forms';
import { useMe } from './useMe';

export { PasswordFormCard, ProfileForm, profileFormSchema, profilePatch } from './profile-forms';

export function ProfileScreen() {
  const t = useTranslations('profile');
  const me = useMe();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('title')} />
      <QueryBoundary query={me}>
        {(user) => (
          <div className="space-y-6">
            {!user.profileComplete && <CompleteProfileNotice />}
            <ProfileSummary user={user} />
            <ProfileForm user={user} />
            <PasswordFormCard />
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}

/** Shown until the student enters their name (accounts an admin created with only a login). */
function CompleteProfileNotice() {
  const t = useTranslations('profile');
  return (
    <section
      role="status"
      className="border-primary/30 bg-primary/5 flex gap-3 rounded-2xl border p-5"
      data-testid="complete-profile"
    >
      <UserRoundPen className="text-primary mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <h2 className="font-semibold">{t('completeTitle')}</h2>
        <p className="text-muted-foreground text-sm">{t('completeHint')}</p>
      </div>
    </section>
  );
}

function ProfileSummary({ user }: { user: AuthUser }) {
  const t = useTranslations('profile');
  return (
    <section className="bg-card shadow-soft flex items-center gap-4 rounded-2xl border p-5">
      {user.avatarUrl ? (
        <Image
          src={user.avatarUrl}
          alt=""
          width={128}
          height={128}
          unoptimized={!isOptimizableImage(user.avatarUrl)}
          className="size-16 shrink-0 rounded-full object-cover"
        />
      ) : (
        <div
          className="bg-primary/10 text-primary flex size-16 shrink-0 items-center justify-center rounded-full text-xl font-bold"
          aria-hidden="true"
        >
          {user.fullName.slice(0, 1).toUpperCase()}
        </div>
      )}
      <dl className="min-w-0 space-y-0.5 text-sm [overflow-wrap:anywhere]">
        <dt className="sr-only">{t('fullName')}</dt>
        <dd className="text-lg font-semibold">{user.fullName}</dd>
        <dt className="sr-only">{t('phone')}</dt>
        <dd>
          {user.phone ?? t('notSet')}
          {user.phone ? (
            <span className="text-muted-foreground">
              {' '}
              · {user.phoneVerified ? t('phoneVerified') : t('phoneNotVerified')}
            </span>
          ) : null}
        </dd>
        <dt className="sr-only">{t('email')}</dt>
        <dd>{user.email ?? t('notSet')}</dd>
        <dd className="text-muted-foreground text-xs">
          {t('memberSince', { date: formatDate(user.createdAt) })}
        </dd>
      </dl>
    </section>
  );
}
