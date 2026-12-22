import { LessonTestPage } from '@/features/admin/practices/TestPages';

export default async function AdminLessonPracticesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LessonTestPage lessonId={id} />;
}
