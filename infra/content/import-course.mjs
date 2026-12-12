#!/usr/bin/env node
/*
 * Loads a course (videos, PDFs, slides) from a folder into the platform through the admin API.
 *
 *   node infra/content/import-course.mjs <manifest.json> <files folder> --site https://example.uz
 *   … --check      only check that every file exists and fits the limits; no login, no upload
 *
 * The course stays a DRAFT: nothing becomes visible to students. Safe to run again after a
 * failure: lessons and materials that already exist (same title) are skipped.
 * The password is asked for and never stored. Needs Node 22+, no packages.
 */
import { openAsBlob } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, extname, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const MB = 1024 * 1024;
const VIDEO_MAX = 2048 * MB;
// The proxy caps the whole request at 50 MB (Caddy `50MB` = 50,000,000 bytes), so stay below it.
const FILE_MAX = 49_000_000;
const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const REFRESH_AFTER_MS = 5 * 60 * 1000;

export const isVideo = (file) => (MIME[extname(file).toLowerCase()] ?? '').startsWith('video/');

/** All problems with the manifest and its files, plus files in the folder the manifest misses. */
export async function checkManifest(manifest, root) {
  const problems = [];
  const listed = new Set();
  let bytes = 0;
  for (const mod of manifest.modules) {
    const lessonTitles = new Set();
    for (const lesson of mod.lessons) {
      if (lessonTitles.has(lesson.title)) problems.push(`duplicate lesson: ${lesson.title}`);
      lessonTitles.add(lesson.title);
      const titles = new Set();
      for (const m of lesson.materials) {
        if (titles.has(m.title)) problems.push(`duplicate material: ${lesson.title} / ${m.title}`);
        titles.add(m.title);
        const path = resolve(root, m.file);
        listed.add(path);
        if (!MIME[extname(path).toLowerCase()]) problems.push(`unsupported type: ${m.file}`);
        const info = await stat(path).catch(() => null);
        if (!info?.isFile()) {
          problems.push(`missing file: ${m.file}`);
          continue;
        }
        bytes += info.size;
        if (info.size > (isVideo(path) ? VIDEO_MAX : FILE_MAX))
          problems.push(`too large: ${m.file}`);
      }
    }
  }
  const entries = await readdir(root, { recursive: true, withFileTypes: true }).catch(() => []);
  const unlisted = entries
    .filter((e) => e.isFile())
    .map((e) => resolve(e.parentPath, e.name))
    .filter((p) => !listed.has(p))
    .map((p) => relative(root, p).split(sep).join('/'));
  return { problems, unlisted, bytes };
}

/** Plain http would send the password unprotected; only this PC is exempt. */
export function siteOrigin(site) {
  const url = new URL(site);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('--site must be an https:// address');
  }
  return url.origin;
}

export class Api {
  constructor(site, now = Date.now) {
    this.base = `${siteOrigin(site)}/api/v1`;
    this.now = now;
  }

  async login(login, password) {
    this.#session(await this.#send('POST', '/auth/login', { json: { login, password } }));
  }

