'use client';

import { CourseLanguage, CourseStatus, CourseVisibility } from '@onlinedars/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Lock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CourseLanguageTag, useCourseLanguageName } from '@/features/catalog/course-language';
import { listCourses } from '@/lib/api/admin/content';
import { Pagination } from '../common/controls';
import { formatDate } from '../common/format';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  NativeSelect,
  PageHeader,
  TableWrap,
} from '../common/ui';
import { CourseStatusBadge } from './CourseStatus';

const PAGE_SIZE = 20;

export function CoursesList() {
  const t = useTranslations('admin');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CourseStatus | ''>('');
  const [visibility, setVisibility] = useState<CourseVisibility | ''>('');
  const [language, setLanguage] = useState<CourseLanguage | ''>('');
  const tl = useTranslations('language');
  const languageName = useCourseLanguageName();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['admin', 'courses', { search, status, visibility, language, page }],
    queryFn: () => listCourses({ search, status, visibility, language, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title={t('courses.title')}
        actions={
          <Button asChild>
            <Link href="/admin/courses/new">
              <Plus aria-hidden />
              {t('courses.new')}
            </Link>
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          type="search"
          aria-label={t('common.search')}
          placeholder={t('common.searchPlaceholder')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="sm:max-w-xs"
        />
        <NativeSelect
          aria-label={t('courses.fields.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as CourseStatus | '');
            setPage(1);
          }}
          className="sm:w-48"
        >
          <option value="">{t('common.all')}</option>
          {Object.values(CourseStatus).map((s) => (
            <option key={s} value={s}>
              {t(`courses.status.${s}`)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t('courses.visibility.title')}
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value as CourseVisibility | '');
            setPage(1);
          }}
          className="sm:w-56"
        >
          <option value="">{t('courses.visibility.any')}</option>
          {Object.values(CourseVisibility).map((v) => (
            <option key={v} value={v}>
              {t(`courses.visibility.${v}`)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={tl('course')}
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value as CourseLanguage | '');
            setPage(1);
          }}
          className="sm:w-44"
        >
          <option value="">{tl('any')}</option>
          {Object.values(CourseLanguage).map((l) => (
            <option key={l} value={l}>
              {languageName(l)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {q.isPending ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <TableWrap>
            <thead>
              <tr>
                <th>{t('courses.fields.title')}</th>
                <th>{tl('course')}</th>
                <th>{t('courses.fields.status')}</th>
                <th>{t('courses.fields.lessons')}</th>
                <th>{t('courses.fields.students')}</th>
                <th>{t('courses.fields.updatedAt')}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link
                      href={`/admin/courses/${c.id}`}
                      className="text-primary font-medium hover:underline"
                    >
                      {c.title}
                    </Link>
                    <div className="text-muted-foreground text-xs">{c.direction?.name}</div>
                  </td>
                  <td>
                    <CourseLanguageTag language={c.language} className="bg-muted shadow-none" />
                  </td>
                  <td>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <CourseStatusBadge status={c.status} />
                      {c.visibility === CourseVisibility.PRIVATE && (
                        <Badge tone="neutral">
                          <Lock className="size-3" aria-hidden />
                          {t('courses.visibility.PRIVATE')}
                        </Badge>
                      )}
                    </span>
                  </td>
                  <td className="tabular-nums">{c.lessonCount ?? '—'}</td>
                  <td className="tabular-nums">{c.enrollmentCount ?? '—'}</td>
                  <td>{formatDate(c.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}
