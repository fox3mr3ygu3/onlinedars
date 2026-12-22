/**
 * The whole site on a phone, against the real API: no page may scroll sideways, and the main admin
 * and student jobs are done by tapping. Runs only in the `mobile` Playwright project.
 */
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test';
import {
  ADMIN,
  type AdminQuestionRow,
  call,
  createCourse,
  createLesson,
  createModule,
  createPublishedCourse,
  completeTest,
  createStudent,
  DEMO_COURSE,
  enableTest,
  gotoReady,
  grantAccess,
  itemsOf,
  loginApi,
  perfectAnswer,
  SEED_PASSWORD,
  signInBrowser,
  uid,
} from './support';

const HEIGHT = 740;

/** Smallest phone still in use, common Android and iPhone sizes, a large phone, one held sideways. */
const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: HEIGHT },
  { width: 393, height: 852 },
  { width: 430, height: 932 },
  { width: 740, height: 360 },
];

/** Texts, buttons and fields past the left or right edge that no scrolling box can bring back. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const reachable = (el: Element) => {
      for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (p !== el && /auto|scroll/.test(s.overflowX)) return true;
        // Closed drawers, decorations and visually hidden texts are off-screen on purpose.
        if (p.hasAttribute('inert') || p.getAttribute('aria-hidden') === 'true') return true;
        if (s.clipPath !== 'none' || s.clip !== 'auto') return true;
      }
      return false;
    };
    return [...document.querySelectorAll('h1,h2,h3,p,a,button,input,select,textarea,label,img')]
      .filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.left < -1 || r.right > width + 1) && !reachable(el);
      })
      .map((el) => `${el.tagName} ${(el.textContent ?? '').trim().slice(0, 40)}`);
  });

/** Header texts that run over a neighbouring button or link. */
const headerOverlaps = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('header');
    if (!header) return [];
    const controls = [...header.querySelectorAll('a,button')].filter((el) => el.checkVisibility());
    const found: string[] = [];
    const walker = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement!;
      const { clip, clipPath } = getComputedStyle(parent);
      const srOnly = clipPath !== 'none' || clip !== 'auto';
      if (!n.textContent?.trim() || !parent.checkVisibility() || srOnly) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const a = range.getBoundingClientRect();
      for (const c of controls) {
        const b = c.getBoundingClientRect();
        if (c.contains(n) || b.width < 2) continue;
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 1 && y > 1)
          found.push(`"${n.textContent.trim()}" over ${c.outerHTML.slice(0, 80)}`);
      }
    }
    return found;
  });

async function expectFits(page: Page) {
  // Our font has no Cyrillic, so its width depends on the phone. A wide font covers the worst case
  // and gives the same result on every machine.
  await page.addStyleTag({
    content: 'body, body * { font-family: Verdana, "DejaVu Sans", sans-serif !important; }',
  });
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        { message: `sideways scroll on ${page.url()} at ${size.width}px` },
      )
      .toBeLessThanOrEqual(0);
    expect(await cutOff(page), `cut off on ${page.url()} at ${size.width}px`).toEqual([]);
    expect(await headerOverlaps(page), `header on ${page.url()} at ${size.width}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 360, height: HEIGHT });
}

/** The whole element is on the screen (menus and dialogs must not be cut off). */
async function expectOnScreen(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      const view = page.viewportSize()!;
      return (
        !!box &&
        box.x >= -1 &&
        box.y >= -1 &&
        box.x + box.width <= view.width + 1 &&
        box.y + box.height <= view.height + 1
      );
    })
    .toBe(true);
}

// Headless Chromium reports a mouse even for phones; the touch styles (`pointer: coarse`) need this.
test.use({
  launchOptions: {
    args: [
      '--blink-settings=availablePointerTypes=2,primaryPointerType=2,availableHoverTypes=1,primaryHoverType=1',
    ],
  },
});

const createTicket = (request: APIRequestContext, token: string) =>
  call<{ id: string }>(request, 'POST', '/support/tickets', {
    token,
    data: {
      category: 'OTHER',
      subject: 'Telefondagi murojaat',
      description: `Uzun havola: https://example.com/${'juda-uzun-manzil'.repeat(12)}`,
    },
    expect: 201,
  });

