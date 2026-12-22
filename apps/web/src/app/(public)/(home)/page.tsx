import { PLATFORM_NAME } from '@onlinedars/shared';
import { ArrowRight, Award, BookOpen, ListChecks, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BrandLogo } from '@/components/layout/brand-logo';
import { Button } from '@/components/ui/button';
import { CourseGrid } from '@/features/catalog/course-card';
import { DirectionList } from '@/features/catalog/direction-list';
import { HeroVisual } from '@/features/catalog/hero-visual';
import { Container, EmptyState } from '@/features/catalog/page-section';
import { getCourses, getDirections, orNull } from '@/lib/api/public';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home');
  return {
    title: { absolute: `${PLATFORM_NAME} — ${t('metaTitle')}` },
    alternates: { canonical: '/' },
  };
}

export default async function HomePage() {
  const t = await getTranslations('home');
  const [courses, directions] = await Promise.all([
    orNull(getCourses({ page: 1, pageSize: 6 })),
    orNull(getDirections()),
  ]);
  const steps = [
    { icon: BookOpen, title: t('step1Title'), text: t('step1Text') },
    { icon: ListChecks, title: t('step2Title'), text: t('step2Text') },
    { icon: Award, title: t('step3Title'), text: t('step3Text') },
  ];

  return (
    <>
      <section className="bg-tint relative overflow-hidden border-b">
        <div
          aria-hidden
          className="bg-primary/10 pointer-events-none absolute -top-40 left-1/4 size-[520px] rounded-full blur-3xl"
        />
        <div
          aria-hidden
          className="bg-brand-sky/15 pointer-events-none absolute -bottom-32 -right-32 size-[420px] rounded-full blur-3xl"
        />
        <Container className="relative grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col items-start gap-6">
            <p className="text-primary flex items-center gap-4 text-base font-extrabold tracking-wide sm:text-lg">
              {/* On phones the large emblem beside the text is hidden. */}
              <BrandLogo size={88} className="shadow-soft sm:hidden" />
              <span className="border-brand-gold sm:border-l-4 sm:pl-3">{t('heroKicker')}</span>
            </p>
            <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
              {t('heroTitle')}
            </h1>
            <p className="text-muted-foreground max-w-xl text-lg sm:text-xl">{t('heroSubtitle')}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/courses">
                  {t('browseCourses')}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">{t('startFree')}</Link>
              </Button>
            </div>
          </div>
          <div className="hidden sm:block">
            <HeroVisual />
          </div>
        </Container>
      </section>

      <section aria-labelledby="steps" className="py-14 sm:py-20">
        <Container>
          <h2
            id="steps"
            className="mb-10 text-center text-3xl font-extrabold tracking-tight sm:text-4xl"
          >
            {t('stepsTitle')}
          </h2>
          <ol className="grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="bg-card relative overflow-hidden rounded-3xl border p-6">
                <span
                  aria-hidden
                  className="bg-primary/5 absolute -right-10 -top-10 size-32 rounded-full"
                />
                <span className="bg-primary/10 text-primary relative mb-5 flex size-14 items-center justify-center rounded-2xl">
                  <s.icon className="size-7" aria-hidden />
                </span>
                <p className="text-primary text-xs font-bold uppercase tracking-wider">
                  {t('stepLabel', { n: i + 1 })}
                </p>
                <h3 className="mb-1.5 mt-1 text-lg font-bold">{s.title}</h3>
                <p className="text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {directions && directions.length > 0 && (
        <section aria-labelledby="directions" className="bg-tint border-y py-14 sm:py-20">
          <Container>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <h2 id="directions" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {t('directionsTitle')}
              </h2>
              <Link href="/directions" className="text-primary font-semibold hover:underline">
                {t('directionsAll')}
              </Link>
            </div>
            <DirectionList directions={directions.slice(0, 6)} compact />
          </Container>
        </section>
      )}

      <section aria-labelledby="courses" className="py-14 sm:py-20">
        <Container>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <h2 id="courses" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {t('coursesTitle')}
            </h2>
            <Link href="/courses" className="text-primary font-semibold hover:underline">
              {t('coursesAll')}
            </Link>
          </div>
          {courses && courses.items.length > 0 ? (
            <CourseGrid courses={courses.items} />
          ) : (
            <EmptyState>{t('coursesEmpty')}</EmptyState>
          )}
        </Container>
      </section>

      <section className="pb-20">
        <Container className="grid gap-4 md:grid-cols-2">
          <div className="from-primary text-primary-foreground shadow-lift to-brand-navy relative flex flex-col items-start gap-4 overflow-hidden rounded-3xl bg-gradient-to-br p-6 sm:p-10">
            <span
              aria-hidden
              className="bg-brand-sky/40 absolute -right-16 -top-16 size-56 rounded-full blur-2xl"
            />
            <h2 className="relative text-2xl font-extrabold sm:text-3xl">{t('ctaTitle')}</h2>
            <p className="relative text-lg opacity-90">{t('ctaText')}</p>
            <Button asChild variant="secondary" size="lg" className="relative">
              <Link href="/courses">{t('ctaButton')}</Link>
            </Button>
          </div>
          <div className="bg-card shadow-soft flex flex-col items-start gap-4 rounded-3xl border p-6 sm:p-10">
            <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
              <ShieldCheck className="size-7" aria-hidden />
            </span>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t('verifyTitle')}</h2>
            <p className="text-muted-foreground text-lg">{t('verifyText')}</p>
            <Button asChild variant="outline" size="lg">
              <Link href="/verify">{t('verifyTitle')}</Link>
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}
