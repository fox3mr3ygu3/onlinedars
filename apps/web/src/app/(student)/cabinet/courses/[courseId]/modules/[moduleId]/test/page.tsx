import { ModuleTestScreen } from '@/features/practice/ModuleTestScreen';

export default async function Page({
  params,
}: {
  params: Promise<{ courseId: string; moduleId: string }>;
}) {
  const { courseId, moduleId } = await params;
  return <ModuleTestScreen courseId={courseId} moduleId={moduleId} />;
}
