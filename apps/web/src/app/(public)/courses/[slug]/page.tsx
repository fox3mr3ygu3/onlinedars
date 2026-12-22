import { PLATFORM_NAME } from '@onlinedars/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Container, ErrorState } from '@/features/catalog/page-section';
import { excerpt } from '@/features/catalog/seo';
import { CourseHero } from '@/features/course/course-hero';
import { CourseIntroVideo } from '@/features/course/course-intro-video';
import { CourseProgram } from '@/features/course/course-program';
import { CourseAccessCard, CourseGoals } from '@/features/course/course-access-card';
import { loadCourse } from '@/features/course/load-course';
import { TeacherAvatar } from '@/features/course/teacher-avatar';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const res = await loadCourse(slug);
  if (res.kind !== 'ok') {
    const t = await getTranslations('course');
    return { title: t('notFound'), robots: { index: false } };
  }
  const { course } = res;
  const description = excerpt(course.shortDescription || course.description);
  return {
    title: course.title,
    description,
    alternates: { canonical: `/courses/${course.slug}` },
    openGraph: {
      title: course.title,
      description,
      url: `/courses/${course.slug}`,
      images: course.coverImageUrl ? [{ url: course.coverImageUrl }] : undefined,
    },
  };
}

export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const t = await getTranslations('course');
  const res = await loadCourse(slug);
  if (res.kind === 'notFound') notFound();
  if (res.kind === 'error') {
    return (
      <Container className="py-12">
        <ErrorState>{t('loadError')}</ErrorState>
      </Container>
    );
  }
  const { course } = res;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: excerpt(course.shortDescription || course.description, 300),
    provider: { '@type': 'Organization', name: PLATFORM_NAME },
    inLanguage: 'uz',
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify output with `<` escaped cannot break out of the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <CourseHero course={course} />

      <Container className="grid gap-10 py-10 lg:grid-cols-[1fr_380px] lg:py-14">
        <div className="order-2 min-w-0 space-y-12 lg:order-1">
          {course.introVideoUrl && (
            <section aria-labelledby="intro">
              <h2 id="intro" className="mb-4 text-2xl font-bold">
                {t('introVideo')}
              </h2>
              <CourseIntroVideo url={course.introVideoUrl} title={course.title} />
            </section>
          )}
          {course.description && (
            <section aria-labelledby="about">
              <h2 id="about" className="mb-4 text-2xl font-bold">
                {t('about')}
              </h2>
              <div className="text-foreground/90 whitespace-pre-line text-lg leading-relaxed">
                {course.description}
              </div>
            </section>
          )}
          {course.goals.length > 0 && (
            <section aria-labelledby="goals">
              <h2 id="goals" className="mb-5 text-2xl font-bold">
                {t('goals')}
              </h2>
              <CourseGoals goals={course.goals} />
            </section>
          )}
          <section aria-labelledby="program">
            <h2 id="program" className="mb-5 text-2xl font-bold">
              {t('program')}
            </h2>
            <CourseProgram modules={course.modules} courseSlug={course.slug} courseId={course.id} />
          </section>
          {course.teachers.length > 0 && (
            <section aria-labelledby="teachers">
              <h2 id="teachers" className="mb-5 text-2xl font-bold">
                {t('teachers')}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {course.teachers.map((tch) => (
                  <li
                    key={tch.id}
                    className="bg-card shadow-soft flex items-center gap-4 rounded-2xl border p-5"
                  >
                    <TeacherAvatar name={tch.fullName} photoUrl={null} />
                    <div>
                      <p className="text-lg font-semibold">{tch.fullName}</p>
                      {tch.title && <p className="text-muted-foreground text-sm">{tch.title}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="order-1 lg:order-2">
          <CourseAccessCard course={course} />
        </div>
      </Container>
    </>
  );
}
