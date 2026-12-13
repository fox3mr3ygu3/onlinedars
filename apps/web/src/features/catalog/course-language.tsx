import type { CourseLanguage } from '@onlinedars/shared';
import { Languages } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** Names of the languages a course can be taught in, each written in its own language. */
export function useCourseLanguageName() {
  const t = useTranslations('language');
  return (language: CourseLanguage) => t(language.toLowerCase() as 'uz' | 'ru' | 'en');
}

/** "O'zbekcha" / "Русский" / "English" chip: the language the course is taught in. */
export function CourseLanguageTag({
  language,
  className,
}: {
  /** Missing only while a page still shows data cached before courses had a language. */
  language: CourseLanguage | undefined;
  className?: string;
}) {
  const t = useTranslations('language');
  const name = useCourseLanguageName();
  if (!language) return null;
  return (
    <span
      data-testid="course-language"
      className={cn(
        'bg-background/90 text-foreground inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur',
        className,
      )}
    >
      <Languages className="text-primary size-3.5" aria-hidden />
      <span className="sr-only">{t('course')}: </span>
      {name(language)}
    </span>
  );
}
