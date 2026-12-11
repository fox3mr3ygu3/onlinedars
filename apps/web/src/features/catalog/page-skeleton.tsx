import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Container } from './page-section';

/** Grey placeholder block; pulses unless the user prefers reduced motion. */
function Block({ className }: { className?: string }) {
  return <div className={cn('bg-muted rounded-xl motion-safe:animate-pulse', className)} />;
}

/** Shown instantly while a public page waits for the API (route-level `loading.tsx`). */
async function SkeletonFrame({ children }: { children: ReactNode }) {
  const t = await getTranslations('common');
  return (
    <div role="status" aria-busy="true" className="flex flex-1 flex-col">
      <span className="sr-only">{t('loading')}</span>
      {children}
    </div>
  );
}

/** Page header + card grid: catalog, directions, teachers, FAQ, home. */
export async function PublicPageSkeleton() {
  return (
    <SkeletonFrame>
      <div className="bg-tint border-b">
        <Container className="space-y-4 py-10 sm:py-14">
          <Block className="h-10 w-2/3 max-w-md sm:h-12" />
          <Block className="h-5 w-full max-w-xl" />
        </Container>
      </div>
      <Container className="grid gap-5 py-10 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="bg-card space-y-3 rounded-2xl border p-2 pb-4">
            <Block className="aspect-[16/9] w-full" />
            <Block className="mx-2 h-5 w-3/4" />
            <Block className="mx-2 h-4 w-1/2" />
          </div>
        ))}
      </Container>
    </SkeletonFrame>
  );
}
