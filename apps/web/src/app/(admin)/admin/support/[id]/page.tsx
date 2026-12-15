import { AdminOnly } from '@/features/admin/layout/AdminShell';
import { SupportTicketDetail } from '@/features/admin/support/SupportTicketDetail';

export default async function AdminSupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AdminOnly>
      <SupportTicketDetail id={id} />
    </AdminOnly>
  );
}
