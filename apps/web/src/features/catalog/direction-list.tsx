import { ArrowRight, Compass } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Direction } from '@/lib/api/public';
import { catalogHref } from './catalog-params';

export function DirectionList({
  directions,
  compact,
}: {
  directions: Direction[];
  compact?: boolean;
}) {
  const t = useTranslations('teachers');
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {directions.map((d) => (
        <li key={d.id}>
          <Link
            href={catalogHref({ directionId: d.id })}
            className="bg-card shadow-soft hover:shadow-lift hover:border-primary/30 group flex h-full flex-col gap-3 rounded-2xl border p-6 transition-all hover:-translate-y-1 motion-reduce:hover:translate-y-0"
          >
            <span className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-2xl">
              <Compass className="size-6" aria-hidden />
            </span>
            <span className="text-lg font-bold">{d.name}</span>
            {!compact && d.description && (
              <span className="text-muted-foreground line-clamp-3">{d.description}</span>
            )}
            <span className="text-primary mt-auto flex items-center gap-1 text-sm font-semibold">
              {typeof d.courseCount === 'number'
                ? t('directionCourses', { count: d.courseCount })
                : t('directionOpen')}
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
