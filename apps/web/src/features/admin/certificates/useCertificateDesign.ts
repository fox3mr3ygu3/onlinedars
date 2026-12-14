import { type CertificateLayout, UploadPurpose } from '@onlinedars/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uploadFile } from '@/lib/api/admin/content';
import type { AdminCertificateTemplate } from '@/lib/api/admin/types';
import {
  type CertificateSource,
  openCertificatePdf,
  readCertificateFile,
} from './certificate-file';
import { type CertificateDesign, layoutToSave, newDesign, withNewFile } from './design';
import { removedGlyphs } from './pdf-pieces';

const removedKey = (layout: CertificateLayout) =>
  JSON.stringify(
    layout.fields.flatMap((f) => f.from ?? []).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  );

/**
 * The state of the PDF editor: the fields, the opened PDF, and the background without the texts
 * the fields took the place of. Nothing is uploaded before the template is saved.
 */
export function useCertificateDesign(template: AdminCertificateTemplate | undefined) {
  const [design, setDesign] = useState<CertificateDesign>(() => newDesign(template?.layout));
  const [source, setSource] = useState<CertificateSource | null>(null);
  const [isOpening, setIsOpening] = useState(!!template?.layout?.pdfUrl);
  /** Address of the picture on the screen: the saved one, or one made in the browser. */
  const [background, setBackground] = useState(
    template?.layout ? (template.backgroundImageUrl ?? '') : '',
  );
  const picked = useRef<{ image: File; pdf: File | null } | null>(null);
  const saved = useRef({
    url: template?.layout ? (template.backgroundImageUrl ?? '') : '',
    pdfUrl: template?.layout?.pdfUrl,
    key: template?.layout ? removedKey(template.layout) : '[]',
  });
  const key = useMemo(() => removedKey(design.layout), [design.layout]);
  const shownKey = useRef(saved.current.key);

  const show = useCallback((image: File) => {
    const url = URL.createObjectURL(image);
    setBackground((old) => {
      if (old.startsWith('blob:')) URL.revokeObjectURL(old);
      return url;
    });
  }, []);

  // A saved template: open its PDF again, so other text can be chosen.
  const pdfUrl = template?.layout?.pdfUrl;
  useEffect(() => {
    if (!pdfUrl || picked.current || pdfUrl !== saved.current.pdfUrl) return;
    let stopped = false;
    let opened: CertificateSource | null = null;
    void (async () => {
      try {
        const res = await fetch(pdfUrl);
        if (!res.ok) throw new Error(String(res.status));
        opened = await openCertificatePdf(await res.arrayBuffer(), 'certificate.pdf');
        if (stopped || picked.current) opened.close();
        else setSource(opened);
      } catch {
        // The template still works; only choosing other text needs the file again.
      } finally {
        if (!stopped) setIsOpening(false);
      }
    })();
    return () => {
      stopped = true;
      opened?.close();
    };
  }, [pdfUrl]);

  // Text chosen or given back: draw the page again.
  useEffect(() => {
    if (!source || key === shownKey.current) return;
    let stopped = false;
    void source.draw(removedGlyphs(design.layout.fields)).then(
      (image) => {
        if (stopped) return;
        shownKey.current = key;
        show(image);
      },
      () => undefined,
    );
    return () => {
      stopped = true;
    };
    // The key says all that matters about the fields here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, key, show]);

  const readFile = async (file: File) => {
    const read = await readCertificateFile(file);
    const next = withNewFile(design, source?.pieces ?? [], read.source?.pieces ?? [], read.page);
    source?.close();
    picked.current = { image: read.image, pdf: read.source ? file : null };
    // The new picture still has all its text.
    shownKey.current = '[]';
    show(read.image);
    setSource(read.source);
    setIsOpening(false);
    setDesign(next);
    return read;
  };

  /** Uploads what changed and returns the template's layout and background. */
  const upload = async (): Promise<{ layout: CertificateLayout; backgroundImageUrl: string }> => {
    const layout = layoutToSave(design);
    const file = picked.current;
    if (file || (source && key !== saved.current.key)) {
      const image = source ? await source.draw(removedGlyphs(layout.fields)) : file!.image;
      const { url } = await uploadFile(image, UploadPurpose.IMAGE);
      const pdf = file?.pdf ? await uploadFile(file.pdf, UploadPurpose.FILE) : null;
      saved.current = { url, pdfUrl: file ? pdf?.url : saved.current.pdfUrl, key };
      picked.current = null;
    }
    const { pdfUrl: _old, ...rest } = layout;
    return {
      layout: { ...rest, ...(saved.current.pdfUrl && { pdfUrl: saved.current.pdfUrl }) },
      backgroundImageUrl: saved.current.url,
    };
  };

  return { design, setDesign, source, isOpening, background, readFile, upload };
}
