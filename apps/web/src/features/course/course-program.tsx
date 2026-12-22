'use client';

import type { LessonMaterialType } from '@onlinedars/shared';
import {
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  Image as ImageIcon,
  ListChecks,
  Lock,
  Paperclip,
  PlayCircle,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { cabinetRoutes } from '@/features/cabinet/routes';
import { ProgressBar } from '@/features/cabinet/ui';
import type { LessonNode, ModuleTestNode, StudentCourseTree } from '@/lib/api/learning-types';
import type { CourseLessonOutline, CourseModuleOutline } from '@/lib/api/public';
import { cn } from '@/lib/utils';
import { useDuration } from './duration';
import { useEnrolledCourse } from './use-enrolled-course';

const materialIcons: Record<LessonMaterialType, LucideIcon> = {
  VIDEO: PlayCircle,
  TEXT: FileText,
  IMAGE: ImageIcon,
  FILE: Paperclip,
};
/** Order of the type tags in a lesson row. */
const materialOrder: LessonMaterialType[] = ['VIDEO', 'TEXT', 'IMAGE', 'FILE'];

export type LessonState = 'completed' | 'current' | 'locked' | 'open';

/** A lesson's state for the signed-in student; null for visitors. */
export function lessonState(
  node: LessonNode | undefined,
  nextLessonId: string | null,
): LessonState | null {
  if (!node) return null;
  if (node.isCompleted) return 'completed';
  if (node.isLocked) return 'locked';
  if (node.id === nextLessonId) return 'current';
  return 'open';
}

/**
 * Program outline: modules as native <details>, lessons inside. Visitors see the plain program;
 * an enrolled student also sees completed / current / locked lessons and a bar per module
 * (their own `/me` data; the server decides what is locked).
 */
export function CourseProgram({
  modules,
  courseSlug,
  courseId,
}: {
  modules: CourseModuleOutline[];
  /** Enables "free preview" links for lessons marked isPreview. */
  courseSlug?: string;
  /** Enables the student's own progress overlay. */
  courseId?: string;
}) {
  const t = useTranslations('course');
  const live = useEnrolledCourse(courseId);
  if (modules.length === 0) {
    return <p className="text-muted-foreground">{t('programEmpty')}</p>;
  }
  const nodes = new Map(live?.modules.flatMap((m) => m.lessons.map((l) => [l.id, l])) ?? []);
  const openIndex = openModuleIndex(modules, live);

  return (
    <ol className="space-y-3">
      {modules.map((m, i) => (
        <ModuleItem
          key={m.id}
          index={i}
          module={m}
          open={i === openIndex}
          courseSlug={courseSlug}
          courseId={courseId}
          nodes={nodes}
          nextLessonId={live?.nextLessonId ?? null}
          test={live?.modules.find((x) => x.id === m.id)?.test ?? null}
        />
      ))}
    </ol>
  );
}

/** First module for visitors; the module with the current lesson or test for students. */
function openModuleIndex(modules: CourseModuleOutline[], tree: StudentCourseTree | null) {
  if (!tree) return 0;
  const i = modules.findIndex(
    (m) => m.id === tree.nextTestModuleId || m.lessons.some((l) => l.id === tree.nextLessonId),
  );
  return i < 0 ? 0 : i;
}

function ModuleItem({
  index,
  module: m,
  open,
  courseSlug,
  courseId,
  nodes,
  nextLessonId,
  test,
}: {
  index: number;
  module: CourseModuleOutline;
  open: boolean;
  courseSlug?: string;
  courseId?: string;
  nodes: Map<string, LessonNode>;
  nextLessonId: string | null;
  /** The student's progress in the module's test; null for visitors. */
  test: ModuleTestNode | null;
}) {
  const t = useTranslations('course');
  const minutes = m.lessons.reduce((sum, l) => sum + (l.durationMinutes ?? 0), 0);
  const duration = useDuration(minutes);
  const enrolled = nodes.size > 0;
  const done = m.lessons.filter((l) => nodes.get(l.id)?.isCompleted).length;
  const complete = enrolled && done === m.lessons.length && (test?.isCompleted ?? true);
  const percent = m.lessons.length ? (done / m.lessons.length) * 100 : 0;

  return (
    <li className="bg-card shadow-soft hover:border-primary/55 overflow-hidden rounded-2xl border transition-colors">
      <details className="group" open={open} data-animate>
        <summary className="hover:bg-tint flex cursor-pointer list-none items-center gap-4 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold',
              complete ? 'bg-emerald-100 text-emerald-700' : 'bg-primary/10 text-primary',
            )}
            aria-hidden
          >
            {complete ? <CheckCircle2 className="size-5" /> : index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-primary block text-xs font-bold uppercase tracking-wider">
              {t('module', { index: index + 1 })}
            </span>
            <span className="block text-base font-semibold sm:text-lg">{m.title}</span>
            <span className="text-muted-foreground text-sm">
              {t('moduleLessons', { count: m.lessons.length })}
              {duration && ` · ${duration}`}
            </span>
            {enrolled && (
              <span className="mt-2 flex items-center gap-3">
                <ProgressBar
                  value={percent}
                  label={t('moduleProgressLabel', { title: m.title })}
                  className="max-w-56"
                />
                <span
                  className="text-muted-foreground shrink-0 text-xs font-semibold tabular-nums"
                  data-testid="module-progress"
                >
                  {t('moduleDone', { done, total: m.lessons.length })}
                </span>
              </span>
            )}
          </span>
          <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
            <ChevronDown
              className="text-muted-foreground size-5 transition-transform duration-200 group-open:rotate-180"
              aria-hidden
            />
          </span>
        </summary>
        <div className="border-t px-3 pb-3 pt-2 sm:px-4">
          {m.description && (
            <p className="text-muted-foreground px-2 pb-2 pt-1 text-sm">{m.description}</p>
          )}
          <ul className="space-y-1">
            {m.lessons.map((l) => (
              <LessonRow
                key={l.id}
                lesson={l}
                state={lessonState(nodes.get(l.id), nextLessonId)}
                courseSlug={courseSlug}
                courseId={courseId}
              />
            ))}
            {m.hasTest && <ModuleTestRow moduleId={m.id} test={test} courseId={courseId} />}
          </ul>
        </div>
      </details>
    </li>
  );
}