  #session({ res, body }) {
    if (!body?.accessToken) throw new Error('login gave no access token');
    this.token = body.accessToken;
    this.role = body.user?.role ?? this.role;
    this.since = this.now();
    const cookies = res.headers.getSetCookie().map((c) => c.split(';')[0]);
    if (cookies.length) this.cookie = cookies.join('; ');
  }

  async #send(method, path, { json, form, headers = {} } = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...headers, ...(json ? { 'Content-Type': 'application/json' } : {}) },
      body: json ? JSON.stringify(json) : form,
      redirect: 'error',
    });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // a proxy error page: the status says enough
    }
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${body?.code ?? ''}`.trim());
    return { res, body };
  }

  async call(method, path, options = {}) {
    // Access tokens live 15 minutes, and a full load takes longer.
    if (this.now() - this.since > REFRESH_AFTER_MS) {
      this.#session(
        await this.#send('POST', '/auth/refresh', { headers: { Cookie: this.cookie } }),
      );
    }
    const headers = { Authorization: `Bearer ${this.token}` };
    return (await this.#send(method, path, { ...options, headers })).body;
  }

  async upload(path) {
    const type = MIME[extname(path).toLowerCase()];
    const form = new FormData();
    // Fields before the file: the API reads the multipart body in order.
    if (!isVideo(path)) form.append('purpose', 'FILE');
    form.append('file', await openAsBlob(path, { type }), basename(path));
    return this.call('POST', isVideo(path) ? '/admin/files/video' : '/admin/files', { form });
  }
}

const items = (list) => (Array.isArray(list) ? list : (list?.items ?? []));

async function findOrCreateCourse(api, course, log) {
  const query = new URLSearchParams({ search: course.title, pageSize: '50' });
  const found = items(await api.call('GET', `/admin/courses?${query}`)).find(
    (c) => c.slug === course.slug,
  );
  if (!found) {
    log(`+ course: ${course.title}`);
    return (await api.call('POST', '/admin/courses', { json: course })).id;
  }
  if (found.status !== 'DRAFT') {
    throw new Error(`course "${course.slug}" is ${found.status}; only a DRAFT is changed`);
  }
  log(`= course exists: ${course.title}`);
  return found.id;
}

export async function importCourse(api, manifest, root, log = console.log) {
  const courseId = await findOrCreateCourse(api, manifest.course, log);
  const counts = { uploaded: 0, skipped: 0 };
  for (const mod of manifest.modules) {
    const detail = await api.call('GET', `/admin/courses/${courseId}`);
    const { lessons, ...moduleInput } = mod;
    const existing = detail.modules.find((m) => m.title === mod.title);
    const moduleId =
      existing?.id ??
      (await api.call('POST', `/admin/courses/${courseId}/modules`, { json: moduleInput })).id;
    for (const { materials, ...lessonInput } of lessons) {
      const lessonId =
        existing?.lessons.find((l) => l.title === lessonInput.title)?.id ??
        (await api.call('POST', `/admin/modules/${moduleId}/lessons`, { json: lessonInput })).id;
      log(`\n${lessonInput.title}`);
      const have = new Set(
        items(await api.call('GET', `/admin/lessons/${lessonId}/materials`)).map((m) => m.title),
      );
      for (const m of materials) {
        if (have.has(m.title)) {
          counts.skipped++;
          log(`  = ${m.title}`);
          continue;
        }
        const path = resolve(root, m.file);
        log(`  ^ ${m.title} (${((await stat(path)).size / MB).toFixed(1)} MB)`);
        const up = await api.upload(path);
        const json = isVideo(path)
          ? { type: 'VIDEO', title: m.title, videoKey: up.key }
          : { type: 'FILE', title: m.title, fileKey: up.key, fileUrl: up.url };
        await api.call('POST', `/admin/lessons/${lessonId}/materials`, {
          json: { ...json, mimeType: up.mimeType, sizeBytes: up.sizeBytes },
        });
        counts.uploaded++;
      }
    }
  }
  return { courseId, ...counts };
}

function ask(question, hidden = false) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((done) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      done(answer.trim());
    });
    if (hidden) rl._writeToOutput = () => {};
  });
}

async function main(argv) {
  const args = [...argv];
  const check = args.includes('--check');
  const at = args.indexOf('--site');
  const site = at >= 0 ? args.splice(at, 2)[1] : undefined;
  const [manifestPath, folder] = args.filter((a) => !a.startsWith('--'));
  if (!manifestPath || !folder || (!check && !site)) {
    throw new Error(
      'usage: import-course.mjs <manifest.json> <files folder> --site <url> | --check',
    );
  }
  const root = resolve(folder);
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const { problems, unlisted, bytes } = await checkManifest(manifest, root);
  console.log(`Files: ${(bytes / MB).toFixed(0)} MB`);
  for (const f of unlisted) console.log(`Not in the manifest (ignored): ${f}`);
  if (problems.length) throw new Error(`\n- ${problems.join('\n- ')}`);
  if (check) return console.log('Check passed.');

  const api = new Api(site);
  console.log(`Site: ${siteOrigin(site)}`);
  const login = process.env.IMPORT_LOGIN ?? (await ask('Admin login: '));
  const password = process.env.IMPORT_PASSWORD ?? (await ask('Password (hidden): ', true));
  await api.login(login, password);
  if (!['ADMIN', 'CONTENT_MANAGER'].includes(api.role)) throw new Error('not a staff account');
  const r = await importCourse(api, manifest, root);
  console.log(`\nDone: ${r.uploaded} uploaded, ${r.skipped} already there.`);
  console.log(`Open: ${siteOrigin(site)}/admin/courses/${r.courseId}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`Stopped: ${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ''}`);
    process.exitCode = 1;
  });
}
