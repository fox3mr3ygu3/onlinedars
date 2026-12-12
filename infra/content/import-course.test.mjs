// Run: node --test infra/content/import-course.test.mjs
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import { Api, checkManifest, importCourse, isVideo, siteOrigin } from './import-course.mjs';

let root;
const realFetch = globalThis.fetch;
const manifest = {
  course: { slug: 'c', title: 'Course' },
  modules: [
    {
      title: 'M',
      lessons: [
        {
          title: 'L1',
          materials: [
            { title: 'Video', file: '1/a.mp4' },
            { title: 'Slides', file: '1/b.pdf' },
          ],
        },
      ],
    },
  ],
};

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'import-course-'));
  await mkdir(join(root, '1'));
  for (const f of ['a.mp4', 'b.pdf', 'extra.pdf']) await writeFile(join(root, '1', f), f);
});
after(() => rm(root, { recursive: true, force: true }));
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** In-memory stand-in for the API calls the importer makes. */
function fakeApi({ courses = [], modules = [], materials = [] } = {}) {
  const calls = [];
  return {
    calls,
    async call(method, path, { json } = {}) {
      calls.push({ method, path, json });
      if (method === 'GET' && path.startsWith('/admin/courses?')) return { items: courses };
      if (method === 'GET' && path.endsWith('/materials')) return { items: materials };
      if (method === 'GET') return { modules };
      return { id: 'new' };
    },
    async upload(path) {
      calls.push({ method: 'UPLOAD', path });
      return { key: 'k', url: 'https://x/f', mimeType: 't', sizeBytes: 1 };
    },
  };
}

test('checkManifest accepts good files and lists unlisted ones', async () => {
  const r = await checkManifest(manifest, root);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.unlisted, ['1/extra.pdf']);
});

test('checkManifest reports missing, unsupported and duplicate entries', async () => {
  const bad = structuredClone(manifest);
  bad.modules[0].lessons[0].materials.push(
    { title: 'Slides', file: '1/nope.pdf' },
    { title: 'Exe', file: '1/x.exe' },
  );
  const { problems } = await checkManifest(bad, root);
  assert.ok(problems.includes('missing file: 1/nope.pdf'));
  assert.ok(problems.includes('unsupported type: 1/x.exe'));
  assert.ok(problems.includes('duplicate material: L1 / Slides'));
});

test('siteOrigin only allows https, or http on this PC', () => {
  assert.equal(siteOrigin('https://example.uz/admin'), 'https://example.uz');
  assert.equal(siteOrigin('http://localhost:4000'), 'http://localhost:4000');
  assert.throws(() => siteOrigin('http://example.uz'));
});

test('isVideo tells videos from documents', () => {
  assert.equal(isVideo('a.MP4'), true);
  assert.equal(isVideo('a.pptx'), false);
});

test('importCourse creates everything and never changes the course status', async () => {
  const api = fakeApi();
  const r = await importCourse(api, manifest, root, () => {});
  assert.deepEqual(r, { courseId: 'new', uploaded: 2, skipped: 0 });
  const saved = api.calls.filter((c) => c.path === '/admin/lessons/new/materials' && c.json);
  assert.equal(saved[0].json.videoKey, 'k');
  assert.equal(saved[1].json.fileUrl, 'https://x/f');
  assert.ok(!api.calls.some((c) => /status|publish/.test(c.path)));
});

test('importCourse skips what is already there', async () => {
  const api = fakeApi({
    courses: [{ id: 'c1', slug: 'c', status: 'DRAFT' }],
    modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L1' }] }],
    materials: [{ title: 'Video' }],
  });
  const r = await importCourse(api, manifest, root, () => {});
  assert.deepEqual(r, { courseId: 'c1', uploaded: 1, skipped: 1 });
  assert.ok(
    !api.calls.some((c) => c.method === 'POST' && c.path !== '/admin/lessons/l1/materials'),
  );
});

test('importCourse refuses a course that is already published', async () => {
  const api = fakeApi({ courses: [{ id: 'c1', slug: 'c', status: 'PUBLISHED' }] });
  await assert.rejects(
    importCourse(api, manifest, root, () => {}),
    /only a DRAFT/,
  );
});

test('Api refreshes an old access token with the session cookie', async () => {
  let time = 0;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ path: new URL(url).pathname, headers: init.headers });
    const isAuth = url.includes('/auth/');
    return new Response(
      JSON.stringify(isAuth ? { accessToken: `t${seen.length}`, user: { role: 'ADMIN' } } : {}),
      { headers: isAuth ? { 'Set-Cookie': `od_refresh=r${seen.length}; HttpOnly` } : {} },
    );
  };
  const api = new Api('https://example.uz', () => time);
  await api.login('a', 'b');
  await api.call('GET', '/x');
  time = 6 * 60 * 1000;
  await api.call('GET', '/x');
  assert.deepEqual(
    seen.map((s) => s.path),
    ['/api/v1/auth/login', '/api/v1/x', '/api/v1/auth/refresh', '/api/v1/x'],
  );
  assert.equal(seen[2].headers.Cookie, 'od_refresh=r1');
  assert.equal(seen[3].headers.Authorization, 'Bearer t3');
});

test('the GDP manifest has 7 lessons and fits the API limits', async () => {
  const gdp = JSON.parse(await readFile(new URL('./gdp-course.json', import.meta.url), 'utf8'));
  const lessons = gdp.modules.flatMap((m) => m.lessons);
  assert.equal(lessons.length, 7);
  assert.match(gdp.course.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  for (const l of lessons) assert.ok(isVideo(l.materials[0].file), l.title);
});