test.describe('phone layout @fullstack', () => {
  test.setTimeout(240_000);
  test.use({ viewport: { width: 360, height: HEIGHT } });

  // Russian labels are the longest of the three languages.
  const LOCALES = ['uz', 'ru'];
  const useLocale = (context: BrowserContext, baseURL: string, value: string) =>
    context.addCookies([{ name: 'NEXT_LOCALE', value, url: baseURL }]);

  for (const locale of LOCALES)
    test(`every public page fits a phone (${locale})`, async ({
      page,
      context,
      baseURL,
      request,
    }) => {
      const admin = await loginApi(request, ADMIN);
      const course = await createPublishedCourse(request, admin);
      await call(request, 'PATCH', `/admin/lessons/${course.lessonId}`, {
        token: admin,
        data: { isPreview: true },
      });
      await useLocale(context, baseURL!, locale);
      for (const path of [
        '/',
        '/courses',
        `/courses/${DEMO_COURSE.slug}`,
        '/directions',
        '/teachers',
        '/faq',
        '/verify',
        `/courses/${course.slug}/preview/${course.lessonId}`,
        '/verify/OD-0000-0000-0000',
        '/login',
        '/register',
        '/forgot-password',
        '/password-help',
      ]) {
        await gotoReady(page, path);
        await expectFits(page);
      }
    });

  test('the public menu opens on screen', async ({ page }) => {
    await gotoReady(page, '/');
    await page.getByRole('button', { name: 'Menyuni ochish' }).tap();
    const menu = page.locator('#mobile-nav');
    await expectOnScreen(page, menu);
    await menu.getByRole('button', { name: 'Русский' }).tap();
    await expect(menu.getByRole('link', { name: 'Курсы' })).toBeVisible();
    await expectOnScreen(page, menu.getByTestId('language-row'));
  });

  for (const locale of LOCALES)
    test(`every admin page fits a phone (${locale})`, async ({
      page,
      context,
      baseURL,
      request,
    }) => {
      const token = await loginApi(request, ADMIN);
      const demo = await call(request, 'GET', `/courses/${DEMO_COURSE.slug}`);
      const course = await call(request, 'GET', `/admin/courses/${demo.id}`, { token });
      const lessonId: string = course.modules[0].lessons[0].id;
      const practices = itemsOf<{ id: string }>(
        await call(request, 'GET', `/admin/lessons/${lessonId}/practices`, { token }),
      );
      const student = await createStudent(request, 'Abdurahmonova Gulnoraxon Muhammadjon', [
        demo.id,
      ]);
      const ticket = await createTicket(request, student.token);
      const template = await call(request, 'POST', '/admin/certificate-templates', {
        token,
        data: {
          name: uid('Telefon shabloni'),
          html: '<p>{{fullName}} {{courseTitle}} {{issuedAt}} {{certificateId}} {{verifyUrl}}</p>',
        },
        expect: 201,
      });
      await signInBrowser(context, baseURL!, ADMIN);
      await useLocale(context, baseURL!, locale);
      for (const path of [
        '',
        '/courses',
        '/courses/new',
        `/courses/${demo.id}`,
        `/courses/${demo.id}/modules`,
        `/courses/${demo.id}/exam`,
        `/lessons/${lessonId}`,
        `/lessons/${lessonId}/practices`,
        `/practices/${practices[0]!.id}`,
        '/exams',
        '/certificates',
        '/certificates/new',
        `/certificates/${template.id}`,
        `/modules/${course.modules[0].id}/test`,
        '/directions',
        '/teachers',
        '/faq',
        '/students',
        `/students/${student.id}`,
        '/access-requests?status=',
        '/reports',
        '/settings',
        '/support',
        `/support/${ticket.id}`,
        '/audit',
        '/profile',
      ]) {
        await gotoReady(page, `/admin${path}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectFits(page);
      }
      await call(request, 'DELETE', `/admin/certificate-templates/${template.id}`, { token });
    });

  test('an admin works from a phone', async ({ page, context, baseURL, request }) => {
    const token = await loginApi(request, ADMIN);
    const course = await createCourse(request, token);
    await signInBrowser(context, baseURL!, ADMIN);

    // ── create a student: drawer → students → dialog; the save button can be reached ──
    await gotoReady(page, '/admin');
    await page.getByRole('button', { name: 'Menyuni ochish' }).tap();
    const drawer = page.locator('#admin-drawer');
    await expectOnScreen(page, drawer);
    await drawer.getByRole('link', { name: 'Talabalar' }).tap();
    await expect(page).toHaveURL(/\/admin\/students$/);
    await page.getByRole('button', { name: "Talaba qo'shish" }).tap();
    const dialog = page.getByRole('dialog');
    await expectOnScreen(page, dialog);
    const login = `tel.${uid('m').replace(/[^a-z0-9]/g, '')}`.slice(0, 32);
    await dialog.getByLabel('Login').fill(login);
    await dialog.getByLabel("Boshlang'ich parol").fill(SEED_PASSWORD);
    await dialog.locator('button[type=submit]').tap();
    await expect(dialog).toBeHidden();
    const studentToken = await loginApi(request, { login, password: SEED_PASSWORD });

    // ── build the course ──
    await gotoReady(page, `/admin/courses/${course.id}/modules`);
    const modules = page.getByTestId('module-row');
    for (const [i, name] of ['Birinchi', 'Ikkinchi'].entries()) {
      await page.getByPlaceholder("Yangi modul nomi, so'ng Enter").fill(name);
      await page.getByRole('button', { name: "Modul qo'shish" }).tap();
      await expect(modules).toHaveCount(i + 1);
    }
    const first = modules.nth(0);
    for (const name of ['Dars A', 'Dars B']) {
      await first.getByPlaceholder(/^Yangi dars nomi/).fill(name);
      await first.getByRole('button', { name: "Dars qo'shish" }).tap();
      await expect(
        first.getByRole('link', { name: new RegExp(`^\\d+\\.\\s*${name}$`) }),
      ).toBeVisible();
    }
    const titles = async (i: number) =>
      (await call(request, 'GET', `/admin/courses/${course.id}/modules`, { token })).items[
        i
      ].lessons.map((l: { title: string }) => l.title);
    // Dragging needs a mouse; on a phone the arrows and the "move to" list do the same.
    await first.getByRole('button', { name: "Pastga ko'chirish: Dars A" }).tap();
    await expect.poll(() => titles(0)).toEqual(['Dars B', 'Dars A']);
    await first.getByLabel("Boshqa modulga ko'chirish: Dars A").selectOption({ label: 'Ikkinchi' });
    await expect.poll(() => titles(1)).toEqual(['Dars A']);
    await expectFits(page);

    // ── approve an access request ──
    const published = await call(request, 'GET', `/courses/${DEMO_COURSE.slug}`);
    const req = await call(request, 'POST', '/access-requests', {
      token: studentToken,
      data: { courseId: published.id },
      expect: 201,
    });
    await gotoReady(page, '/admin/access-requests');
    await page
      .getByTestId(`access-request-${req.id}`)
      .getByRole('button', { name: 'Tasdiqlash' })
      .tap();
    await expect
      .poll(
        async () =>
          (
            await call(request, 'GET', `/me/courses/${published.id}`, {
              token: studentToken,
            }).catch(() => null)
          )?.id,
      )
      .toBe(published.id);

    await call(request, 'DELETE', `/admin/courses/${course.id}`, { token });
  });

  test('a student passes the exam by tapping', async ({ page, context, baseURL, request }) => {
    const admin = await loginApi(request, ADMIN);
    const course = await createCourse(request, admin);
    const mod = await createModule(request, admin, course.id);
    const lesson = await createLesson(request, admin, mod.id);
    const practiceIds = await completeTest(request, admin, lesson.id);
    await enableTest(request, admin, 'lessons', lesson.id);
    await call(request, 'POST', `/admin/lessons/${lesson.id}/publish`, { token: admin });
    await call(request, 'PUT', `/admin/courses/${course.id}/exam`, {
      token: admin,
      data: {
        title: 'E2E telefon imtihoni',
        questionCount: 1,
        timeLimitMinutes: 15,
        passScore: 100,
        maxAttempts: 5,
        isActive: true,
      },
    });
    const pairs = [1, 2, 3, 4].map((n) => ({
      text: `Atama ${n}`,
      matchText: `Telefon ekranida ikki qatorga tushadigan uzunroq ta'rif, raqami ${n}`,
    }));
    await call(request, 'POST', `/admin/courses/${course.id}/exam/questions`, {
      token: admin,
      data: { type: 'MATCHING', prompt: "Atamalarni ta'rifi bilan moslang", options: pairs },
      expect: 201,
    });
    await call(request, 'POST', `/admin/courses/${course.id}/status`, {
      token: admin,
      data: { status: 'PUBLISHED' },
    });

    const student = await createStudent(request, 'Telefon');
    await grantAccess(request, student.token, course.id);
    await call(request, 'POST', `/me/lessons/${lesson.id}/viewed`, { token: student.token });
    for (const id of practiceIds) {
      const questions = itemsOf<AdminQuestionRow>(
        await call(request, 'GET', `/admin/practices/${id}/questions`, { token: admin }),
      );
      await call(request, 'POST', `/me/practices/${id}/attempts`, {
        token: student.token,
        data: { answers: questions.map(perfectAnswer) },
        expect: 201,
      });
    }

    await signInBrowser(context, baseURL!, student);
    for (const path of [
      '',
      '/courses',
      `/courses/${course.id}`,
      `/courses/${course.id}/lessons/${lesson.id}`,
      `/courses/${course.id}/lessons/${lesson.id}/practice/${practiceIds[0]}`,
      '/results',
      '/certificates',
      '/requests',
      '/notifications',
      '/support',
      '/profile',
      `/courses/${course.id}/exam`,
    ]) {
      await gotoReady(page, `/cabinet${path}`);
      await expectFits(page);
    }

    await page.getByRole('button', { name: 'Imtihonni boshlash' }).tap();
    await expect(page.getByTestId('exam-timer')).toBeVisible();
    await expectFits(page);
    for (const pair of pairs) {
      const item = page.getByRole('button', { name: new RegExp(`${pair.text}(?!\\d)`) }).first();
      await item.tap();
      // The tapped item and the answers are visible together.
      await expect(item).toBeInViewport();
      const answer = page.locator('button[draggable=true]', { hasText: pair.matchText });
      await answer.tap();
    }
    await page
      .getByRole('button', { name: /topshirish/i })
      .last()
      .tap();
    await page.getByRole('dialog').getByRole('button').first().waitFor();
    await expectOnScreen(page, page.getByRole('dialog'));
    const submitted = page.waitForResponse((r) => /\/exam-attempts\/[^/]+\/submit$/.test(r.url()));
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Ha|Tasdiq|Topshir/i })
      .first()
      .tap();
    expect(await (await submitted).json()).toMatchObject({ passed: true, percent: 100 });
    await expectFits(page);

    // ── the same lists with something in them, and the public check of the certificate ──
    const certificate = itemsOf<{ publicId: string }>(
      await call(request, 'GET', '/me/certificates', { token: student.token }),
    )[0]!;
    for (const locale of LOCALES) {
      await useLocale(context, baseURL!, locale);
      for (const path of [
        '/cabinet',
        '/cabinet/courses',
        `/cabinet/courses/${course.id}`,
        '/cabinet/results',
        '/cabinet/certificates',
        '/cabinet/notifications',
        `/verify/${certificate.publicId}`,
      ]) {
        await gotoReady(page, path);
        await expectFits(page);
      }
    }
  });

  test('module tests and support tickets fit a phone', async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const admin = await loginApi(request, ADMIN);
    const course = await createCourse(request, admin);
    const mod = await createModule(request, admin, course.id);
    const lesson = await createLesson(request, admin, mod.id);
    await call(request, 'POST', `/admin/lessons/${lesson.id}/publish`, { token: admin });
    const practiceIds = await completeTest(request, admin, mod.id, 'modules');
    await enableTest(request, admin, 'modules', mod.id);
    await call(request, 'POST', `/admin/courses/${course.id}/status`, {
      token: admin,
      data: { status: 'PUBLISHED' },
    });
    const student = await createStudent(request, 'Telefon');
    await grantAccess(request, student.token, course.id);
    await call(request, 'POST', `/me/lessons/${lesson.id}/viewed`, { token: student.token });
    const ticket = await createTicket(request, student.token);

    await signInBrowser(context, baseURL!, student);
    const testPath = `/courses/${course.id}/modules/${mod.id}/test`;
    for (const locale of LOCALES) {
      await useLocale(context, baseURL!, locale);
      for (const path of [
        testPath,
        `${testPath}/${practiceIds[0]}`,
        '/support',
        '/support/new',
        `/support/${ticket.id}`,
      ]) {
        await gotoReady(page, `/cabinet${path}`);
        // Not an error page: the header alone would fit too.
        await expect(page.locator('main').getByRole('heading').first()).toBeVisible();
        await expectFits(page);
      }
    }
  });
});
