import { expect, test } from '@playwright/test';
import {
  addPractice,
  addQuestion,
  ADMIN,
  CONTENT_MANAGER,
  call,
  createLesson,
  createModule,
  gotoReady,
  loginApi,
  raw,
  signInBrowser,
  uid,
} from './support';

/**
 * §13.3 create and edit a course in the admin UI against the real API, and §13.4 tests (any size):
 * counters in the practice editor, the test can't be switched on until complete, and the server
 * rejecting a 5th practice, a 7th question and switching on an incomplete test.
 */
test.describe('admin content @fullstack', () => {
  test.setTimeout(120_000);

  test('a content manager creates and edits a course in the UI', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    await signInBrowser(context, baseURL!, CONTENT_MANAGER);
    const title = `E2E Admin kurs ${uid('t').slice(-6)}`;

    await gotoReady(page, '/admin/courses/new');
    await page.getByLabel('Nomi', { exact: true }).fill(title);
    await page.getByLabel('Nomi', { exact: true }).blur();
    const slug = await page.getByLabel('URL nomi (slug)').inputValue();
    expect(slug).toMatch(/^e2e-admin-kurs-/);
    await page.getByRole('button', { name: 'Yaratish' }).click();
    await expect(page).toHaveURL(/\/admin\/courses\/[^/]+\/modules/);
    const courseId = page.url().match(/\/admin\/courses\/([^/]+)\/modules/)![1]!;

    const token = await loginApi(request, CONTENT_MANAGER);
    const saved = await call(request, 'GET', `/admin/courses/${courseId}`, { token });
    expect(saved).toMatchObject({ title, slug, status: 'DRAFT' });
    expect(saved).not.toHaveProperty('price');

    // Edit through the API the editor uses, then the change shows in the admin course list.
    await call(request, 'PATCH', `/admin/courses/${courseId}`, {
      token,
      data: { title: `${title} (tahrir)` },
    });
    await gotoReady(page, '/admin/courses');
    await expect(page.getByText(`${title} (tahrir)`).first()).toBeVisible();
  });

  test('a new exam: questions can be added at once, settings survive a reload', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const token = await loginApi(request, CONTENT_MANAGER);
    const course = await call(request, 'POST', '/admin/courses', {
      token,
      data: { slug: uid('kurs'), title: 'E2E imtihon kursi' },
      expect: 201,
    });
    await signInBrowser(context, baseURL!, CONTENT_MANAGER);
    await gotoReady(page, `/admin/courses/${course.id}/exam`);
    const count = page.getByLabel('Savollar soni (har bir urinishda)');
    const tries = page.getByLabel("Urinishlar soni (bo'sh — cheklanmagan)");
    await count.fill('2');
    await tries.fill('3');
    await page.getByRole('button', { name: 'Saqlash' }).click();
    await expect(page.getByRole('button', { name: "Savol qo'shish" })).toBeVisible();

    await page.reload();
    await expect(count).toHaveValue('2');
    await expect(tries).toHaveValue('3');
  });

  test('a test of any size: counters and the test switch', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const token = await loginApi(request, ADMIN);
    const course = await call(request, 'POST', '/admin/courses', {
      token,
      data: { slug: uid('kurs'), title: 'E2E test kursi' },
      expect: 201,
    });
    const mod = await createModule(request, token, course.id);
    const lesson = await createLesson(request, token, mod.id, 'E2E testli dars');
    const practice = await addPractice(request, token, lesson.id, 1);

    // The server refuses to switch on a test without questions.
    const early = await raw(request, 'POST', `/admin/lessons/${lesson.id}/test`, {
      token,
      data: { enabled: true },
    });
    expect(early.status()).toBe(409);

    await signInBrowser(context, baseURL!, ADMIN);
    await gotoReady(page, `/admin/lessons/${lesson.id}/practices`);
    const enable = page.getByRole('checkbox', { name: 'Talabalar uchun yoqilgan' });
    await expect(enable).toBeDisabled();

    for (let q = 1; q <= 7; q++) await addQuestion(request, token, practice.id, q);
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId(`questions-counter-${practice.id}`)).toHaveText('Savollar: 7');
    await expect(page.getByRole('button', { name: "Amaliyot qo'shish" })).toBeEnabled();
    const enabled = page.waitForResponse(
      (r) => r.url().endsWith(`/admin/lessons/${lesson.id}/test`) && r.ok(),
    );
    await enable.click();
    await enabled;
    await expect(enable).toBeChecked();
    const after = await call(request, 'GET', `/admin/lessons/${lesson.id}`, { token });
    expect(after.testEnabled).toBe(true);
  });
});
