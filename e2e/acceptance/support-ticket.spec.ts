import { expect, test } from '@playwright/test';
import { ADMIN, createStudent, gotoReady, raw, signInBrowser } from './support';

/** A 1×1 PNG, enough to pass the server's type check. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * "Report a problem": a student reports a bug with a screenshot from the page they were on, an
 * admin sees it in the support inbox with the screenshot and the page, answers, and the student
 * reads the answer in "My reports" (and in the notifications).
 */
test.describe('support tickets @fullstack', () => {
  test.setTimeout(120_000);

  test('student reports a bug → admin answers → student reads the answer', async ({
    page,
    context,
    baseURL,
    browser,
    request,
  }) => {
    const student = await createStudent(request, 'Murojaat');
    const subject = `Video ochilmayapti ${Date.now().toString(36)}`;

    // ── student: from the header button, on the courses page ──
    await signInBrowser(context, baseURL!, student);
    await gotoReady(page, '/cabinet/courses');
    await page.getByTestId('report-problem').click();
    await expect(page).toHaveURL(/\/cabinet\/support\/new\?from=%2Fcabinet%2Fcourses/);

    await page.getByLabel('Qisqacha mavzu').fill(subject);
    await page.getByLabel('Nima qildingiz? (bosqichlar)').fill('1. Kursni ochdim\n2. Play');
    await page.getByLabel("Nima bo'lishini kutgandingiz?").fill('Video ijro etiladi');
    await page.getByLabel("Aslida nima bo'ldi?").fill('Qora ekran chiqdi');
    await page
      .getByTestId('support-screenshot-input')
      .setInputFiles({ name: 'xato.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Yuborish' }).click();

    // Wait for the ticket page itself (the form URL also ends in /support/new?from=…).
    await expect(page).toHaveURL(/\/cabinet\/support\/(?!new\b)[a-z0-9]+$/);
    const ticketId = new URL(page.url()).pathname.split('/').pop()!;
    await expect(page.getByRole('heading', { name: subject })).toBeVisible();
    await expect(page.getByTestId('support-screenshot')).toBeVisible();
    await expect(page.getByText('Yangi', { exact: true })).toBeVisible();

    // Another student cannot read it.
    const other = await createStudent(request, 'Begona');
    const res = await raw(request, 'GET', `/me/support/tickets/${ticketId}`, {
      token: other.token,
    });
    expect(res.status()).toBe(404);

    // ── admin: the inbox shows it; answer and see the context ──
    const adminContext = await browser.newContext({ baseURL });
    const adminPage = await adminContext.newPage();
    await signInBrowser(adminContext, baseURL!, ADMIN);
    await gotoReady(adminPage, '/admin/support');
    // The menu is rendered twice (sidebar + mobile drawer): check the one on screen.
    await expect(
      adminPage.getByTestId('support-open-count').filter({ visible: true }),
    ).toBeVisible();
    await adminPage.getByPlaceholder('№, mavzu, talaba yoki login').fill(subject);
    await adminPage.getByRole('link', { name: new RegExp(subject) }).click();
    await expect(adminPage.getByText('Qora ekran chiqdi')).toBeVisible();
    await expect(adminPage.getByText(/\/cabinet\/courses$/)).toBeVisible();
    await expect(adminPage.getByTestId('support-screenshot')).toBeVisible();

    const replied = adminPage.waitForResponse(
      (r) => r.url().includes(`/admin/support/tickets/${ticketId}/messages`) && r.ok(),
    );
    await adminPage.getByLabel('Javob yozish').fill("Brauzerni yangilab ko'ring, iltimos");
    await adminPage.getByRole('button', { name: 'Javob yuborish' }).click();
    await replied;
    await expect(adminPage.getByText("Ko'rib chiqilmoqda").first()).toBeVisible();
    await adminContext.close();

    // ── student: the answer is there, and a notification links to it ──
    await gotoReady(page, `/cabinet/support/${ticketId}`);
    await expect(page.getByText("Brauzerni yangilab ko'ring, iltimos")).toBeVisible();
    await page.getByLabel('Javob yozish').fill('Yangiladim, endi ishlayapti');
    await page.getByRole('button', { name: 'Yuborish' }).click();
    await expect(page.getByText('Yangiladim, endi ishlayapti')).toBeVisible();

    await gotoReady(page, '/cabinet/notifications');
    await page.getByRole('link', { name: 'Murojaatni ochish' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/cabinet/support/${ticketId}$`));
  });

  test('signed out: "can\'t sign in" from the sign-in page', async ({ page }) => {
    await gotoReady(page, '/login');
    await page.getByRole('link', { name: 'Kira olmayapsizmi? Administratorga yozing' }).click();
    await expect(page).toHaveURL(/\/password-help$/);
    await page.getByLabel('Login, email yoki telefon').fill(`nobody.${Date.now()}`);
    await page.getByLabel('Telefon yoki Telegram').fill('@nobody');
    await page.getByRole('button', { name: "So'rov yuborish" }).click();
    await expect(page.getByText("So'rovingiz qabul qilindi")).toBeVisible();
  });
});
