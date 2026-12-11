import { Award, CheckCircle2, PlayCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

const WEEK = [40, 65, 50, 85, 60, 100, 30];

/**
 * Decorative home-page illustration built from UI shapes (no photos, people or animals):
 * a lesson card with progress, a practice result, weekly activity bars and a certificate badge.
 */
export function HeroVisual() {
  const t = useTranslations('home');
  return (
    <div aria-hidden className="relative mx-auto aspect-[1/0.9] w-full max-w-[520px] select-none">
      <div className="from-primary/15 to-brand-sky/15 absolute inset-[6%] rounded-full bg-gradient-to-br blur-2xl" />
      <div className="absolute inset-[14%] rounded-full bg-[radial-gradient(oklch(0.57_0.22_260/0.18)_1.3px,transparent_1.5px)] [background-size:16px_16px]" />

      {/* Lesson card */}
      <div className="bg-card shadow-lift absolute left-0 top-[16%] w-[66%] rounded-3xl border p-5">
        <p className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
          {t('visualLesson')}
        </p>
        <div className="from-brand-sky/10 to-primary/10 mt-3 flex items-center gap-3 rounded-2xl bg-gradient-to-br p-3.5">
          <span className="bg-card text-primary shadow-soft flex size-11 shrink-0 items-center justify-center rounded-xl">
            <PlayCircle className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{t('visualLessonTitle')}</span>
            <span className="bg-muted mt-2 block h-2 overflow-hidden rounded-full">
              <span className="from-brand-sky to-primary block h-full w-[68%] rounded-full bg-gradient-to-r" />
            </span>
          </span>
          <span className="text-primary text-sm font-extrabold">68%</span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="size-5" />
          </span>
          <span className="text-sm">
            <span className="text-muted-foreground block text-xs">{t('visualPractice')}</span>
            <span className="font-bold">{t('visualPracticeScore')}</span>
          </span>
        </div>
      </div>

      {/* Weekly activity */}
      <div className="bg-card shadow-lift absolute right-0 top-[2%] w-[40%] rounded-3xl border p-4 motion-safe:animate-[float_7s_ease-in-out_infinite]">
        <p className="text-muted-foreground text-xs font-semibold">{t('visualWeek')}</p>
        <div className="mt-3 flex h-16 items-end gap-1.5">
          {WEEK.map((h, i) => (
            <span
              key={i}
              className={
                h === 100
                  ? 'from-primary to-brand-sky flex-1 rounded-md bg-gradient-to-t'
                  : 'bg-primary/15 flex-1 rounded-md'
              }
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>

      {/* Certificate badge */}
      <div className="bg-card shadow-lift absolute bottom-[4%] right-[4%] flex items-center gap-3 rounded-2xl border py-3 pl-3 pr-5 motion-safe:animate-[float_6s_ease-in-out_-3s_infinite]">
        <span className="bg-brand-gold text-brand-gold-foreground flex size-11 items-center justify-center rounded-xl">
          <Award className="size-6" />
        </span>
        <span>
          <span className="block text-sm font-bold">{t('visualCertificate')}</span>
          <span className="text-muted-foreground block text-xs">{t('visualCertificateText')}</span>
        </span>
      </div>
    </div>
  );
}
