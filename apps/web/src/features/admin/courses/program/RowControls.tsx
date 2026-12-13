'use client';

import { ListChecks, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { TestOwner } from '@/lib/api/admin/content';
import { cn } from '@/lib/utils';
import { testHref } from '../../practices/testOwner';

/** Labelled checkbox in a pill; green while on. `mixed` = only some of the lessons are on. */
export function PillCheckbox({
  text,
  label,
  checked,
  mixed = false,
  className,
  onChange,
}: {
  text: string;
  /** Accessible name; it starts with `text` and says which lesson or module it is about. */
  label: string;
  checked: boolean;
  mixed?: boolean;
  className?: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'hover:border-primary/40 flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition-colors',
        checked
          ? 'border-emerald-500/30 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
          : 'text-muted-foreground',
        className,
      )}
    >
      <input
        type="checkbox"
        className="accent-primary size-4 cursor-pointer"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = mixed;
        }}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span aria-hidden>{text}</span>
    </label>
  );
}

/**
 * The optional test of a lesson or module: "Add test" while it has no questions,
 * then an on/off checkbox and a link to edit it.
 */
export function TestControl({
  owner,
  name,
  item,
  onToggle,
}: {
  owner: TestOwner;
  /** Title of the lesson or module. */
  name: string;
  item: { ready?: boolean; testEnabled?: boolean };
  onToggle: (on: boolean) => void;
}) {
  const t = useTranslations('admin.tests');
  const href = testHref(owner);
  if (!item.ready) {
    return (
      <Button asChild size="sm" variant="outline">
        <Link href={href} draggable={false} aria-label={`${t('add')}: ${name}`}>
          <Plus aria-hidden />
          {t('add')}
        </Link>
      </Button>
    );
  }
  return (
    <span className="flex items-center">
      <PillCheckbox
        text={t('title')}
        label={`${t('title')}: ${name}`}
        checked={item.testEnabled ?? false}
        className="rounded-r-none border-r-0"
        onChange={onToggle}
      />
      <Link
        href={href}
        draggable={false}
        aria-label={`${t('edit')}: ${name}`}
        title={t('edit')}
        className="hover:bg-accent hover:text-primary text-muted-foreground flex size-9 items-center justify-center rounded-r-xl border transition-colors"
      >
        <ListChecks className="size-4" aria-hidden />
      </Link>
    </span>
  );
}
