import { type CertificateLayout, MB, UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { loadPdfjs, PDF_ASSETS } from '@/lib/pdfjs';
import { drawPage } from './pdf-page';
import { groupText, type TextPiece } from './pdf-pieces';
import type { RemovedGlyphs } from './pdf-text';

type Page = CertificateLayout['page'];

export const CERTIFICATE_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export const CERTIFICATE_PDF_MAX_BYTES = 20 * MB;
export const CERTIFICATE_PDF_MAX_PAGES = 20;

/** 300 dpi on A4 landscape, so the printed certificate is sharp. */
const MAX_PIXELS = 3508;
const PAGE_LIMITS = { min: 50, max: 1200 };
const PT_TO_MM = 25.4 / 72;

/** Page size in mm, rounded; an unusual size is scaled into what the server accepts. */
export function toPageSize(width: number, height: number): Page {
  const { min, max } = PAGE_LIMITS;
  const shrink = Math.min(1, max / Math.max(width, height));
  const factor = Math.max(shrink, min / Math.min(width, height));
  const round = (n: number) => Math.round(n * factor * 10) / 10;
  return { width: round(width), height: round(height) };
}

/** A picture has no paper size: its longer side becomes the longer side of A4. */
export function imagePageSize(width: number, height: number): Page {
  const factor = 297 / Math.max(width, height);
  return toPageSize(width * factor, height * factor);
}

function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

/** Why a file was refused; the text is in `admin.certificates.design.fileErrors`. */
export class CertificateFileError extends Error {
  constructor(readonly code: 'size' | 'pages') {
    super(code);
  }
}

/** An open certificate PDF: its texts, and its page drawn without some of them. */
export interface CertificateSource {
  page: Page;
  pageCount: number;
  pieces: TextPiece[];
  draw(removed: RemovedGlyphs): Promise<File>;
  close(): void;
}

/**
 * Opens a PDF in the browser. It comes from outside, so pdf.js only draws it: scripts and forms in
 * it are never run, and its texts are used as plain text.
 */
export async function openCertificatePdf(
  data: ArrayBuffer,
  fileName: string,
): Promise<CertificateSource> {
  if (data.byteLength > CERTIFICATE_PDF_MAX_BYTES) throw new CertificateFileError('size');
  const lib = await loadPdfjs();
  const task = lib.getDocument({
    data,
    ...PDF_ASSETS,
    enableXfa: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > CERTIFICATE_PDF_MAX_PAGES) throw new CertificateFileError('pages');
    const pdfPage = await doc.getPage(1);
    const size = pdfPage.getViewport({ scale: 1 });
    const page = toPageSize(size.width * PT_TO_MM, size.height * PT_TO_MM);
    const layers = await doc.getOptionalContentConfig({ intent: 'print' });
    const canvas = newCanvas(1, 1);
    const scale = MAX_PIXELS / Math.max(size.width, size.height);
    const drawOn = (removed?: RemovedGlyphs) =>
      drawPage(pdfPage, lib.OPS, canvas, scale, removed, (group) => layers.isVisible(group));

    const text = await drawOn();
    const pieces = groupText(text.glyphs, page, page.width / (size.width * PT_TO_MM));
    // One drawing at a time: they share the canvas and the page's drawing steps.
    let queue: Promise<unknown> = Promise.resolve();
    return {
      page,
      pageCount: doc.numPages,
      pieces,
      draw: (removed) => {
        const next = queue
          .catch(() => undefined)
          .then(async () => {
            await drawOn(removed);
            return jpegFile(canvas, fileName);
          });
        queue = next;
        return next;
      },
      close: () => {
        void task.destroy();
      },
    };
  } catch (e) {
    void task.destroy();
    throw e;
  }
}

async function drawImage(file: File): Promise<{ canvas: HTMLCanvasElement; page: Page }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PIXELS / Math.max(bitmap.width, bitmap.height));
  const canvas = newCanvas(bitmap.width * scale, bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, page: imagePageSize(bitmap.width, bitmap.height) };
}

/** The best JPEG that fits the upload limit for images. */
async function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  for (const quality of [0.92, 0.85, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (blob && blob.size <= UPLOAD_MAX_BYTES.IMAGE) return blob;
  }
  throw new Error('The page is too large');
}

async function jpegFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  const name = fileName.replace(/\.[^.]+$/, '') || 'certificate';
  return new File([await toJpeg(canvas)], `${name}.jpg`, { type: 'image/jpeg' });
}

export interface CertificateFile {
  page: Page;
  /** The page as a picture, with all its text. */
  image: File;
  /** Only a PDF has texts to choose. */
  source: CertificateSource | null;
}

/** Reads the admin's certificate file in the browser: the first page of a PDF, or a JPG / PNG. */
export async function readCertificateFile(file: File): Promise<CertificateFile> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) {
    const { canvas, page } = await drawImage(file);
    return { page, image: await jpegFile(canvas, file.name), source: null };
  }
  if (file.size > CERTIFICATE_PDF_MAX_BYTES) throw new CertificateFileError('size');
  const source = await openCertificatePdf(await file.arrayBuffer(), file.name);
  return { page: source.page, image: await source.draw(new Map()), source };
}
