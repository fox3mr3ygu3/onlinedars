import { useTranslations } from 'next-intl';

/** "3 soat 20 daq" / "2 soat" / "45 daq"; null when the duration is unknown (0). */
export function useDuration(totalMinutes: number): string | null {
  const t = useTranslations('course');
  if (!totalMinutes || totalMinutes <= 0) return null;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return t('minutes', { count: m });
  return m === 0 ? t('durationH', { h }) : t('durationHM', { h, m });
}
