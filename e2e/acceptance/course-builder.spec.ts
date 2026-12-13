/**
 * One-page course builder (admin → course → Program): modules by typing, files → lessons, and
 * lessons dragged between modules with real mouse movements.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { CONTENT_MANAGER, call, gotoReady, loginApi, signInBrowser, uid } from './support';

const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.alloc(64, 7),
]);

async function drag(page: Page, from: Locator, to: Locator) {
  await from.hover();
  await page.mouse.down();
  const box = (await to.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y - 10, { steps: 8 });
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.up();
}

test.describe('course builder @fullstack', () => {
  test('modules, files as lessons, dragging lessons between modules', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const token = await loginApi(request, CONTENT_MANAGER);
    const course = await call(request, 'POST', '/admin/courses', {
      token,
      data: { slug: uid('builder'), title: 'E2E builder kurs' },
      expect: 201,
    });
    // Tall enough to see both modules: mouse coordinates must be on screen.
    await page.setViewportSize({ width: 1280, height: 1400 });
    await signInBrowser(context, baseURL!, CONTENT_MANAGER);
    await gotoReady(page, `/admin/courses/${course.id}/modules`);

    const newModule = page.getByPlaceholder("Yangi modul nomi, so'ng Enter");
    const rows = page.getByTestId('module-row');
    for (const [i, name] of ['Birinchi', 'Ikkinchi'].entries()) {
      await newModule.fill(name);
      await newModule.press('Enter');
      await expect(rows).toHaveCount(i + 1);
    }

    await rows
      .nth(0)
      .getByTestId('lesson-files-input')
      .setInputFiles([
        { name: '2. Asoslar.mp4', mimeType: 'video/mp4', buffer: MP4 },
        { name: '01 - Kirish.mp4', mimeType: 'video/mp4', buffer: MP4 },
      ]);
    await expect(rows.nth(0).getByTestId('lesson-uploads')).toContainText('2 tadan 2 tasi tayyor');

    const titles = async (moduleIndex: number) => {
      const list = await call(request, 'GET', `/admin/courses/${course.id}/modules`, { token });
      return list.items[moduleIndex].lessons.map((l: { title: string }) => l.title);
    };
    expect(await titles(0)).toEqual(['Kirish', 'Asoslar']);

    // Onto an empty module, then onto a lesson (goes before it).
    const grip = (title: string) =>
      page.getByRole('button', { name: new RegExp(`^Sudrab.*: ${title}$`) });
    await drag(page, grip('Asoslar'), rows.nth(1).getByText('Ikkinchi', { exact: true }));
    await expect(rows.nth(1).getByRole('link', { name: /Asoslar/ })).toBeVisible();
    await expect.poll(() => titles(1)).toEqual(['Asoslar']);

    await drag(page, grip('Kirish'), rows.nth(1).getByRole('link', { name: /Asoslar/ }));
    await expect.poll(() => titles(1)).toEqual(['Kirish', 'Asoslar']);
    expect(await titles(0)).toEqual([]);

    // A PDF, and slides whose type the browser does not know, become lessons too.
    await rows
      .nth(0)
      .getByTestId('lesson-files-input')
      .setInputFiles([
        { name: '1. Konspekt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
        { name: '2. Slaydlar.pptx', mimeType: '', buffer: Buffer.from('PK\x03\x04 slides') },
      ]);
    await expect.poll(() => titles(0)).toEqual(['Konspekt', 'Slaydlar']);

    // The video and the 4 practices moved with the lesson.
    const modules = await call(request, 'GET', `/admin/courses/${course.id}/modules`, { token });
    const lesson = await call(request, 'GET', `/admin/lessons/${modules.items[1].lessons[0].id}`, {
      token,
    });
    expect(lesson.practices).toHaveLength(4);
    expect(lesson.materials).toMatchObject([{ type: 'VIDEO' }]);
    const slides = await call(request, 'GET', `/admin/lessons/${modules.items[0].lessons[1].id}`, {
      token,
    });
    expect(slides.materials).toMatchObject([{ type: 'FILE', title: '2. Slaydlar.pptx' }]);

    await call(request, 'DELETE', `/admin/courses/${course.id}`, { token });
  });
});
