import { Award, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { BrandLogo } from '@/components/layout/brand-logo';

const WEEK = [40, 65, 50, 85, 60, 100, 30];

/**
 * Home-page illustration: the academy's emblem with a practice result, weekly activity bars and
 * a certificate badge around it (UI shapes only: no photos, people or animals).
 */
export function HeroVisual() {
  const t = useTranslations('home');
  return (
    <div aria-hidden className="relative mx-auto aspect-[1/0.9] w-full max-w-[520px] select-none">
      <div className="from-primary/15 to-brand-sky/15 absolute inset-[6%] rounded-full bg-gradient-to-br blur-2xl" />
      <div className="absolute inset-[14%] rounded-full bg-[radial-gradient(oklch(0.57_0.22_260/0.18)_1.3px,transparent_1.5px)] [background-size:16px_16px]" />

      {/* The academy's emblem: visitors see at once whose platform this is. */}
      <BrandLogo
        size={360}
        className="shadow-lift ring-brand-gold/40 absolute left-1/2 top-1/2 !h-auto !w-[68%] -translate-x-1/2 -translate-y-1/2 ring-8"
      />

      {/* Practice result */}
      <div className="bg-card shadow-lift absolute bottom-[8%] left-0 flex items-center gap-3 rounded-2xl border py-3 pl-3 pr-5 motion-safe:animate-[float_8s_ease-in-out_-2s_infinite]">
        <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="size-6" />
        </span>
        <span className="text-sm">
          <span className="text-muted-foreground block text-xs">{t('visualPractice')}</span>
          <span className="font-bold">{t('visualPracticeScore')}</span>
        </span>
      </div>

      {/* Weekly activity */}
      <div className="bg-card shadow-lift absolute right-0 top-0 w-[34%] rounded-3xl border p-4 motion-safe:animate-[float_7s_ease-in-out_infinite]">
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
      <div className="bg-card shadow-lift absolute bottom-0 right-0 flex items-center gap-3 rounded-2xl border py-3 pl-3 pr-5 motion-safe:animate-[float_6s_ease-in-out_-3s_infinite]">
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
