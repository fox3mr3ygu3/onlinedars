import { PracticeScreen } from '@/features/practice/PracticeScreen';

export default async function Page({
  params,
}: {
  params: Promise<{ courseId: string; moduleId: string; practiceId: string }>;
}) {
  const { courseId, moduleId, practiceId } = await params;
  return <PracticeScreen courseId={courseId} moduleId={moduleId} practiceId={practiceId} />;
}
