import { type Browser, expect, type Page, test } from '@playwright/test';
import { ADMIN, call, createCourse, gotoReady, loginApi, signInBrowser, uid } from './support';

/**
 * A certificate template made from a PDF: upload → click the text → connect the field → save →
 * reload. It runs the real pdf.js in a real browser, so it also guards the way chosen text is taken
 * out of the page (docs/DECISIONS.md): that part depends on the pinned pdf.js version.
 */
const PAGE = { width: 297, height: 210 };

/** Every text at its own place, in mm from the top left corner. */
const TEXTS = [
  { text: 'SERTIFIKAT', x: 100, y: 30, size: 34 },
  { text: 'Ism Familiya', x: 100, y: 80, size: 28 },
  { text: 'Kurs nomi', x: 100, y: 110, size: 20 },
  { text: 'Sana:', x: 20, y: 170, size: 12 },
  { text: '01.01.2026', x: 34, y: 170, size: 12 },
  { text: 'A. Karimov', x: 120, y: 170, size: 12 },
  { text: '000123', x: 200, y: 170, size: 12 },
];

async function certificatePdf(browser: Browser): Promise<Buffer> {
  const page = await browser.newPage();
  await page.setContent(
    `<style>@page{size:${PAGE.width}mm ${PAGE.height}mm;margin:0}body{margin:0}
    div{position:absolute;white-space:nowrap;line-height:1;font-family:sans-serif}</style>` +
      TEXTS.map(
        (t) => `<div style="left:${t.x}mm;top:${t.y}mm;font-size:${t.size}pt">${t.text}</div>`,
      ).join(''),
  );
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await page.close();
  return pdf;
}

/** How many dark pixels the background has where a text of the PDF was. */
function ink(page: Page, text: string): Promise<number> {
  const t = TEXTS.find((x) => x.text === text)!;
  const box = { x: t.x - 1, y: t.y - 1, width: t.text.length * t.size * 0.15, height: t.size / 2 };
  return page.evaluate(
    async ({ box, size }) => {
      const el = document.querySelector('[data-testid=certificate-canvas]')!;
      const src = /url\("(.*)"\)/.exec(getComputedStyle(el).backgroundImage)![1]!;
      // The picture was just replaced by a newer one: -1 matches nothing, so a poll asks again.
      const file = await fetch(src).catch(() => null);
      if (!file) return -1;
      const bitmap = await createImageBitmap(await file.blob());
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      const s = bitmap.width / size.width;
      const { data } = ctx.getImageData(box.x * s, box.y * s, box.width * s, box.height * s);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! < 128) dark++;
      return dark;
    },
    { box, size: PAGE },
  );
}

