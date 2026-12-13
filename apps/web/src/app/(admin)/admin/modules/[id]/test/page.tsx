import { ModuleTestPage } from '@/features/admin/practices/TestPages';

export default async function AdminModuleTestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ModuleTestPage moduleId={id} />;
}
