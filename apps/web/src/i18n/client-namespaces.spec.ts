import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import uz from '../../messages/uz.json';
import { CLIENT_NAMESPACES, type ClientPanel, pickNamespaces } from './client-namespaces';

const SRC = path.resolve(__dirname, '..');
const TOP_LEVEL = new Set(Object.keys(uz));

const GROUPS: Record<string, ClientPanel> = {
  '(public)': 'public',
  '(auth)': 'auth',
  '(student)': 'student',
  '(admin)': 'admin',
};

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) return listFiles(p);
    return /\.tsx?$/.test(name) && !/\.spec\./.test(name) ? [p] : [];
  });
}

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

interface FileInfo {
  client: boolean;
  imports: string[];
  namespaces: string[];
}

const info = new Map<string, FileInfo>();
for (const file of listFiles(SRC)) {
  const src = fs.readFileSync(file, 'utf8');
  const imports = [...src.matchAll(/(?:import|export)\s[^;]*?from\s+'([^']+)'/g)]
    .map((m) => resolveImport(file, m[1]!))
    .filter((p): p is string => p !== null);
  const namespaces = [...src.matchAll(/useTranslations\(\s*'([^'.]+)/g)].map((m) => m[1]!);
  if (/useTranslations\(\s*\)/.test(src)) {
    // Root translator: keys look like t('errors.CODE') or t(`validation.${x}`).
    for (const m of src.matchAll(/\b[tT]\w*\(\s*['`]([A-Za-z]+)\./g)) {
      if (TOP_LEVEL.has(m[1]!)) namespaces.push(m[1]!);
    }
  }
  info.set(file, { client: /^['"]use client['"]/.test(src.trimStart()), imports, namespaces });
}

/** Namespaces used by client components reachable from a route group. */
function clientNamespaces(groupDir: string): Map<string, string> {
  const used = new Map<string, string>();
  const seen = new Set<string>();
  const queue: Array<[string, boolean]> = [...info.keys()]
    .filter((f) => f.startsWith(groupDir + path.sep))
    .map((f) => [f, false]);
  while (queue.length) {
    const [file, parentClient] = queue.pop()!;
    const key = `${file}|${parentClient}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const i = info.get(file);
    if (!i) continue;
    const client = parentClient || i.client;
    if (client) {
      for (const ns of i.namespaces) if (!used.has(ns)) used.set(ns, path.relative(SRC, file));
    }
    for (const imp of i.imports) queue.push([imp, client]);
  }
  return used;
}

describe('client message namespaces', () => {
  for (const [group, panel] of Object.entries(GROUPS)) {
    it(`${group} sends every namespace its client components use`, () => {
      const used = clientNamespaces(path.join(SRC, 'app', group));
      const allowed = new Set<string>(CLIENT_NAMESPACES[panel]);
      const missing = [...used].filter(([ns]) => !allowed.has(ns)).map(([ns, f]) => `${ns} (${f})`);
      expect(missing).toEqual([]);
    });
  }

  it('lists only namespaces that exist', () => {
    for (const list of Object.values(CLIENT_NAMESPACES)) {
      for (const ns of list) expect(TOP_LEVEL.has(ns)).toBe(true);
    }
  });

  it('public pages no longer ship the admin texts', () => {
    const picked = pickNamespaces(uz, CLIENT_NAMESPACES.public);
    expect(picked).not.toHaveProperty('admin');
    expect(JSON.stringify(picked).length).toBeLessThan(JSON.stringify(uz).length / 2);
  });
});