/** The test at the end of a module; a link once it is open for the student. */
function ModuleTestRow({
  moduleId,
  test,
  courseId,
}: {
  moduleId: string;
  test: ModuleTestNode | null;
  courseId?: string;
}) {
  const t = useTranslations('course');
  const state: LessonState | null = !test
    ? null
    : test.isCompleted
      ? 'completed'
      : test.isLocked
        ? 'locked'
        : 'open';
  const Icon = state === 'completed' ? CheckCircle2 : state === 'locked' ? Lock : ListChecks;
  const style = stateStyles[state ?? 'open'];
  return (
    <li
      className={cn(
        'hover:bg-tint relative flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors sm:px-3',
        style.row,
      )}
      data-testid="program-module-test"
      data-state={state ?? undefined}
    >
      <span
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', style.icon)}
        aria-hidden
      >
        <Icon className="size-[18px]" />
      </span>
      {test && !test.isLocked && courseId ? (
        <Link
          href={cabinetRoutes.moduleTest(courseId, moduleId)}
          className="flex-1 font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none"
        >
          {t('moduleTest')}
        </Link>
      ) : (
        <span className="flex-1 font-medium">{t('moduleTest')}</span>
      )}
      {state && state !== 'open' && <span className="sr-only">{t(`lessonState.${state}`)}</span>}
    </li>
  );
}

const stateStyles: Record<LessonState, { row: string; icon: string; badge: string }> = {
  completed: {
    row: '',
    icon: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  current: {
    row: 'bg-primary/5 ring-1 ring-primary/30',
    icon: 'bg-primary text-primary-foreground',
    badge: 'bg-primary text-primary-foreground',
  },
  locked: {
    row: 'opacity-70',
    icon: 'bg-muted text-muted-foreground',
    badge: 'bg-muted text-muted-foreground',
  },
  open: { row: '', icon: 'bg-primary/10 text-primary', badge: '' },
};

function LessonRow({
  lesson: l,
  state,
  courseSlug,
  courseId,
}: {
  lesson: CourseLessonOutline;
  state: LessonState | null;
  courseSlug?: string;
  courseId?: string;
}) {
  const t = useTranslations('course');
  const types = materialOrder.filter((x) => l.materialTypes?.includes(x));
  const MainIcon =
    state === 'completed'
      ? CheckCircle2
      : state === 'locked'
        ? Lock
        : materialIcons[types[0] ?? 'VIDEO'];
  const style = state ? stateStyles[state] : stateStyles.open;
  const href =
    state && state !== 'locked' && courseId ? cabinetRoutes.lesson(courseId, l.id) : null;

  return (
    <li
      className={cn(
        'hover:bg-tint relative flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors sm:px-3',
        style.row,
      )}
      data-testid="program-lesson"
      data-state={state ?? undefined}
    >
      <span
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', style.icon)}
        aria-hidden
      >
        <MainIcon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        {href ? (
          <Link
            href={href}
            className="font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none"
          >
            {l.title}
          </Link>
        ) : (
          <span className="font-medium">{l.title}</span>
        )}
        <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {types.map((x) => {
            const Icon = materialIcons[x];
            return (
              <span key={x} className="inline-flex items-center gap-1">
                <Icon className="size-3.5" aria-hidden />
                {t(`material_${x}`)}
              </span>
            );
          })}
          {l.hasTest && (
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-3.5" aria-hidden />
              {t('lessonTest')}
            </span>
          )}
        </span>
      </span>
      {l.isPreview && courseSlug && !state ? (
        <Link
          href={`/courses/${encodeURIComponent(courseSlug)}/preview/${encodeURIComponent(l.id)}`}
          className="text-primary bg-primary/10 hover:bg-primary/15 pointer-coarse:min-h-10 relative inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold"
          data-testid="lesson-preview-link"
        >
          <Eye className="size-4" aria-hidden />
          <span className="max-sm:sr-only">{t('freePreview')}</span>
        </Link>
      ) : null}
      {state && state !== 'open' && (
        <span
          aria-hidden
          className={cn(
            'hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline',
            style.badge,
          )}
        >
          {t(`lessonState.${state}`)}
        </span>
      )}
      {state && state !== 'open' && <span className="sr-only">{t(`lessonState.${state}`)}</span>}
      {!state && !l.isPreview && (
        <span className="text-muted-foreground shrink-0" data-testid="lesson-needs-access">
          <Lock className="size-4" aria-hidden />
          <span className="sr-only">{t('lessonNeedsAccess')}</span>
        </span>
      )}
      {l.durationMinutes ? (
        <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
          {t('minutes', { count: l.durationMinutes })}
        </span>
      ) : null}
    </li>
  );
}
