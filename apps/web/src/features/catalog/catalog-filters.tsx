'use client';

import { CourseLanguage } from '@onlinedars/shared';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DirectionSummary } from '@/lib/api/public';
import type { CatalogUrlState } from './catalog-params';
import { useCourseLanguageName } from './course-language';

const selectClass =
  'border-input bg-background h-11 w-full rounded-xl border px-3.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]';

/**
 * Plain GET form (works without JS); selects submit on change. Changing any filter resets the page
 * because `page` is not part of the form.
 */
export function CatalogFilters({
  state,
  directions,
}: {
  state: CatalogUrlState;
  directions: DirectionSummary[];
}) {
  const t = useTranslations('catalog');
  const tl = useTranslations('language');
  const languageName = useCourseLanguageName();
  const submitOnChange = (e: React.ChangeEvent<HTMLSelectElement>) =>
    e.currentTarget.form?.requestSubmit();
  const hasFilters = !!(state.search || state.directionId || state.language);

  return (
    <form
      action="/courses"
      method="get"
      role="search"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_220px_180px_auto]"
    >
      <div className="relative sm:col-span-2 lg:col-span-1">
        <label htmlFor="catalog-search" className="sr-only">
          {t('searchLabel')}
        </label>
        <Search
          className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id="catalog-search"
          name="search"
          type="search"
          defaultValue={state.search}
          placeholder={t('searchPlaceholder')}
          maxLength={100}
          className="pl-9"
        />
      </div>
      <div>
        <label htmlFor="catalog-direction" className="sr-only">
          {t('direction')}
        </label>
        <select
          id="catalog-direction"
          name="directionId"
          defaultValue={state.directionId}
          onChange={submitOnChange}
          className={selectClass}
        >
          <option value="">{t('allDirections')}</option>
          {directions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="catalog-language" className="sr-only">
          {tl('course')}
        </label>
        <select
          id="catalog-language"
          name="language"
          defaultValue={state.language}
          onChange={submitOnChange}
          className={selectClass}
        >
          <option value="">{tl('any')}</option>
          {Object.values(CourseLanguage).map((l) => (
            <option key={l} value={l}>
              {languageName(l)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
        <Button type="submit" className="flex-1 lg:flex-none">
          {t('searchButton')}
        </Button>
        {hasFilters && (
          <Button asChild variant="ghost">
            <Link href="/courses">{t('reset')}</Link>
          </Button>
        )}
      </div>
    </form>
  );
}
