import { expect, test } from '@playwright/test';
import {
  addPractice,
  addQuestion,
  ADMIN,
  call,
  completeTest,
  CONTENT_MANAGER,
  createCourse,
  createLesson,
  createModule,
  createStudent,
  enableTest,
  gotoReady,
  grantAccess,
  itemsOf,
  loginApi,
  signInBrowser,
} from './support';

/**
 * Optional tests and a growing course, in the UI against the real API: lessons are published with
 * a checkbox, a course goes live while some lessons are drafts, and the student has to finish the
 * test at the end of a module before the next one opens.
 */
test.describe('optional tests @fullstack', () => {
  test.setTimeout(120_000);

  test('publish with a checkbox, next to a draft; then add a lesson to the live course', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const token = await loginApi(request, CONTENT_MANAGER);
    const course = await createCourse(request, token);
    const mod = await createModule(request, token, course.id);
    await createLesson(request, token, mod.id, 'Tayyor dars');
    await createLesson(request, token, mod.id, 'Qoralama dars');
    const publicLessons = async () => {
      const c = await call(request, 'GET', `/courses/${course.slug}`);
      return c.modules.flatMap((m: { lessons: { title: string }[] }) =>
        m.lessons.map((l) => l.title),
      );
    };

    await signInBrowser(context, baseURL!, CONTENT_MANAGER);
    await gotoReady(page, `/admin/courses/${course.id}/modules`);
    const ready = page.getByRole('checkbox', { name: 'Nashr qilingan: Tayyor dars' });
    await ready.click();
    await expect(ready).toBeChecked();
    await expect(page.getByText('1 ta dars nashr qilindi')).toBeVisible();

    await gotoReady(page, `/admin/courses/${course.id}`);
    await page.getByRole('button', { name: 'Nashr qilish', exact: true }).click();
    await expect(page.getByText("Kurs holati o'zgartirildi")).toBeVisible();
    expect(await publicLessons()).toEqual(['Tayyor dars']);

    // A lesson added now is a draft until its own checkbox is ticked.
    await gotoReady(page, `/admin/courses/${course.id}/modules`);
    const input = page.getByPlaceholder("Yangi dars nomi, so'ng Enter");
    await input.fill('Yangi dars');
    await input.press('Enter');
    const box = page.getByRole('checkbox', { name: 'Nashr qilingan: Yangi dars' });
    await expect(box).not.toBeChecked();
    expect(await publicLessons()).toEqual(['Tayyor dars']);
    await box.click();
    await expect(box).toBeChecked();
    await expect.poll(publicLessons).toEqual(['Tayyor dars', 'Yangi dars']);
  });

  test('the test at the end of a module opens the next module', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const admin = await loginApi(request, ADMIN);
    const course = await createCourse(request, admin);
    const m1 = await createModule(request, admin, course.id);
    const m2 = await createModule(request, admin, course.id);
    for (const [moduleId, title] of [
      [m1.id, 'E2E dars 1'],
      [m2.id, 'E2E dars 2'],
    ] as const) {
      const lesson = await createLesson(request, admin, moduleId, title);
      await call(request, 'POST', `/admin/lessons/${lesson.id}/publish`, { token: admin });
    }
    const practiceIds = await completeTest(request, admin, m1.id, 'modules');
    await enableTest(request, admin, 'modules', m1.id);
    await call(request, 'POST', `/admin/courses/${course.id}/status`, {
      token: admin,
      data: { status: 'PUBLISHED' },
    });
    const student = await createStudent(request, "O'quvchi");
    await grantAccess(request, student.token, course.id);

    await signInBrowser(context, baseURL!, student);
    await gotoReady(page, `/cabinet/courses/${course.id}`);
    const testRow = page.getByTestId(`module-test-${m1.id}`);
    await expect(testRow).toHaveAttribute('data-status', 'locked');

    // No test after the lesson: viewing it completes it, and the module test comes next.
    await page.getByRole('link', { name: /E2E dars 1/ }).click();
    await page.getByRole('link', { name: 'Modul testi' }).click({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Modul yakunidagi test' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Keyingi dars' })).toHaveCount(0);

    for (const id of practiceIds.slice(1)) {
      await call(request, 'POST', `/me/practices/${id}/attempts`, {
        token: student.token,
        data: { answers: [] },
        expect: 201,
      });
    }
    // The last one in the UI.
    await page.getByTestId(`practice-${practiceIds[0]}`).getByRole('link').first().click();
    await page.getByLabel("To'g'ri", { exact: true }).check();
    await page
      .getByRole('button', { name: /-savolga o'tish|6/ })
      .last()
      .click();
    await page.getByRole('button', { name: 'Javoblarni topshirish' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ha, topshirish' }).click();
    await expect(page.getByText('Modul testi tugatildi!')).toBeVisible();
    await page.getByRole('link', { name: 'Modul testiga qaytish' }).last().click();
    await page.getByRole('link', { name: 'Keyingi dars' }).click();
    await expect(page.getByRole('heading', { name: 'E2E dars 2' })).toBeVisible();

    const tree = await call(request, 'GET', `/me/courses/${course.id}`, { token: student.token });
    expect(itemsOf(tree.modules)[1]).toMatchObject({ isLocked: false });
  });

  test('after 3 failed tries the lesson has to be watched again', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const admin = await loginApi(request, ADMIN);
    const course = await createCourse(request, admin);
    const mod = await createModule(request, admin, course.id);
    const lesson = await createLesson(request, admin, mod.id, 'E2E urinishlar');
    const practice = await addPractice(request, admin, lesson.id, 1, 'lessons', 70);
    await addQuestion(request, admin, practice.id, 1);
    await enableTest(request, admin, 'lessons', lesson.id);
    await call(request, 'POST', `/admin/lessons/${lesson.id}/publish`, { token: admin });
    await call(request, 'POST', `/admin/courses/${course.id}/status`, {
      token: admin,
      data: { status: 'PUBLISHED' },
    });
    const student = await createStudent(request, "O'quvchi");
    await grantAccess(request, student.token, course.id);

    await signInBrowser(context, baseURL!, student);
    await gotoReady(page, `/cabinet/courses/${course.id}/lessons/${lesson.id}`);
    const card = page.getByTestId(`practice-${practice.id}`);
    await expect(card).toHaveAttribute('data-locked', 'true');
    // Viewed by itself after a few seconds (the lesson has no length, so no minimum time).
    await expect(card).toHaveAttribute('data-locked', 'false', { timeout: 20_000 });
    await expect(card).toContainText('Qolgan urinishlar: 3');

    await card.getByRole('link').first().click();
    for (const left of [2, 1, 0]) {
      await page.getByLabel("Noto'g'ri", { exact: true }).check();
      await page.getByRole('button', { name: 'Javoblarni topshirish' }).click();
      if (left === 0) break;
      await expect(page.getByText(/To'g'ri javoblar testdan o'tganingizda/)).toBeVisible();
      await expect(page.locator('[data-review]')).toHaveCount(0);
      await expect(page.getByText(`Qolgan urinishlar: ${left}`)).toBeVisible();
      await page.getByRole('button', { name: 'Qayta urinish' }).click();
    }
    await expect(page.getByText(/Darsni qayta ko'ring/)).toBeVisible();
    await expect(page.locator('[data-review="correct"]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Qayta urinish' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Darsga qaytish' }).last().click();
    await expect(page.getByText(/Testdagi urinishlar tugadi/)).toBeVisible();
    await expect(card).toHaveAttribute('data-locked', 'true');
    await expect(card).toHaveAttribute('data-locked', 'false', { timeout: 20_000 });
    await expect(card).toContainText('Qolgan urinishlar: 3');

    await card.getByRole('link').first().click();
    await page.getByLabel("To'g'ri", { exact: true }).check();
    await page.getByRole('button', { name: 'Javoblarni topshirish' }).click();
    await expect(page.getByText('Dars tugatildi!')).toBeVisible();
  });
});
