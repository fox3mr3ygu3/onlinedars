import { Suspense } from 'react';
import { AdminOnly } from '@/features/admin/layout/AdminShell';
import { SupportInbox } from '@/features/admin/support/SupportInbox';

/** ADMIN only (the API enforces it; this hides the page for content managers). */
export default function AdminSupportPage() {
  return (
    <AdminOnly>
      <Suspense>
        <SupportInbox />
      </Suspense>
    </AdminOnly>
  );
}
