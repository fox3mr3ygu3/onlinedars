'use client';

import {
  certificateTemplateInputSchema,
  certificateVerifyPath,
  formatCertificateSerial,
} from '@onlinedars/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Plus, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listCourses } from '@/lib/api/admin/content';
import { certificateTemplatesApi } from '@/lib/api/admin/management';
import type { AdminCertificateTemplate } from '@/lib/api/admin/types';
import { cn } from '@/lib/utils';
import { ConfirmButton, FileUploadField } from '../common/controls';
import { formatDate } from '../common/format';
import { useApiErrorMessage, useValidationMessage } from '../common/useApiErrorMessage';
import {
  Badge,
  CheckboxField,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  NativeSelect,
  PageHeader,
  Section,
  TableWrap,
  Textarea,
} from '../common/ui';
import {
  CERTIFICATE_PLACEHOLDERS,
  DEFAULT_CERTIFICATE_BACKGROUND,
  DEFAULT_CERTIFICATE_HTML,
  SAMPLE_QR_CODE,
  missingPlaceholders,
  renderCertificatePreview,
} from './preview';
import { CertificateDesigner } from './CertificateDesigner';
import { layoutToSave, unfinishedRows } from './design';
import { useCertificateDesign } from './useCertificateDesign';

const KEY = ['admin', 'certificate-templates'] as const;

