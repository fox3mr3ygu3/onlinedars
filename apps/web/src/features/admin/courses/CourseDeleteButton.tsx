'use client';

import { CourseStatus, Role } from '@onlinedars/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { deleteCourse, setCourseStatus } from '@/lib/api/admin/content';
import type { AdminCourse } from '@/lib/api/admin/types';
import { useApiErrorMessage } from '../common/useApiErrorMessage';
import { CheckboxField } from '../common/ui';
import { useAdminMe } from '../useAdminMe';

/**
 * "Delete course": the admin chooses between archiving (reversible, students keep access) and
 * deleting for good. A course with students or certificates can be deleted by an ADMIN after
 * ticking that they understand; its issued certificates stay valid. The API checks all of it again.
 */
export function CourseDeleteButton({ course }: { course: AdminCourse }) {
  const t = useTranslations('admin.courses');
  const tc = useTranslations('admin.common');
  const errMsg = useApiErrorMessage();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useAdminMe();
  const [open, setOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);

  const students = course.enrollmentCount ?? 0;
  const certificates = course.certificateCount ?? 0;
  const inUse = students + certificates > 0;
  const mayDelete = !inUse || me.data?.role === Role.ADMIN;

  const archive = useMutation({
    mutationFn: () => setCourseStatus(course.id, CourseStatus.ARCHIVED),
    onSuccess: (updated) => {
      qc.setQueryData(['admin', 'course', course.id], updated);
      qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
      toast.success(t('remove.archived'));
      setOpen(false);
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: () => deleteCourse(course.id, inUse),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
      toast.success(tc('deleted'));
      router.push('/admin/courses');
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const busy = archive.isPending || del.isPending;

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onClick={() => {
          setUnderstood(false);
          setOpen(true);
        }}
      >
        {t('deleteCourse')}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent closeLabel={tc('close')}>
          <DialogHeader>
            <DialogTitle className="pr-6">{t('remove.title')}</DialogTitle>
            <DialogDescription>
              {inUse ? t('remove.inUse', { students, certificates }) : t('remove.notInUse')}
            </DialogDescription>
          </DialogHeader>
          {course.status !== CourseStatus.ARCHIVED && (
            <section className="grid gap-3 rounded-xl border p-4">
              <p className="text-sm">{t('remove.archiveHint')}</p>
              <Button variant="outline" disabled={busy} onClick={() => archive.mutate()}>
                {archive.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Archive aria-hidden />
                )}
                {t('remove.archive')}
              </Button>
            </section>
          )}
          <section className="border-destructive/40 grid gap-3 rounded-xl border p-4">
            <p className="text-sm">
              {!mayDelete
                ? t('remove.adminOnly')
                : inUse
                  ? t('remove.deleteInUseHint')
                  : t('remove.deleteHint')}
            </p>
            {mayDelete && inUse && (
              <CheckboxField
                label={t('remove.understood')}
                checked={understood}
                disabled={busy}
                onChange={(e) => setUnderstood(e.target.checked)}
              />
            )}
            {mayDelete && (
              <Button
                variant="destructive"
                disabled={busy || (inUse && !understood)}
                onClick={() => del.mutate()}
              >
                {del.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Trash2 aria-hidden />
                )}
                {t('remove.delete')}
              </Button>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </>
  );
}