test.describe('certificate template from a PDF @fullstack', () => {
  test.setTimeout(120_000);

  test('upload → click text → connect fields → save → reload', async ({
    page,
    context,
    browser,
    baseURL,
    request,
  }) => {
    const token = await loginApi(request, ADMIN);
    const course = await createCourse(request, token);
    await signInBrowser(context, baseURL!, ADMIN);
    await gotoReady(page, '/admin/certificates/new');
    const name = `E2E shablon ${uid('c').slice(-6)}`;
    await page.getByLabel('Shablon nomi').fill(name);
    await page.getByTestId('certificate-file').setInputFiles({
      name: 'sertifikat.pdf',
      mimeType: 'application/pdf',
      buffer: await certificatePdf(browser),
    });
    const row = (id: string) => page.locator(`[data-row="${id}"]`);
    const text = (t: string) => page.getByRole('button', { name: `Matn: ${t}`, exact: true });
    const choose = (id: string) =>
      row(id)
        .getByRole('button', { name: /sertifikatdan tanlash/ })
        .click();
    for (const t of TEXTS) await expect(text(t.text)).toBeVisible();
    for (const t of TEXTS) expect(await ink(page, t.text), t.text).toBeGreaterThan(50);

    // Suggested, but only used after a yes.
    await row('fullName').getByRole('button', { name: 'Ha, shu yerga' }).click();
    await row('issueDate').getByRole('button', { name: 'Ha, shu yerga' }).click();
    await expect(row('issueDate')).toContainText('Joylashgan');

    // Connected by a click on the text.
    await choose('courseTitle');
    await text('Kurs nomi').click();
    // A new own text has its own box: it is typed and dragged, and no text of the design is used.
    await page.getByRole('button', { name: "O'z matningizni qo'shish" }).click();
    await expect(row('text-t1')).toContainText('Joylashgan');
    await expect(text('A. Karimov')).toBeVisible();
    const box = page.locator('[data-field="text-t1"]');
    const from = (await box.boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y + from.height / 2 - 30, { steps: 4 });
    await page.mouse.up();
    expect((await box.boundingBox())!.y).toBeLessThan(from.y - 20);
    // It can still take the place of a text instead.
    await choose('text-t1');
    await text('A. Karimov').click();
    await expect(row('text-t1').getByLabel("O'z matningiz", { exact: true })).toHaveValue(
      'A. Karimov',
    );

    // The serial number brings its own box too.
    await row('serialNumber').getByRole('switch').check();
    await expect(row('serialNumber')).toContainText('Joylashgan');
    await expect(page.locator('[data-field="serialNumber"]')).toContainText('№ 00001');

    // Not everything required is placed: nothing is saved.
    await page.getByRole('button', { name: 'Saqlash', exact: true }).first().click();
    await expect(
      page.getByText('Saqlash uchun bularni tugating: Sertifikat raqami, QR kod').first(),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/new$/);

    await choose('certificateId');
    await text('000123').click();
    await choose('qrCode');
    const canvas = (await page.getByTestId('certificate-area').boundingBox())!;
    const mm = canvas.width / PAGE.width;
    await page.mouse.move(canvas.x + 250 * mm, canvas.y + 150 * mm);
    await page.mouse.down();
    await page.mouse.move(canvas.x + 280 * mm, canvas.y + 180 * mm, { steps: 4 });
    await page.mouse.up();
    await expect(row('qrCode')).toContainText('Joylashgan');

    // The chosen texts are gone from the design, the others are untouched.
    await expect.poll(() => ink(page, '000123')).toBe(0);
    for (const t of ['Ism Familiya', 'Kurs nomi', '01.01.2026', 'A. Karimov']) {
      expect(await ink(page, t), t).toBe(0);
    }
    const title = await ink(page, 'SERTIFIKAT');
    expect(title).toBeGreaterThan(50);

    // Switched off, a field gives its text back; switched on, it takes the place again.
    await row('courseTitle').getByRole('switch').uncheck();
    await expect.poll(() => ink(page, 'Kurs nomi')).toBeGreaterThan(50);
    expect(await ink(page, 'Ism Familiya')).toBe(0);
    await row('courseTitle').getByRole('switch').check();
    await expect.poll(() => ink(page, 'Kurs nomi')).toBe(0);

    await page.getByRole('checkbox', { name: course.title }).check();
    await page.getByRole('button', { name: 'Saqlash', exact: true }).first().click();
    await expect(page).not.toHaveURL(/\/new$/);

    const { items } = await call(request, 'GET', '/admin/certificate-templates?pageSize=100', {
      token,
    }).then((b) => (Array.isArray(b) ? { items: b } : b));
    const saved = items.find((t: { name: string }) => t.name === name);
    expect(saved.courseIds).toEqual([course.id]);
    expect(saved.layout.page.width).toBeCloseTo(PAGE.width, 0);
    expect(saved.layout.page.height).toBeCloseTo(PAGE.height, 0);
    expect(saved.layout.fields.map((f: { key: string }) => f.key).sort()).toEqual([
      'certificateId',
      'courseTitle',
      'fullName',
      'issueDate',
      'qrCode',
      'serialNumber',
      'text',
    ]);
    expect(saved.html).toContain('{{fullName}}');
    expect(saved.html).toContain('A. Karimov');

    // Opened again: everything is in place, and the PDF's other texts can still be chosen.
    await gotoReady(page, `/admin/certificates/${saved.id}`);
    await expect(text('SERTIFIKAT')).toBeVisible();
    await expect(text('Ism Familiya')).toHaveCount(0);
    for (const id of ['fullName', 'courseTitle', 'certificateId', 'qrCode', 'text-t1']) {
      await expect(row(id)).toContainText('Joylashgan');
    }
    expect(await ink(page, 'Ism Familiya')).toBe(0);
    expect(Math.abs((await ink(page, 'SERTIFIKAT')) - title)).toBeLessThan(title * 0.02);

    // On a phone the form is below the certificate and nothing sticks out.
    await page.setViewportSize({ width: 375, height: 812 });
    const widths = () =>
      page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    await expect.poll(async () => (await widths())[0]).toBeLessThanOrEqual(375);

    await call(request, 'DELETE', `/admin/certificate-templates/${saved.id}`, { token });
    await call(request, 'DELETE', `/admin/courses/${course.id}`, { token });
  });
});
