import { expect, type Page, test } from '@playwright/test';
import { baseHandlers, lesson, mockApi } from './mock-api';

/**
 * Lesson files open inside the platform: a real PDF is drawn by pdf.js in a real browser
 * (the API is mocked; access checks are covered by apps/api/test/media.e2e-spec.ts).
 */

/** A small valid PDF with `pages` pages. */
function makePdf(pages: number): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (let i = 0; i < pages; i++) {
    const text = `BT /F1 48 Tf 72 700 Td (Sahifa ${i + 1}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${5 + i * 2} 0 R ` +
        '/Resources << /Font << /F1 3 0 R >> >> >>',
      `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    );
  }
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const DOCUMENT = '/api/v1/media/materials/f1/document';

async function openLesson(page: Page, body: Buffer) {
  const file = {
    id: 'f1',
    type: 'FILE',
    title: 'Konspekt',
    content: null,
    fileUrl: 'https://files.test/api/v1/files/2026/12/a.pdf',
    mimeType: 'application/pdf',
    sizeBytes: body.length,
    videoUrl: null,
    videoStreamUrl: null,
    documentUrl: DOCUMENT,
    position: 0,
  };
  await mockApi(page, [
    ...baseHandlers,
    { method: 'GET', path: /^\/me\/lessons\/l2$/, body: { ...lesson, materials: [file] } },
    {
      method: 'POST',
      path: /^\/media\/session$/,
      body: { expiresAt: '2030-01-01T00:00:00.000Z', renewAfterSeconds: 600 },
    },
    {
      method: 'GET',
      path: /^\/media\/materials\/f1\/document\/status$/,
      body: { state: 'READY', kind: 'PDF' },
    },
  ]);
  await page.route(`**${DOCUMENT}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/pdf', body }),
  );
  await page.goto('/cabinet/courses/c1/lessons/l2');
}

test.describe('@smoke lesson file viewer', () => {
  test('a PDF is drawn in the page, with page buttons and full screen; nothing is downloaded', async ({
    page,
  }) => {
    let downloads = 0;
    page.on('download', () => downloads++);
    await openLesson(page, makePdf(12));

    const viewer = page.getByTestId('pdf-viewer');
    await expect(viewer).toHaveAttribute('data-pages', '12');
    const first = viewer.getByRole('img', { name: '1-sahifa', exact: true });
    await expect(first).toHaveAttribute('data-drawn', 'true');
    // Really drawn: the canvas holds dark text pixels, not just a white page.
    const dark = await first.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! < 100 && data[i + 3]! > 0) n++;
      return n;
    });
    expect(dark).toBeGreaterThan(100);

    // Far pages are not drawn until they come near.
    await expect(viewer.getByRole('img', { name: '12-sahifa' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Keyingi sahifa' }).click();
    await expect(page.getByTestId('pdf-page')).toHaveText('2 / 12');

    await page.getByRole('button', { name: "To'liq ekran", exact: true }).click();
    const box = await page.getByTestId('document-body').boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width: page.viewportSize()!.width });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('document-body')).toHaveAttribute('data-expanded', 'false');

    // The page itself never scrolls sideways (phones).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(downloads).toBe(0);
  });

  test('a broken PDF shows a message with the download link', async ({ page }) => {
    await openLesson(page, Buffer.from('not a pdf'));
    const alert = page.getByTestId('document').getByRole('alert');
    await expect(alert).toContainText("ochib bo'lmadi");
    await expect(alert.getByRole('link', { name: 'Yuklab olish' })).toBeVisible();
  });
});
