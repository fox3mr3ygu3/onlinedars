import { type CertificateLayout, UPLOAD_MAX_BYTES } from '@onlinedars/shared';
import { loadPdfjs, PDF_ASSETS } from '@/lib/pdfjs';

type Page = CertificateLayout['page'];

export const CERTIFICATE_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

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

async function drawPdf(file: File): Promise<{ canvas: HTMLCanvasElement; page: Page }> {
  const lib = await loadPdfjs();
  const task = lib.getDocument({ data: await file.arrayBuffer(), ...PDF_ASSETS });
  try {
    const page = await (await task.promise).getPage(1);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: MAX_PIXELS / Math.max(size.width, size.height) });
    const canvas = newCanvas(viewport.width, viewport.height);
    await page.render({ canvas, viewport, intent: 'print' }).promise;
    return { canvas, page: toPageSize(size.width * PT_TO_MM, size.height * PT_TO_MM) };
  } finally {
    void task.destroy();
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

/**
 * Turns the admin's certificate file into the picture the platform prints on: the first page of a
 * PDF, or a JPG / PNG. Runs in the browser; only the picture is uploaded.
 */
export async function readCertificateFile(file: File): Promise<{ image: File; page: Page }> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const { canvas, page } = await (isPdf ? drawPdf(file) : drawImage(file));
  const blob = await toJpeg(canvas);
  const name = file.name.replace(/\.[^.]+$/, '') || 'certificate';
  return { image: new File([blob], `${name}.jpg`, { type: 'image/jpeg' }), page };
}