export function CertificateTemplatesList() {
  const t = useTranslations('admin');
  const q = useQuery({ queryKey: KEY, queryFn: certificateTemplatesApi.list });
  return (
    <>
      <PageHeader
        title={t('certificates.title')}
        actions={
          <>
            <ConfirmButton
              variant="outline"
              size="default"
              message={t('certificates.regenerate.confirm')}
              onConfirm={async () => {
                const { queued } = await certificateTemplatesApi.regenerateIssuedPdfs();
                toast.success(t('certificates.regenerate.done', { count: queued }));
              }}
            >
              <RefreshCw aria-hidden />
              {t('certificates.regenerate.button')}
            </ConfirmButton>
            <Button asChild>
              <Link href="/admin/certificates/new">
                <Plus aria-hidden />
                {t('certificates.new')}
              </Link>
            </Button>
          </>
        }
      />
      {q.isPending ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <th>{t('certificates.fields.name')}</th>
              <th>{t('certificates.design.usedBy')}</th>
              <th>{t('courses.fields.updatedAt')}</th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((tpl) => (
              <tr key={tpl.id}>
                <td>
                  <Link
                    href={`/admin/certificates/${tpl.id}`}
                    className="text-primary font-medium hover:underline"
                  >
                    {tpl.name}
                  </Link>{' '}
                  {tpl.isDefault && <Badge tone="success">{t('certificates.default')}</Badge>}
                </td>
                <td>{t('certificates.design.courseCount', { count: tpl.courseCount })}</td>
                <td>{formatDate(tpl.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}

export function CertificateTemplateEditor({ templateId }: { templateId?: string }) {
  const t = useTranslations('admin');
  const q = useQuery({
    queryKey: [...KEY, templateId],
    queryFn: () => certificateTemplatesApi.get(templateId as string),
    enabled: !!templateId,
  });
  if (templateId && q.isPending) return <LoadingState />;
  if (templateId && q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <>
      <PageHeader
        title={templateId ? t('certificates.editTitle') : t('certificates.new')}
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/admin/certificates">
              <ArrowLeft aria-hidden />
              {t('certificates.title')}
            </Link>
          </Button>
        }
      />
      <TemplateForm key={q.data?.id ?? 'new'} template={q.data} />
    </>
  );
}

function TemplateForm({ template }: { template?: AdminCertificateTemplate }) {
  const t = useTranslations('admin');
  const vmsg = useValidationMessage();
  const errMsg = useApiErrorMessage();
  const router = useRouter();
  const qc = useQueryClient();
  const [name, setName] = useState(template?.name ?? '');
  // Templates written as HTML before stay so; new ones start from a PDF.
  const [mode, setMode] = useState<'pdf' | 'html'>(template && !template.layout ? 'html' : 'pdf');
  const editor = useCertificateDesign(template);
  const [showMissing, setShowMissing] = useState(false);
  const [courseIds, setCourseIds] = useState<string[]>(template?.courseIds ?? []);
  const [html, setHtml] = useState(template?.html ?? DEFAULT_CERTIFICATE_HTML);
  const [bg, setBg] = useState(template?.backgroundImageUrl ?? '');
  const [isDefault, setIsDefault] = useState(template?.isDefault ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const deferredHtml = useDeferredValue(html);
  const defaultBg = useInlineImage(DEFAULT_CERTIFICATE_BACKGROUND);

  const sample = useMemo(
    () => ({
      fullName: t('certificates.sample.fullName'),
      courseTitle: t('certificates.sample.courseTitle'),
      startDate: formatDate(new Date(Date.now() - 14 * 86_400_000).toISOString()),
      issueDate: formatDate(new Date().toISOString()),
      hours: '72',
      certificateId: t('certificates.sample.certificateId'),
      serialNumber: formatCertificateSerial(1),
      verifyUrl: certificateVerifyPath(t('certificates.sample.certificateId')),
      qrCode: SAMPLE_QR_CODE,
      backgroundImageUrl: bg || defaultBg,
    }),
    [t, bg, defaultBg],
  );
  const preview = useMemo(
    () => renderCertificatePreview(deferredHtml, sample),
    [deferredHtml, sample],
  );
  const missing = missingPlaceholders(html);

  const isPdf = mode === 'pdf';
  const unfinished = isPdf && editor.background ? unfinishedRows(editor.design) : [];
  const unfinishedNames = [
    ...new Set(
      unfinished.map((r) =>
        r.key === 'text'
          ? t('certificates.design.ownText')
          : t(`certificates.design.fieldNames.${r.key}`),
      ),
    ),
  ].join(', ');

  const refuse = (issues: { path: PropertyKey[]; message: string }[]) => {
    const e: Record<string, string> = {};
    for (const i of issues) e[String(i.path[0])] ??= i.message;
    setErrors(e);
    toast.error(vmsg(issues[0]?.message) ?? t('common.invalid'));
  };

  const save = async () => {
    const input = {
      name: name.trim(),
      ...(isPdf ? { layout: layoutToSave(editor.design) } : { html, layout: null }),
      courseIds,
      backgroundImageUrl: (isPdf ? editor.background : bg) || null,
      isDefault,
    };
    setShowMissing(unfinished.length > 0);
    let parsed = certificateTemplateInputSchema.safeParse(input);
    if (!parsed.success) return refuse(parsed.error.issues);
    if (unfinished.length > 0) return;
    setErrors({});
    setBusy(true);
    try {
      if (isPdf) {
        // The background is uploaded only now, without the texts the fields took the place of.
        const design = await editor.upload();
        parsed = certificateTemplateInputSchema.safeParse({ ...input, ...design });
        if (!parsed.success) return refuse(parsed.error.issues);
      }
      if (template) {
        await certificateTemplatesApi.update(template.id, parsed.data);
        toast.success(t('common.saved'));
      } else {
        const created = await certificateTemplatesApi.create(parsed.data);
        toast.success(t('certificates.created'));
        router.push(`/admin/certificates/${created.id}`);
      }
      // Courses show their template too.
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const actions = (
    <div className="flex flex-wrap justify-end gap-2">
      {template && (
        <ConfirmButton
          onConfirm={async () => {
            await certificateTemplatesApi.remove(template.id);
            await qc.invalidateQueries({ queryKey: KEY });
            router.push('/admin/certificates');
          }}
        >
          {t('common.delete')}
        </ConfirmButton>
      )}
      <Button onClick={save} disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {t('common.save')}
      </Button>
    </div>
  );

  return (
    <div className={cn('grid gap-6', !isPdf && 'xl:grid-cols-[minmax(0,1fr)_22rem]')}>
      <div className="grid min-w-0 content-start gap-6">
        <Section>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('certificates.fields.name')} error={vmsg(errors.name)}>
              {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field label={t('certificates.design.mode')}>
              {(id) => (
                <NativeSelect
                  id={id}
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'pdf' | 'html')}
                >
                  <option value="pdf">{t('certificates.design.modePdf')}</option>
                  <option value="html">{t('certificates.design.modeHtml')}</option>
                </NativeSelect>
              )}
            </Field>
          </div>
        </Section>
        {isPdf ? (
          <CertificateDesigner
            design={editor.design}
            background={editor.background}
            source={editor.source}
            isOpening={editor.isOpening}
            sample={sample}
            error={editor.background ? undefined : vmsg(errors.backgroundImageUrl)}
            showMissing={showMissing}
            onDesign={editor.setDesign}
            onFile={editor.readFile}
          />
        ) : (
          <>
            <Section>
              <div className="grid gap-4">
                <FileUploadField
                  label={t('certificates.fields.backgroundImage')}
                  image
                  value={bg}
                  onChange={(u) => setBg(u ?? '')}
                />
                <div className="grid gap-1">
                  <p className="text-sm font-medium">{t('certificates.placeholders')}</p>
                  <p className="text-muted-foreground text-xs">
                    {t('certificates.placeholdersHint')}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {CERTIFICATE_PLACEHOLDERS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        className="bg-muted hover:bg-accent rounded px-2 py-0.5 font-mono text-xs"
                        onClick={() => void navigator.clipboard?.writeText(`{{${p}}}`)}
                      >
                        {`{{${p}}}`}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label={t('certificates.fields.html')} error={vmsg(errors.html)}>
                  {(id) => (
                    <Textarea
                      id={id}
                      spellCheck={false}
                      className="min-h-96 font-mono text-xs"
                      value={html}
                      onChange={(e) => setHtml(e.target.value)}
                    />
                  )}
                </Field>
                {missing.length > 0 && (
                  <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
                    {t('certificates.missing', {
                      list: missing.map((m) => `{{${m}}}`).join(', '),
                    })}
                  </p>
                )}
              </div>
            </Section>
            <Section title={t('certificates.preview')}>
              <CertificatePreviewFrame title={t('certificates.preview')} html={preview} />
            </Section>
          </>
        )}
      </div>
      <div className="grid content-start gap-6 xl:sticky xl:top-6 xl:self-start">
        <Section title={t('certificates.design.courses')}>
          <div className="grid gap-4">
            <CoursePicker templateId={template?.id} value={courseIds} onChange={setCourseIds} />
            {/* Set apart, so it does not read as one more course. */}
            <div className="border-border border-t pt-4">
              <CheckboxField
                label={t('certificates.fields.isDefault')}
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
            </div>
          </div>
        </Section>
        {unfinishedNames && (
          <p
            role={showMissing ? 'alert' : undefined}
            className={cn('text-sm sm:text-right', showMissing && 'text-destructive')}
          >
            {t('certificates.design.missingFields', { list: unfinishedNames })}
          </p>
        )}
        {actions}
      </div>
    </div>
  );
}

/** Puts the template on courses without opening each course's settings. */
function CoursePicker({
  templateId,
  value,
  onChange,
}: {
  templateId: string | undefined;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useTranslations('admin');
  const courses = useQuery({
    queryKey: ['admin', 'courses', 'certificate-picker'],
    queryFn: () => listCourses({ pageSize: 100 }),
  });
  const templates = useQuery({ queryKey: KEY, queryFn: certificateTemplatesApi.list });
  if (courses.isPending) return <LoadingState />;
  if (courses.error) return <ErrorState error={courses.error} onRetry={() => courses.refetch()} />;
  const otherTemplate = (id: string | null) =>
    id && id !== templateId ? templates.data?.find((x) => x.id === id)?.name : undefined;
  return (
    <fieldset className="grid gap-3">
      <legend className="text-muted-foreground mb-3 text-sm">
        {t('certificates.design.coursesHint')}
      </legend>
      {courses.data.items.length === 0 && (
        <p className="text-sm">{t('certificates.design.noCourses')}</p>
      )}
      <div className="grid max-h-80 gap-2 overflow-y-auto">
        {courses.data.items.map((c) => {
          const other = otherTemplate(c.certificateTemplateId);
          return (
            <CheckboxField
              key={c.id}
              label={c.title}
              hint={other && t('certificates.design.otherTemplate', { name: other })}
              checked={value.includes(c.id)}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, c.id] : value.filter((id) => id !== c.id))
              }
            />
          );
        })}
      </div>
    </fieldset>
  );
}

/** A4 landscape at 96 dpi: templates are laid out in mm for this page size. */
const PAGE_W = 1123;
const PAGE_H = 794;

/** Shows the template at its real page size, scaled down to the card's width. */
function CertificatePreviewFrame({ title, html }: { title: string; html: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const update = () => setScale(box.clientWidth / PAGE_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={boxRef}
      className="relative overflow-hidden rounded border bg-white"
      style={{ height: PAGE_H * scale }}
    >
      {/* sandbox without allow-scripts: template HTML can't run JS in the admin's origin */}
      <iframe
        title={title}
        sandbox=""
        srcDoc={html}
        scrolling="no"
        className="absolute left-0 top-0 origin-top-left border-0"
        style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})` }}
        data-testid="certificate-preview"
      />
    </div>
  );
}

/**
 * The image as a data URI: the sandboxed preview frame has an opaque origin, and some browsers
 * won't load linked images there. Empty until loaded (the preview then has no background).
 */
function useInlineImage(src: string): string {
  const [uri, setUri] = useState('');
  useEffect(() => {
    let alive = true;
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      )
      .then((data) => alive && setUri(data))
      .catch(() => alive && setUri(src));
    return () => {
      alive = false;
    };
  }, [src]);
  return uri;
}
